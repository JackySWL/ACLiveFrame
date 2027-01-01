'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const ts=require('typescript'),fs=require('fs'),path=require('path'),os=require('os'),vm=require('vm')
const {EventEmitter}=require('events')
const vue=require('module').createRequire(path.resolve('packages/renderer/package.json'))('vue')
const source=file=>fs.readFileSync(path.join(__dirname,'packages',file),'utf8').replace(/\r\n/g,'\n')
function run(file,services={},select=s=>s){
 const src=select(source(file)).replace(/^import .*$/gm,'')
 const js=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}})
 const ctx={exports:{},setTimeout,clearTimeout,setInterval,clearInterval,AbortController,console,EventEmitter,fs,path,URL,require,...services}
 vm.runInNewContext(js.outputText,ctx)
 return ctx.exports
}
const next=()=>new Promise(r=>setImmediate(r))
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function tmp(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aclive-r5-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir
}
function room(id,more={}){return {id:String(id),...more}}
function info(id,data={}){return {success:true,data:{roomId:id,liveId:'session-'+id,title:'标题'+id,isLive:true,status:'open',viewerCount:10,...data}}}
async function rooms(t,initial=[],overrides={}){
 let stored=JSON.stringify(initial),writes=0
 const connects=[],notices=[],handlers={}
 const api={list:async()=>({rooms:[]}),status:async()=>({status:'closed'}),details:async id=>info(id),connect:async id=>{connects.push(id);return {success:true}},disconnect:async()=>({success:true}),...overrides}
 const scope=vue.effectScope()
 const store=scope.run(()=>run('renderer/src/stores/room.ts',{
  ...vue,Date,defineStore:(_,fn)=>fn,reportReadonlyUpdate(){},GlobalPopup:{toast:s=>notices.push(s)},window:{electronApi:{room:api,on:(k,f)=>handlers[k]=f}},
  localStorage:{getItem:k=>k==='monitoredRooms'?stored:'{}',setItem:(_,v)=>{writes++;stored=v}}
 }).useRoomStore())
 t.after(()=>{store.stopAutoRefresh();scope.stop()})
 await store.loadRooms();store.stopAutoRefresh()
 return {store,api,connects,notices,handlers,writes:()=>writes,saved:()=>JSON.parse(stored)}
}
test('B01 房间默认只存不连，明确开启才连接，重复添加保留设置',async t=>{
 const {store,connects,saved}=await rooms(t)
 await store.addRoom('https://live.acfun.cn/live/102/?x=9')
 assert.deepEqual(connects,[])
 assert.equal(store.getRoomById('102').status,'disconnected')
 await store.addRoom('109',true)
 await store.addRoom('109',false)
 assert.deepEqual(connects,['109']);assert.equal(saved()[1].autoConnect,true)
 for(const bad of ['-2','用户12abc','https://example.invalid/123','0','12345/3','999999999999999999999'])assert.equal(await store.addRoom(bad,true),undefined)
 assert.deepEqual(connects,['109'])
})
test('B02 仅有效布尔开关允许启动采集，旧资料去重和优先级零',async t=>{
 const {store,connects,notices}=await rooms(t,[null,room(15,{autoConnect:'false'}),room(16,{autoConnect:true,notifyOnLiveStart:true,priority:0}),room(16),{id:'bad'}])
 assert.deepEqual(connects,['16']);assert.equal(notices.length,1)
 assert.equal(store.getRoomById('16').priority,0);assert.equal(store.rooms.value.length,2)
 await store.loadRooms();assert.equal(notices.length,1);assert.equal(connects.length,1)
})
test('B03 缓存状态、查不到的状态或离线房间不能自动采集或通知',async t=>{
 const {connects,notices}=await rooms(t,[1,2,3].map(i=>room(i,{autoConnect:true,notifyOnLiveStart:true})),{
  details:async id=>id==='1'?info(id,{stale:true}):id==='2'?{success:false}:info(id,{isLive:false})
 })
 assert.equal(connects.length,0);assert.equal(notices.length,0)
})
test('R530 启动时离线、仅有缓存或查询失败，后续确认开播只采集一次，尊重手动断开',async t=>{
 const {store,api,connects}=await rooms(t,[1,2,3,4].map(i=>room(i,{autoConnect:i!==4})),{
  details:async id=>id==='1'?info(id,{stale:true}):id==='2'?{success:false}:info(id,{isLive:false})
 })
 assert.equal(connects.length,0)
 api.details=async id=>info(id)
 await Promise.all([store.refreshRooms(),store.refreshRooms()])
 assert.deepEqual(connects,['1','2','3'])
 store.updateRoomStatus('2','disconnected')
 await store.refreshRooms()
 assert.equal(connects.length,3)
 api.details=async id=>info(id,id==='2'?{liveId:'next-session'}:{})
 await store.refreshRooms()
 assert.deepEqual(connects,['1','2','3','2'])
 store.updateRoomSettings('4',{autoConnect:true})
 await store.refreshRooms()
 assert.deepEqual(connects,['1','2','3','2','4'])
})
test('R530 重复点击刷新不会反复请求，已有房间确认开播后也可采集，不连接关闭自动选项的房间',async t=>{
 const {store,connects}=await rooms(t,[room(10,{autoConnect:true}),room(20)],{details:async()=>({success:false})})
 await store.collectStartedRoom('10','live-a')
 await store.collectStartedRoom('10','live-a')
 await store.collectStartedRoom('20','live-b')
 assert.deepEqual(connects,['10'])
 assert.equal(store.getRoomById('20').liveId,'live-b')
})
test('R530 首次连接失败后按间隔恢复，短时间合并请求，不误报已连接',async t=>{
 let now=1000,hits=0
 const original=Date.now
 Date.now=()=>now
 t.after(()=>{Date.now=original})
 const {store}=await rooms(t,[room(10,{autoConnect:true})],{connect:async()=>({success:++hits>1})})
 assert.equal(store.getRoomById('10').status,'error')
 await store.refreshRooms();assert.equal(hits,1)
 now+=30000
 await store.refreshRooms();assert.equal(hits,2)
 assert.equal(store.getRoomById('10').status,'connected')
})
test('B04 同时刷新合并，远程并发不超过四个，状态未变化不写存储',async t=>{
 let active=0,max=0,calls=0
 const r=await rooms(t,Array.from({length:21},(_,i)=>room(i+1)),{details:async id=>{calls++;active++;max=Math.max(max,active);await next();active--;return info(id)}})
 assert(max<=4);assert.equal(calls,21)
 const writes=r.writes()
 await Promise.all(Array.from({length:15},()=>r.store.refreshRooms()))
 assert.equal(calls,42);assert.equal(r.writes(),writes)
})
test('B05 旧列表查询期间删除房间，结果不会错写下一行',async t=>{
 const {store,api}=await rooms(t,[room(11),room(12)])
 let go;const gate=new Promise(r=>go=r)
 api.details=async id=>{await gate;return info(id,{title:'新标题'+id})}
 const task=store.refreshRooms();await store.removeRoom('11');go();await task
 assert.equal(store.rooms.value.length,1)
 const current=store.getRoomById('12');assert.equal(current.title,'新标题12');assert.equal(current.liveId,'session-12')
})
test('B06 刷新期间真实状态更新优先，停止采集保留主播开播状态',async t=>{
 const {store,handlers,api}=await rooms(t,[room(15)])
 let finish
 api.details=()=>new Promise(r=>finish=r)
 const task=store.refreshRooms()
 await handlers['room.status']({roomId:'15',status:'connected',liveId:'latest'})
 finish(info('15',{liveId:'old'}));await task
 const current=store.getRoomById('15')
 assert.equal(current.liveId,'latest');assert.equal(current.status,'connected')
 await handlers['room.status']({roomId:'15',status:'closed'})
 assert.equal(current.status,'disconnected');assert.equal(current.isLive,true)
})
test('B07 断开失败保留条目，全部清理只移除已成功断开的房间',async t=>{
 const {store}=await rooms(t,[room(19),room(20)],{disconnect:async id=>id==='19'?{success:false,error:'测试失败'}:{success:false,code:'not_found'}})
 await store.clearAllRooms()
 assert.equal(store.rooms.value.length,1);assert(store.getRoomById('19'))
})
test('B08 旧场次清空、人数下限、零观看及缓存开播时间',async t=>{
 const {store,api}=await rooms(t,[room(23)])
 api.details=async id=>info(id,{isLive:false,viewerCount:-5,likeCount:-1})
 await store.refreshRooms()
 const r=store.getRoomById('23')
 assert.equal(r.liveId,'');assert.equal(r.viewerCount,0);assert.equal(r.likeCount,0)
 assert.equal(store.totalViewers.value,0)
})
test('B09 用内存 SQLite 验证离线状态回退和重复 IPC 请求合并',async t=>{
 const sqlite=require(path.join(process.env.PHASE4_APP||__dirname,'node_modules/sqlite3'))
 const db=new sqlite.Database(':memory:')
 t.after(()=>new Promise(resolve=>db.close(resolve)))
 await new Promise((resolve,reject)=>db.exec("CREATE TABLE rooms_meta(room_id TEXT,live_id TEXT,title TEXT,cover_url TEXT,status TEXT,is_live INTEGER,viewer_count INTEGER,like_count INTEGER,streamer_name TEXT,streamer_user_id TEXT,created_at INTEGER); INSERT INTO rooms_meta VALUES('99','last','旧标题','','open',1,42,15,'主播','99',1);",e=>e?reject(e):resolve()))
 const handlers={};let hits=0
 run('main/src/ipc/ipcHandlers.ts',{ipcMain:{handle:(k,v)=>handlers[k]=v},roomManager:{getRoomInfo:()=>undefined},databaseManager:{getDb:()=>db},acfunDanmuModule:{getUserLiveInfo:async()=>{hits++;await next();throw Error('离线')},getApiInstance:async()=>({})}},s=>s.slice(s.indexOf('  function cachedRoom('),s.indexOf('  // 设置房间优先级')))
 const res=await Promise.all(Array.from({length:8},()=>handlers['room.details']({},'99')))
 assert.equal(hits,1);assert.equal(res[0].data.stale,true);assert.equal(res[0].data.title,'旧标题')
 assert.equal((await handlers['room.status']({},'99')).status,'closed')
 assert.equal((await handlers['room.details']({},'invalid')).success,false);assert.equal(hits,1)
})
function connectionLab(t){
 const calls=[],stops=[],timeouts=new Set(),intervals=new Set(),pools=[]
 const service={
  async startDanmu(room,callback){
   calls.push({room,callback})
   return {success:true,data:{sessionId:'sdk-'+calls.length,streamInfo:{liveId:'live-'+room}}}
  },
  async stopDanmu(sid){stops.push(sid);return {success:true}},
  getSessionHealth:()=>({success:true,data:{healthData:{wsState:1}}})
 }
 const auth=Object.assign(new EventEmitter(),{getTokenInfo:async()=>({}),isAuthenticated:()=>true,isTokenExpiringSoon:async()=>false,getApiInstance:()=>({danmu:service})})
 const services={
  TokenManager:{getInstance:()=>auth},
  process:{env:{}},console:{log(){},warn(){},error(...a){if(process.env.ACL_TRACE_TEST)console.error(...a)}},
  setTimeout(fn,delay){const h={fn,delay};timeouts.add(h);return h},clearTimeout(h){timeouts.delete(h)},
  setInterval(fn){const h={fn};intervals.add(h);return h},clearInterval(h){intervals.delete(h)},
  ConnectionErrorHandler:class extends EventEmitter{destroy(){this.removeAllListeners()}},
  DanmuSQLiteWriter:class{},ManagerType:{NotManager:0}
 }
 const {AcfunApiConnectionPool:Pool,acfunApiConnectionPool}=run('main/src/adapter/ConnectionPoolManager.ts',services)
 // The app-wide API pool has its own lifetime. Count only this room's timers.
 acfunApiConnectionPool.cleanup()
 services.AcfunApiConnectionPool=class extends Pool{constructor(){super();pools.push(this)}}
 services.AcfunAdapter=run('main/src/adapter/AcfunAdapter.ts',services).AcfunAdapter
 const {RoomManager}=run('main/src/rooms/RoomManager.ts',services)
 const manager=new RoomManager(null,{getDb:()=>({})})
 t.after(()=>manager.shutdown())
 return {manager,service,calls,stops,auth,timeouts,intervals,pools}
}
test('R530 连续重连 30 次和并发重连只保留一个有效采集，不触发下一轮断开或耗尽连接池',async t=>{
 const {manager,calls,stops,auth,timeouts,intervals,pools}=connectionLab(t)
 assert.equal(await manager.addRoom('41'),true)
 const adapter=manager.getRoomInfo('41').adapter
 for(let i=0;i<30;i++){
  assert.deepEqual(await Promise.all([manager.reconnectRoom('41'),manager.reconnectRoom('41')]),[true,true])
  assert.equal(timeouts.size,0)
  assert.equal(pools[0].connections.size,1)
 }
 assert.equal(calls.length,31)
 let incoming=0
 adapter.handleDanmuEvent=()=>incoming++
 calls[0].callback({});calls[30].callback({});assert.equal(incoming,1)
 assert.equal(await manager.removeRoom('41'),true)
 calls[30].callback({});assert.equal(incoming,1)
 assert.equal(stops.length,31)
 assert.equal(auth.eventNames().length,0)
 assert.equal(intervals.size,0)
 assert.equal(pools[0].connections.size,0)
})
test('R530 失败的首次连接不会留下房间、计时器、令牌监听或幽灵重连',async t=>{
 const {manager,auth,timeouts,intervals,service,pools}=connectionLab(t)
 service.startDanmu=async()=>({success:false,error:'离线'})
 assert.equal(await manager.addRoom('41'),false)
 assert.equal(manager.getRoomCount(),0)
 assert.equal(auth.eventNames().length+timeouts.size+intervals.size+pools[0].connections.size,0)
})
test('R530 弹幕会话失效才重连，成功自动恢复后不再重复，失败时退避且手动移除后不可复活',async t=>{
 const {manager,service,calls,timeouts}=connectionLab(t)
 await manager.addRoom('41')
 const room=manager.getRoomInfo('41')
 room.adapter.sendHeartbeat();room.adapter.sendHeartbeat()
 assert.equal(timeouts.size,0)
 service.getSessionHealth=()=>({success:false})
 room.adapter.sendHeartbeat();assert.equal(timeouts.size,0)
 room.adapter.sendHeartbeat();assert.equal(timeouts.size,1)
 const fire=async()=>{const h=[...timeouts][0];timeouts.delete(h);h.fn();await next()}
 await fire();assert.equal(room.status,'open');assert.equal(timeouts.size,0)
 service.startDanmu=async()=>({success:false,error:'离线'})
 assert.equal(await manager.reconnectRoom('41'),false)
 assert.equal(timeouts.size,1)
 await fire()
 assert.equal(timeouts.size,1);assert.equal([...timeouts][0].delay,2000)
 const saved=[...timeouts][0]
 await manager.removeRoom('41')
 assert.equal(timeouts.size,0)
 saved.fn();await next();assert.equal(calls.length,2)
})
test('R530 连接尚未返回即删除，晚到的旧会话不会覆盖再次添加的房间',async t=>{
 const {manager,service,stops,auth}=connectionLab(t)
 const start=service.startDanmu
 let finish
 service.startDanmu=()=>new Promise(resolve=>finish=resolve)
 const pending=manager.addRoom('51');await next()
 await manager.removeRoom('51')
 service.startDanmu=start
 assert.equal(await manager.addRoom('51'),true)
 finish({success:true,data:{sessionId:'late'}})
 assert.equal(await pending,false)
 assert.deepEqual(stops,['late'])
 assert.equal(manager.getRoomInfo('51').status,'open')
 assert.equal(auth.listenerCount('loginSuccess'),1)
})
function center(t){
 const dir=tmp(t),app=Object.assign(new EventEmitter(),{getPath:()=>dir})
 const d=run('main/src/persistence/DataManager.ts',{app}).DataManager.getInstance()
 t.after(()=>{clearInterval(d.cleanupTimer);clearTimeout(d.flushTimer)})
 return {dir:path.join(dir,'message-center'),app,d}
}
test('B10 顺序写入、退出刷盘、队列上限与重放断点',t=>{
 const {d,dir,app}=center(t)
 for(let i=0;i<1301;i++)d.publish('abc',{i},{persist:true,meta:{kind:'danmaku'}})
 assert.equal(d.getRecent('abc').length,60);assert.equal(d.getRecent('abc','1300').length,1)
 app.emit('will-quit')
 const saved=fs.readFileSync(path.join(dir,'abc.jsonl'),'utf8').trim().split('\n').map(x=>JSON.parse(x).payload.i)
 assert.deepEqual(saved,Array.from({length:1301},(_,i)=>i))
})
test('B11 消息过期立即停止重放，空队列回收',t=>{
 const {d}=center(t)
 d.publish('old',1,{ttlMs:0});d.publish('old',2,{ttlMs:-10})
 assert.equal(d.getRecent('old').length,0)
 let delivered=0
 const off=d.subscribe('old',()=>delivered++,'0');off()
 assert.equal(delivered,0);d.cleanupExpired();assert.equal(d.queues.size,0)
})
test('B12 订阅回调内新注册不会重收当前帧，大小写规范化后限制缓存',t=>{
 const {d}=center(t)
 const got=[]
 const off=d.subscribe('ui',()=>{d.subscribe('ui',v=>got.push(v.id))})
 d.publish('ui',{});off();assert.equal(got.length,0)
 for(let i=0;i<620;i++)d.publish('ui',i,{meta:{kind:'uiMessage'}})
 assert.equal(got.length,620);assert.equal(d.getRecent('ui').length,500)
})
test('B13 持久化轮转只保留受限历史且不会交叠写入',t=>{
 const {d,dir}=center(t)
 d.maxFileSizeBytes=10;d.maxRotatedFilesPerChannel=3
 fs.writeFileSync(path.join(dir,'plugin_test.other.jsonl'),'neighbor')
 for(let i=0;i<12;i++){d.publish('plugin:test',i,{persist:true});d.flush()}
 assert.equal(fs.readFileSync(path.join(dir,'plugin_test.other.jsonl'),'utf8'),'neighbor')
 assert.equal(fs.readdirSync(dir).length,5)
 assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'plugin_test.jsonl'),'utf8')).payload,11)
})
function makePool(t,config={}){
 const api={destroyed:0,destroy(){this.destroyed++},user:{getUserInfo:()=>{throw Error('不应联网')}}}
 const m=run('main/src/adapter/ConnectionPoolManager.ts',{TokenManager:{getInstance:()=>({getApiInstance:()=>api})}})
 m.acfunApiConnectionPool.cleanup()
 const pool=new m.AcfunApiConnectionPool({maxConnections:2,maxConnectionsPerType:2,...config})
 t.after(()=>pool.cleanup());return {pool,api}
}
test('B14 连接池满载可借回空闲连接，不重复释放',async t=>{
 const {pool}=makePool(t)
 const a=await pool.acquire('auth'),b=await pool.acquire('auth')
 assert(pool.release(a.id));assert.equal(pool.release(a.id),false)
 assert.equal((await pool.acquire('auth')).id,a.id);assert.notEqual(a.id,b.id)
})
test('B15 满载拒绝不触发网络熔断，失败率不超过一',async t=>{
 const {pool}=makePool(t,{maxConnections:1,circuitBreakerThreshold:2})
 const a=await pool.acquire('auth')
 for(let i=0;i<5;i++)await assert.rejects(pool.acquire('live'),/full/)
 assert.equal(pool.getStats().totalRequests,6);assert.equal(pool.getStats().failedRequests,5)
 pool.release(a.id);assert(await pool.acquire('live'))
})
test('B16 不回收正在使用的连接，替换不同房间的闲置连接不销毁共享 API',async t=>{
 const {pool,api}=makePool(t)
 const a=await pool.acquire('danmu',{roomId:'9'}),b=await pool.acquire('auth')
 pool.release(a.id)
 const c=await pool.acquire('danmu',{roomId:'8'})
 assert(c.id!==a.id);assert(pool.connections.has(b.id))
 pool.cleanup();assert.equal(api.destroyed,0)
})
test('B17 重配连接池保留活跃借用和事件监听，监视计时器可回收',async t=>{
 const {pool}=makePool(t)
 const a=await pool.acquire('live');let seen=0
 pool.on('connection-released',()=>seen++)
 pool.startPerformanceMonitoring(()=>{});const old=pool.metricsTimer
 pool.startPerformanceMonitoring(()=>{});assert.notEqual(pool.metricsTimer,old)
 pool.updateConfig({idleTimeout:90000});assert(pool.release(a.id));assert.equal(seen,1)
 await pool.performHealthCheck();assert.equal(pool.getStats().healthCheckFailures,0)
 pool.cleanup();assert(!pool.metricsTimer&&!pool.cleanupTimer&&!pool.healthCheckTimer)
})
function manager(){
 const logger={info(){},warn(){},error(){}}
 return run('main/src/server/services/PluginSseConnectionManager.ts',{SseErrorReporter:{getInstance:()=>logger}}).PluginSseConnectionManager.getInstance()
}
class Response extends EventEmitter{
 writes=[];writableNeedDrain=false;writableEnded=false
 end(){this.writableEnded=true}
 write(data){this.writes.push(data);return true}
}
test('B18 同名重连后旧连接关闭不会误删新连接，空闲清理定时器按需释放',()=>{
 const m=manager(),a=new Response(),b=new Response()
 m.ensureSweeper(10000);assert(!m.sweeper)
 m.register('p','ui','id',a);m.register('p','ui','id',b);assert(m.sweeper)
 assert(a.writableEnded);a.emit('close')
 assert.equal(m.getConnection('p','ui','id').response,b)
 b.emit('close');assert(!m.sweeper);assert(!m.hasConnections('p','ui'))
})
test('B19 慢订阅者不会阻塞其他订阅者，超限清理',()=>{
 const m=manager(),a=new Response(),b=new Response()
 a.writableNeedDrain=true
 m.register('one','overlay','a',a);m.register('one','overlay','b',b)
 for(let i=0;i<101;i++)assert.equal(m.sendMessage('one','overlay',{kind:'danmaku',n:i}),1)
 assert(a.writableEnded);assert.equal(a.writes.length,0);assert.equal(b.writes.length,101)
 assert.equal(m.getConnections('one','overlay').length,1)
})
test('B20 同帧只序列化一次，订阅类型互斥和发送者排除',()=>{
 const m=manager(),responses=[new Response(),new Response(),new Response()]
 responses.forEach((r,i)=>m.register('p','ui',''+i,r))
 assert.equal(m.register('p','window','conflict',new Response()),false)
 let count=0
 assert.equal(m.sendMessage('p','ui',{kind:'test',toJSON(){count++;return {n:1}}},'0'),2)
 assert.equal(count,1);assert.equal(responses[0].writes.length,0)
 assert.equal(responses[1].writes[0],'event: test\ndata: {"n":1}\n\n')
})

