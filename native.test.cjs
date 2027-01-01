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
test('four peach levels, panel duration and upgrades',()=>{
 const e=setup()
 assert.deepEqual(e.config.rules.map(r=>[r.min,r.seconds]),[[10,60],[66,120],[233,180],[520,300]])
 assert.equal(SKIN_PACKS.filter(s=>!s.encore).length,8);assert.equal(SKIN_PACKS.length,11)
 for(const s of SKIN_PACKS)assert.equal(rulesFrom(s.id).length,4)
 peach(e,10,'a');peach(e,56,'b');emit(e,'danmaku','继续加油')
 assert.equal(e.cards[0].amount,66);assert.equal(e.cards[0].content,'继续加油')
 assert.equal(e.cards[0].rule.seconds,120)
 peach(e,233,'c','1');peach(e,520,'d','2')
 assert.deepEqual(e.publicData().cards.map(x=>x.amount),[520,233])
 e.cards[0].end=1;assert.deepEqual(e.publicData().cards.map(x=>x.amount),[233,66])
})
test('playback rehearsal cannot alter a real goal, a vote or a lottery',()=>{
 const e=setup()
 e.game('vote',{options:['A','B']});e.game('draw',{keyword:'A',seconds:60})
 for(const n of [10,66,233,520])e.sample(n)
 e.sample(10,'A')
 assert.equal(e.goal.getSnapshot().todayTotal,0);assert.equal(e.games.vote.options[0].votes,0)
 assert.equal(e.games.draw.total,0);assert.equal(e.meta.history.length,0)
})
test('daily real, manual total and stream top survive reloading; dedup survives restart',()=>{
 const e=setup();e.stream('abc',true);e.stream('abc',true)
 peach(e,233,'a');peach(e,233,'a');peach(e,66,'b','55')
 e.goal.setTodayTotal(500)
 const snap=e.goal.getSnapshot()
 assert.equal(snap.todayTotal,500);assert.equal(snap.todayRealCount,299)
 assert.equal(snap.sessionTop[0].peachCount,233);assert.equal(snap.todayTop[1].peachCount,66)
 e.stream('abc',false);e.stream('abc',false)
 const e2=new Studio(e.root);e2.switchOwner(account);peach(e2,66,'b','55')
 assert.equal(e2.meta.records.length,1);assert.equal(e2.goal.getSnapshot().streamHistory[0].peachCount,299)
 assert.equal(e2.goal.getSnapshot().todayTotal,500)
 e2.goal.resetTodayTotal();assert.equal(e2.goal.getSnapshot().todayTotal,0);assert.equal(e2.goal.getSnapshot().todayRealCount,299)
})
test('switching room keeps own homepage statistics; stale account cannot update new account',()=>{
 const e=setup();e.update({room:'77',words:['bad']});emit(e,'danmaku','wrong','8',{},'88')
 peach(e,66,'a','10',account);peach(e,10,'b','10','77')
 assert.equal(e.lines.length,0);assert.equal(e.goal.getSnapshot().todayTotal,66)
 emit(e,'danmaku','yes');assert.equal(e.lines.length,1)
 e.switchOwner('22');peach(e,520,'late','23',account)
 assert.equal(e.lines.length,0);assert.equal(e.config.words.length,0);assert.equal(e.goal.getSnapshot().todayTotal,0)
 e.switchOwner(account);assert.equal(e.room,'77');assert.equal(e.goal.getSnapshot().todayTotal,66)
})
test('filter, merge, watch, eight event styles and per-kind speech',()=>{
 const e=setup(),voices=[];e.signal=(t,d)=>{if(t==='speak')voices.push(d.text)}
 e.update({tts:true,words:['bad'],blocked:['3'],watched:['74'],speakKinds:['danmaku'],voiceRules:{danmaku:'{UID} {昵称} {内容}'}})
 emit(e,'danmaku','bad');emit(e,'danmaku','no','3');assert.equal(e.lines.length,0)
 for(const k of Object.keys(types))emit(e,k,'hello')
 assert.equal(e.lines.length,8);assert.equal(voices[0],'74 观众74 hello')
 emit(e,'danmaku','hi');emit(e,'danmaku','hi')
 assert.equal(e.lines.at(-1).repeat,2);assert.equal(e.lines.at(-1).watched,true)
})
test('gift-qualified voting, repeat prevention, draw, elimination and cooldown',()=>{
 const e=setup()
 e.game('vote',{options:['红','绿'],gift:'主页桃子',unique:true})
 e.game('draw',{keyword:'参加',count:1,seconds:45})
 emit(e,'danmaku','投票@绿');assert.equal(e.games.vote.options[1].votes,0)
 peach(e,10,'a');emit(e,'danmaku','投票@绿');peach(e,10,'b');emit(e,'danmaku','2')
 assert.equal(e.games.vote.options[1].votes,1)
 for(const u of ['1','1','2','3'])emit(e,'danmaku','参加',u)
 assert.equal(e.games.draw.total,3)
 e.game('round',{n:1});assert.equal(e.games.draw.total,2)
 e.game('finish');assert.equal(e.games.draw.winners.length,1)
 e.game('accept',{enabled:true});emit(e,'danmaku','点歌@星光');emit(e,'danmaku','点歌@阳光')
 assert.equal(e.games.songs.length,1)
 e.game('song',{id:e.games.songs[0].id,op:'不想唱'});emit(e,'danmaku','点歌@星光','8')
 assert.equal(e.games.songs.length,1)
})
test('switching owners stops timed notices and clears transient data',()=>{
 const e=setup(),sent=[];e.signal=(t,d)=>{if(t==='notice')sent.push(d)}
 e.game('notice',{value:'hello',interval:10});e.games.notice.next=0;e.tick();assert.equal(sent.length,1)
 e.game('draw',{keyword:'x',seconds:1});e.games.draw.until=0;e.tick()
 assert.equal(e.games.draw.active,false);e.switchOwner('');assert.equal(e.games.notice,null)
 assert.throws(()=>e.game('notice',{value:'no',interval:20}))
})
test('old JSON maps lists, widgets, tiers, emoji, never brings over credentials',()=>{
 const r=migrate({common:{superChat:{enable:true,webEnable:true,rules:[{triggerValue:10,listDuration:60000}]},emojis:[{pattern:'桃',url:'桃子'}],blackList:[{userID:34}],likeList:[{userID:25}]},web:{settingOfType:styles},toolBox:{robotSetting:{api:{apiKey:'SECRET'},enable:[1000]}}},{})
 const c=settings(r.config)
 assert.equal(c.rules[0].seconds,60);assert.equal(c.emotes[0].key,'桃');assert.deepEqual(c.blocked,['34']);assert.deepEqual(c.watched,['25'])
 assert(c.widgets['1000']);assert(!JSON.stringify(c).includes('SECRET'));assert.throws(()=>migrate({foo:1},{}))
})
test('ZIP keeps referenced assets only, imports a first-generation backup',()=>{
 const root=process.env.CU_HOST?path.join(process.env.CU_HOST,'dist/win-unpacked/resources/app'):__dirname
 const Zip=require('node:module').createRequire(path.join(root,'packages/main/package.json'))('adm-zip')
 const e=setup(),fname='12345678-1234-1234-1234-123456789abc.png',file=path.join(e.root,'pack.zip')
 fs.mkdirSync(path.join(e.dir,'assets'),{recursive:true});fs.writeFileSync(path.join(e.dir,'assets',fname),'png')
 e.update({background:'/assets/'+fname})
 const zip=pack(Zip,e);assert.equal(zip.getEntries().length,2);zip.writeZip(file)
 const e2=setup(),r=unpack(Zip,e2,file);assert.equal(fs.readFileSync(path.join(e2.dir,r.config.background),'utf8'),'png')
 const old=new Zip()
 old.addFile('config.json',Buffer.from(JSON.stringify({common:{blackList:[{userID:111}],emojis:[{pattern:'旧图',url:'/configFiles/images/test.png'}]}})))
 old.addFile('images/test.png',Buffer.from('old'));old.addFile('private.json',Buffer.from('SECRET'))
 const oldfile=path.join(e.root,'old.zip');old.writeZip(oldfile)
 const c=unpack(Zip,e2,oldfile).config
 assert.deepEqual(c.blocked,['111']);assert(c.emotes[0].value.startsWith('/assets/'));assert(!JSON.stringify(c).includes('SECRET'))
})
test('OBS only acts on explicit operations, refuses takeover of active stream',async()=>{
 const calls=[];let active=true
 class Fake{async connect(){}async call(name){calls.push(name);return {outputActive:active}}async disconnect(){}}
 const d={url:'rtmp://example.invalid/live',key:'fixture'}
 await assert.rejects(obs(Fake,'','start',d,()=>true));assert.deepEqual(calls,['GetStreamStatus'])
 active=false;await obs(Fake,'','start',d,()=>true);assert.deepEqual(calls.slice(-3),['SetStreamServiceSettings','GetStreamStatus','StartStream'])
 await assert.rejects(obs(Fake,'','stop',d,()=>false));assert(!calls.includes('StopStream'))
})
test('host uses v2 API, single main frame only, logout isolation and loopback read-only',async t=>{
 const auth=new EventEmitter(),app=new EventEmitter(),root=dir()
 let info={userID:123,cookies:['PRIVATE']},sent='',handler
 Object.assign(auth,{getTokenInfo:async()=>info,isAuthenticated:()=>!!info,getApiInstance:()=>({danmu:{sendDanmu:async(id,txt)=>{sent=id+txt;return {success:true}}}})})
 Object.assign(app,{getPath:()=>root,getAppPath:()=>__dirname})
 const wc={isDestroyed:()=>false,mainFrame:{},send:()=>{}},event={sender:wc,senderFrame:wc.mainFrame}
 const net=require('node:net').createServer().listen(0,'127.0.0.1');await once(net,'listening');process.env.ACL_TEST_PORT=String(net.address().port);net.close();await once(net,'close')
 const host=install({tokenManager:auth,roomManager:{getRoomInfo:()=>({liveId:'live'}),getAllRooms:()=>[]},peachGiftMonitor:{getStatus:()=>({running:true})},getMainWindow:()=>({webContents:wc}),electron:{app,ipcMain:{handle:(n,f)=>handler=f,removeHandler:()=>{}}}})
 t.after(()=>app.emit('before-quit'))
 await host.ready;await new Promise(r=>setTimeout(r,40))
 const state=()=>handler(event,'state'),s=await state(),call=(name,d={})=>handler(event,name,{...d,version:s.version,epoch:s.epoch})
 assert.equal(s.owner,'123');assert(!JSON.stringify(s).includes('PRIVATE'))
 await assert.rejects(handler({...event,senderFrame:{}},'state'))
 await call('send',{value:'hello'});assert.equal(sent,'livehello')
 await call('config',{value:{words:['PRIVATE'],watched:['13']}})
 await call('sessionStart',{id:'live',owner:123});host.receive({event_type:'end',room_id:'123'})
 assert.equal((await state()).goal.activeSession,null)
 host.receive({event_type:'gift',user_id:'13',room_id:'123',raw:{peachSource:'homepage_gift_message',messageKey:'m',count:233}})
 assert.equal((await state()).goal.todayTotal,233)
 const url=s.obs.base
 assert.equal((await fetch(url+'/api/peach-goal',{method:'POST'})).status,403)
 assert.equal((await fetch(url+'/events',{headers:{Origin:'http://example.invalid'}})).status,403)
 assert.equal((await fetch(url+'/config.json')).status,404)
 const ac=new AbortController(),r=await fetch(url+'/events',{signal:ac.signal})
 const chunk=Buffer.from((await r.body.getReader().read()).value).toString();ac.abort()
 assert(!chunk.includes('PRIVATE'));assert(!chunk.includes('watched'));assert(chunk.includes('233'))
 info=null;auth.emit('logout');assert.equal((await state()).owner,'')
 info={userID:456};auth.emit('loginSuccess',{tokenInfo:info});assert.equal((await state()).owner,'456')
 assert.equal((await state()).goal.todayTotal,0);await assert.rejects(call('send',{value:'stale'}));assert.equal(sent,'livehello')
})


