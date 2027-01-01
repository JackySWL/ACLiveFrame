'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http')
const {Studio,types,parse,settings}=require('./native/engine.cjs')
const {PeachGoalCore}=require('./native/lib/goal.js')
const {request}=require('./native/requests.cjs')
const {merge,decode}=require('./native/archive.cjs')
const {selectFrame,routes}=require('./native/outputs.cjs')
function root(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'r4-offline-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 return dir
}
function setup(t,signal){
 const e=new Studio(root(t),signal)
 e.switchOwner(123);return e
}
const evt=(kind,raw={},more={})=>({room_id:'123',user_id:'75',user_name:'观众',ts:Date.now(),event_type:kind,content:'甲',raw,...more})
const peach=(key,count=5)=>evt('gift',{peachSource:'homepage_gift_message',count,messageKey:key})
test('A01 2048 组事件路由组合，独立预测网页、本地、关心标记与重复事件',t=>{
 const e=setup(t),kinds=Object.keys(types)
 assert.equal(kinds.length,8)
 let cases=0
 for(let mask=0;mask<32;mask++){
  const [blocked,watched,filter,show,localFilter]=[1,2,4,8,16].map(v=>!!(v&mask))
  e.update({filter,blockUsers:true,blocked:blocked?['75']:[],watched:watched?['75']:[],visible:show?kinds:[],
   local:{filter:localFilter,blockUsers:true,visible:show?[]:kinds,clubLevel:0,clubOnly:false,rows:12},clubLevel:0,clubOnly:false})
  for(const kind of kinds)for(const other of [true,false])for(const history of [true,false])for(const repeat of [true,false]){
   const key='evt-'+cases++,event=evt(kind,{messageKey:key,isHistory:history},{room_id:other?'999':'123'})
   e.lines=[];e.localLines=[]
   e.receive(event)
   if(repeat)e.receive(event)
   const active=!other&&!history
   // R5.1: gift visibility is independent of the blacklist/level master switch.
   // All seven older non-gift kinds still follow their original routing matrix.
   const webExpected=active&&(!filter||!blocked&&show)&&(kind!=='gift'||show)
   const localExpected=active&&(!localFilter||!blocked&&!show)&&(kind!=='gift'||!show)
   for(const [local,lines,expected] of [[false,e.lines,webExpected],[true,e.localLines,localExpected]]){
    assert.equal(lines.length,+expected,JSON.stringify({mask,kind,other,history,repeat,local}))
    if(expected){assert.equal(lines[0].watched,watched);assert.equal(lines[0].repeat||1,1);assert.equal(lines[0].count,1)}
   }
  }
 }
 assert.equal(cases,2048);assert.equal(e.meta.history.length,0)
})
test('A02 异常礼物数量、字段别名与错误合并',t=>{
 for(const count of [0,-1,1.2,Infinity,'NaN',1e9])assert.equal(parse(evt('gift',{count})),undefined)
 const e=setup(t)
 e.update({combineGift:true,filter:true,visible:['gift'],clubLevel:0})
 for(const giftID of [1,1,2])e.receive(evt('gift',{gift:{giftID,name:'相同名字'}}))
 assert.deepEqual(e.lines.map(x=>x.count),[2,1])
 for(let i=0;i<2;i++)e.receive(evt('gift',{giftId:2,giftName:'相同名字'},{user_id:''}))
 assert.equal(e.lines.length,4)
})
test('A03 目标实时快照隔离、重启丢失历史索引后仍防重复',t=>{
 const e=setup(t);e.receive(peach('paid-1'))
 const s=e.goal.getLiveSnapshot()
 s.todayTop[0].nickname='错误';s.config.target=-2
 assert.notEqual(e.goal.getLiveSnapshot().todayTop[0].nickname,'错误')
 assert.notEqual(e.goal.getSnapshot().config.target,-2)
 fs.writeFileSync(e.file('history'),'{}')
 e.switchOwner(987);e.switchOwner(123);e.receive(peach('paid-1'))
 assert.equal(e.goal.getSnapshot().todayRealCount,5)
 e.receive(peach('paid-2'));assert.equal(e.goal.getLiveSnapshot().todayRealCount,10)
})
test('A04 跨日重复开场、旧场结束和迟到消息不污染今天',t=>{
 let now=new Date(2026,9,19,23,59,59).getTime()
 const file=path.join(root(t),'stats.json')
 const g=new PeachGoalCore({dataFilePath:file,now:()=>now})
 g.startStreamSession('abc');g.recordPeach(8,now,undefined,'a')
 assert.equal(g.getLiveSnapshot().todayRealCount,8)
 now+=3000;g.startStreamSession('abc')
 assert.equal(g.getLiveSnapshot().todayRealCount,0)
 assert.equal(JSON.parse(fs.readFileSync(file)).todayRealCount,0)
 g.recordPeach(2,now-4000,undefined,'b');g.endStreamSession('other')
 const state=g.getSnapshot()
 assert.equal(state.activeSession.peachCount,10)
 assert.equal(state.todayRealCount,0)
 assert.equal(state.dailyHistory.find(d=>d.date==='2026-10-19').realCount,10)
})
test('A05 写入失败原数据保留、恢复后两份文件同步且重启不翻倍',t=>{
 const e=setup(t);e.receive(peach('a'))
 const tmp=e.file('peach-goal')+'.tmp'
 fs.mkdirSync(tmp);e.receive(peach('b'))
 assert(e.goal.writeError)
 assert.equal(JSON.parse(fs.readFileSync(e.file('peach-goal'))).todayRealCount,5)
 assert(!JSON.parse(fs.readFileSync(e.file('history'))).keys.includes('b'))
 fs.rmdirSync(tmp);e.goal.retryWrite(true);e.historyRetry=1;e.tick()
 assert(!e.goal.writeError)
 assert(JSON.parse(fs.readFileSync(e.file('history'))).keys.includes('b'))
 e.switchOwner(124);e.switchOwner(123);e.receive(peach('b'))
 assert.equal(e.goal.getSnapshot().todayRealCount,10)
})
test('A06 损坏设置备份和历史分开恢复，原件不可备份时禁止覆盖',t=>{
 const e=setup(t);e.receive(peach('d'))
 fs.writeFileSync(e.file('settings'),'{bad')
 e.switchOwner(124);e.switchOwner(123)
 assert.equal(e.meta.history.length,1)
 const f=fs.readdirSync(e.dir).find(n=>n.startsWith('settings.json.damaged-'))
 assert.equal(fs.readFileSync(path.join(e.dir,f),'utf8'),'{bad')
 fs.unlinkSync(e.file('settings'));fs.mkdirSync(e.file('settings'))
 e.switchOwner(124);e.switchOwner(123)
 assert.throws(()=>e.update({rows:12}));assert(fs.statSync(e.file('settings')).isDirectory())
})
test('A07 导入去重、合法同秒两笔、错误日期、时间倒置、独立录像列表',t=>{
 const e=setup(t),time=Date.now(),h={time,uid:75,count:2,name:'观众'}
 const data={history:[h,h,{...h,key:'k'},{...h,key:'z'},{...h,key:'z',name:'其他'},{...h,time:time-40},{...h,time:time-40}],
  goal:{dailyHistory:[{date:'2025-02-29',realCount:9}]},records:[{liveId:'bad',started:time,ended:time-1}]}
 merge(e,data);merge(e,data);merge(e,{history:[{...h,key:'k',time:time-50}]})
 assert.equal(e.goal.getSnapshot().todayRealCount,6)
 assert(!e.goal.getSnapshot().dailyHistory.some(x=>x.date==='2025-02-29'))
 assert.equal(e.meta.history.length,3);assert.equal(e.meta.records.length,0)
 const f=e.file('video');fs.writeFileSync(f,'[{"liveId":"good"}]')
 merge(e,decode(f));assert.equal(e.meta.records[0].liveId,'good')
})
test('A08 投票计数与明细分离，一人一票、无效数字、赠礼资格',t=>{
 const e=setup(t)
 e.game('vote',{unique:true,options:['甲','乙']})
 for(const content of ['01','1e0','0x1','1.0'])e.receive(evt('danmaku',{},{content}))
 for(let i=1;i<=320;i++)for(let j=0;j<2;j++)e.receive(evt('danmaku',{},{user_id:String(1000+i)}))
 const o=e.games.vote.options[0]
 assert.equal(o.votes,320);assert.equal(o.people.length,300)
 e.game('vote',{unique:true,options:['甲','乙'],gift:'卡'})
 for(let i=0;i<2;i++){e.receive(evt('gift',{giftName:'卡'}));e.receive(evt('danmaku'))}
 assert.equal(e.games.vote.options[0].votes,1);assert.equal(Object.keys(e.games.vote.eligible).length,0)
})
test('A09 清空及修改价格会取消未完成的点歌，积分不足不会负扣',async t=>{
 const e=setup(t),x={uid:'75',name:'观众'}
 e.update({songPrice:1,songApi:'http://127.0.0.1:1234'});e.game('accept',{enabled:true})
 let unblock
 for(const change of [()=>e.game('clearSongs'),()=>e.update({songPrice:2}),()=>e.credits.set('75',0),()=>e.update({room:'456'})]){
  e.credits.set('75',5)
  const pending=request(e,x,['','点歌','甲'],async(api,cmd)=>cmd==='check'?true:new Promise(r=>{unblock=r}))
  change();unblock([{title:'甲',id:'123'}]);await pending
  assert.equal(e.games.songs.length,0);assert((e.credits.get('75')||0)>=0);assert.equal(e.pending.size,0)
 }
})
test('A10 查歌未配服务、歌名井号、序号与编号校验、队列上限',async t=>{
 const e=setup(t),x={uid:'75',name:'观众'}
 e.update({songCooldown:0,queueMax:1});e.game('accept',{enabled:true})
 for(const [op,value] of [['查歌','测试'],['编号点歌','abc'],['点歌','甲#0']])await request(e,x,['',op,value])
 assert.equal(e.games.songs.length,0)
 await request(e,x,['','点歌','C#']);assert.equal(e.games.songs[0].title,'C#')
 assert.equal(e.cooldown.size,0)
 const id=e.games.songs[0].id
 e.game('song',{id,op:'已唱'});e.game('addSong',{title:'乙'})
 assert.throws(()=>e.game('song',{id,op:'待唱'}))
 assert.throws(()=>e.game('song',{id,op:'播放'}))
})
test('A11 过期冷却、倒计时到期状态和空白定时公告',t=>{
 const e=setup(t)
 e.game('timer',{mode:'down',op:'start',seconds:5})
 const d=e.games.timers.down
 d.started-=9000;e.cooldown.set('7',1);e.tick()
 assert.equal(d.started,0);assert.equal(d.elapsed,5000);assert.equal(e.cooldown.size,0)
 e.game('timer',{mode:'down',op:'resume'});assert.equal(d.started,0)
 e.game('notice',{value:'   '});assert.equal(e.games.notice,null)
})

