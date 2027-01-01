// Phase 4 real public API shapes, without platform requests. Do not connect a real account.
'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{EventEmitter,once}=require('node:events')
const {install}=require('./native/host.cjs')
const {Studio}=require('./native/engine.cjs')
const {synth}=require('./native/services.cjs')
const renderer=f=>require(require.resolve(f,{paths:[path.join(__dirname,'packages/renderer')]}))
const ts=renderer('typescript'),vue=renderer('vue')
const settle=()=>new Promise(r=>setImmediate(r))
const base=process.env.PHASE4_APP||__dirname
const sdk=path.join(base,'node_modules/acfunlive-http-api/dist/services')
const dir=()=>fs.mkdtempSync(path.join(os.tmpdir(),'p4-verify-'))
function extract(file,parts,names,deps={}){
 const src=fs.readFileSync(path.join(__dirname,'packages/renderer/src',file),'utf8')
 const code=parts.map(([start,end])=>{const a=src.indexOf(start),b=end==='END_OF_FILE'?src.length:src.indexOf(end,a+1);assert(a>=0&&b>a,start);return src.slice(a,b)}).join('\n').replace(/^export /gm,'')
 const js=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022},reportDiagnostics:true})
 assert.equal(js.diagnostics.length,0)
 const env={...vue,...require('./packages/renderer/src/stores/health.ts'),console:{log(){},error(){},warn(){}},...deps}
 return new Function(...Object.keys(env),js.outputText+'\nreturn {'+names+'}')(...Object.values(env))
}
const messages=()=>{const entries=[],record=s=>entries.push(s);return {entries,info:record,error:record,warning:record,success:record}}
const address=extract('utils/streamAddress.ts',[['export function splitRtmpUrlAndKey','END_OF_FILE']],'splitRtmpUrlAndKey,signalResolution,streamTarget')
function creator(){
 const timers=[],ticks=[],posts=[],names=[],redirects=[],synced=[],started=[]
 const env={
  pilot:vue.reactive({flow:'obs'}),preferences:()=>({}),studioState:vue.ref({owner:'101',version:1,epoch:1}),obsStarted:vue.ref(false),obsPassword:vue.ref(''),
  ask:(_,fn)=>{fake.confirm=fn},act:async(a,d)=>{fake.actions.push([a,d.cmd]);if(a==='obs')return d.cmd==='check'?fake.status:fake.reply!==undefined?fake.reply:d.cmd==='start'?'OBS 已开始推流':{ok:true,unchanged:false}},
  ...address,disposed:false,hasPermission:vue.ref(true),clearTimeout:()=>{},accountStore:vue.reactive({userInfo:{userID:101}}),getApiBase:()=> 'http://localhost:1',
  route:{path:'/live/create'},router:{replace:v=>redirects.push(v)},MessagePlugin:messages(),
  basicForm:vue.reactive({title:'试播',category:[12,17],cover:'data:image/jpeg;base64,/9j/',mode:'landscape'}),
  streamLoading:vue.ref(false),streamError:vue.ref(null),streamInfo:vue.ref(null),transcodeStreamName:vue.ref(''),
  transcodeInfo:vue.ref([]),streamCheckTimer:vue.ref(null),streamStatus:vue.ref('waiting'),liveId:vue.ref(''),
  startLiveLoading:vue.ref(false),startLiveStatus:vue.ref(null),cascaderOptions:vue.ref([]),
  useLiveStore:()=>({setLiveStarted:(...x)=>started.push(x)}),
  useRoomStore:()=>({getRoomById:()=>true,collectStartedRoom:async(uid,id)=>{fake.confirmedRoom=[uid,id]},setPriority:async()=>{}}),
  useStreamStore:()=>({setStreamInfo:async d=>synced.push(d),syncReadonlyStore:async()=>{}}),
  setTimeout:(f,t)=>{timers.push({f,t});return timers.length},setInterval:f=>{ticks.push(f);return ticks.length},clearInterval:()=>{}
 }
 const fake={requests:[],actions:[],status:'连接成功，OBS 空闲',channel:'old',ready:false,denied:false,posts,names,timers,ticks,env,started,redirects,synced}
 env.fetch=async(input,init)=>{
  const url=new URL(input),key=url.pathname.split('/').pop()
  const answer=(data,success=true)=>({json:async()=>({success,data})})
  fake.requests.push(key)
  switch(key){
   case 'stream-settings':return answer(fake.settings||{streamName:fake.channel,streamPushAddress:['rtmps://demo.invalid/live/'+fake.channel+'?sign=1']},!fake.denied)
   case 'user-info':return answer({liveID:fake.direct?'live':''})
   case 'stream-url':return answer(fake.fallback||{rtmpUrl:'rtmps://demo.invalid/live',streamKey:'signed?part=1&b=?two'})
   case 'status':return answer({authenticated:!fake.expired})
   case 'transcode-info':names.push(url.searchParams.get('streamName'));if(fake.defer)await fake.defer;return answer(fake.rows??(fake.ready?[{id:1,resolution:'1920x1080'}]:[]))
   case 'start':posts.push(JSON.parse(init.body));if(fake.invalidReply)return {json:async()=>{throw Error('raw response')}};return answer({liveID:'live900',recovered:!!fake.recovered},!fake.fail)
   default:throw Error('unexpected local case '+key)
  }
 }
 const app=extract('pages/LiveCreatePage.vue',[
 ['let pollRevision =','async function loadStreamInfo()'],
 ['function formatRtmpServer(', 'function getModeText('],
 ['const waitingForObs=','function goToLiveRoom()'],
 ['async function refreshStreamInfo()','</script>']
 ],'getStreamInfo,refreshStreamInfo,beginObsSync,waitingForObs,startLive,requestManualStart,cancelStreamCheck,quick,stopQuick,quickBusy,quickStage',env)
 return {...app,fake}
}
test('V01 / 05 分开返回的地址与签名、组合地址、嵌套路径和刷新失败',async()=>{
 const {splitRtmpUrlAndKey:f}=address
 assert.deepEqual(f('rtmps://s.invalid/live/event/abc?q=a?b'),{server:'rtmps://s.invalid/live/event',key:'abc?q=a?b'})
 assert.deepEqual(f('rtmp://s.invalid/live','abc?key=X'),{server:'rtmp://s.invalid/live',key:'abc?key=X'})
 const c=creator(),s=c.fake
 s.direct=true;s.settings={streamName:'unusable',streamPushAddress:[]};await c.refreshStreamInfo()
 assert.equal(s.synced[0].rtmpUrl,'rtmps://demo.invalid/live')
 assert.equal(s.synced[0].streamKey,'signed?part=1&b=?two')
 assert.equal(s.env.transcodeStreamName.value,'signed')
 s.denied=true;await c.refreshStreamInfo()
 assert.equal(s.env.streamInfo.value,null);assert.equal(s.env.streamStatus.value,'waiting');assert(s.env.streamError.value)
})
test('V02 / 01 05 06 旧检测晚到、刷新、更换账号后不得触发开播',async()=>{
 const c=creator(),s=c.fake
 await c.getStreamInfo();await settle();c.beginObsSync()
 let release
 s.ready=true;s.defer=new Promise(r=>{release=r})
 const late=s.ticks[0]()
 s.channel='new';await c.refreshStreamInfo()
 release();await late;await settle()
 assert(!c.waitingForObs.value);assert.equal(s.posts.length,0);assert.equal(s.env.streamStatus.value,'waiting')
 assert.equal(s.env.streamInfo.value.streamKey,'new?sign=1')
 c.beginObsSync();s.env.accountStore.userInfo.userID=202;await vue.nextTick()
 await s.ticks.at(-1)();assert(!s.env.streamInfo.value);assert(!c.waitingForObs.value);assert.equal(s.posts.length,0)
})
test('V03 / 04 06 就绪后公开开播请求仅一次，状态确认与管理页跳转',async()=>{
 const c=creator(),s=c.fake
 await c.getStreamInfo();await settle()
 s.channel='updated';await c.refreshStreamInfo()
 c.beginObsSync();assert(c.waitingForObs.value)
 await s.ticks.at(-1)();assert.equal(s.posts.length,0)
 s.ready=true;await s.ticks.at(-1)();await settle();await s.ticks.at(-1)();await settle()
 assert.deepEqual(s.names,['updated','updated'],'成功开播后旧回调不应继续检查转码')
 assert.deepEqual(s.posts,[{title:'试播',categoryID:12,subCategoryID:17,coverFile:s.env.basicForm.cover,streamName:'updated',portrait:false}])
 assert.equal(s.started[0][0],'live900')
 assert.deepEqual(s.confirmedRoom,['101','live900'])
 assert.deepEqual(s.redirects,['/live/manage/live900'])
})
test('V04 / 04 06 90 秒到期、离页、缺标题、非 JPEG、手动开播失败与恢复',async()=>{
 const c=creator(),s=c.fake
 await c.getStreamInfo();await settle();c.beginObsSync()
 assert.equal(s.timers[0].t,90000);s.timers[0].f()
 s.ready=true;await s.ticks[0]();await settle();assert.equal(s.posts.length,0)
 s.env.route.path='/home';c.beginObsSync();await settle();assert.equal(s.posts.length,0)
 s.env.route.path='/live/create'
 const b=s.env.basicForm,original={...b}
 for(const change of [{title:' '},{category:[]},{cover:'data:image/png;base64,xxxx'},{cover:''}]){
  Object.assign(b,original,change);await c.startLive();assert.equal(s.posts.length,0)
 }
 Object.assign(b,original);s.fail=true;await c.startLive()
 assert.equal(s.env.startLiveStatus.value.type,'error');assert(!s.started.length)
 s.fail=false;await c.startLive();assert.equal(s.started.length,1)
})
test('第三轮 · 不明回执后重试须明确确认，旧确认不能提交已修改的表单',async()=>{
 const c=creator(),s=c.fake
 await c.getStreamInfo();await settle()
 s.ready=true;await s.ticks.at(-1)()
 s.invalidReply=true;await c.requestManualStart()
 assert.equal(s.posts.length,1);assert(!s.started.length)
 assert.match(s.env.startLiveStatus.value.message,/有效回执/)
 c.requestManualStart();assert.equal(s.posts.length,1)
 s.env.basicForm.title='修改标题'
 await s.confirm();assert.equal(s.posts.length,1)
 s.invalidReply=false;c.requestManualStart()
 assert.equal(s.posts.length,1);await s.confirm();assert.equal(s.posts.length,2)
 assert.equal(s.started.length,1)
})
test('第三轮 · 只读核验找回场次后直接进入管理页，不用草稿覆盖实际直播信息',async()=>{
 const c=creator(),s=c.fake
 await c.getStreamInfo();await settle();s.ready=true;s.recovered=true
 await s.ticks.at(-1)();await c.requestManualStart()
 assert.deepEqual(s.started,[['live900',undefined]])
 assert.deepEqual(s.redirects,['/live/manage/live900'])
 await c.requestManualStart();assert.equal(s.posts.length,1)
})
test('V05 / 07 47 编辑直播与下播的确认、取消、失败和完播统计',async()=>{
 const requests=[],drafts=[]
 let confirmation=false,ok=true,stops=0
 const env={isMyRoom:vue.ref(true),roomCover:vue.ref(''),actionContext:vue.ref('101-L1'),currentRoomId:vue.ref('101'),
  roomStore:{updateRoomSettings(){}},fresh:k=>k==='101-L1',ownsStream:()=>true,liveStore:{liveId:'L1',handleLiveStop:()=>stops++},getApiBase:()=> 'http://localhost:1',
  window:{electronApi:{popup:{confirm:async()=>({result:confirmation})}}},MessagePlugin:messages(),
  editForm:vue.ref({title:'更新',cover:'data:image/jpeg;base64,/9j/'}),editDialogVisible:vue.ref(true),
  editFormRef:vue.ref({validate:()=>true}),liveStatus:vue.ref('live'),obsStarted:vue.ref(false),summaryData:vue.ref(null),
  summaryOverlayVisible:vue.ref(false),summaryLoading:vue.ref(false),syncCreateDraft:(...a)=>drafts.push(a),
  fetch:async(url,init)=>{requests.push([new URL(url).pathname,init?.method,init?.body&&JSON.parse(init.body)]);return {json:async()=>({success:ok,data:{likeCount:33}})}}}
 const s=extract('pages/LiveManagePage.vue',[['let stopping=false', 'async function sendMessage()']],'toggleLive,confirmEditInfo,updateRoomInfo',env)
 await s.confirmEditInfo();await s.toggleLive();assert.equal(requests.length,0)
 confirmation=true;await s.updateRoomInfo('标题','data:image/png;base64,xx');assert.equal(requests.length,0)
 await s.confirmEditInfo();assert.deepEqual(requests[0],['/api/acfun/live/update','PUT',{title:'更新',coverFile:env.editForm.value.cover,liveId:'L1'}])
 assert.equal(drafts.length,1)
 ok=false;await s.toggleLive();assert.equal(stops,0)
 ok=true;await s.toggleLive();assert.equal(stops,1);assert.equal(env.summaryData.value.likeCount,33)
 assert.deepEqual(requests.at(-2),['/api/acfun/live/stop','POST',{liveId:'L1'}])
})