test('club and per-event filters, merged homepage gifts, aggregate icon',()=>{
 const e=setup();e.update({clubOnly:true,clubLevel:5,combineGift:true})
 emit(e,'danmaku','no medal');assert.equal(e.lines.length,0)
 emit(e,'danmaku','member','12',{userInfo:{medal:{clubName:'团',level:5}}});assert.equal(e.lines.length,1)
 peach(e,10,'m1');peach(e,56,'m2');assert.equal(e.lines.length,2)
 assert.equal(e.lines[1].count,66);assert(e.lines[1].giftIcon.includes('tier2'))
 assert.equal(e.goal.getSnapshot().todayRealCount,66)
})
test('paid requests, per-user skip controls, track metadata and song filters',()=>{
 const e=setup();e.update({songPrice:10,skipSong:true,skipCooldown:60,songWords:['禁'],songCooldown:0})
 const calls=[];e.signal=t=>calls.push(t);e.game('accept',{enabled:true})
 emit(e,'danmaku','点歌@星星');assert.equal(e.games.songs.length,0)
 peach(e,10,'a');emit(e,'danmaku','点歌@禁');assert.equal(e.games.songs.length,0)
 emit(e,'danmaku','点歌@星星');assert.equal(e.games.songs[0].viewer,true)
 emit(e,'danmaku','点歌@月亮');assert.equal(e.games.songs.length,1)
 e.game('song',{id:e.games.songs[0].id,op:'播放'})
 emit(e,'danmaku','@切歌@');emit(e,'danmaku','@切歌@');assert.equal(calls.filter(t=>t==='skip').length,1)
 e.game('addSong',{title:'歌单',id:'3456'});assert.equal(e.games.songs[1].trackId,'3456')
})
test('explicit OBS takeover waits for the previous stream to stop',async()=>{
 const calls=[];let active=true
 class Fake{async connect(){}async call(name){calls.push(name);if(name==='StopStream')active=false;return {outputActive:active}}async disconnect(){}}
 await obs(Fake,'','start',{url:'rtmp://example.invalid/live',key:'fixture',takeover:true},()=>true)
 assert.deepEqual(calls,['GetStreamStatus','StopStream','GetStreamStatus','SetStreamServiceSettings','GetStreamStatus','StartStream'])
})
test('no classic entry or classic shell in the active application sources',()=>{
 for(const name of ['main/src/index.ts','renderer/src/router.ts','renderer/src/components/Sidebar.vue','preload/src/index.ts','entry-point.mjs']){
   const src=fs.readFileSync(path.join(__dirname,'packages',name),'utf8')
   assert.doesNotMatch(src,/classic|经典面板|经典工具箱/i)
 }
})