function pending(){
 let resolve,reject
 const promise=new Promise((ok,fail)=>{resolve=ok;reject=fail})
 return {promise,resolve,reject}
}
function qrManager(t,factory,overrides={}){
 const {TokenManager}=run('main/src/server/TokenManager.ts',{
  Buffer,createApi:()=>({auth:factory(),clearAuthToken(){},setAuthToken(){}}),
  ConfigManager:class {get(){return false}},getLogManager:()=>({addLog(){}}),...overrides
 },s=>s.slice(s.indexOf('export class TokenManager')))
 const m=new TokenManager(path.join(tmp(t),'ephemeral.json'))
 t.after(()=>m.destroy())
 return m
}
const qrImage=(id='qr',duration=120)=>({success:true,data:{qrCode:'image',expiresIn:duration,sessionId:id}})
const token=uid=>({success:true,data:{tokenInfo:{userID:uid,serviceToken:'test'}}})
test('B21 先请求的二维码晚到时不会取代新会话，SDK 状态互相隔离',async t=>{
 const a=pending()
 let i=0
 const m=qrManager(t,()=>{
  const id=++i
  return {qrLogin:()=>id===2?a.promise:qrImage('b',120000),checkQrLoginStatus:()=>token(id)}
 })
 const first=m.loginWithQRCode()
 const second=await m.loginWithQRCode()
 assert.equal(second.qrCode.expiresIn,120)
 a.resolve(qrImage('a'))
 assert.equal((await first).error,'cancelled')
 assert.equal((await m.checkQRLoginStatus()).tokenInfo.userID,3)
})
test('B22 检查请求合并，取消后不写入晚到的登录结果',async t=>{
 const a=pending()
 let calls=0
 const m=qrManager(t,()=>({qrLogin:()=>qrImage(),checkQrLoginStatus:()=>{calls++;return a.promise}}))
 await m.loginWithQRCode()
 const first=m.checkQRLoginStatus(),second=m.checkQRLoginStatus()
 assert.equal(calls,1)
 m.cancelQrLogin()
 a.resolve(token('123'))
 for(const x of [first,second])assert.equal((await x).error,'cancelled')
 assert(!m.isAuthenticated())
})
test('B23 服务端二维码绝对时间和轮询途中失效，拒收无效账号或空凭证',async t=>{
 const a=pending()
 let status=token(0)
 const m=qrManager(t,()=>({qrLogin:()=>qrImage('1',String(Date.now()+90000)),checkQrLoginStatus:()=>status}))
 const res=await m.loginWithQRCode()
 assert(res.qrCode.expiresIn>=88&&res.qrCode.expiresIn<=90)
 assert(!(await m.checkQRLoginStatus()).success)
 status={success:true,data:{tokenInfo:{userID:'123'}}}
 assert(!(await m.checkQRLoginStatus()).success)
 status=a.promise
 const wait=m.checkQRLoginStatus()
 m.qrSession.expireAt=Date.now()-1;a.resolve(token('123'))
 assert.equal((await wait).error,'expired')
 assert(!m.isAuthenticated())
})
test('B24 退出清除提醒与刷新计时，后台刷新迟到不会恢复账号',async t=>{
 const a=pending()
 const m=qrManager(t,()=>({refreshToken:()=>a.promise}))
 await m.updateTokenInfo({userID:'100',serviceToken:'demo'})
 assert(m.tokenRefreshTimer&&m.tokenWarningTimer&&m.expiryTimer)
 const wait=m.refreshToken()
 await m.logout()
 a.resolve({success:true,data:{serviceToken:'other'}})
 assert(!(await wait).success)
 assert(!m.tokenRefreshTimer&&!m.tokenWarningTimer&&!m.expiryTimer&&!m.isAuthenticated())
})
test('B25 超长有效期分段等待，后台不支持续期时不自动索取新二维码',async t=>{
 let created=0
 const m=qrManager(t,()=>({qrLogin:()=>{created++;return qrImage()}}))
 await m.updateTokenInfo({userID:'100',expiresAt:Date.now()+40*86400000})
 assert.equal(m.tokenRefreshTimer._idleTimeout,2147483647)
 assert(!m.tokenWarningTimer)
 let expired=0;m.on('tokenExpired',()=>expired++)
 await m.updateTokenInfo({userID:'100',expiresAt:Date.now()-10})
 assert.equal(expired,1)
 assert(!m.tokenRefreshTimer&&!m.tokenWarningTimer)
 assert.equal(created,0)
})
function card(login,query={},verified=true){
 let i=0,unmount
 const timers=new Map()
 const add=(fn,ms)=>{timers.set(++i,{fn,ms});return i}
 const remove=id=>timers.delete(id)
 const c=run('renderer/src/components/home/HomeCardAccount.vue',{
  ...vue,useRoute:()=>({query,fullPath:''}),onMounted:fn=>fn(),onUnmounted:fn=>{unmount=fn},
  setTimeout:add,clearTimeout:remove,setInterval:add,clearInterval:remove,
  window:{electronApi:{login:{qrCancel:async()=>{},...login},popup:{toast(){}}}},
  accountStore:{isLoggedIn:verified,handleLoginSuccess:async()=>{}}
 },s=>s.slice(s.indexOf('const qrDialogVisible'),s.indexOf('const logout = async'))+'\nexport {qrSession,showQrLogin,cancelQrLogin,refreshQrCode}')
 return {...c,timers,unmount}
}
test('B26 通过首页路由打开登录，慢检查不会重叠，卸载后旧成功回调不复活',async()=>{
 let starts=0,calls=0
 const a=pending()
 const c=card({qrStart:async()=>{starts++;return {qrCodeDataUrl:'test'}},qrCheck:()=>{calls++;return a.promise}},{qrLogin:'1'})
 await next()
 assert.equal(starts,1);assert.equal(c.qrSession.value.status,'waiting')
 const poll=Array.from(c.timers.values()).find(x=>x.ms===2000).fn
 const first=poll();await poll()
 assert.equal(calls,1);c.unmount()
 a.resolve(token('123'));await first
 assert.equal(c.qrSession.value.status,'idle');assert.equal(c.timers.size,0)
})
test('B27 关掉扫码窗口能取消获取失败后的自动重试',async()=>{
 let starts=0
 const c=card({qrStart:async()=>{starts++;throw Error('offline')}})
 await c.showQrLogin()
 const timer=Array.from(c.timers.values())[0]
 assert(timer)
 c.cancelQrLogin();assert.equal(c.timers.size,0)
 timer.fn();await next();assert.equal(starts,1)
})

