'use strict'
// Offline, deterministic workload; the JS old-generation ceiling does not cap native memory.
const os=require('os'),path=require('path'),fs=require('fs'),ts=require('typescript'),vm=require('vm'),assert=require('assert/strict')
const {EventEmitter}=require('events')
const base=path.resolve(process.argv[2]||__dirname),root=fs.mkdtempSync(path.join(os.tmpdir(),'aclive-soak-'))
const {Studio}=require(path.join(base,'native/engine.cjs'))
const sqlite=require(path.join(process.env.PHASE4_APP||__dirname,'node_modules/sqlite3'))
const app=Object.assign(new EventEmitter(),{getPath:()=>root})
function moduleAt(file,services={}){
 const src=fs.readFileSync(path.join(base,'packages/main/src',file),'utf8').replace(/^import .*$/gm,'')
 const code=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}})
 const env={exports:{},app,fs,path,setTimeout,clearTimeout,setInterval,clearInterval,console,...services}
 vm.runInNewContext(code.outputText,env);return env.exports
}
async function measure(fn){
 const cpu=process.cpuUsage(),start=performance.now()
 const value=await fn()
 const diff=process.cpuUsage(cpu)
 return {ms:+(performance.now()-start).toFixed(1),cpuMs:+((diff.user+diff.system)/1000).toFixed(1),...value}
}
async function replay(){
 const {createDanmuSchema,DanmuSQLiteWriter}=moduleAt('persistence/DanmuSQLiteWriter.ts')
 const db=new sqlite.Database(':memory:')
 await createDanmuSchema(db)
 const writer=new DanmuSQLiteWriter(db)
 const get=sql=>new Promise((resolve,reject)=>db.get(sql,(err,v)=>err?reject(err):resolve(v)))
 const e=new Studio(root)
 e.switchOwner('123')
 e.update({rows:120,combine:false,visible:['danmaku','gift']})
 let pending=[],calls=0
 const io={...fs,promises:{...fs.promises,appendFile:(...args)=>{calls++;const task=fs.promises.appendFile(...args);pending.push(task);return task}},
  appendFileSync:(...args)=>{calls++;fs.appendFileSync(...args)}}
 const dm=moduleAt('persistence/DataManager.ts',{fs:io}).DataManager.getInstance()
 const {monitorEventLoopDelay}=require('node:perf_hooks'),delay=monitorEventLoopDelay({resolution:10})
 delay.enable()
 const time=Date.now(),batches=300,perBatch=40,interval=50,total=batches*perBatch
 const result=await measure(async()=>{
  const start=performance.now()
  let late=0,lag=0
  for(let batch=0;batch<batches;batch++){
   const due=start+interval*batch
   if(due>performance.now())await new Promise(resolve=>setTimeout(resolve,due-performance.now()))
   const drift=performance.now()-due
   if(drift>=interval)late++
   lag=Math.max(lag,drift)
   for(let j=0;j<perBatch;j++){
    const i=batch*perBatch+j,user=i%100+100
    const x={event_type:i%5?'danmaku':'gift',user_id:String(user),user_name:'观众'+user,ts:time+i,room_id:'123',content:'消息'+i,raw:{messageKey:'m'+i,userInfo:{userID:user,nickname:'观众'+user},count:1,value:1000,giftDetail:{giftID:10,giftName:'样例',price:1000}}}
    e.receive(x)
    dm.publish('plugin:one:overlay',{i,kind:x.event_type,content:x.content},{ttlMs:120000,persist:true,meta:{kind:x.event_type}})
    await writer.handleNormalized('local',x,'123')
   }
   if(batch%3===0)JSON.stringify(e.publicData())
   if(batch%20===0)e.tick()
  }
  dm.flush?.()
  await Promise.all(pending)
  delay.disable()
  const row=await get('SELECT total_changes() writes, (SELECT count(*) FROM live_gifts) gifts,(SELECT count(*) FROM live_actions) actions,(SELECT count(*) FROM users) users')
  assert.equal(row.actions,total);assert.equal(row.gifts,total/5);assert.equal(row.users,100)
  return {...row,calls,late,lagMs:+lag.toFixed(2),p99LoopMs:+(delay.percentile(99)/1e6).toFixed(2)}
 })
 clearInterval(dm.cleanupTimer)
 await new Promise((resolve,reject)=>db.close(err=>err?reject(err):resolve()))
 const lines=fs.readFileSync(path.join(root,'message-center','plugin_one_overlay.jsonl'),'utf8').trim().split(/\r?\n/)
 assert.equal(lines.length,total)
 const ordered=lines.every((s,i)=>JSON.parse(s).payload.i===i)
 if(base===__dirname)assert(ordered)
 return {...result,lines:lines.length,ordered}
}
;(async()=>{try{console.log(JSON.stringify(await replay()))}finally{fs.rmSync(root,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1})