const ts=require('typescript'),vm=require('node:vm')
function compile(file,mocks={},transform=x=>x){
 const source=transform(fs.readFileSync(path.join(__dirname,'packages',file),'utf8').replace(/^import .*$/gm,''))
 const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}})
 const ctx={exports:{},URL,AbortSignal,setTimeout,clearTimeout,setInterval,clearInterval,console,...mocks}
 vm.runInNewContext(js.outputText,ctx)
 return ctx.exports
}
const {DanmuSQLiteWriter,createDanmuSchema}=compile('main/src/persistence/DanmuSQLiteWriter.ts')
const sqlite=require(path.join(process.env.PHASE4_APP||__dirname,'node_modules/sqlite3'))
function memory(t){
 const db=new sqlite.Database(':memory:')
 const call=(method,...args)=>new Promise((resolve,reject)=>db[method](...args,(err,row)=>err?reject(err):resolve(row)))
 t.after(()=>call('close'))
 return {db,exec:sql=>call('exec',sql),get:sql=>call('get',sql)}
}
const legacy=String.raw`CREATE TABLE rooms_meta(live_id TEXT PRIMARY KEY, streamer_user_id TEXT);
 INSERT INTO rooms_meta VALUES ('live','123');
 CREATE TABLE live_actions(id INTEGER PRIMARY KEY,live_id TEXT,user_id INTEGER,action_type TEXT,send_time INTEGER,content TEXT,quantity INTEGER,value_amount INTEGER,extra_json TEXT,product_name TEXT);
 INSERT INTO live_actions VALUES (9,'live',33,'comment',123,'预存数据',1,0,null,'旧版');
 CREATE TABLE live_states(id INTEGER PRIMARY KEY,live_id TEXT,report_time INTEGER,state_type TEXT,metric_main INTEGER,metric_sub INTEGER,raw_data TEXT);
 INSERT INTO live_states VALUES (1,'live',123,'displayInfo',2,3,null);
 CREATE TABLE live_gifts(id INTEGER PRIMARY KEY,action_id INTEGER,live_id TEXT,user_id INTEGER,combo_id TEXT);
 INSERT INTO live_gifts VALUES(1,9,'live',33,null);`