async function hostFixture(t){
 const auth=new EventEmitter(),app=new EventEmitter(),root=dir(),calls=[],links=[],out=[]
 const tokenInfo={userID:101,deviceID:'fixture',serviceToken:'example',cookies:['test=local']}
 let handler,level=1,room='active',connected=true,polls=0
 const http={
  getValidatedTokenInfo:()=>({tokenInfo}),getAuthHeader:()=>({userID:101}),
  get:async url=>url.includes('getLiveCutInfo')?
    {success:true,data:{result:0,liveCutStatus:level,liveCutUrl:'https://example.invalid/clip'}}:
    {success:true,data:{result:0,rankList:[{userId:44,nickname:'守护',friendshipDegree:950,level:6}]}},
  post:async(url,params)=>{
   const key=new URL(url).pathname
   calls.push({key,params})
   const ok=data=>({success:true,data})
   if(key.includes('token/get'))return ok({result:0,'acfun.midground.api':'local-only'})
   if(key.includes('updateLiveCut'))level=JSON.parse(params).status
   if(key.toLowerCase().includes('livecut'))return ok({result:0,liveCutStatus:level})
   if(key.includes('watchingList'))return ok({result:1,data:{list:[
     {userId:8,nickname:'观众',managerType:'NORMAL',displaySendAmount:'630',badge:JSON.stringify({medalInfo:{uperId:101,level:6}})},
     {userId:9,nickname:'隐去',managerType:'NORMAL',anonymousUser:true,displaySendAmount:'40'},
     {userId:22,nickname:'贡献者',displaySendAmount:'1.1万'}]}})
   if(key.includes('endSummary'))return ok({result:1,data:{liveDurationMs:'80012',watchCount:'125',likeCount:'61',giftCount:'2',diamondCount:'720',bananaCount:'19'}})
   if(key.includes('startPlay'))return ok({result:1,data:{adaptiveManifest:JSON.stringify({adaptationSet:[{duration:99,representation:[{url:'https://example.invalid/replay.m3u8',width:1280,height:720}]}]})}})
   if(key.includes('gift/list'))return ok({result:1,data:{giftList:[{giftId:887,giftName:'测试礼物',giftPrice:733,payWalletType:1}]}})
   return ok({result:1,data:{list:[{userId:8,nickname:'房管',online:true}],kickSucc:true}})
  }
 }
 const api={}
 for(const name of ['Live','Manager','Badge','Gift','Replay','Danmu']){
  const C=require(path.join(sdk,name+'Service.js'))[name+'Service']
  // Only the transport is replaced. Use the same compiled service methods as the client.
  api[name.toLowerCase()]=Object.assign(Object.create(C.prototype),{httpClient:http})
 }
 Object.assign(auth,{getTokenInfo:async()=>tokenInfo,isAuthenticated:()=>connected,getApiInstance:()=>api})
 Object.assign(app,{getPath:()=>root,getAppPath:()=>base})
 const wc={isDestroyed:()=>false,mainFrame:{},send:(name,event,payload)=>out.push([event,payload])}
 const ipc={sender:wc,senderFrame:wc.mainFrame}
 const server=require('node:net').createServer().listen(0,'127.0.0.1')
 await once(server,'listening');process.env.ACL_TEST_PORT=String(server.address().port)
 server.close();await once(server,'close')
 const inst=install({tokenManager:auth,roomManager:{getRoomInfo:()=>({liveId:room,status:'open'}),getAllRooms:()=>[],reconnectRoom:async()=>true},peachGiftMonitor:{getStatus:()=>({enabled:true,pollIntervalSec:65}),pollNow:async force=>{assert(force);polls++;return {newCount:2}}},getMainWindow:()=>({webContents:wc}),electron:{app,shell:{openExternal:url=>links.push(new URL(url))},ipcMain:{handle:(name,f)=>handler=f,removeHandler:()=>{}}}})
 t.after(()=>app.emit('before-quit'))
 await inst.ready;await settle()
 const state=()=>handler(ipc,'state')
 const call=async(k,value={})=>{const {version,epoch}=await state();return handler(ipc,k,{version,epoch,...value})}
 const emit=(event_type,content='',user_id=8,raw={},room_id='101')=>inst.receive({event_type,room_id,user_id:String(user_id),user_name:'用户'+user_id,content,raw,ts:Date.now()})
 return {emit,state,call,calls,links,out,handler,ipc,api,polls:()=>polls,logout(){connected=false;auth.emit('logout')},login(uid){connected=true;tokenInfo.userID=uid;auth.emit('loginSuccess',{tokenInfo})}}
}
test('V06 / 01 10 11 13 40 暂存两账号、采集切换、重连、发言表单、排练、手查与迟到数据',async t=>{
 const {emit,state,call,calls,links,logout,login,polls}=await hostFixture(t)
 assert.equal((await state()).owner,'101')
 const old=await state()
 await call('send',{value:'本地样本'})
 assert.equal(new URLSearchParams(calls.at(-1).params).get('content'),'本地样本')
 assert.equal(new URLSearchParams(calls.at(-1).params).get('liveId'),'active')
 await call('config',{value:{room:'202'}})
 emit('danmaku','房间 A')
 emit('danmaku','房间 B',8,{},'202')
 await call('reconnectRoom');await call('reconnectWeb')
 assert.deepEqual((await state()).lines.map(x=>x.message),['房间 B'])
 await call('openRoom');assert.equal(links.pop().pathname,'/live/202')
 const gift={count:66,messageKey:'once',peachSource:'homepage_gift_message'}
 emit('gift','',8,gift);emit('gift','',8,gift)
 await call('sample',{n:520})
 assert.equal((await state()).goal.todayRealCount,66)
 assert.equal((await state()).monitor.pollIntervalSec,65)
 assert.match(await call('poll'),/2/);assert.equal(polls(),1)
 logout();await assert.rejects(call('poll'));login(303);await settle()
 assert.equal((await state()).owner,'303');assert.equal((await state()).goal.todayRealCount,0)
 await assert.rejects(call('send',{value:'过期消息',version:old.version,epoch:old.epoch}))
 login(101);await settle();assert.equal((await state()).goal.todayRealCount,66)
})
test('V07 / 09 13 剪辑读取、关闭、重新允许和授权入口，平台响应在本地生成',async t=>{
 const {call,links}=await hostFixture(t)
 assert.equal((await call('clip')).canCut,true)
 await call('clip',{value:false});assert.equal((await call('clip')).canCut,false)
 await call('clip',{value:true});assert.equal((await call('clip')).canCut,true)
 await call('clipEditor');assert.equal(links.length,1)
 assert.equal(links[0].origin,'https://onvideoapi.kuaishou.com');assert.equal(links[0].pathname,'/rest/infra/sts')
})
test('V08 / 14 15 SDK 观众匿名、房管标记、贡献榜、推送优先、守护亲密度',async t=>{
 const {emit,call}=await hostFixture(t)
 const a=await call('audience',{kind:'online'})
 assert.equal(a[0].level,6);assert(a[0].manager)
 assert.equal(a[1].uid,'');assert(!a[1].manager);assert(!JSON.stringify(a[1]).includes('隐去'))
 assert.equal((await call('audience',{kind:'top'}))[0].uid,'22')
 emit('topUsers','',8,{data:[{userInfo:{userID:16,nickname:'实时贡献'},displaySendAmount:'500'}]})
 assert.equal((await call('audience',{kind:'top'}))[0].uid,'16')
 const g=await call('audience',{kind:'guard'});assert.equal(g[0].experience,950);assert.equal(g[0].uid,'44')
})
test('V09 / 23 房管读取增删、主页、本人房间踢出请求及跨房间保护',async t=>{
 const {call,calls,links}=await hostFixture(t)
 assert.equal((await call('managers'))[0].userId,'8')
 for(const k of ['add','remove','kick'])await call(k,{uid:'8'})
 assert.equal(new URLSearchParams(calls.at(-1).params).get('kickedUserId'),'8')
 await call('profile',{uid:'8'});assert.equal(links[0].pathname,'/u/8')
 await call('config',{value:{room:'202'}})
 const count=calls.length;await assert.rejects(call('kick',{uid:'8'}));assert.equal(calls.length,count)
})
test('V10 / 46 47 旧直播列表合并、播放清单、统计六字段和复盘入口',async t=>{
 const {state,call,links}=await hostFixture(t)
 await call('records',{value:[{liveID:'L178',time:'练习'},{liveID:'L178'},{liveID:'../invalid'}]})
 assert.equal((await state()).records.length,1)
 assert.equal((await call('replay',{id:'L178'})).url,'https://example.invalid/replay.m3u8')
 assert.deepEqual(await call('summary',{id:'L178'}),{watchCount:125,likeCount:61,liveDurationMs:80012,giftCount:2,diamondCount:720,bananaCount:19})
 await call('recap');assert.equal(links[0].pathname,'/rank/u/101')
})
test('V11 / 59 真实 SDK 礼物编号、错礼物、票权消耗、重复投票与重获资格',async t=>{
 const {state,call,emit}=await hostFixture(t)
 const list=await call('gifts',{details:true})
 assert.equal(list[0].giftID,887);assert.equal(list[0].giftId,887)
 await call('game',{name:'vote',value:{title:'选择',options:['甲','乙'],gift:list[0].giftName,unique:false}})
 const gift=name=>emit('gift','',8,{giftDetail:{giftName:name,giftId:887,price:733},count:1})
 const vote=()=>emit('danmaku','投票@乙')
 gift('其他');vote();gift('测试礼物');vote();vote()
 assert.equal((await state()).games.vote.options[1].votes,1)
 gift('测试礼物');vote();assert.equal((await state()).games.vote.options[1].votes,2)
})

