'use strict'
// Only local fixtures. No user profile, platform, stream, recorder, or live OBS.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {randomBytes,createHash}=require('node:crypto')
const {WebSocketServer}=require('ws')
const {encode,decode}=require('@msgpack/msgpack')
const OBS=require('obs-websocket-js').default
const {obs}=require('./native/services.cjs')
const {settings}=require('./native/engine.cjs')

const hash=s=>createHash('sha256').update(s).digest('base64')
const random=()=>randomBytes(24).toString('base64')
const success=()=>true
async function fixture(t,options={}){
 const password=random(),calls=[],subscriptions=[]
 const server=new WebSocketServer({host:'127.0.0.1',port:0})
 t.after(async()=>{
  for(const client of server.clients)client.terminate()
  if(server.address())await new Promise(resolve=>server.close(resolve))
 })
 await once(server,'listening')
 const url='ws://127.0.0.1:'+server.address().port
 server.on('connection',socket=>{
   const send=(op,d)=>socket.send(encode({op,d}))
   const salt=random(),challenge=random()
   send(0,{rpcVersion:1,obsWebSocketVersion:'5.4.0',authentication:{salt,challenge}})
   socket.on('message',bytes=>{
    const {op,d}=decode(bytes)
    if(op===1){
     subscriptions.push(d.eventSubscriptions)
     if(d.authentication!==hash(hash(password+salt)+challenge))return socket.close(4005,'fixture-auth')
     send(2,{negotiatedRpcVersion:1})
     return
    }
    assert.equal(op,6)
    const {requestId,requestType}=d
    calls.push(requestType)
    if(options.close===requestType)return socket.terminate()
    if(options.fail===requestType)return send(7,{requestId,requestType,requestStatus:{result:false,code:501,comment:'请回显 '+password}})
    if(requestType==='SetStreamServiceSettings')options.written=d.requestData
    const responseData=requestType==='GetStreamServiceSettings'?((!options.mismatch&&options.written)||options.previous||{}):
     requestType==='GetStreamStatus'?(options.stream??{outputActive:false,outputReconnecting:false}):
     requestType==='GetRecordStatus'?(options.record??{outputActive:false,outputPaused:false}):{}
    send(7,{requestId,requestType,requestStatus:{result:true,code:100},responseData})
   })
 })
 const probe=(pass=password)=>obs(OBS,url,'check',{password:pass,detail:true},success)
 return {probe,password,calls,subscriptions,url,server}
}
for(const [title,stream,record,text] of [
 ['空闲',undefined,undefined,'OBS 空闲 · 未录制'],
 ['录制',{outputActive:false},{outputActive:true},'未推流 · 正在录制'],
 ['暂停',{outputActive:true},{outputActive:true,outputPaused:true},'OBS 正在推流 · 录制已暂停'],
 ['推流重连',{outputActive:false,outputReconnecting:true},undefined,'OBS 正在重新连接推流 · 未录制']
]){
 test('OBS 5 本地协议 · '+title+'，只读取两项状态且不订阅事件',async t=>{
  const f=await fixture(t,{stream,record})
  const result=await f.probe()
  assert(result.ok&&result.detail.includes(text),result.detail)
  assert.deepEqual(f.subscriptions,[0])
  assert.deepEqual(f.calls,['GetStreamStatus','GetRecordStatus'])
 })
}
test('OBS 5 本地协议 · 未填密码、认证失败、重新认证和断开后重试',async t=>{
 const f=await fixture(t)
 for(const [pass,reason] of [['',/需要身份认证/],[random(),/身份认证失败/]]){
  const response=await f.probe(pass)
  assert.equal(response.ok,false)
  assert.match(response.detail,reason)
  assert(!response.detail.includes(f.password))
 }
 assert.deepEqual(f.calls,[])
 assert((await f.probe()).ok)
 assert.deepEqual(f.calls,['GetStreamStatus','GetRecordStatus'])
 await new Promise(resolve=>f.server.close(resolve))
 const stopped=await f.probe()
 assert.equal(stopped.ok,false)
 assert.match(stopped.detail,/服务开关和端口/)
})
for(const [name,options,reason] of [
 ['中途掉线',{close:'GetStreamStatus'},/断开/],
 ['推流状态缺失',{stream:{}},/无法确认 OBS 推流状态/],
 ['推流状态类型不对',{stream:{outputActive:'false'}},/无法确认/],
 ['录制状态缺失',{record:{}},/无法确认录制状态/],
 ['录制状态矛盾',{record:{outputActive:false,outputPaused:true}},/无法确认录制状态/],
 ['拒绝查询，隐藏原始响应',{fail:'GetRecordStatus'},/未能完成操作/]
]){
 test('OBS 5 本地协议 · '+name,async t=>{
  const f=await fixture(t,options)
  const result=await f.probe()
  assert(!result.ok&&!result.detail.includes(f.password))
  assert.match(result.detail,reason)
  assert(f.calls.every(m=>m==='GetStreamStatus'||m==='GetRecordStatus'))
 })
}
test('OBS 地址限定为本机，拒绝非法端口，去掉复制时的空白',()=>{
 for(const port of ['0','000','65536','99999','-1'])assert.throws(()=>settings({obsUrl:'ws://127.0.0.1:'+port}),/OBS/)
 const old=settings({obsUrl:'ws://127.0.0.1:70000',fontSize:63},{fromDisk:true})
 assert.equal(old.fontSize,63)
 assert.equal(old.obsUrl,settings({}).obsUrl)
 for(const address of ['ws://example.invalid:4455','ws://localhost:4455/other','ws://usr@localhost:4455'])assert.throws(()=>settings({obsUrl:address}),/OBS/)
 for(const address of ['ws://127.0.0.1:4455','wss://localhost:65535/','ws://localhost'])assert.equal(settings({obsUrl:' '+address+' '}).obsUrl,address)
})
const data={url:'rtmps://fixture.invalid/live',key:'fixture'}
function client(script){
 const calls=[]
 class Fake{
  async connect(){}
  async call(name){calls.push(name);return script(name,calls.length)}
  async disconnect(){}
 }
 return {calls,run:(cmd,extra={},valid=success)=>obs(Fake,'local-fixture',cmd,{...data,...extra},valid)}
}
test('纯模拟 · 只有明确手动接管时才允许停止旧推流',async()=>{
 for(const [cmd,extra] of [['setup',{takeover:true}],['start',{automatic:true,takeover:true}],['start',{takeover:1}],['setup',{}],['start',{}]]){
  const f=client(()=>({outputActive:false,outputReconnecting:true}))
  await assert.rejects(f.run(cmd,extra))
  assert.deepEqual(f.calls,['GetStreamStatus'])
 }
})
test('纯模拟 · 未知或并发改变的推流状态禁止继续启动',async()=>{
 for(const value of [{outputActive:true},{outputActive:false,outputReconnecting:true},{}]){
  const f=client((name,n)=>n===1?{outputActive:false}:value)
  await assert.rejects(f.run('start'))
  assert.deepEqual(f.calls,['GetStreamStatus','SetStreamServiceSettings','GetStreamStatus'])
 }
 const f=client(()=>({}))
 await assert.rejects(f.run('start'))
 assert.deepEqual(f.calls,['GetStreamStatus'])
})
test('纯模拟 · 避免重复录制或停止不存在的录制，切换账号后阻断动作',async()=>{
 for(const cmd of ['record','stopRecord']){
  const f=client(name=>({outputActive:name==='GetRecordStatus'&&cmd==='record'}))
  await f.run(cmd)
  assert.deepEqual(f.calls,['GetStreamStatus','GetRecordStatus'])
  const changed=client(name=>({outputActive:name==='GetRecordStatus'&&cmd==='stopRecord'}))
  await assert.rejects(changed.run(cmd,{},()=>changed.calls.length<2))
  assert.deepEqual(changed.calls,['GetStreamStatus','GetRecordStatus'])
 }
})