async function memoryWriter(t){
 const sqlite=require(path.join(process.env.PHASE4_APP||__dirname,'node_modules/sqlite3'))
 const db=new sqlite.Database(':memory:')
 t.after(()=>new Promise((resolve,reject)=>db.close(err=>err?reject(err):resolve())))
 const {DanmuSQLiteWriter,createDanmuSchema}=run('main/src/persistence/DanmuSQLiteWriter.ts')
 await createDanmuSchema(db)
 return {db,w:new DanmuSQLiteWriter(db),get:sql=>new Promise((resolve,reject)=>db.get(sql,(e,r)=>e?reject(e):resolve(r))),exec:sql=>new Promise((resolve,reject)=>db.exec(sql,e=>e?reject(e):resolve()))}
}
test('B28 相同观众并发写入只更新资料一次，昵称变化、缓存过期立即刷新',async t=>{
 const {w,get}=await memoryWriter(t)
 const profile={userID:100,nickname:'A'}
 await Promise.all(Array.from({length:12},()=>w.upsertUser(profile)))
 const current=()=>get('SELECT total_changes() n,nickname FROM users')
 assert.deepEqual(await current(),{n:1,nickname:'A'})
 profile.nickname='B'
 await w.upsertUser(profile)
 assert.deepEqual(await current(),{n:2,nickname:'B'})
 w.profiles.get(100).at-=15001
 await w.upsertUser(profile)
 assert.deepEqual(await current(),{n:3,nickname:'B'})
})
test('B29 资料写入失败后弹幕仍能入库，后续同资料重试成功',async t=>{
 const {w,get,exec}=await memoryWriter(t)
 const message={user_id:'123',event_type:'danmaku',ts:1000,content:'A',raw:{userInfo:{userID:123,nickname:'观众'}}}
 await exec("CREATE TRIGGER missing BEFORE INSERT ON users BEGIN SELECT RAISE(ABORT,'simulated'); END;")
 await w.handleNormalized('r',message,'1')
 assert.equal(w.profiles.size,0)
 await exec('DROP TRIGGER missing')
 await w.handleNormalized('r',{...message,ts:2000},'1')
 assert.equal((await get('SELECT COUNT(*) n FROM live_actions')).n,2)
 assert.equal((await get('SELECT nickname FROM users')).nickname,'观众')
})
test('B30 观众资料缓存最多 2048 人且不保留超大对象',async t=>{
 const {w}=await memoryWriter(t)
 await w.upsertUser({userID:9999,nickname:'A',other:'x'.repeat(5000)})
 assert(!w.profiles.has(9999))
 for(let i=1;i<2051;i++)await w.upsertUser({userID:i,nickname:'name'+i})
 assert.equal(w.profiles.size,2048)
 assert(!w.profiles.has(1)&&w.profiles.has(2050))
})
test('B31 礼物首写复用插入行号，重放补齐明细且不重复记账',async t=>{
 const {db,w,get,exec}=await memoryWriter(t)
 const gift={user_id:'123',event_type:'gift',ts:1000,raw:{count:2,giftDetail:{giftName:'礼物',giftID:19,price:100}}}
 let lookups=0
 const original=db.get
 db.get=function(sql,...rest){if(sql.includes('SELECT id FROM live_actions'))lookups++;return original.call(this,sql,...rest)}
 const send=()=>w.handleNormalized('r',gift,'1')
 await send();assert.equal(lookups,0)
 await exec('DELETE FROM live_gifts')
 await send();assert.equal(lookups,1)
 await send()
 assert.equal((await get('SELECT COUNT(*) n FROM live_actions')).n,1)
 assert.deepEqual(await get('SELECT COUNT(*) n, SUM(count) s FROM live_gifts'),{n:1,s:2})
})
const {Studio}=require('./native/engine.cjs')
test('B32 安静时清除过期醒目留言与弹幕，不误删桌面内容，延长保留期不会复活',t=>{
 const e=new Studio(tmp(t))
 e.switchOwner('1')
 e.config.keepSeconds=1;e.config.local={...e.config.local,keepSeconds:0}
 const old={at:Date.now()-5000,uid:'3',content:'过期'}
 e.lines=[old];e.localLines=[old];e.cards=[{end:Date.now()-1}]
 let signals=0;e.signal=type=>{if(type==='live')signals++}
 e.tick();e.tick()
 assert.equal(signals,1);assert.equal(e.lines.length,0)
 assert.equal(e.cards.length,0);assert.equal(e.localLines.length,1)
 e.config.keepSeconds=60;assert.equal(e.displayLines().length,0)
})
test('B33 本机挂件接收首帧后闲置不重算，通知合并后仍能接收变化', {timeout:6500},async t=>{
 const {outputs}=require('./native/outputs.cjs')
 const probe=require('node:net').createServer()
 await new Promise((resolve,reject)=>probe.once('error',reject).listen(0,'127.0.0.1',resolve))
 const port=probe.address().port
 await new Promise(resolve=>probe.close(resolve))
 const e=new Studio(tmp(t))
 e.switchOwner('123')
 let frames=0
 const data=e.publicData.bind(e)
 e.publicData=(...args)=>{frames++;return data(...args)}
 const web=outputs(e,()=>{},port)
 t.after(()=>web.close())
 assert(await web.ready)
 const response=await fetch(web.status.base+'/events?source=danmaku',{signal:AbortSignal.timeout(5000)})
 assert.equal(response.status,200)
 const reader=response.body.getReader()
 t.after(()=>reader.cancel().catch(()=>{}))
 assert.match(Buffer.from((await reader.read()).value).toString(),/data: /)
 await sleep(1160);assert.equal(frames,1)
 e.lines=[{at:Date.now(),uid:'3',content:'本机测试'}]
 for(let i=0;i<20;i++)web.emit()
 assert.match(Buffer.from((await reader.read()).value).toString(),/本机测试/)
 assert.equal(frames,2)
})