test('V12 / 54 63 点歌反馈按开关发送，指定下一首、全局冷却、关闭后停止回复',async t=>{
 const {emit,state,call,calls,out}=await hostFixture(t)
 const game=(name,value)=>call('game',{name,value})
 await call('config',{value:{songCooldown:0,skipCooldown:60,skipSong:true,songKeyword:'点歌'}})
 await game('accept',{enabled:true})
 emit('danmaku','点歌@原曲',8)
 await settle()
 assert.equal(calls.length,0)
 await game('feedback',{enabled:true})
 emit('danmaku','点歌@别人的歌',17);emit('danmaku','点歌@我的歌',8)
 await settle()
 const songs=(await state()).games.songs
 assert.equal(songs.length,3)
 assert.equal(calls.length,1)
 assert.match(new URLSearchParams(calls[0].params).get('content'),/已加入/)
 await game('song',{id:songs[0].id,op:'播放'})
 emit('danmaku','@切歌@',8);emit('danmaku','@切歌@',17)
 assert.equal(out.filter(x=>x[0]==='skip').length,1)
 assert.equal(out.find(x=>x[0]==='skip')[1].nextId,songs[2].id)
 assert.match((await state()).games.result,/冷却/)
 await game('accept',{enabled:false})
 assert(!(await state()).games.feedback)
 await call('config',{value:{room:'202'}})
 emit('danmaku','点歌@原房间',8)
 assert.equal((await state()).games.songs.length,0)
})
test('V13 / 63 公告保存、周期边界、停止、切房与重开不主动发言',()=>{
 const root=dir(),sent=[]
 const e=new Studio(root,(k,d)=>{if(k==='notice')sent.push(d.value)})
 e.switchOwner('101')
 e.update({forms:{notice:{value:'晚安',interval:12}}})
 const start=()=>e.game('notice',{value:'晚安',interval:12})
 start()
 const now=Date.now
 let time=e.games.notice.next
 try{
  Date.now=()=>time-1;e.tick();assert.equal(sent.length,0)
  Date.now=()=>time;e.tick();e.tick();assert.equal(sent.length,1)
  time+=12000;e.tick();assert.equal(sent.length,2)
  e.game('notice',{value:''});time+=12000;e.tick();assert.equal(sent.length,2)
  start();e.update({room:'202'});time+=12000;e.tick();assert.equal(sent.length,2)
 }finally{Date.now=now}
 const restored=new Studio(root);restored.switchOwner('101')
 assert.equal(restored.config.forms.notice.value,'晚安')
 assert(!restored.games.notice)
})
test('V14 / 37 39 讯飞请求格式、发音人、语速、分片音频、异常回执和缺失参数',async t=>{
 const original=global.WebSocket,opts={apiKey:'fixture',apiSecret:'fixture',appID:'local',voiceName:'xiaoyan'}
 let packet,reject=false,closed=0
 t.after(()=>{global.WebSocket=original})
 global.WebSocket=class{
  constructor(){queueMicrotask(()=>this.onopen())}
  send(text){packet=JSON.parse(text);if(reject){this.onmessage({data:'{"code":100}' });return}
   for(const status of [1,2])this.onmessage({data:JSON.stringify({code:0,data:{audio:Buffer.from('片'+status).toString('base64'),status}})})
  }
  close(){closed++}
 }
 assert.throws(()=>synth(null,'test',1))
 const result=await synth(opts,'本地测试',1.4)
 assert.equal(packet.business.vcn,opts.voiceName)
 assert.equal(packet.business.speed,70)
 assert.equal(Buffer.from(packet.data.text,'base64').toString(),'本地测试')
 assert.equal(Buffer.from(result.split(',')[1],'base64').toString(),'片1片2')
 reject=true;await assert.rejects(synth(opts,'失败',1));assert.equal(closed,2)
})
test('V15 / 51 官方地址的房间选择、三套主题、头像及粉丝牌参数全部组合',()=>{
 const values={uid:vue.ref(''),theme:vue.ref(''),avatar:vue.ref(false),club:vue.ref(false)}
 const field=(_,k)=>values[k]
 const {officialUrl}=extract('pages/StudioGames.vue',[['const officialUid=','const gifts=']],'officialUrl',{field,state:vue.ref({room:'202'})})
 for(const uid of ['','101'])for(const theme of ['default','hanyi','lanting'])for(const avatar of [true,false])for(const club of [true,false]){
  Object.assign(values.uid,{value:uid});values.theme.value=theme;values.avatar.value=avatar;values.club.value=club
  const url=new URL(officialUrl.value);assert.equal(url.pathname,'/room/'+(uid||'202'))
  assert.equal(url.searchParams.get('theme'),theme)
  assert.equal(url.searchParams.get('showAuthorclubOnly'),String(club));assert.equal(url.searchParams.get('showAvatar'),String(avatar))
 }
 values.uid.value='invalid';assert.equal(officialUrl.value,'')
})
test('V16 / 08 OBS 已连接时拒绝误接管，接管中切换账号不写入服务或开推',async()=>{
 const commands=[];let valid=true
 class Stub{
  async connect(){}
  async disconnect(){commands.push('disconnect')}
  async call(cmd){commands.push(cmd);if(cmd==='StopStream')valid=false;return {outputActive:true}}
 }
 const run=takeover=>require('./native/services.cjs').obs(Stub,'ws://127.0.0.1','start',{takeover,url:'rtmps://test.invalid',key:'fixture'},()=>valid)
 await assert.rejects(run(false))
 await assert.rejects(run(true))
 assert.deepEqual(commands,['GetStreamStatus','disconnect','GetStreamStatus','StopStream','disconnect'])
})