// Round one: local rehearsal, card units and account isolation.
test('every local rehearsal type is tagged and reaches both surfaces without side effects',()=>{
 const e=setup(),activity=[],outputs=[]
 e.signal=(event)=>activity.push(event)
 e.onVisible=x=>outputs.push(x)
 e.update({tts:true,watchReminder:true,speakKinds:Object.keys(types)})
 const before=structuredClone(e.games)
 e.sample(10,'测试弹幕123')
 for(const kind of Object.keys(types))e.rehearse(kind)
 assert.equal(Object.keys(types).length,8)
 for(const lines of [outputs,e.displayLines(true),e.publicData().lines]){
   assert.equal(lines.length,9)
   assert.deepEqual(lines.slice(1).map(x=>x.kind),Object.keys(types))
   assert(lines.every(x=>x.test&&x.name==='排练观众'&&x.message))
   assert.equal(lines[0].message,'测试弹幕123')
 }
 assert.equal(e.goal.getSnapshot().todayTotal,0)
 assert.equal(e.goal.getSnapshot().todayRealCount,0)
 assert.equal(e.meta.history.length,0)
 assert.equal(e.entries.size,0)
 assert.deepEqual(e.games,before)
 assert(!activity.some(t=>['speak','notice','feedback','arrival','autoplay','skip'].includes(t)))
 assert.throws(()=>e.rehearse('unknown'))
})
test('an AC gift never uses a built-in peach count, including card upgrades',()=>{
 const e=setup(),titles=e.config.rules.map(x=>x.title)
 for(const [n,tier] of [[10,10],[56,66],[167,233],[287,520]]){
   emit(e,'gift','','42',{value:n*1000,giftDetail:{giftName:'礼物',payWalletType:1}})
   const card=e.publicData().cards[0]
   assert.equal(card.peach,false)
   assert.equal(card.amount,tier)
   assert.equal(card.rule.min,tier)
   assert(!card.rule.title.includes('桃'))
   assert(card.rule.title.includes(tier+' AC币'))
 }
 assert.deepEqual(e.config.rules.map(x=>x.title),titles)
 assert.equal(e.goal.getSnapshot().todayTotal,0)
})
test('peach defaults match actual totals between thresholds without modifying saved presets',()=>{
 const e=setup()
 peach(e,18,'one')
 assert.equal(e.cards[0].amount,18)
 assert.match(e.cards[0].rule.title,/18 个桃子/)
 peach(e,57,'two')
 assert.equal(e.cards[0].amount,75)
 assert.match(e.cards[0].rule.title,/75 个桃子/)
 assert.match(e.config.rules[0].title,/10 个桃子/)
 assert.match(e.config.rules[1].title,/66 个桃子/)
 assert.equal(e.goal.getSnapshot().todayTotal,75)
})
test('custom captions and viewer messages survive accumulation in both currencies',()=>{
 const e=setup(),title='送出 10 个桃子 · 我的模板'
 e.update({rules:[{...e.config.rules[0],title}]})
 peach(e,31,'first')
 emit(e,'gift','','74',{value:12800})
 assert.deepEqual(e.cards.map(x=>x.rule.title),[title,title])
 emit(e,'danmaku','保留用户留言','74')
 emit(e,'gift','','74',{value:10200})
 peach(e,10,'next')
 assert.deepEqual(e.cards.map(x=>x.content),['保留用户留言','保留用户留言'])
 assert.deepEqual(e.cards.map(x=>x.amount),[23,41])
 assert.deepEqual(e.cards.map(x=>x.peach),[false,true])
})
test('AC card totals use the incoming thousandth unit without floating point artifacts',()=>{
 const e=setup()
 for(const n of [10100,200,1])emit(e,'gift','','2',{value:n})
 assert.equal(e.cards[0].amount,10.301)
 assert(e.cards[0].rule.title.includes('10.301 AC币'))
 assert.equal(e.cards.length,1)
})
test('local drills obey per-surface visibility and blocked words',()=>{
 const e=setup()
 e.update({filter:true,blockWords:true,words:['勿显示'],visible:['gift'],local:{filter:true,visible:['danmaku'],blockWords:true}})
 e.sample(10,'勿显示')
 e.sample(10,'测试')
 e.rehearse('gift')
 assert.deepEqual(e.displayLines(false).map(x=>x.kind),['gift'])
 assert.deepEqual(e.displayLines(true).map(x=>x.message),['测试'])
})
test('local rehearsal is ephemeral across account changes and restart',()=>{
 const e=setup()
 e.sample(10,'私有排练');e.rehearse('gift')
 assert(e.cards.length&&e.lines.length)
 for(const id of ['2002','',account]){
   e.switchOwner(id)
   assert.deepEqual([e.cards.length,e.lines.length,e.localLines.length,e.goal.getSnapshot().todayTotal],[0,0,0,0])
 }
 const other=new Studio(e.root);other.switchOwner(account)
 assert.equal(other.lines.length+other.cards.length+other.localLines.length,0)
})