function moduleFixture(t,acquire){
 const events=Object.assign(new EventEmitter(),{start(){},stop(){},incrementRequestCount(){},incrementErrorCount(){}})
 const released=[],dead=[]
 const pool={acquire,release:id=>released.push(id),destroy:id=>dead.push(id)}
 const {AcfunDanmuModule}=run('main/src/adapter/AcfunDanmuModule.ts',{
  TokenManager:{getInstance:()=>({isAuthenticated:()=>true,isTokenExpiringSoon:async()=>false})},
  getLogManager:()=>({}),performanceMonitor:events,acfunApiConnectionPool:pool,console:{log(){}}
 })
 const m=new AcfunDanmuModule()
 t.after(()=>m.destroy())
 return {m,dead,released,events,AcfunDanmuModule}
}
test('B34 弹幕模块 30 个并发首次调用只借用一条连接，初始化和销毁不累加监听',async t=>{
 let n=0
 const {m,dead,events}=moduleFixture(t,async()=>({id:++n,api:{}}))
 for(let i=0;i<10;i++){
  await m.initialize();await m.initialize()
  assert.equal(events.listenerCount('alert'),1)
  assert.equal(events.listenerCount('error'),1)
  await Promise.all(Array.from({length:30},()=>m.getApiInstance()))
  await m.destroy()
  assert.equal(events.listenerCount('alert')+events.listenerCount('error'),0)
 }
 assert.equal(n,10);assert.equal(dead.length,10)
})
test('B35 销毁或重配期间借用返回，归还失效连接；申请失败后可重试',async t=>{
 const a=pending();let n=0
 const {m,released}=moduleFixture(t,async()=>{
  if(++n===1)return a.promise
  if(n===2)throw Error('unavailable')
  return {id:'two',api:{ok:true}}
 })
 const first=m.getApiInstance()
 m.updateConfig({debug:true})
 a.resolve({id:'one',api:{}})
 await assert.rejects(first,/superseded/)
 assert.deepEqual(released,['one'])
 await assert.rejects(m.getApiInstance(),/unavailable/)
 assert((await m.getApiInstance()).ok)
})
test('B36 无效重试、超时和局部配置不会污染默认值，读取配置不泄漏可变引用',t=>{
 const {AcfunDanmuModule}=moduleFixture(t)
 const cfg={apiConfig:{timeout:-1,retryCount:0.2,headers:{Test:'yes'}}}
 const m=new AcfunDanmuModule(cfg)
 assert.equal(cfg.apiConfig.timeout,-1)
 assert.equal(m.getConfig().apiConfig.timeout,30000)
 assert.equal(m.getConfig().apiConfig.retryCount,3)
 m.getConfig().apiConfig.headers.Test='changed'
 m.updateConfig({apiConfig:{retryCount:0}})
 assert.equal(m.getConfig().apiConfig.headers.Test,'yes')
 assert.equal(m.getConfig().apiConfig.retryCount,0)
})
test('B37 性能监控用单个计时器，按采样差值统计，重置和停止释放引用',()=>{
 let sample=0,id=0;const timers=new Map()
 const {PerformanceMonitor}=run('main/src/adapter/PerformanceMonitor.ts',{
  console:{log(){},error(){}},process:{cpuUsage:()=>({user:++sample*15,system:100}),memoryUsage:()=>({heapUsed:500})},
  setInterval:(f,ms)=>{timers.set(++id,{f,ms});return id},clearInterval:n=>timers.delete(n),
  acfunApiConnectionPool:{getPerformanceMetrics:()=>({connectionPool:{averageResponseTime:1},performance:{errorRate:0,circuitBreakerStatus:{isOpen:false}}})}
 })
 const m=new PerformanceMonitor({interval:-2,maxHistorySize:3})
 let calls=0;m.on('connectionPoolMetrics',()=>calls++)
 m.start();m.start()
 assert.equal(timers.size,1);assert.equal(timers.get(1).ms,1000)
 for(let i=0;i<20;i++)timers.get(1).f()
 assert.equal(m.getMetricsHistory().length,3);assert.equal(calls,20)
 assert.equal(m.getMetricsHistory(0).length,0)
 assert.equal(m.getLatestMetrics().system.cpuUsage.user,15)
 m.reset();timers.get(1).f()
 assert.equal(m.getLatestMetrics().system.cpuUsage.user,15)
 m.stop();assert.equal(timers.size,0)
})
test('B38 清空 30 个房间并发不超过四个，列表只落盘一次',async t=>{
 let n=0,peak=0
 const x=await rooms(t,Array.from({length:30},(_,i)=>room(i+1)),{
  disconnect:async()=>{peak=Math.max(peak,++n);await next();n--;return {success:true}}
 })
 const before=x.writes()
 await x.store.clearAllRooms()
 assert.equal(peak,4);assert.equal(x.writes()-before,1);assert.equal(x.saved().length,0)
})
test('B39 离线启动不沿用缓存中的场次与房管身份，不显示负数与无效计数',async t=>{
 const x=await rooms(t,[room(4,{isLive:'false',myManagerState:3,liveId:'past',viewerCount:-5,likeCount:'bad',streamInfo:{streams:['old']}})],{details:async()=>({success:false})})
 const r=x.store.getRoomById('4')
 assert(!r.isLive&&!r.liveId&&!r.myManagerState&&!r.streamInfo)
 assert.equal(r.viewerCount,0);assert.equal(r.likeCount,0)
})
function manage(t,overrides={}){
 const scope=vue.effectScope(),posts=[],alerts=[]
 const route=vue.reactive({params:{roomId:'200'}})
 const account=vue.reactive({userInfo:{userID:100}})
 const local=vue.reactive({id:'100',streamer:{userId:'100'},liveId:'ours',isLive:true})
 const other=vue.reactive({id:'200',streamer:{userId:'200'},liveId:'theirs',isLive:true})
 const roomStore={rooms:[local,other],getRoomById:id=>roomStore.rooms.find(r=>r.id===id)}
 const list=vue.reactive([])
 const live=vue.reactive({liveId:'ours',isLive:true,liveInfo:{},loadRoomMessageHistory(){},startGlobalWatchingListPolling(){},stopGlobalWatchingListPolling(){},
  fetchWatchingListForRoom:async()=>{},getRoomMessages:()=>list,getRoomAudience:()=>[{userID:55,isManager:true}]})
 const ui=scope.run(()=>run('renderer/src/pages/LiveManagePage.vue',{
  ...vue,AbortSignal,window:{electronApi:{popup:{confirm:async()=>true}}},onMounted(){},onUnmounted(){},
  useLiveStore:()=>live,useRoute:()=>route,useRouter:()=>({}),useRoomStore:()=>roomStore,usePluginStore:()=>({}),useAccountStore:()=>account,
  MessagePlugin:{error:x=>alerts.push(x),success:x=>alerts.push(x)},getApiBase:()=> 'http://127.0.0.1:1',
  fetch:async(url,opt)=>{posts.push([new URL(url).pathname,JSON.parse(opt.body)]);return {json:async()=>({success:true})}},...overrides
 },s=>s.slice(s.indexOf('// Store'),s.indexOf('</script>'))+
 '\nexport {isMyRoom,currentRoomId,messages,sendMessage,inputMessage,selectedUserId,showKickUser,confirmKick,promptKick,showSetManager,isAtBottom,newMsgCount,toggleLive,editFormRef,confirmEditInfo}'))
 t.after(()=>scope.stop())
 return {ui,route,account,posts,list,other,local,live,alerts}
}
test('B40 管理页按房间或场次定位，跨房间发言缺失目标时禁止回退到本人的直播',async t=>{
 const {ui,route,other,posts}=manage(t)
 route.params.roomId='theirs'
 assert.equal(ui.currentRoomId.value,'200')
 assert(!ui.isMyRoom.value)
 ui.inputMessage.value='测试'
 await ui.sendMessage();assert.equal(posts[0][1].liveId,'theirs')
 route.params.roomId='200';other.liveId=''
 ui.inputMessage.value='保留';await ui.sendMessage()
 assert.equal(posts.length,1);assert.equal(ui.inputMessage.value,'保留')
 route.params.roomId='ours';assert(ui.isMyRoom.value);assert.equal(ui.currentRoomId.value,'100')
})
test('B41 发送中重复点击只提交一次，发送回执不会清掉下一条输入',async t=>{
 const a=pending();let calls=0
 const {ui}=manage(t,{fetch:async()=>{calls++;await a.promise;return {json:async()=>({success:true})}}})
 ui.inputMessage.value='1';const first=ui.sendMessage();await ui.sendMessage()
 ui.inputMessage.value='2';a.resolve();await first
 assert.equal(calls,1);assert.equal(ui.inputMessage.value,'2')
})
test('B42 房管操作固定确认时的用户、身份和场次，禁止房管操作主播与跨场次提交',async t=>{
 const {ui,other,posts}=manage(t)
 other.myManagerState=3;ui.selectedUserId.value=200
 assert(!ui.showKickUser.value)
 ui.selectedUserId.value=9;assert(ui.showKickUser.value&&!ui.showSetManager.value)
 ui.promptKick();other.liveId='next';await ui.confirmKick();assert.equal(posts.length,0)
 await vue.nextTick()
 ui.selectedUserId.value=9;ui.promptKick();await ui.confirmKick()
 assert.deepEqual(posts[0][1],{liveID:'next',kickedUID:'9',kickType:'manager'})
})
test('B43 消息满 50 后仍按尾部新消息计数，主播跟随当前房间且空用户不误判',async t=>{
 const {ui,list}=manage(t)
 list.push(...Array.from({length:50},(_,i)=>({id:String(i),userId:i===0?200:i===1?55:0})))
 await vue.nextTick()
 assert(ui.messages.value[0].isHost&&ui.messages.value[1].isManager&&!ui.messages.value[2].isHost)
 ui.isAtBottom.value=false
 list.splice(0,3);list.push({id:'50'},{id:'51'},{id:'52'})
 await vue.nextTick()
 assert.equal(ui.newMsgCount.value,3)
})
test('B44 下播确认框打开后切换房间不会下播，编辑校验错误对象不算成功',async t=>{
 const prompt=pending()
 const {ui,route,posts}=manage(t,{window:{electronApi:{popup:{confirm:()=>prompt.promise}}}})
 route.params.roomId='100'
 const stop=ui.toggleLive()
 route.params.roomId='200';prompt.resolve(true)
 await stop;assert.equal(posts.length,0)
 route.params.roomId='100';ui.editFormRef.value={validate:async()=>({title:'invalid'})}
 await ui.confirmEditInfo();assert.equal(posts.length,0)
})