test('A12 真实 SQLite 内存旧库字段迁移、回填 UID、索引、二次启动',async t=>{
 const {db,exec,get}=memory(t);await exec(legacy)
 await createDanmuSchema(db);await createDanmuSchema(db)
 assert.deepEqual(await get('select id,liver_id,content from live_actions'),{id:9,liver_id:'123',content:'预存数据'})
 assert.equal((await get('select liver_id from live_states')).liver_id,'123')
 assert.equal((await get('select liver_id from live_gifts')).liver_id,'123')
 assert(await get("select name from sqlite_master where name='idx_states_stream_time'"))
})
test('A13 迁移冲突回滚保留旧表和未处理行',async t=>{
 const {db,exec,get}=memory(t);await exec(legacy+"INSERT INTO live_actions SELECT 10,live_id,user_id,action_type,send_time,content,quantity,value_amount,extra_json,product_name FROM live_actions;")
 await assert.rejects(createDanmuSchema(db),/UNIQUE/)
 assert.equal((await get("select count(product_name) n from live_actions")).n,2)
 assert.equal(await get("select name from sqlite_master where name='live_actions_new'"),undefined)
 assert.equal(await get("select name from pragma_table_info('live_actions') where name='liver_id'"),undefined)
})
test('A14 SQLite 礼物连击别名、无牌观众、补发过滤、扩展消息归档',async t=>{
 const {db,get}=memory(t);await createDanmuSchema(db)
 const writer=new DanmuSQLiteWriter(db)
 const send=(kind,raw)=>writer.handleNormalized('live',evt(kind,raw),'123')
 await send('gift',{giftCount:3,combo:4,comboId:'a',gift:{name:'花',id:8,price:1000},userInfo:{userID:75,nickname:'甲'},nested:{userID:888,medal:{level:5}}})
 await send('gift',{count:0});await send('gift',{danmuInfo:{isHistory:true}});await send('danmaku',{isHistory:true})
 assert.deepEqual(await get('SELECT count,combo,combo_id,value,gift_id,gift_name,user_id FROM live_gifts'),{count:3,combo:4,combo_id:'a',value:3000,gift_id:8,gift_name:'花',user_id:75})
 assert.equal((await get('select nickname from users where user_id=75')).nickname,'甲')
 for(const kind of ['richText','shareLive','joinClub'])await send(kind,{})
 assert.equal((await get('select count(*) n from live_actions')).n,4)
})
test('A15 两个并发写入者各 20 次同分钟采样、房间隔离、单位换算',async t=>{
 const {db,get}=memory(t);await createDanmuSchema(db)
 const a=new DanmuSQLiteWriter(db),b=new DanmuSQLiteWriter(db)
 await Promise.all(Array.from({length:40},(_,i)=>(i%2?a:b).insertState('live','123','displayInfo',{watchingCount:'1.5万',likeCount:4})))
 await a.insertState('live','123','bananaCount',{bananaCount:'2万'})
 await a.insertState('other','789','displayInfo',{watchingCount:'15'})
 assert.equal((await get('select count(*) n from live_states')).n,3)
 assert.equal((await get("select metric_main from live_states where live_id='live' and state_type='displayInfo'")).metric_main,15000)
 assert.equal((await get("select metric_main from live_states where state_type='bananaCount'")).metric_main,20000)
})
test('A15b delayed writers cannot insert a second sample inside 60 seconds; exact boundaries allowed',async t=>{
 const {db,get}=memory(t);await createDanmuSchema(db)
 const start=Date.UTC(2026,11,28,12,0,0)
 let stamp=start
 const {DanmuSQLiteWriter:Writer}=compile('main/src/persistence/DanmuSQLiteWriter.ts',{Date:{now:()=>stamp}})
 const writerA=new Writer(db),writerB=new Writer(db)
 const insert=(writer,dt,kind='displayInfo')=>{
   stamp=start+dt
   return writer.insertState('session','101',kind,{watchingCount:13,bananaCount:5})
 }
 for(const type of ['displayInfo','bananaCount']){
   // Execute the newer SQL first, then let an older pending call reach the DB.
   await insert(writerA,1,type)
   await insert(writerB,0,type)
   await insert(writerB,60000,type)
   assert.equal((await get("select count(*) n from live_states where state_type='"+type+"'")).n,1)
   await insert(writerB,60001,type)
   await insert(writerB,-59999,type)
   assert.equal((await get("select count(*) n from live_states where state_type='"+type+"'")).n,3)
 }
})
const vue={getCurrentScope:()=>undefined,ref:value=>({value}),shallowRef:value=>({value}),computed:f=>({get value(){return f()}}),reactive:x=>x}
const settle=()=>new Promise(r=>setImmediate(r))
function roomStore(fetch=async()=>({json:async()=>({items:[]})})){
 const handlers={},dom=new Map(),room={liveId:'live'}
 let change
 const {useLiveStore}=compile('renderer/src/stores/live.ts',{...vue,defineStore:(_,f)=>f,watch:(getter,fn)=>change=fn,
  window:{electronApi:{on:(type,f)=>handlers[type]=f},addEventListener:(k,h)=>dom.set(k,h),removeEventListener:(k,h)=>{if(dom.get(k)===h)dom.delete(k)}},
  getApiBase:()=> 'http://127.0.0.1:1',fetch,normalizeAvatarUrl:x=>x,useAccountStore:()=>({userInfo:null}),useRoomStore:()=>({getRoomById:()=>room,updateRoomSettings:(_,data)=>Object.assign(room,data)})},
  src=>src.replace('return { liveId, isLive','return { messageIdsByRoom, recentEvents, liveId, isLive'))
 const store=useLiveStore()
 store.stopPolling();store.stopGlobalWatchingListPolling()
 return {handlers,dom,store,change,room}
}
test('A16 长播 1 万条消息，去重索引与展示队列同步回收',async()=>{
 const {store,handlers}=roomStore()
 for(let i=0;i<10000;i++)await handlers['room.event'](evt('danmaku',{messageId:'k'+i,content:'第'+i+'条'}))
 assert.equal(store.getRoomMessages('123').length,50)
 assert.equal(store.messageIdsByRoom['123'].size,50)
 assert.equal(store.recentEvents.get('123').size,3000)
 assert.equal(store.getRoomMessages('123').at(-1).content,'第9999条')
})
test('A17 直播管理页礼物数量、零金额、历史补发、房间换场与退出',async()=>{
 const {store,handlers,change}=roomStore(),send=handlers['room.event']
 await handlers['room.status']({roomId:'123',liveId:'live',status:'connected'})
 const gift={gift:{name:'花',price:22},count:4,value:0,danmuInfo:{userInfo:{userID:75,nickname:'观众'}},messageKey:'key'}
 await send(evt('gift',gift));await send(evt('gift',gift))
 await send(evt('gift',{...gift,messageKey:'history',isHistory:true}))
 assert.equal(store.getRoomStats('123').giftCount,4)
 const user=store.getRoomGiftLeaderboard('123')[0]
 assert.equal(user.count,4);assert.equal(user.value,0);assert.equal(user.userID,75)
 await handlers['room.status']({roomId:'123',liveId:'live2',status:'connected'})
 assert.equal(store.getRoomMessages('123').length,0)
 assert.equal(store.getRoomGiftLeaderboard('123').length,0)
 await send(evt('gift',gift));change(null,123)
 assert.equal(store.giftLeaderboard.value.length,0);assert.equal(store.getRoomMessages('123').length,0)
})
test('A18 历史与观众单飞、账号切换丢弃旧响应、停止跟踪移除路由监听',async()=>{
 let count=0,release
 const delay=new Promise(r=>release=r)
 const {store,change,dom}=roomStore(async()=>{count++;await delay;return {json:async()=>({success:true,data:[{userInfo:{userID:1}}],items:[evt('danmaku')]})}})
 const tasks=Array.from({length:8},()=>[store.fetchWatchingListForRoom('123'),store.loadRoomMessageHistory('123')]).flat()
 change(null,123);release();await Promise.all(tasks)
 assert.equal(count,2);assert.equal(store.getRoomAudience('123').length,0);assert.equal(store.getRoomMessages('123').length,0)
 for(let i=0;i<5;i++){store.startGlobalWatchingListPolling();assert.equal(dom.size,2);store.stopGlobalWatchingListPolling();assert.equal(dom.size,0)}
})