// Exercise real local connections, including refresh after a frontend disconnect.
const {outputs,routes}=require('./native/outputs.cjs')
const {Studio}=require('./native/engine.cjs')
const {WebSocket}=require('ws')
async function widgets(t){
 const net=require('node:net'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'acl-obs-feed-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const setup=net.createServer()
 setup.listen(0,'127.0.0.1')
 await once(setup,'listening')
 const port=setup.address().port
 await new Promise(resolve=>setup.close(resolve))
 const studio=new Studio(root)
 const web=outputs(studio,()=>{},port)
 t.after(()=>web.close())
 assert(await web.ready)
 const base=web.status.base
 const open=(kind,origin=base)=>{
  const peer=new WebSocket(base.replace('http:', 'ws:')+'/obs-feed?source='+kind,{origin})
  t.after(()=>peer.terminate())
  return peer
 }
 return {studio,web,base,open}
}
const firstFrame=async peer=>JSON.parse((await once(peer,'message',{signal:AbortSignal.timeout(4000)}))[0].toString())
test('8 路挂件与旧 SSE 同时工作，定向发送变化帧，断线后重新获取快照',async t=>{
 const {studio,web,base,open}=await widgets(t)
 const peers=routes.map(name=>open(name))
 const frames=await Promise.all(peers.map(firstFrame))
 const byKind=Object.fromEntries(routes.map((name,i)=>[name,frames[i]]))
 assert(!('lines' in byKind.peachGoal))
 assert(!('context' in byKind.danmaku))
 assert(!('goal' in byKind.interaction))
 assert.equal(byKind.tools.tool,null)
 const response=await fetch(base+'/events?source=danmaku',{signal:AbortSignal.timeout(4500)})
 assert.equal(response.status,200)
 const reader=response.body.getReader()
 t.after(()=>reader.cancel().catch(()=>{}))
 assert.match(Buffer.from((await reader.read()).value).toString(),/^data: /)
 const updates=[]
 for(const [i,p] of peers.entries())p.on('message',()=>updates.push(routes[i]))
 const changed=firstFrame(peers[routes.indexOf('tools')])
 studio.game('tool',{label:'新时钟',value:'clock'})
 for(let i=0;i<20;i++)web.emit()
 assert.equal((await changed).tool.label,'新时钟')
 await new Promise(r=>setTimeout(r,130))
 assert.deepEqual(updates,['tools'])
 const ends=peers.map(peer=>once(peer,'close',{signal:AbortSignal.timeout(3500)}))
 web.reconnect()
 await Promise.all(ends)
 assert((await reader.read()).done)
 const next=await Promise.all(routes.map(name=>firstFrame(open(name))))
 assert.equal(next[routes.indexOf('tools')].tool.label,'新时钟')
})
test('本机挂件连接只允许同源、已知来源和只读数据',async t=>{
 const {open,base,studio}=await widgets(t)
 for(const [kind,origin] of [['danmaku','null'],['tools','https://example.invalid'],['unlisted',base]]){
  const peer=open(kind,origin)
  peer.on('error',()=>{})
  const message=[]
  peer.on('message',m=>message.push(m))
  await new Promise(resolve=>peer.once('close',resolve))
  assert.equal(message.length,0)
 }
 const peer=open('tools')
 await firstFrame(peer)
 const closed=once(peer,'close',{signal:AbortSignal.timeout(3000)})
 peer.send('ignored')
 await closed
 assert.equal(studio.games.tool,null)
})

test('OBS 无响应会超时并断开，不能把等待超时误报为成功', {timeout:11000},async()=>{
 let disconnects=0
 class NoReply{
  async connect(){}
  async call(){return new Promise(()=>{})}
  async disconnect(){disconnects++}
 }
 const result=await obs(NoReply,'fixture','check',{detail:true},success)
 assert.equal(result.ok,false)
 assert.match(result.detail,/超时/)
 assert.equal(disconnects,1)
})
test('明确拒绝过期确认，账号切换后不对原服务执行后续动作',async()=>{
 const f=client(()=>({outputActive:true}))
 await assert.rejects(f.run('stop',{},()=>false),/已切换/)
 assert.deepEqual(f.calls,['GetStreamStatus'])
 const g=client((cmd,i)=>({outputActive:false}))
 await assert.rejects(g.run('start',{},()=>g.calls.length<3),/已切换/)
 assert.deepEqual(g.calls,['GetStreamStatus','SetStreamServiceSettings','GetStreamStatus'])
})

test('R2 · OBS 本机连接接受单个端口、无协议的本机地址，拒绝远程地址',()=>{
 for(const v of [' 4455 ','127.0.0.1:4455','04455'])assert.equal(settings({obsUrl:v}).obsUrl,'ws://127.0.0.1:4455')
 assert.equal(settings({obsUrl:'localhost:4449'}).obsUrl,'ws://localhost:4449')
 for(const v of ['0','66666','user@localhost:4455','//host:4455','other:4455','4455/abc','localhost:0'])assert.throws(()=>settings({obsUrl:v}))
})
for(const kind of ['一致','密钥变更','切换服务','取消旧认证','回读不一致','读取失败','写入失败','正在重连','未授权']){
 test('R2 · 本机假 OBS 自动配置 · '+kind,async t=>{
  const key=random(),previous={streamServiceType:'rtmp_custom',streamServiceSettings:{server:data.url,key,use_auth:false}}
  if(kind==='切换服务')previous.streamServiceType='rtmp_common'
  if(kind==='取消旧认证')previous.streamServiceSettings.use_auth=true
  if(['密钥变更','写入失败','回读不一致'].includes(kind))previous.streamServiceSettings.key=random()
  const options={previous,mismatch:kind==='回读不一致'}
  if(kind==='读取失败')options.fail='GetStreamServiceSettings'
  if(kind==='写入失败')options.fail='SetStreamServiceSettings'
  if(kind==='正在重连')options.stream={outputActive:false,outputReconnecting:true}
  const f=await fixture(t,options)
  const result=await obs(OBS,f.url,'setup',{url:data.url,key,password:kind==='未授权'?'':f.password,automatic:true,report:true},success)
  const ok=['一致','密钥变更','切换服务','取消旧认证'].includes(kind)
  assert.equal(result.ok,ok)
  if(ok)assert.equal(result.unchanged,kind==='一致')
  else assert(result.detail)
  assert(!JSON.stringify(result).includes(key)&&!JSON.stringify(result).includes(f.password))
  const changed=['密钥变更','切换服务','取消旧认证','回读不一致','写入失败'].includes(kind)
  assert.equal(f.calls.filter(x=>x==='SetStreamServiceSettings').length,Number(changed))
  if(kind==='写入失败')assert.equal(options.written,undefined)
  if(changed&&kind!=='写入失败'){
   assert.equal(options.written.streamServiceType,'rtmp_custom')
   assert.deepEqual(options.written.streamServiceSettings,{key,server:data.url,use_auth:false})
   assert.equal(f.calls.filter(x=>x==='GetStreamServiceSettings').length,2)
  }
  assert(!f.calls.some(s=>/^(Start|Stop)/.test(s)))
 })
}
test('R2 · OBS 写入前状态改变，或者切换账号，保留原推流',async()=>{
 for(const which of ['active','account']){
  let recheck=0
  const f=client(method=>method==='GetStreamStatus'?{outputActive:++recheck===2&&which==='active'}:{})
  await assert.rejects(f.run('start',{automatic:true},()=>which!=='account'||recheck<2))
  assert.deepEqual(f.calls,['GetStreamStatus','GetStreamServiceSettings','GetStreamStatus'])
 }
})
test('R2 · OBS 配置一致时仍需明确的开始命令，发起推流前再次检查',async()=>{
 const f=client(kind=>kind==='GetStreamServiceSettings'?{streamServiceType:'rtmp_custom',streamServiceSettings:{server:data.url,key:data.key}}:{outputActive:false})
 await f.run('start',{automatic:true})
 assert.deepEqual(f.calls,['GetStreamStatus','GetStreamServiceSettings','GetStreamStatus','GetStreamStatus','StartStream'])
})