async function prepared(){
 const c=creator()
 c.fake.env.cascaderOptions.value=[{value:12,children:[{value:17}]}]
 await c.getStreamInfo();await settle()
 return c
}
test('OBS 联动在同账号轮询后保留确认与等待状态，切换端口时撤销',async()=>{
 const c=await prepared(),s=c.fake,stage=s.env.studioState
 const refresh=()=>{stage.value={...stage.value,metrics:{count:1}}}
 c.quick(false);refresh();await s.confirm()
 assert.deepEqual(s.actions,[['obs','check'],['obs','setup']])
 c.quick(true);await s.confirm();await settle()
 assert(c.waitingForObs.value)
 refresh();assert(c.waitingForObs.value)
 stage.value={...stage.value,config:{obsUrl:'ws://127.0.0.1:4466'}}
 assert(!c.waitingForObs.value)
 s.ready=true;await s.ticks.at(-1)();await settle();assert.equal(s.posts.length,0)
})
test('F6 自动配置独立执行，明确确认前不联系 OBS，不开播',async()=>{
 const c=await prepared(),s=c.fake;c.quick(false);assert.deepEqual(s.actions,[])
 await s.confirm();assert.deepEqual(s.actions,[['obs','check'],['obs','setup']]);assert(!s.posts.length&&!c.waitingForObs.value)
})
test('R2 创建页识别结构化的空闲状态，已匹配时提示跳过写入',async()=>{
 const c=await prepared(),s=c.fake
 s.status={ok:true,active:false,recording:true,detail:'正在录制'}
 s.reply={ok:true,unchanged:true}
 c.quick(false);await s.confirm()
 assert.deepEqual(s.actions,[['obs','check'],['obs','setup']])
 assert.match(c.quickStage.value,/跳过重复写入/);assert(!s.posts.length&&!c.waitingForObs.value)
})
test('R2 创建页遇到重连、未确认或连接错误时保留原设置并说明原因',async()=>{
 for(const [status,expected] of [[{ok:true,active:true},/推流或重连/],[{ok:true},/无法确认/],[{ok:false,detail:'核对服务器密码'},/核对服务器密码/]]){
  const c=await prepared(),s=c.fake
  s.status=status;c.quick(true);await s.confirm()
  assert.deepEqual(s.actions,[['obs','check']]);assert.match(c.quickStage.value,expected)
  assert(!s.env.obsStarted.value&&!c.waitingForObs.value&&!s.posts.length)
 }
})
test('R2 创建页不接受错误或不完整的操作回执，绝不提交开播',async()=>{
 for(const start of [false,true])for(const reply of [{ok:false,detail:'回读不一致'},null,{invalid:true}]){
  const c=await prepared(),s=c.fake
  s.reply=reply;c.quick(start);await s.confirm()
  assert.match(c.quickStage.value,/回读不一致|操作未确认/)
  assert(!s.env.obsStarted.value&&!c.waitingForObs.value&&!s.posts.length)
 }
})
test('R2 OBS 启动后平台会话失效，提示核对输出并取消自动开播',async()=>{
 const c=await prepared(),s=c.fake
 s.expired=true;c.quick(true);await s.confirm();await settle()
 assert.equal(s.env.streamStatus.value,'error');assert(!c.waitingForObs.value)
 assert.match(c.quickStage.value,/OBS 可能仍在推流/)
 s.confirm=null;c.quick(true);assert(!s.confirm&&!s.posts.length)
})
test('F6 一键开播只用新信号，重复回调不重复提交，成功留恢复点',async()=>{
 const c=await prepared(),s=c.fake;c.quick(true);const f=s.confirm
 await Promise.all([f(),f()]);await settle()
 assert.deepEqual(s.actions,[['obs','check'],['obs','start']]);assert.equal(s.posts.length,0)
 s.ready=true;await s.ticks[0]();await settle();assert.equal(s.posts.length,0)
 await s.ticks.at(-1)();await settle();assert.equal(s.posts.length,1)
 assert.deepEqual(s.actions.at(-1),['recovery',undefined])
})
test('F6 不接管已有推流，过期信息和无效标题阻止写 OBS',async()=>{
 const c=await prepared(),s=c.fake;s.status='OBS 正在推流';c.quick(true);await s.confirm()
 assert.equal(s.actions.length,1);s.confirm=null;s.env.basicForm.title='';c.quick(true);assert(!s.confirm)
 s.env.streamInfo.value.expiresAt=1;c.quick(false);assert(!s.confirm);assert(!s.posts.length)
})
test('F6 切账号、手动方式、取消和超时均撤销开播意图',async()=>{
 for(const k of ['account','mode','cancel','timeout']){
  const c=await prepared(),s=c.fake
  c.quick(true);await s.confirm();await settle();assert(c.waitingForObs.value)
  if(k==='account')s.env.accountStore.userInfo.userID=201
  if(k==='mode')s.env.pilot.flow='manual'
  if(k==='cancel')c.stopQuick()
  if(k==='timeout')s.timers.at(-1).f()
  s.ready=true;await s.ticks.at(-1)();await settle()
  assert(!c.waitingForObs.value);assert.equal(s.posts.length,0)
 }
})

