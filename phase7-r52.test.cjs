'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),AdmZip=require('adm-zip')
const ts=require('typescript')
function load(name){
 const filename=path.join(__dirname,'packages',name+'.ts')
 const {outputText}=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}})
 const exports={}
 new Function('require','exports',outputText)(require,exports)
 return exports
}
const {makeSupportReport,saveSupportReport,previousWarnings,readableLog}=load('main/src/logging/SupportReport')
const {health,mayRevealReport,noteOperation,noteLiveFailure,recentActions,clearActions,remember,updateScreen,rememberUiFailure}=load('renderer/src/stores/health')
const base={format:1,version:'2.10.2-internal.1',node:process.version,electron:'45.8.2',cpuCount:4,totalMemoryMiB:8000,freeMemoryMiB:3250,platform:'win32',arch:'x64',recentLogCounts:{info:5,warn:1,error:2,debug:0}}
const time='2026-12-29T05:00:00.123Z', now=Date.parse(time)+5000
const marker='PRIVATE_测试_用户_9999'
const stamp='['+time+']'
const row=(message,level='warn',source='main')=>({timestamp:time,level,source,message,correlationId:marker})
const sample={owner:'111',room:'111',liveId:'',obs:{base:'localhost'},signal:{ready:true},rooms:[{roomId:'111',status:'closed'}]}
const scratch=()=>fs.mkdtempSync(path.join(os.tmpdir(),'acl-r52-test-'))
test('R5.2 closed vocabulary covers typical failures without sending user generated text or unknown identifiers',()=>{
 const logs=[row('OBS ECONNREFUSED ws://localhost/'+marker),row('TypeError: '+marker,'error','renderer'),
  row('Cookie: '+marker,'error',marker),row('平台码 380008 '+marker,'warn'),row('rtmp://server/'+marker,'info'),row('ENOENT C:\\Users\\'+marker)]
 const ctx={issue:'obs',previous:false,checks:{settings:marker,overlay:'ready',obs:'attention',room:marker},raw:marker,
  channel:'internal',flow:marker,pace:'fast',actions:[{area:'obs',reason:'auth',level:'error',time,pass:marker},
   {area:'__proto__',reason:'constructor',time},{area:'app',reason:'ok',time:time+marker},{area:marker,reason:'unknown',time}]}
 const report=makeSupportReport(base,logs,ctx,[row('EACCES')],now)
 assert.equal(report.timeline.length,6)
 assert.deepEqual(report.timeline.map(e=>e.reason),['refused','type','unknown','platform380008','missing','auth'])
 assert.equal(report.flow,'unknown')
 assert.equal(report.previous,'off')
 assert.equal(report.statuses.find(v=>v.key==='settings').status,'unknown')
 assert.equal(report.statuses.find(v=>v.key==='overlay').status,'ready')
 assert(!JSON.stringify(report).includes(marker))
 assert(!readableLog(report).includes(marker))
 assert(!JSON.stringify(report).includes('rtmp:'))
 assert.match(readableLog(report),/平台码 380008/)
 assert.deepEqual(makeSupportReport(base,[],null,null,now).timeline,[])
})
test('R5.2 concealed values and malformed reports never enter archives; unmanaged events are bounded',()=>{
 const ctx={issue:'constructor',checks:['x'],previous:true,actions:Array.from({length:900},()=>({area:'app',reason:'fail',level:marker,time,extra:marker}))}
 const log=Array.from({length:1100},()=>row(marker))
 const report=makeSupportReport(base,log,ctx,log,now)
 assert.equal(report.timeline.length,220)
 assert.equal(report.issue,'general')
 assert(!JSON.stringify(report).includes(marker))
 assert(!readableLog(report).includes(marker))
 assert.equal(report.timeline.filter(x=>x.session==='previous').length,40)
 assert.equal(makeSupportReport(base,[],{previous:true},null,now).previous,'unavailable')
 const weird=makeSupportReport(base,[{...row(marker),timestamp:'not a date'},{...row('ok'),level:'toString'}],{actions:[null,0,'x',{time:marker,reason:marker}]},null,now)
 assert.equal(weird.timeline.length,0)
})
test('R5.2 optional previous warnings come only from latest earlier generated log, not current, old logs or settings',async()=>{
 const root=scratch(),dir=path.join(root,'logs')
 fs.mkdirSync(dir)
 const file=name=>path.join(dir,'runtime-2026-12-29T05-00-0'+name+'-000Z.log')
 fs.writeFileSync(file(1),stamp+' [ERROR] [main] EACCES\n')
 fs.writeFileSync(file(2),'x'.repeat(225000)+'\n'+stamp+' [WARN] [main] timeout '+marker+'\n'+stamp+' [INFO] [main] '+marker+'\n')
 fs.writeFileSync(file(3),stamp+' [WARN] [main] ENOSPC\n')
 fs.writeFileSync(path.join(dir,'runtime-2026-extra.log'),stamp+' [ERROR] [main] EADDRINUSE\n')
 const previous=await previousWarnings(root,path.basename(file(3)))
 assert.equal(previous.length,1)
 const report=makeSupportReport(base,[],{previous:true},previous,now)
 assert.equal(report.timeline[0].reason,'timeout')
 assert(!JSON.stringify(report).includes(marker))
 assert.equal(await previousWarnings(root,path.basename(file(1))),null)
 assert.equal(await previousWarnings(scratch(),path.basename(file(1))),null)
})
test('R5.2 actual ZIP uses two fixed entries, no raw user data, and unique filenames even within a millisecond',async()=>{
 const root=scratch(),ctx={issue:'live',message:marker,checks:{obs:'running'},actions:[{time,area:'obs',reason:'refused',level:'warn'}]}
 const report=makeSupportReport(base,[row('Authorization: Bearer '+marker)],ctx,null,now)
 const [a,b]=await Promise.all([saveSupportReport(root,report),saveSupportReport(root,report)])
 assert.notEqual(a.path,b.path)
 assert.equal(path.dirname(a.path),path.join(root,'diagnostics'))
 assert.equal(report.edition,'R5.2.3')
 for(const file of [a,b]){
  const prefix='ACLiveFrame-故障日志-'+report.edition+'-'
  assert(file.name.startsWith(prefix))
  assert.match(file.name.slice(prefix.length),/^\d{8}-\d{6}-[a-f0-9]{8}\.zip$/)
 }
 const archive=new AdmZip(a.path)
 assert.deepEqual(archive.getEntries().map(e=>e.entryName).sort(),['diagnostic-data.json','support.log'])
 assert.deepEqual(JSON.parse(archive.readAsText('diagnostic-data.json')),report)
 assert.match(archive.readAsText('support.log'),/连接被拒绝/)
 assert(!archive.getEntries().some(e=>e.getData().toString().includes(marker)))
 const bad=scratch()
 fs.writeFileSync(path.join(bad,'diagnostics'),'untouched')
 await assert.rejects(saveSupportReport(bad,report))
 assert.equal(fs.readFileSync(path.join(bad,'diagnostics'),'utf8'),'untouched')
})
test('R5.2 health states distinguish idle, missing state, manual mode, stale OBS, other rooms and active streams',()=>{
 assert.equal(health(sample,null,false,false,false).checks.room,'idle')
 assert.equal(health(sample,null,false,false,false).checks.obs,'unknown')
 assert.equal(health(sample,null,false,true,false).checks.obs,'optional')
 assert.equal(health(sample,null,false,false,true).checks.settings,'unknown')
 assert.equal(health(null,null,false,false,false).checks.overlay,'unknown')
 assert.equal(health({...sample,signal:{ready:false}},null,false,false,false).checks.overlay,'attention')
 const probe={ok:true,active:true,at:now,detail:'ok'}
 assert.equal(health(sample,probe,false,false,false,now).checks.obs,'running')
 const expired=health(sample,probe,false,false,false,now+121000)
 assert.equal(expired.checks.obs,'unknown');assert(expired.streaming)
 assert.equal(health({...sample,liveId:'1'},null,false,false,false).live,true)
 assert.equal(health({...sample,liveId:'1',room:'222'},null,false,false,false).live,false)
 assert.equal(health({...sample,goal:{activeSession:{liveId:'1'}}},null,false,false,false).live,true)
 assert.equal(health({...sample,liveId:'1'},null,false,false,false).checks.room,'attention')
})
test('R5.2 renderer traces record reason codes only, cap at 60 and can be reset at sign out',()=>{
 clearActions()
 noteOperation('obs',{cmd:'check',password:marker},{ok:false,detail:'身份认证失败 '+marker})
 noteOperation('obs',{cmd:'check'},{ok:true,active:true})
 noteOperation('config',{description:marker},{})
 noteOperation('recovery',{op:'restore'},{ui:{private:marker}})
 noteOperation('send',{message:marker},undefined)
 noteLiveFailure(Error('开播未确认（平台码 380008） '+marker))
 assert.deepEqual(recentActions().map(x=>x.reason),['auth','obsActive','saved','restore','platform380008'])
 assert(!JSON.stringify(recentActions()).includes(marker))
 for(let i=0;i<100;i++)remember('ui','runtime','error')
 assert.equal(recentActions().length,60)
 clearActions();assert.deepEqual(recentActions(),[])
})