test('B45 推流码到期后缓存失效，刷新并发合并，状态上报不含地址和密钥',async t=>{
 const scope=vue.effectScope();t.after(()=>scope.stop())
 const sent=[],account=vue.reactive({userInfo:{userID:1}})
 let requests=0
 const store=scope.run(()=>run('renderer/src/stores/stream.ts',{...vue,defineStore:(_,fn)=>fn,
  reportReadonlyUpdate:x=>sent.push(JSON.stringify(x)),useAccountStore:()=>account,
  streamTarget:()=>({server:'rtmp://example.invalid/app',key:'private-key',streamName:'private-key'}),
  window:{electronApi:{http:{get:async url=>{
    requests++
    return url.endsWith('settings')?{success:true,data:{streamPushAddress:['mock']}}:{success:false}
  }}}}
 }).useStreamStore())
 await store.setStreamInfo({rtmpUrl:'x',streamKey:'private-key',expiresAt:Date.now()+35})
 assert(store.hasValid.value);await sleep(65);assert(!store.hasValid.value)
 await Promise.all([store.refresh(),store.refresh(),store.refresh()])
 assert.equal(requests,1)
 assert(store.hasValid.value)
 assert(sent.length);assert(!sent.join('').match(/private-key|example.invalid|streamKey|rtmpUrl/))
 account.userInfo.userID=2
 assert(!store.hasValid.value&&!store.streamKey.value)
})
test('B46 拉取直播信息中切换账号，旧结果不再发起额外查询或写入新账号',async t=>{
 const scope=vue.effectScope();t.after(()=>scope.stop())
 const account=vue.reactive({userInfo:{userID:1}}),a=pending()
 let calls=0
 const store=scope.run(()=>run('renderer/src/stores/stream.ts',{...vue,defineStore:(_,fn)=>fn,reportReadonlyUpdate(){},useAccountStore:()=>account,
  streamTarget:()=>({server:'rtmp://example.invalid/app',key:'private-key',streamName:'private-key'}),window:{electronApi:{http:{get:()=>{calls++;return a.promise}}}}
 }).useStreamStore())
 const task=store.refresh()
 account.userInfo.userID=9
 a.resolve({success:true,data:{streamPushAddress:['old']}})
 await task
 assert.equal(calls,1);assert(!store.hasValid.value&&!store.streamKey.value)
})
test('B47 只读状态上报清除嵌套凭证，连续变更只发送最后值，慢请求不重叠',async()=>{
 const posts=[],a=pending(),timers=new Map()
 let id=0
 const win={electronApi:{},location:{hash:'#/home'},setTimeout:(f,ms)=>{timers.set(++id,{f,ms});return id},clearTimeout:n=>timers.delete(n)}
 const fire=ms=>{for(const [key,v] of timers)if(v.ms===ms){timers.delete(key);return v.f()}}
 const p=run('renderer/src/utils/readonlyReporter.ts',{window:win,getApiBase:()=> 'http://127.0.0.1:1',fetch:async(_,o)=>{posts.push(o);return a.promise}})
 p.reportReadonlyInit({account:{profile:{uid:8,token:'private'}},plugin:{name:'secret'}})
 p.reportReadonlyInit({stream:{streamKey:'private',configured:true}})
 const first=fire(0)
 assert.equal(posts.length,1);assert(!posts[0].body.match(/secret|private/))
 assert(JSON.parse(posts[0].body).payload.stream.configured)
 for(let n=0;n<100;n++)p.reportReadonlyUpdate({room:{n,rtmpUrl:'private',apiSecret:'private'}})
 assert.equal(fire(500),undefined)
 a.resolve();await first;await fire(500)
 assert.equal(posts.length,2);assert.deepEqual(JSON.parse(posts[1].body).payload,{room:{n:99}})
 p.reportReadonlyUpdate({room:{n:0}});p.setReadonlyIsMain(false)
 assert.equal(timers.size,0)
})
test('B48 只读服务剔除推流码且不写日志；过滤空帧与阻塞订阅，关闭只回收一次',async()=>{
 const app={post:(key,f)=>{app[key]=f},get:(key,f)=>{app[key]=f}}
 let saved,send,cleared=0
 const dataManager={publish:(channel,data,opts)=>{saved={channel,data,opts};return {id:'10'}},getRecent:()=>[],
  subscribe:(_,fn)=>{send=fn;return ()=>{cleared++}}}
 run('main/src/server/routes/rendererStore.ts',{SSE_HEARTBEAT_MS:30000}).registerRendererStore({app,dataManager})
 const req=new EventEmitter(),res=Object.assign(new EventEmitter(),{
  lines:[],json(){},setHeader(){},write(s){this.lines.push(s)},end(){this.writableEnded=true},destroy(){this.destroyed=true;this.emit('close')}
 })
 await app['/api/renderer/readonly-store']({body:{type:'readonly-store-update',payload:{stream:{streamKey:'private',configured:true},plugin:{token:'private'}}}},res)
 assert(!JSON.stringify(saved).includes('private'));assert.equal(saved.opts.persist,false)
 req.query={keys:'ui'}
 app['/sse/renderer/readonly-store/subscribe'](req,res)
 const record={id:'abc',payload:{event:'readonly-store-update',payload:{ui:{page:'home'}}}}
 send({id:'none',payload:{event:'readonly-store-update',payload:{stream:{configured:true}}}})
 send(record)
 assert.equal(res.lines.length,2);assert.match(res.lines[1],/^id: abc\nevent: readonly-store-update\ndata: /)
 res.writableNeedDrain=true
 for(let i=0;i<25;i++)send(record)
 assert(res.destroyed);req.emit('close');assert.equal(cleared,1)
})
test('B49 退出直播管理或关闭 Pinia 实例后轮询和 IPC 事件监听全部释放',async()=>{
 const timers=new Set(),ipc=new Map(),dom=new Map(),scope=vue.effectScope()
 const history=[],roomInfo={id:'12',liveId:''}
 const win={location:{href:'',hash:'#/home'},electronApi:{on:(k,v)=>ipc.set(k,v),off:(k,v)=>{if(ipc.get(k)===v)ipc.delete(k)}},
  addEventListener:(k,v)=>dom.set(k,v),removeEventListener:(k,v)=>{if(dom.get(k)===v)dom.delete(k)}}
 const store=scope.run(()=>run('renderer/src/stores/live.ts',{...vue,window:win,defineStore:(_,f)=>f,
  setInterval:fn=>{timers.add(fn);return fn},clearInterval:fn=>timers.delete(fn),
  useAccountStore:()=>({userInfo:null}),useRoomStore:()=>({getRoomById:()=>roomInfo,updateRoomSettings:(_,s)=>Object.assign(roomInfo,s)}),
  AbortSignal,getApiBase:()=> 'http://localhost:1',fetch:async url=>{history.push(new URL(url).searchParams.get('live_id'));return {json:async()=>({items:[]})}}
 }).useLiveStore())
 assert.equal(timers.size,0);assert.equal(ipc.size,2)
 store.attachDanmuStatsListener();assert.equal(ipc.size,2)
 for(const [status,liveId] of [['open',''],['open','s1'],['open','s1'],['connected','s2']]){
   await ipc.get('room.status')({roomId:'12',status,liveId});await next()
 }
 assert.deepEqual(history,['s1','s2'])
 win.location.hash='#/live/manage/12';dom.get('hashchange')()
 assert.equal(timers.size,1)
 win.location.hash='#/home';dom.get('popstate')();assert.equal(timers.size,0)
 scope.stop()
 assert.deepEqual([ipc.size,dom.size,timers.size],[0,0,0])
})
test('B50 OBS 状态无法确认或确认时离开页面时停止，已推流需要单独确认',async()=>{
 const ask=[],actions=[]
 let response,dispose
 const ui=run('renderer/src/components/StudioObs.vue',{...vue,onActivated(){},onDeactivated(){},onUnmounted:f=>{dispose=f},
  obsStarted:vue.ref(false),obsPassword:vue.ref(''),probing:vue.ref(false),state:vue.ref({}),defineEmits:()=>()=>{},defineProps:()=>({stream:{streamKey:'mock',rtmpUrl:'mock'}}),
  ask:(_,fn)=>ask.push(fn),act:async(_,options)=>{actions.push(options.cmd);return response}
 },s=>s.slice(s.indexOf('const sync='),s.indexOf('</script>'))+'\nexport {run}')
 ui.run('start');await ask.shift()()
 assert.deepEqual(actions,['check'])
 response='OBS 正在推流';ui.run('start');await ask.shift()()
 assert.deepEqual(actions,['check','check']);assert.equal(ask.length,1)
 dispose();await ask.shift()()
 assert.equal(actions.length,2)
})