test('A19 本地音频分段、尾部、越界与不合法路径',async t=>{
 const e=setup(t),name='/assets/'+require('node:crypto').randomUUID()+'.mp3'
 fs.mkdirSync(path.join(e.dir,'assets'),{recursive:true});fs.writeFileSync(path.join(e.dir,name),'abcdefghij')
 const server=http.createServer((req,res)=>require('./native/assets.cjs').serve(req.url,e,code=>{res.writeHead(code);res.end()},req,res))
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close()})
 const base='http://127.0.0.1:'+server.address().port
 for(const [range,code,body] of [['',200,'abcdefghij'],['bytes=1-3',206,'bcd'],['bytes=6-',206,'ghij'],['bytes=-2',206,'ij'],['bytes=8-20',206,'ij'],['bytes=10-',416,''],['bytes=4-2',416,''],['bytes=-0',416,'']]){
  const r=await fetch(base+name,{headers:range?{Range:range}:{}})
  assert.equal(r.status,code,range);assert.equal(await r.text(),body)
  if(code===206)assert.match(r.headers.get('content-range'),/^bytes \d+-\d+\/10$/)
 }
 assert.equal((await fetch(base+'/assets/no.mp3')).status,404)
})
test('A20 内置来源各取所需，旧来源保留完整格式',t=>{
 const s=setup(t).publicData()
 s.topUsers=[{name:'观众'}];s.lines=[{name:'弹幕'}];s.tool={label:'工具'}
 for(const name of routes){
  const f=selectFrame(s,name)
  assert.equal(!!f.lines,['danmaku','danmakuSelf'].includes(name))
  assert.equal(!!f.goal,['peachGoal','peachLeaderboard'].includes(name))
  assert.equal(!!f.topUsers,name==='danmakuSelf')
  assert.equal(!!f.tool,name==='tools')
 }
 assert.equal(selectFrame(s,''),s);assert.equal(selectFrame(s,'old'),s)
})
test('A21 讯飞替身提前断开、空音频、损坏分片和超大分片均及时退出',async t=>{
 const {synth}=require('./native/services.cjs'),old=global.WebSocket
 t.after(()=>global.WebSocket=old)
 let socket
 global.WebSocket=class{constructor(){socket=this}close(){this.onclose?.()}}
 for(const send of [()=>socket.onclose(),()=>socket.onmessage({data:'{}'}),()=>socket.onmessage({data:'{"data":{"status":2}}'}),()=>socket.onmessage({data:JSON.stringify({data:{audio:'a'.repeat(12000001)}})})]){
  const task=synth({appID:'1',apiSecret:'a',apiKey:'b',voiceName:'c'},'试音',1)
  send();await assert.rejects(task,/合成失败/)
 }
})
test('A22 OBS 写入途中账号切换阻断启动，断线失败不覆盖原结果',async()=>{
 const {obs}=require('./native/services.cjs')
 let valid=true
 const calls=[]
 class Fake{
  async connect(){}
  async call(name){calls.push(name);if(name==='SetStreamServiceSettings')valid=false;return {outputActive:false}}
  disconnect(){throw Error('离线')}
 }
 await assert.rejects(obs(Fake,'offline','start',{url:'rtmp://test.invalid',key:'test'},()=>valid),/账号已切换/)
 assert.deepEqual(calls,['GetStreamStatus','SetStreamServiceSettings'])
})
function studioUi(studio,opts={}){
 class Audio{
  duration=80;currentTime=0
  pause(){this.onpause?.()}
  async play(){this.onplay?.()}
  removeAttribute(){this.src=''}
 }
 const errors=[]
 const s=compile('renderer/src/stores/studio.ts',{...require('./packages/renderer/src/stores/health.ts'),...require(require.resolve('vue',{paths:[path.join(__dirname,'packages/renderer')]})),window:{electronApi:{studio}},Audio,MessagePlugin:{error:x=>errors.push(x),warning:x=>errors.push(x)},...opts},
  body=>body+'\nexport {player,clear,stopVoice,queue};')
 return {...s,errors}
}
test('OBS 探测不重复，轮询保留结果，地址或密码更换时丢弃旧回包',async()=>{
 const requests=[]
 let address='ws://127.0.0.1:4455'
 const s=studioUi(async(name,d)=>{
  if(name==='state')return {version:1,epoch:5,config:{obsUrl:address}}
  assert.equal(name,'obs')
  assert.equal(d.cmd,'check')
  assert.equal(d.detail,true)
  assert.equal(d.address,address)
  return new Promise(resolve=>requests.push(resolve))
 })
 await s.refresh()
 s.obsPassword.value='fixture'
 const first=s.probeObs()
 await s.probeObs()
 assert.equal(requests.length,1)
 s.obsPassword.value='second-fixture'
 const next=s.probeObs()
 requests[0]({ok:true,detail:'旧结果'})
 await first
 assert.equal(s.obsReport.value,null)
 assert(s.probing.value)
 requests[1]({ok:true,detail:'测试通过'})
 await next
 await s.refresh(false)
 assert.equal(s.obsReport.value.detail,'测试通过')
 const late=s.probeObs()
 address='ws://127.0.0.1:4456'
 await s.refresh()
 requests[2]({ok:true,detail:'延迟响应'})
 await late
 assert.equal(s.obsPassword.value,'')
 assert.equal(s.obsReport.value,null)
 assert(!s.probing.value)
 assert.deepEqual(s.errors,[])
})
test('A23 先点慢歌后点快歌，最新操作生效，歌词多标签、回退和无效进度',async t=>{
 const e=setup(t)
 e.update({songApi:'http://127.0.0.1:1234'})
 e.game('addSong',{title:'慢'});e.game('addSong',{title:'快'})
 const [a,b]=e.games.songs
 let release
 const s=studioUi(async(name,d)=>{
  if(name==='state')return {version:e.version,epoch:e.roomEpoch,config:e.config,games:structuredClone(e.games)}
  if(name==='game'){e.game(d.name,d.value);return true}
  if(name==='music'&&d.value==='old')return new Promise(r=>{release=r})
  return {url:'local',lyrics:'[00:06][00:30]乙\r\n[00:01]甲\n[00:12]丙'}
 })
 await s.refresh()
 const first=s.playSong(a,'old');await s.playSong(b,'new');release({url:'bad'});await first
 assert.equal(s.player.src,'local');assert.equal(e.games.playing.id,b.id)
 for(const [at,text] of [[32,'乙'],[13,'丙'],[2,'甲'],[7,'乙'],[0,'']]){
  s.seek(at);s.player.ontimeupdate();await settle();assert.equal(e.games.lyrics,text)
 }
 s.seek(999);s.seek(NaN);assert.equal(s.player.currentTime,80)
 s.seek(-10);assert.equal(s.player.currentTime,0)
 e.game('lyrics',{id:a.id,value:'旧歌'});assert.equal(e.games.lyrics,'')
 assert.deepEqual(s.errors,[])
})
test('A24 轻量更新和完整更新并发时保留设置、归档及重设意图',async()=>{
 let first=true,release
 const calls=[]
 const snap={version:1,epoch:1,config:{rows:11},goal:{dailyHistory:[5]}}
 const s=studioUi(async(_,d)=>{
  calls.push(d.full)
  if(first){first=false;return new Promise(r=>release=r)}
  return d.full?snap:{version:1,epoch:1,goal:{todayRealCount:3}}
 })
 s.state.value=snap;s.cfg.value={rows:77}
 const p=s.refresh(false);await settle()
 const q=s.refresh(true,true);s.refresh(false);release({version:1,epoch:1})
 await Promise.all([p,q]);await s.refresh(false)
 assert.deepEqual(calls,[false,true,false]);assert.equal(s.cfg.value.rows,11)
 assert.equal(s.state.value.goal.dailyHistory[0],5);assert.equal(s.state.value.goal.todayRealCount,3)
})
test('A25 语音跨人不能省略说话者，关闭即清空未读项',async()=>{
 const spoken=[]
 const speechSynthesis={getVoices:()=>[],speak:u=>spoken.push(u),cancel:()=>{}}
 const s=studioUi(null,{speechSynthesis,window:{speechSynthesis},SpeechSynthesisUtterance:class{constructor(text){this.text=text}}})
 s.state.value={config:{volume:100,rate:1,voiceQueue:6}}
 for(const uid of ['甲','乙','甲','甲'])s.speak({uid,text:uid+'说你好',short:'你好',kind:'danmaku'})
 for(let i=0;i<2;i++){spoken[i].onend();await settle()}
 assert.deepEqual(spoken.map(x=>x.text),['甲说你好','乙说你好','甲说你好'])
 s.stopVoice();await settle();assert.equal(s.queue.length,0);assert.equal(spoken.length,3)
})