test('R5.2 runtime failures use fixed page identifiers and the local clock without serializing a route or error stack',()=>{
 clearActions()
 updateScreen('/live/manage/'+marker,marker)
 rememberUiFailure(TypeError(marker))
 updateScreen('/plugins/'+marker,marker)
 rememberUiFailure(RangeError(marker))
 updateScreen('/live/danmu','skin')
 rememberUiFailure(SyntaxError(marker))
 const when=new Date()
 const report=makeSupportReport(base,[],{actions:recentActions().concat({time:when.toISOString(),screen:marker,area:'ui',reason:'runtime',level:'error'})},null,when.valueOf())
 assert.deepEqual(report.timeline.map(x=>x.screen),['manage','plugins','skin','unknown'])
 assert(!JSON.stringify(report).includes(marker));assert(!readableLog(report).includes(marker))
 assert.match(readableLog(report),/直播管理.*类型错误/)
 assert.match(readableLog(report),/本机时间/)
 assert.equal(recentActions().length,3)
 clearActions()
})

test('R5.2 Explorer opens automatically only for freshly confirmed idle OBS with no stream or recording',()=>{
 const idle={at:now,ok:true,active:false,recording:false,detail:'已确认'}
 const can=(p,s=sample,t=now,started=false,stale=false)=>mayRevealReport(health(s,p,false,false,stale,t),p,started,t)
 assert(can(idle))
 assert(can({at:now,ok:true,detail:'连接成功，OBS 空闲 · 未录制'}))
 for(const p of [null,{...idle,at:undefined},{...idle,at:now+1},{...idle,active:true},{...idle,ok:false},
  {...idle,recording:true},{...idle,detail:'未推流 · 正在录制'},{ok:true,at:now,detail:'已连接'}])assert.equal(can(p),false)
 assert(!can(idle,{...sample,liveId:'active'}))
 assert(!can(idle,sample,now+15001))
 assert(!can(idle,sample,now,true))
 assert(!can(idle,sample,now,false,true))
})

test('R5.2 renderer file names and benign guest navigation are not reported as faults',()=>{
 const records=[
  row('[file:///OBS/skins.js:12] Menu changed: system-rescue','warn','renderer'),
  row('[file:///OBS/auth.js:6] Startup auth check failed: No token','error','renderer'),
  row('[file:///OBS/debug.js:17] TypeError: '+marker,'error','renderer'),
  row('[file:///OBS/debug.js:18] ENOENT '+marker,'warn','renderer-plugin'),
  row("(electron) 'safeStorage.encryptString' is deprecated and will be removed.")
 ]
 const report=makeSupportReport(base,[],{previous:true},records,now)
 assert.deepEqual(report.timeline.map(x=>[x.area,x.level,x.reason]),[
  ['ui','error','type'],['plugin','warn','missing'],['app','warn','deprecated']
 ])
 assert(!JSON.stringify(report).includes(marker))
})
