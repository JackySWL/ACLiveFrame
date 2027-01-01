'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),ts=require('typescript'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {Studio,read,save}=require('./native/engine.cjs'),{recovery,modes,rate}=require('./native/recovery.cjs'),{obs}=require('./native/services.cjs')
const Zip=require('adm-zip')
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'ac6-'))
const electron={app:{isPackaged:true,getPath:tmp,getVersion:()=>require('./package.json').version}}
function load(file,extra={}){
 const code=ts.transpileModule(fs.readFileSync('packages/main/src/'+file+'.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
 const exports={}
 new Function('require','exports','__dirname',code)(name=>name==='electron'?electron:extra[name]||require(name),exports,__dirname)
 return exports
}
const p=load('security/policy'),prefs=load('security/preferences'),archive=load('security/archives')
test('F6 外链仅接受无嵌入凭据的网页链接',()=>{
 assert.equal(p.browserURL('https://example.org/').protocol,'https:')
 for(const bad of [null,'file:///a','custom:demo','https://a:b@example.org',' https://example.org','http://a\nb'])assert.throws(()=>p.browserURL(bad))
})
test('F6 本地 API 核对主机、端口、网页来源、匿名来源标志与窗口',()=>{
 const req=(host,origin,mark,site)=>p.localRequest(host,origin,8000,mark,site,'GET')
 assert(req('127.0.0.1:8000','http://127.0.0.1:8000'))
 assert(!req('example.org:8000',undefined))
 for(const url of ['https://example.org','http://localhost:8001','null'])assert(!req('localhost:8000',url,'1'))
 assert(!req('localhost:8000',undefined,undefined,'cross-site'))
 assert(!p.checkSender({sender:{},senderFrame:null}))
 assert(!p.isShell('file:///other-page.html'))
})
test('F6 导出偏好 ZIP 恢复有效字段，旧包额外凭据文件不导入',async()=>{
 const dest=path.join(tmp(),'prefs.zip'),data={auth:{keepLogin:true},server:{port:9357},peachMonitor:{pollIntervalSec:4},custom:{privateValue:'EXCLUDE'},ui:{minimizeToTray:false},'config.dir':'EXCLUDE'}
 await prefs.writePrefs(dest,data)
 const zip=new Zip(dest)
 assert.deepEqual(zip.getEntries().map(x=>x.entryName),['config.json'])
 assert(!zip.readAsText('config.json').includes('EXCLUDE'))
 zip.addFile('secrets.json',Buffer.from('EXCLUDE'));zip.writeZip(dest)
 assert.deepEqual(await prefs.readPrefs(dest),{'ui.minimizeToTray':false,'peachMonitor.pollIntervalSec':4,'server.port':9357})
 assert(!fs.existsSync(path.join(path.dirname(dest),'secrets.json')))
 assert.throws(()=>prefs.portableSettings({server:{port:99999}}))
 await assert.rejects(prefs.writePrefs(dest+'.txt',data))
})
test('F6 插件仅允许本地目录内常规文件，正常 ZIP 解包可用',async()=>{
 const here=tmp(),src=path.join(here,'p.zip'),out=path.join(here,'data'),z=new Zip()
 for(const name of ['','./../a','/file','D:/file','a:b','nul.txt','a.','a/./b'])assert.throws(()=>archive.relativeMember(name))
 z.addFile('lib/module.js',Buffer.from('ok'));z.writeZip(src)
 await archive.extractSafe(src,out)
 assert.equal(fs.readFileSync(path.join(out,'lib/module.js'),'utf8'),'ok')
})
test('F6 诊断摘要白名单、日志脱敏和本机数据目录',()=>{
 const dm=load('logging/DiagnosticsService',{'./LogManager':{}})
 const result=dm.diagnosticSummary([{level:'error',message:'EXCLUDE'},{level:'EXCLUDE'},{level:'info'}])
 assert.deepEqual(result.recentLogCounts,{info:1,warn:0,error:1,debug:0})
 assert(!JSON.stringify(result).includes('EXCLUDE'))
 const lm=load('logging/LogManager',{'../persistence/DataManager':{DataManager:{getInstance:()=>({})}}}).getLogManager()
 for(const v of ['Authorization: Bearer EXCLUDE','streamKey=EXCLUDE','Cookie: c=EXCLUDE; z=q','rtmp://example.org/EXCLUDE','https://example.org/?s=EXCLUDE','{"apiSecret":"EXCLUDE"}'])assert(!lm.sanitizeMessage(v).includes('EXCLUDE'))
})
test('F6 恢复和撤销按账号隔离，保留素材、目标、外部服务和房间',()=>{
 const s=new Studio(tmp());s.switchOwner('123');s.update({room:'20',rows:14,songApi:'https://example.org/a'})
 const stored=recovery(s,'mark',{pace:'eco',simple:true})
 assert(stored.saved);assert(!JSON.stringify(read(s.file('last-good'))).includes('example.org'))
 s.update({rows:27,room:'21',songApi:'https://example.org/b'})
 const a=recovery(s,'restore',{pace:'fast'})
 assert.equal(a.ui.pace,'eco');assert.equal(s.config.rows,14);assert.equal(s.room,'21');assert.equal(s.config.songApi,'https://example.org/b')
 assert.equal(recovery(s,'undo').ui.pace,'fast');assert.equal(s.config.rows,27)
 assert.equal(recovery(s,'list').undo,null)
 s.update({rows:22});assert.throws(()=>recovery(s,'undo'));assert.equal(s.config.rows,22)
 recovery(s,'restore');const original=s.update
 s.update=()=>{throw Error('simulated write error')}
 assert.throws(()=>recovery(s,'undo'),/simulated write error/)
 assert(recovery(s,'list').undo)
 s.update=original;recovery(s,'undo');assert.equal(s.config.rows,22)
 assert(!recovery(s,'list').undo)
 const copy=read(s.file('last-good'));s.switchOwner('456');save(s.file('last-good'),copy)
 assert.throws(()=>recovery(s,'restore'));assert.equal(recovery(s,'list').saved,null)
 assert(modes.eco>modes.balanced&&modes.fast<modes.balanced);assert.equal(rate('other'),'balanced')
})
test('F6 模拟 OBS 自动写入后读回，忙碌、写入不一致和取消时不启动',async()=>{
 for(const kind of ['setup','start','busy','mismatch','cancel']){
  let settings,active=true,calls=[]
  class Fake{
   connect(){} disconnect(){}
   call(name,data){
    calls.push(name)
    if(name==='GetStreamStatus')return {outputActive:kind==='busy'}
    if(name==='SetStreamServiceSettings')settings=data.streamServiceSettings
    if(name==='GetStreamServiceSettings'){if(kind==='cancel')active=false;return {streamServiceType:'rtmp_custom',streamServiceSettings:kind==='mismatch'?{}:settings}}
   }
  }
  const op=obs(Fake,'ws://127.0.0.1:4455',kind==='setup'?'setup':'start',{url:'rtmps://example.invalid/live',key:'dummy',automatic:true},()=>active)
  if(['busy','mismatch','cancel'].includes(kind))await assert.rejects(op);else await op
  assert.equal(calls.includes('StartStream'),kind==='start')
  assert(!calls.includes('StopStream'))
  assert.equal(calls.includes('GetStreamServiceSettings'),kind!=='busy')
 }
})