test('第三轮 · 转码占位行不能点亮按钮或触发自动开播，清晰度就绪才允许提交',async()=>{
 const c=await prepared(),s=c.fake
 c.beginObsSync()
 for (const row of [null,{},false,{resolution:0},{resolution:'0x0'},{resolution:'  '},{resolution:'unknown'},{resolution:{width:1280}},{resolution:'1280x0'},{resolution:'url?key=123'}]) {
  s.rows=[row];await s.ticks.at(-1)();await settle()
  assert.equal(s.env.streamStatus.value,'connecting')
  await c.requestManualStart();assert.equal(s.posts.length,0);assert(c.waitingForObs.value)
 }
 s.rows=[{}, {resolution:'1280×720'}]
 await s.ticks.at(-1)();await settle()
 assert.equal(s.posts.length,1);assert.equal(s.posts[0].streamName,'old')
 assert.equal(s.requests.filter(x=>x==='stream-settings').length,1)
 assert(!s.requests.includes('stream-url'))
})
test('第三轮 · 新配置完整时不读取旧场次，检查、OBS 和开播使用同一份配置',async()=>{
 const c=creator(),s=c.fake
 s.direct=true;s.channel='fresh';s.ready=true
 await c.refreshStreamInfo();await settle();await s.ticks.at(-1)()
 assert.equal(s.synced[0].streamKey,'fresh?sign=1')
 assert.equal(s.names[0],'fresh');await c.requestManualStart()
 assert.equal(s.posts[0].streamName,'fresh')
 assert(!s.requests.includes('user-info'));assert(!s.requests.includes('stream-url'))
})
test('第三轮 · 备用回包中明确提供的流名优先，拒绝拼接残缺地址和旧密钥',async()=>{
 const c=creator(),s=c.fake
 s.direct=true;s.settings={streamName:'stale',streamPushAddress:[]}
 s.fallback={rtmpUrl:'rtmp://demo.invalid/app',streamKey:'signed?abc=a/b',streamName:'fallback-id'}
 await c.refreshStreamInfo();await settle();await s.ticks.at(-1)()
 assert.equal(s.names[0],'fallback-id')
 assert.equal(s.synced[0].streamKey,'signed?abc=a/b')
 s.fallback={rtmpUrl:'rtmp://demo.invalid/live'}
 await c.refreshStreamInfo()
 assert(!s.env.streamInfo.value);assert(!s.env.transcodeStreamName.value);assert(s.env.streamError.value)
})
test('第三轮 · 无法识别的转码内容不能回显，推流中断撤销按钮状态',async()=>{
 for (const [value,label] of [['1920X1080','1920 × 1080'],['720P','720P'],['4K','4K'],['640*480','640 × 480'],['1280 × 720','1280 × 720'],[720,'720'],['rtmp://host/123','']]){
  assert.equal(address.signalResolution([{resolution:value}]),label)
 }
 const c=await prepared(),s=c.fake
 s.ready=true;await s.ticks.at(-1)();assert.equal(s.env.streamStatus.value,'streaming')
 s.ready=false;await s.ticks.at(-1)();await c.requestManualStart()
 assert.equal(s.posts.length,0);assert.equal(s.env.streamStatus.value,'connecting')
})
test('第三轮 · 忽略空地址，完整保留签名，拒绝网页地址和无法确定的密钥',()=>{
 const f=address.streamTarget
 assert.deepEqual(f({streamName:'abc',streamPushAddress:[null,'','rtmps://x.invalid/live/abc?sign=a/b?d=2']}),{server:'rtmps://x.invalid/live',key:'abc?sign=a/b?d=2',streamName:'abc'})
 assert.deepEqual(f({rtmpServer:'rtmp://x.invalid/live',streamKey:'abc?s=1'}),{server:'rtmp://x.invalid/live',key:'abc?s=1',streamName:'abc'})
 for(const item of [{streamPushAddress:['https://x.invalid/live/abc']},{streamName:'stale'},{streamPushAddress:['rtmp://x.invalid/live/']},{streamPushAddress:['rtmp://x.invalid/live']},{streamPushAddress:['rtmp://x.invalid/live/?k=1']}])assert.equal(f(item),null)
})
