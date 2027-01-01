const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{EventEmitter,once}=require('node:events')
const {Studio,types,rulesFrom,SKIN_PACKS,settings,styles}=require('./native/engine.cjs')
const {migrate,obs}=require('./native/services.cjs')
const {pack,unpack}=require('./native/backup.cjs')
const {install}=require('./native/host.cjs')
function dir(){return fs.mkdtempSync(path.join(os.tmpdir(),'studio-check-'))}
const account='1001'
function setup(){const e=new Studio(dir());e.switchOwner(account);return e}
function emit(e,kind='danmaku',content='',uid='74',raw={},room=e.room){
 return e.receive({room_id:room,user_id:uid,user_name:'观众'+uid,event_type:kind,ts:Date.now(),content,raw})
}
function peach(e,n,key,uid='74',room=e.room){
 return emit(e,'gift','',uid,{count:n,peachSource:'homepage_gift_message',messageKey:key},room)
}

const {archive,decode,merge}=require('./native/archive.cjs')
const root=process.env.CU_HOST?path.join(process.env.CU_HOST,'dist/win-unpacked/resources/app'):__dirname
const Zip=require('node:module').createRequire(path.join(root,'packages/main/package.json'))('adm-zip')
const settle=()=>new Promise(r=>setImmediate(r))
test('P01 separate desktop filters, block rules, repeat merge and sync',()=>{
 const e=setup()
 e.update({combineGift:true,words:['隐藏'],local:{combineGift:false,blockWords:false}})
 peach(e,10,'k');peach(e,56,'b');emit(e,'danmaku','隐藏')
 assert.equal(e.publicData().lines.length,1)
 assert.equal(e.publicData().lines[0].count,66)
 assert.deepEqual(e.publicData(true).lines.map(x=>x.count),[10,56,1])
 e.update({local:null});emit(e,'danmaku','隐藏')
 assert.equal(e.publicData(true).lines.length,2)
 const reloaded=new Studio(e.root)
 reloaded.switchOwner(account);assert.equal(reloaded.config.local,null)
})
test('P02 SC rules, 19 backgrounds, preserving position, selection, refill and timeout',()=>{
 const effects=require('./native/lib/effects.json')
 assert.equal(Object.keys(effects).length,19)
 assert.deepEqual(Object.keys(effects),Object.keys(require('./native/lib/labels.json')))
 for(const v of Object.values(effects)){assert(v.html);assert.doesNotMatch(v.css,/\[data-v-/)}
 const e=setup()
 peach(e,10,'a','1');peach(e,66,'b','2');peach(e,233,'c','3');peach(e,56,'d','1')
 assert.deepEqual(e.publicData().cards.map(x=>x.uid),['3','2'])
 const card=e.publicData().capsules[0];assert.equal(card.amount,66)
 e.card({id:card.id,cmd:'show'});assert.equal(e.publicData().cards[0].uid,'1')
 e.card({id:card.id,cmd:'hide'});assert.deepEqual(e.publicData().cards.map(x=>x.uid),['3','2'])
 e.cards[0].end=1;assert.equal(e.publicData().cards.length,1)
})
test('P03 sequential speech with emoji removal, pure emoji suppression and one watched arrival per room',()=>{
 const e=setup(),parts=[],arrival=[]
 e.signal=(k,d)=>{if(k==='speak')parts.push(d);if(k==='arrival')arrival.push(d)}
 e.update({watched:['74'],tts:true,emotes:[{key:'[笑]',value:'a.png'}],wordMute:['跳过'],chains:{danmaku:[
  {type:'variable',value:'getNickName'},{type:'text',value:'说'}, {type:'voice',value:'a.mp3'}, {type:'variable',value:'getContent'}
 ]}})
 emit(e,'danmaku','[笑]');emit(e,'danmaku','跳过');emit(e,'danmaku','[笑]你好')
 assert.equal(parts.length,1);assert.deepEqual(parts[0].parts,[{text:'观众74说'},{audio:'a.mp3'},{text:'你好'}])
 emit(e,'enter');emit(e,'enter');assert.deepEqual(arrival,['观众74'])
 e.update({room:'1234'});emit(e,'enter');assert.equal(arrival.length,2)
})
test('P04 v1 ZIP library, rule link, voice chain, asset remapping, account exclusion',()=>{
 const e=setup(),z=new Zip(),f=path.join(e.root,'backup.zip')
 const theme={background:{backgroundDynamic:'peachSupreme',backgroundImage:'/configFiles/images/old.png'}}
 const old={toolBox:{robotSetting:{enable:[1000],rules:{1000:[{type:'voice',value:'/configFiles/voices/test.wav'}]}}},
 common:{superChat:{rules:[{triggerValue:520,listDuration:300000,themeID:'abc',theme}]},cookie:'secret'}}
 z.addFile('config.json',Buffer.from(JSON.stringify(old)))
 z.addFile('superchat.json',Buffer.from(JSON.stringify({list:[{id:'abc',label:'星辉',value:theme}]})))
 z.addFile('images/old.png',Buffer.from('image'))
 z.addFile('voices/test.wav',Buffer.from('audio'));z.writeZip(f)
 const result=unpack(Zip,e,f).config
 assert.equal(result.rules[0].themeName,'星辉');assert.equal(result.rules[0].seconds,300)
 assert.equal(result.themes[0].theme.background.backgroundDynamic,'peachSupreme')
 for(const url of [result.themes[0].theme.background.backgroundImage,result.chains.danmaku[0].value]){
   assert.match(url,/^\/assets\//);assert(fs.existsSync(path.join(e.dir,url)))
 }
 assert(!JSON.stringify(result).includes('secret'))
})
test('P05 v1 archive, test removal, duplicate and conflict protection with UID guard',()=>{
 const e=setup(),z=new Zip(),file=path.join(e.root,'archive.zip')
 const row={dedupKey:'first',sendTime:Date.now(),senderUserId:234,senderNickname:'橘子',peachCount:66}
 z.addFile('config/peach-history.json',Buffer.from(JSON.stringify([row,row,{...row,dedupKey:'test:a'}])))
 z.addFile('config/recordList.json',Buffer.from(JSON.stringify([{liveID:'room-A',time:'开播时间'}])))
 z.writeZip(file)
 const src=decode(file,Zip)
 merge(e,src);merge(e,src)
 assert.equal(e.meta.history.length,1);assert.equal(e.meta.records.length,1)
 assert.equal(e.goal.getSnapshot().todayRealCount,66)
 peach(e,66,'first');assert.equal(e.goal.getSnapshot().todayRealCount,66)
 const out=archive(e),copy=setup()
 peach(copy,10,'existing');merge(copy,out);assert.equal(copy.goal.getSnapshot().todayRealCount,10)
 assert.throws(()=>merge(copy,{...out,owner:'555'}),/UID/)
 e.stream('x',true);assert.throws(()=>merge(e,src),/下播/)
 e.stream('x',false);const other=setup();merge(other,archive(e));merge(other,archive(e))
 assert.equal(other.goal.getSnapshot().streamHistory.length,1)
})
test('P06 numbered music search, no debit for failed check, query, ticket, skip to requested track',async()=>{
 const e=setup(),events=[]
 e.update({songApi:'http://localhost:3000',songPrice:10,songCooldown:0,skipSong:true,switchTicket:true})
 e.game('accept',{enabled:true});e.game('feedback',{enabled:true})
 e.signal=(k,v)=>events.push([k,v])
 e.resolveMusic=async (api,op,id)=>{
   if(op==='search')return [{title:'不可播放',artist:'A',id:'1'},{title:'练习曲',artist:'B',id:'2'}]
   if(id==='1')throw Error('unavailable')
   return true
 }
 peach(e,20,'a');emit(e,'danmaku','点歌@练习');await settle()
 assert.equal(e.credits.get('74'),20);assert.equal(e.games.songs.length,0)
 emit(e,'danmaku','查歌@练习');await settle();assert.equal(e.games.matches.length,2)
 assert.equal(e.credits.get('74'),20)
 e.game('addSong',{title:'开场曲'});e.game('song',{op:'播放',id:e.games.songs[0].id})
 emit(e,'danmaku','点歌@练习#2');await settle();assert.equal(e.credits.get('74'),10)
 const track=e.games.songs[1];assert.equal(track.trackId,'2')
 emit(e,'danmaku','@切歌@');assert.equal(e.credits.get('74'),0)
 assert.equal(events.find(([k])=>k==='skip')[1].nextId,track.id)
 assert(events.some(([k])=>k==='feedback'))
})
test('P07 ignore pending requests from former room and disabled request session',async()=>{
 for(const end of [e=>e.update({room:'901'}),e=>e.switchOwner('222'),e=>e.game('accept',{enabled:false}),e=>e.game('clearSongs')]){
  let done
  const e=setup();e.update({songApi:'http://localhost:3000'})
  e.game('accept',{enabled:true});e.game('feedback',{enabled:true})
  e.resolveMusic=()=>new Promise(res=>{done=res})
  const events=[];e.signal=k=>events.push(k)
  emit(e,'danmaku','编号点歌@123');end(e);done('ok');await settle()
  assert(!events.includes('feedback'));assert.equal(e.games.songs.length,0)
 }
})
test('P08 draw with room medal, partial keyword, timed elimination, redraw and public privacy',()=>{
 const e=setup()
 e.game('draw',{keyword:'来',seconds:50,battle:true,medal:true,contains:true,count:1})
 for(const uid of ['1','2','3','4','5','5'])emit(e,'danmaku','我来',uid,{userInfo:{medal:{level:1,uperID:uid==='1'?'99':account}}})
 assert.equal(e.entries.size,4)
 e.games.draw.until=0;e.tick();assert(e.games.draw.round)
 e.game('round',{n:2});assert.equal(e.entries.size,2)
 e.game('finish');assert.equal(e.games.draw.selected.length,1)
 e.game('redraw');assert.equal(e.games.draw.winners.length,1)
 assert(!e.publicData().draw.selected)
})
test('P09 independent countdown and stopwatch pause, resume and reset',()=>{
 const e=setup(),run=(op,mode='down')=>e.game('timer',{mode,op,seconds:90})
 run('start');const down=e.games.timers.down;down.started-=1400
 run('pause');assert.equal(down.started,0);assert(down.elapsed>=1400)
 run('start','up');assert(e.games.timers.up.started>0)
 run('resume');assert(down.started>0)
 run('reset');assert.equal(e.games.timers.down.span,90000);assert.equal(e.games.timers.down.elapsed,0)
 assert.equal(e.games.tool.label,'倒计时');assert(e.games.timers.up.started)
})

test('P10 old applet settings survive restart without resuming announcements or public replies',()=>{
 const e=setup()
 const legacy={applets:{
   robot:{settings:{content:'今日开播',period:50}},danmakuFlowOfficial:{liverUID:345,theme:'hanyi',showAvatar:false},
   vote:{title:'选择',voteItem:[{keyword:'蓝'},{keyword:'白'}]},
   lottery:{title:'红包',countDown:0,shouldHaveMedal:true},
   songPicker:{coolingTime:2,switchCooling:4,giftValue:5,needGift:true,feedback:true,songList:['101','202'],titleSize:30}
 }}
 const zip=new Zip(),file=path.join(e.root,'old.zip')
 zip.addFile('config.json',Buffer.from('{}'));zip.addFile('applets.json',Buffer.from(JSON.stringify(legacy.applets)));zip.writeZip(file)
 e.update(unpack(Zip,e,file).config)
 const next=new Studio(e.root);next.switchOwner(account)
 const {forms,playlist,trackSize,songPrice,skipCooldown,songCooldown}=next.config
 assert.equal(forms.notice.interval,50);assert.equal(forms.notice.value,'今日开播')
 assert.equal(forms.vote.options,'蓝\n白');assert.equal(forms.official.uid,'345')
 assert.equal(forms.official.avatar,false);assert.equal(forms.draw.medal,true)
 assert.deepEqual([trackSize,songPrice,skipCooldown,songCooldown],[30,5,240,120]);assert.equal(playlist[0].id,'101')
 assert(!next.games.notice);assert(!next.games.feedback)
 next.game('draw',forms.draw);next.tick();assert(next.games.draw.active);assert.equal(next.games.draw.until,null)
 next.game('finish');assert(!next.games.draw.active)
})
test('P11 display counts are room scoped, end clears counts and public replies',()=>{
 const e=setup()
 e.game('accept',{enabled:true});e.game('feedback',{enabled:true})
 e.receive({event_type:'displayInfo',room_id:account,raw:{watchingCount:65,likeCount:12,diamondCount:200}})
 e.receive({event_type:'bananaCount',room_id:account,raw:{data:42}})
 e.receive({event_type:'displayInfo',room_id:'456',raw:{watchingCount:1800}})
 assert.deepEqual(e.metrics,{watchingCount:65,likeCount:12,diamondCount:200,bananaCount:42})
 assert.equal(e.publicData().metrics,undefined)
 e.receive({event_type:'end',room_id:account});assert.deepEqual(e.metrics,{});assert(!e.games.feedback)
})
test('P13 isolated widget definitions survive backup, excluded from public event stream',()=>{
 const e=setup(),id=require('node:crypto').randomUUID()
 e.update({applets:[{id,main:'<template>demo</template>',name:'本地组件',obs:'<template>obs</template>',credentials:'secret'},{id:'bad',main:'bad'}]})
 assert.equal(e.config.applets.length,1)
 assert(!JSON.stringify(e.config.applets).includes('secret'))
 assert(!JSON.stringify(e.publicData()).includes('本地组件'))
 const f=path.join(e.root,'widget.zip')
 pack(Zip,e).writeZip(f)
 assert.equal(unpack(Zip,setup(),f).config.applets[0].id,id)
})
test('P14 rehearse all eight event types without real counters, draw, speech, songs or votes',()=>{
 const e=setup(),events=[]
 e.signal=k=>events.push(k)
 e.update({tts:true,speakKinds:Object.keys(types),songKeyword:'今天'})
 e.game('accept',{enabled:true})
 e.game('draw',{keyword:'今天',contains:true,follow:true,seconds:60})
 e.game('vote',{options:['今天也要加油！','测试']})
 for(const k of Object.keys(types))e.rehearse(k)
 assert.equal(e.lines.length,8);assert(e.lines.every(x=>x.test))
 assert.equal(e.entries.size,0);assert.equal(e.voters.size,0);assert.equal(e.games.songs.length,0)
 assert.equal(e.goal.getSnapshot().todayRealCount,0);assert(!events.includes('speak'))
 assert.throws(()=>e.rehearse('unknown'))
})
test('P15 v1 mixed leaderboard and widget JSON, standalone advanced style and theme overrides',()=>{
 const e=setup(),board={followDanmakuTheme:false,backgroundColor:'#123456',textColor:'#eeeeee'}
 const web={1000:{widgets:[]},peachLeaderboard:board}
 const {resolvePeachLeaderboardTheme}=require('./native/lib/peachLeaderboardTheme')
 for(const input of [web,{web:{settingOfType:web}},{toolBox:{settingOfType:web}}]){
  const c=settings(migrate(input,e.config).config)
  assert.equal(c.board.backgroundColor,'#123456')
  assert.deepEqual(Object.keys(c.widgets||c.toolWidgets),['1000'])
 }
 assert.equal(resolvePeachLeaderboardTheme(web).source,'custom')
 for(const theme of ['dark','light','transparent'])assert.equal(resolvePeachLeaderboardTheme(web,theme).source,'query')
 assert.equal(settings(migrate({1000:{advHtml:'<b>ok</b>'}},e.config).config).widgets[1000].advHtml,'<b>ok</b>')
})
test('P12 room reconnect, clips, recap, saved settings reset, and delayed account change',async t=>{
 const auth=new EventEmitter(),app=new EventEmitter(),root=dir(),opened=[]
 let info={userID:123},handler,reconnected,pending
 const success=data=>({success:true,data}),live={
   getLiveClipInfo:async (uid,id)=>success({url:'clip',redirectURL:'https://onvideoapi.kuaishou.com/rest/infra/sts?sid=fixture'}),
   getSummary:async id=>success({watchCount:75,likeCount:33,private:'not for UI'})
 }
 Object.assign(auth,{getTokenInfo:async()=>info,isAuthenticated:()=>!!info,getApiInstance:()=>({live})})
 Object.assign(app,{getPath:()=>root,getAppPath:()=>__dirname})
 const wc={isDestroyed:()=>false,mainFrame:{},send:()=>{}},event={sender:wc,senderFrame:wc.mainFrame}
 const net=require('node:net').createServer().listen(0,'127.0.0.1');await once(net,'listening');process.env.ACL_TEST_PORT=String(net.address().port);net.close();await once(net,'close')
 const host=install({tokenManager:auth,roomManager:{getRoomInfo:()=>({liveId:'live',status:'open'}),getAllRooms:()=>[],reconnectRoom:async id=>{reconnected=id;return true}},peachGiftMonitor:{getStatus:()=>({})},getMainWindow:()=>({webContents:wc}),electron:{app,shell:{openExternal:url=>opened.push(url)},ipcMain:{handle:(n,f)=>handler=f,removeHandler:()=>{}}}})
 t.after(()=>app.emit('before-quit'))
 await host.ready;await settle()
 const state=()=>handler(event,'state'),s=await state(),call=(name,d={})=>handler(event,name,{...d,version:s.version,epoch:s.epoch})
 auth.getApiInstance=()=>({live,badge:{getBadgeRank:async uid=>success([{userID:781,nickname:'守护用户',experience:100}])}})
 live.getWatchingList=async id=>success([{userInfo:{userID:46,nickname:'隐藏',managerType:1},anonymousUser:true,displaySendAmount:'5'},{userInfo:{userID:78,nickname:'观众'},displaySendAmount:'1.2万'}])
 const list=await call('audience',{kind:'online'})
 assert.equal(list[0].uid,'');assert(!list[0].manager);assert.equal(list[0].name,'匿名观众')
 assert.equal((await call('audience',{kind:'guard'}))[0].experience,100)
 assert.equal((await call('audience',{kind:'top'}))[0].uid,'78')
 host.receive({event_type:'topUsers',room_id:'123',raw:{data:[{userInfo:{userID:88,nickname:'贡献者'},displaySendAmount:'55'}]}})
 assert.equal((await call('audience',{kind:'top'}))[0].uid,'88')
 await call('openRoom');await call('clipEditor');assert.equal(opened.length,2);assert(opened[0].endsWith('123'))
 await call('reconnectRoom');assert.equal(reconnected,'123')
 await call('reconnectWeb')
 await call('sessionStart',{id:'live',owner:123});await call('sessionEnd',{id:'live',owner:123})
 const summary=await call('summary',{id:'live'});assert.equal(summary.watchCount,75);assert(!summary.private)
 await assert.rejects(call('summary',{id:'other'}))
 await call('total',{value:222});await call('config',{value:{words:['test'],streamTool:{file:'uncalled.exe',enabled:true}}})
 await call('resetPrefs')
 assert.deepEqual((await state()).config.words,[]);assert.equal((await state()).goal.todayTotal,222)
 assert(fs.readdirSync(path.join(root,'studio','123')).some(f=>f.startsWith('before-reset-')))
 assert(!(await state()).streamTool.enabled)
 live.getLiveClipInfo=async()=>success({url:'clip',redirectURL:'https://invalid.example'})
 await assert.rejects(call('clipEditor'))
 live.getLiveClipInfo=async()=>new Promise(done=>{pending=done})
 const request=call('clipEditor');await settle()
 info=null;auth.emit('logout')
 pending(success({url:'clip',redirectURL:'https://onvideoapi.kuaishou.com/rest/infra/sts?sid=fixture'}))
 await assert.rejects(request);assert.equal(opened.length,2)
})
