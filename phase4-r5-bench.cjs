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
async function persistence(){
 const {createDanmuSchema,DanmuSQLiteWriter}=moduleAt('persistence/DanmuSQLiteWriter.ts')
 const db=new sqlite.Database(':memory:')
 await createDanmuSchema(db)
 const writer=new DanmuSQLiteWriter(db)
 const get=sql=>new Promise((resolve,reject)=>db.get(sql,(err,v)=>err?reject(err):resolve(v)))
 const start=Date.now()
 const metrics=await measure(async()=>{
  for(let i=0;i<5000;i++){
   const uid=100+i%100
   const raw={userInfo:{userID:uid,nickname:'用户'+uid,medal:{level:3}},count:1,value:1000,giftDetail:{giftID:10,giftName:'样例',price:1000}}
   await writer.handleNormalized('local',{user_id:String(uid),ts:start+i,raw,content:'消息'+i,event_type:i%5?'danmaku':'gift'},'123')
  }
  const row=await get('SELECT total_changes() writes, (SELECT count(*) FROM live_gifts) gifts,(SELECT count(*) FROM live_actions) actions,(SELECT count(*) FROM users) users')
  assert.equal(row.actions,5000);assert.equal(row.gifts,1000);assert.equal(row.users,100)
  return row
 })
 await new Promise((resolve,reject)=>db.close(err=>err?reject(err):resolve()))
 return metrics
}
async function plugins(){
 let pending=[],calls=0
 const io={...fs,promises:{...fs.promises,appendFile:(...args)=>{calls++;const task=fs.promises.appendFile(...args);pending.push(task);return task}},
  appendFileSync:(...args)=>{calls++;fs.appendFileSync(...args)}}
 const dm=moduleAt('persistence/DataManager.ts',{fs:io}).DataManager.getInstance()
 const result=await measure(async()=>{
  for(let i=0;i<3000;i++)dm.publish('plugin:one:overlay',{i,kind:'danmaku',content:'本地测试消息'+i},{ttlMs:120000,persist:true,meta:{kind:'danmaku'}})
  if(dm.flush)dm.flush()
  const jobs=await Promise.allSettled(pending)
  const lines=fs.readFileSync(path.join(root,'message-center','plugin_one_overlay.jsonl'),'utf8').trim().split('\n')
  const ordered=lines.every((x,i)=>JSON.parse(x).payload.i===i)
  return {calls,lines:lines.length,failed:jobs.filter(j=>j.status==='rejected').length,ordered}
 })
 clearInterval(dm.cleanupTimer);return result
}
async function stress(){
 const e=new Studio(root)
 e.switchOwner('123')
 const users=Array.from({length:2500},(_,n)=>String(10000+n))
 e.update({watched:users,blocked:users,rows:120,combine:false,visible:['danmaku','gift','like','enter','follow','richText','shareLive','joinClub']})
 const samples=[],start=Date.now(),types=e.config.visible
 return measure(async()=>{
  for(let i=1;i<=1000000;i++){
   const id='msg'+i,uid=''+(i%5000+300),kind=types[i%types.length]
   const x={event_type:kind,user_id:uid,user_name:'观众'+uid,ts:start,room_id:'123',content:'模拟'+i,raw:{messageKey:id,count:1,giftName:'测试'}}
   e.receive(x)
   if(i%23===0)e.receive(x)
   if(i%1000===0){e.tick();assert(e.publicData().lines.length<=120)}
   if(i%100000===0){
    global.gc()
    const line={events:i,heapMiB:+(process.memoryUsage().heapUsed/1048576).toFixed(2),web:e.lines.length,desktop:e.localLines.length,keys:e.transient.size}
    assert.equal(line.keys,3000);assert(line.desktop<=120&&line.web<=120)
    samples.push(line)
    if(i%200000===0){e.switchOwner('223');assert.equal(e.lines.length,0);e.switchOwner('123')}
   }
  }
  assert.equal(e.meta.history.length,0)
  return {samples}
 })
}
;(async()=>{
 try{
  const result={node:process.version,db:await persistence(),plugins:await plugins(),engine:await stress()}
  if(base===__dirname){assert.equal(result.plugins.lines,3000);assert(result.plugins.ordered);assert.equal(result.plugins.failed,0)}
  console.log(JSON.stringify(result))
 }finally{fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1})