test('B51 诊断导出遇到磁盘写错、提前关闭或压缩失败均拒绝，正常写完返回文件名',async()=>{
 for(const failure of ['disk','close','zip','ok']){
  let aborts=0,level
  const out=Object.assign(new EventEmitter(),{writableFinished:false,destroy(){}})
  const archive=Object.assign(new EventEmitter(),{
    pointer:()=>123,pipe(){},append(){},abort(){aborts++},
    async finalize(){
      if(failure==='zip')throw Error('zip')
      if(failure==='disk')out.emit('error',Error('disk'))
      if(failure==='ok')out.writableFinished=true
      out.emit('close')
    }
  })
  const {Diagnostics}=run('main/src/logging/DiagnosticsService.ts',{fs:{createWriteStream:()=>out},
    require:name=>{assert.equal(name,'archiver');return {ZipArchive:class {constructor(options){level=options.zlib.level;return archive}}}}
  },s=>{
    const a=s.indexOf("const archiver = require('archiver')")
    return 'export class Diagnostics {logManager={getLogFiles:()=>[],addLog(){}};pack(){const packagePath="package.zip",diagnosticData={};'+s.slice(a,s.indexOf('});',s.indexOf('void archive.finalize()',a))+3)+'}}'
  })
  const task=new Diagnostics().pack()
  assert.equal(level,5)
  if(failure==='ok'){assert.equal(await task,'package.zip');assert.equal(aborts,0)}
  else{await assert.rejects(task);assert.equal(aborts,1)}
 }
})
test('B52 一万次插件分发仅检查一次目录，五秒后复查，禁用立即生效',()=>{
 let now=5000
 const {Plugins}=run('main/src/plugins/PluginManager.ts',{Date:{now:()=>now}},s=>{
   const a=s.indexOf('public *enabledForEvent()')
   return 'export class Plugins{plugins=new Map();calls=0;nextDirectoryCheck=0;getInstalledPlugins(){this.calls++}'+s.slice(a,s.indexOf('\n  }',a)+4)+'}'
 })
 const plugins=new Plugins()
 plugins.plugins.set('a',{enabled:true})
 for(let i=0;i<10000;i++)assert.equal([...plugins.enabledForEvent()].length,1)
 assert.equal(plugins.calls,1)
 plugins.plugins.get('a').enabled=false
 assert.equal([...plugins.enabledForEvent()].length,0)
 now+=5001;[...plugins.enabledForEvent()];assert.equal(plugins.calls,2)
})
test('B53 文件被临时锁定导致无法轮转时保留旧日志并向后追加',t=>{
 const root=tmp(t),app=Object.assign(new EventEmitter(),{getPath:()=>root})
 let tries=0
 const d=run('main/src/persistence/DataManager.ts',{app,fs:{...fs,renameSync:()=>{tries++;throw Error('busy')}}}).DataManager.getInstance()
 t.after(()=>app.emit('will-quit'))
 d.maxFileSizeBytes=1
 for(let n=1;n<=2;n++){d.publish('locked',{n},{persist:true});d.flush()}
 assert.equal(tries,1)
 const all=fs.readFileSync(path.join(root,'message-center','locked.jsonl'),'utf8').trim().split('\n')
 assert.deepEqual(all.map(x=>JSON.parse(x).payload.n),[1,2])
})
test('B54 写入错误告警节流，后续磁盘恢复仍能写，单条过大时提前追加',t=>{
 const root=tmp(t),app=Object.assign(new EventEmitter(),{getPath:()=>root})
 let warns=0,calls=0
 const d=run('main/src/persistence/DataManager.ts',{app,console:{warn(){warns++}},fs:{...fs,appendFileSync:()=>{if(++calls<3)throw Error('busy')}}}).DataManager.getInstance()
 t.after(()=>app.emit('will-quit'))
 for(let j=0;j<3;j++)d.publish('big','x'.repeat(140000),{persist:true})
 assert.equal(warns,1);assert.equal(calls,3)
})
function loginFixture(t,account){
 const scope=vue.effectScope(),saved=new Map()
 const api={account,login:{logout:async()=>{}}}
 const data=scope.run(()=>run('renderer/src/stores/account.ts',{
  ...vue,defineStore:(_,f)=>f,console:{log(){},error(){},warn(){}},window:{electronApi:api},
  require:()=>({getApiBase:()=> 'http://127.0.0.1:1'}),fetch:async()=>({json:async()=>({success:true,data:{authenticated:true}})}),
  localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},
  reportReadonlyUpdate(){},reportReadonlyInit(){},isReadonlyMain:()=>false
 }).useAccountStore())
 t.after(()=>scope.stop())
 return {data,api,saved}
}
const profile=uid=>({success:true,data:{userId:String(uid),userName:'用户'+uid,avatar:''}})
test('B55 先发的启动验证迟到不会覆盖新登录，主进程返回别的 UID 时拒绝写入',async t=>{
 const a=pending()
 const {data,api}=loginFixture(t,{getUserInfo:()=>a.promise})
 api.account.getUserInfo=async()=>profile(100)
 await data.handleLoginSuccess({userID:100})
 a.resolve(profile(55));await next()
 assert.equal(data.userInfo.value.userID,100)
 await data.handleLoginSuccess({userID:99})
 assert.equal(data.userInfo.value.userID,100)
})
test('B56 旧账号登出或令牌检查回执不影响新登录，正常退出同时清空资料',async t=>{
 const a=pending(),b=pending()
 const {data,api,saved}=loginFixture(t,{getUserInfo:async()=>profile(100),tokenAvailable:()=>a.promise})
 await next()
 api.login.logout=()=>b.promise
 const check=data.checkTokenAvailability(),logout=data.logout()
 api.account.getUserInfo=async()=>profile(200)
 await data.handleLoginSuccess({userID:'200'})
 a.resolve({success:true,data:{available:false}});b.resolve()
 await Promise.all([check,logout])
 assert.equal(data.userInfo.value.userID,200)
 assert.equal(JSON.parse(saved.get('userInfo')).userID,200)
 await data.logout();assert(!data.fullUserInfo.value&&!data.userInfo.value&&!saved.size)
})
test('B57 主页取回二维码后即使扫码成功，未建立资料时不会显示成功',async()=>{
 const c=card({qrStart:async()=>({qrCodeDataUrl:'mock'}),qrCheck:async()=>({success:true,tokenInfo:{userID:'1'}}),qrFinalize:async()=>({success:true,tokenInfo:{userID:'1'}})}, {},false)
 await c.showQrLogin()
 await Array.from(c.timers.values()).find(x=>x.ms===2000).fn()
 assert.equal(c.qrSession.value.status,'error')
 assert.equal(c.timers.size,0);c.unmount()
})
test('B58 搜索房间 ID 的输入解析仅允许合法 UID 与标准直播链接',()=>{
 const {extractRoomId:f}=run('renderer/src/pages/LiveRoomPage.vue',{},s=>{
  const a=s.indexOf('const extractRoomId =')
  return 'export '+s.slice(a,s.indexOf('\n}',a)+2)
 })
 assert.equal(f(' https://live.acfun.cn/live/500/?from=test '),'500')
 assert.equal(f('300'),'300')
 for(const raw of ['-2.0','https://example.invalid/500','9007199254740993','id123','12/34','0'])assert.equal(f(raw),'')
})
test('B59 不能写剪贴板时仅报告失败，不声称已经复制',async()=>{
 const messages=[]
 const {copyField}=run('renderer/src/pages/LiveCreatePage.vue',{MessagePlugin:{success:()=>messages.push('ok'),error:()=>messages.push('no')},navigator:{clipboard:{writeText:async()=>{throw Error('denied')}}}},s=> 'export '+s.slice(s.indexOf('async function copyField'),s.indexOf('function copyStreamUrl()')))
 await copyField('demo','test');assert.deepEqual(messages,['no'])
})
test('B60 房间加载途中释放仓库，旧回调不会重建计时器、保存或采集',async()=>{
 const a=pending(),scope=vue.effectScope(),listeners=new Map()
 let calls=0
 const unexpected=()=>{calls++}
 const api={on:(k,h)=>listeners.set(k,h),off:(k,h)=>{if(listeners.get(k)===h)listeners.delete(k)},room:{
  list:async()=>({rooms:[]}),details:()=>a.promise,status:async()=>({status:'closed'}),connect:unexpected}}
 const store=scope.run(()=>run('renderer/src/stores/room.ts',{
  ...vue,window:{electronApi:api},defineStore:(_,fn)=>fn,reportReadonlyUpdate(){},setInterval:unexpected,
  localStorage:{getItem:()=>JSON.stringify([room(123,{autoConnect:true})]),setItem:unexpected}
 }).useRoomStore())
 await next();assert.equal(listeners.size,1)
 scope.stop()
 a.resolve(info('123'));await store.loadRooms();await next()
 assert.equal(calls,0);assert.equal(listeners.size,0)
})