test('A26 零点三点歌券可连续精确支付三次零点一，第四次拒绝',async t=>{
 const e=setup(t),x={uid:'75',name:'测试'}
 e.update({songPrice:0.1,songCooldown:0});e.game('accept',{enabled:true})
 e.receive(evt('gift',{count:1,value:300}))
 for(const title of ['一','二','三','四'])await request(e,x,['','点歌',title])
 assert.equal(e.games.songs.length,3);assert.equal(e.credits.get('75'),0)
 assert.match(e.games.result,/点歌券不足/)
})
test('A27 过滤词、空表情和音效、数量边界与不合法设置结构',()=>{
 const cfg=settings({words:['甲','甲','  '],songWords:['乙','乙'],emotes:[{key:'  ',value:'a'}],audio:[{key:'x',value:'  '}],rows:12.5,voiceQueue:3.9,queueMax:3.5,songKeyword:'  ',songApi:'   '})
 assert.deepEqual(cfg.words,['甲']);assert.deepEqual(cfg.songWords,['乙'])
 assert.deepEqual(cfg.audio,[]);assert.deepEqual(cfg.emotes,[])
 assert.equal(cfg.rows,12);assert.equal(cfg.voiceQueue,3);assert.equal(cfg.queueMax,3);assert.equal(cfg.songKeyword,'点歌')
 assert.throws(()=>settings([]));assert.throws(()=>settings(null))
})

test('R5.2.1 迁移前刷新 · 恢复设置后刷新未编辑的值，保留其他页未保存的草稿',async()=>{
 let serial=1,config={fontSize:19,forms:{draw:{keyword:'参与',count:1},notice:{value:'原公告'}},words:['旧词']}
 const ui=studioUi(async name=>{
  assert.equal(name,'state')
  return {version:10,epoch:2,configSerial:serial,config:structuredClone(config)}
 })
 await ui.refresh()
 ui.cfg.value.forms.draw.keyword='未保存输入'
 ui.cfg.value.words.push('草稿')
 config.fontSize=32;config.forms.draw.count=4;config.forms.notice.value='已保存公告';config.words=['新词'];serial++
 await ui.refresh()
 assert.equal(ui.cfg.value.forms.draw.keyword,'未保存输入')
 assert.equal(ui.cfg.value.forms.draw.count,4)
 assert.equal(ui.cfg.value.forms.notice.value,'已保存公告')
 assert.equal(ui.cfg.value.fontSize,32)
 assert.equal(ui.cfg.value.words.join(','),'旧词,草稿')
 assert.equal(ui.state.value.config.words.join(','),'新词')
 await ui.refresh(true,true)
 assert.equal(ui.cfg.value.forms.draw.keyword,'参与')
 assert.equal(ui.cfg.value.words.join(','),'新词')
 assert.equal(ui.errors.length,0)
})
