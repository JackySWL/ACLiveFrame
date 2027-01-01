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

const {signals}=require('./native/signals.cjs')
const {io}=require('socket.io-client')
const {randomUUID}=require('node:crypto')
const {run}=require('./native/maintenance.cjs')
const {customEvent}=require('./native/events.js')
const {files}=require('./native/site.cjs')
const root=process.env.CU_HOST?path.join(process.env.CU_HOST,'dist/win-unpacked/resources/app'):__dirname
const Zip=require('node:module').createRequire(path.join(root,'packages/main/package.json'))('adm-zip')
const receive=(s,event)=>new Promise((resolve,reject)=>{
 const done=raw=>{const m=JSON.parse(raw);if(m.event!==event)return
   clearTimeout(timer);s.off('transmit',done);resolve(m)}
 const timer=setTimeout(()=>{s.off('transmit',done);reject(Error(event+' timeout'))},4000)
 s.on('transmit',done)
})
async function server(t){
 const e=setup(),c={liveID:'fixture',port:1299},bus=signals(e,0,()=>c,()=>{})
 assert(await bus.ready);e.onVisible=line=>bus.message(line)
 const peers=[]
 t.after(()=>{for(const s of peers)s.disconnect();bus.close()})
 async function connect(id,transport='websocket',origin='http://127.0.0.1:1299'){
  const s=io('http://127.0.0.1:'+bus.status.port,{forceNew:true,query:{id},transports:[transport],extraHeaders:{Origin:origin},reconnection:false})
  peers.push(s)
  await once(s,origin.endsWith(':1299')?'connect':'connect_error',{signal:AbortSignal.timeout(4000)})
  return s
 }
 return {bus,e,c,connect}
}
test('R01 独立端口上注册一代客户端、读取公开状态、接收礼物、重载样式和重连',async t=>{
 const {e,c,bus,connect}=await server(t)
 const s=await connect('danmakuWeb'),p=receive(s,'server-response')
 s.emit('transmit',JSON.stringify({event:'register-client',to:'server',data:{states:['userSession','roomProfile','changedDanmaku','unknown','danmakuProfile']}}))
 const m=await p
 assert.deepEqual(m.data.userSession,{userID:1001});assert.equal(m.data.roomProfile.liveID,'fixture')
 assert.equal(m.data.danmakuProfile.general.socket,bus.status.port);assert(!('unknown' in m.data))
 const d=receive(s,'sendDanmaku'),state=receive(s,'server-response')
 peach(e,66,'66')
 assert.equal((await d).data.data.count,66)
 assert.equal((await state).data.changedDanmaku[0].type,1005)
 const refresh=receive(s,'update-style');bus.reload();await refresh
 c.liveID='new';const reset=receive(s,'restartDanmaku'),updated=receive(s,'server-response');bus.reset()
 await reset;assert.equal((await updated).data.roomProfile.liveID,'new')
})
test('R02 轮询与 WebSocket 互通、校验消息来源、拒绝外站、冲突端口可恢复',async t=>{
 const {bus,e,c,connect}=await server(t)
 const a=await connect('面板','polling'),b=await connect('面板-obs')
 await connect('拒绝','websocket','https://invalid.example')
 assert.equal(bus.status.clients,2)
 const other=signals(e,bus.status.port,()=>c,()=>{});t.after(()=>other.close())
 assert.equal(await other.ready,false);assert.match(other.status.error,/占用/)
 const p=receive(b,'lyric-update'),all=[]
 b.on('transmit',v=>all.push(JSON.parse(v).event))
 for(const event of ['server-response','acfun-api-res','sendDanmaku','lyric-update'])a.emit('transmit',JSON.stringify({event,to:'面板-obs',from:'server',data:'歌词'}))
 const m=await p
 assert.equal(m.from,'面板');assert.equal(m.data,'歌词');assert.deepEqual(all,['lyric-update'])
})
test('R03 特别关心、前三、房管可叠加，双端独立，换榜和第四名取消标记',()=>{
 const e=setup()
 e.update({markRank:true,markManager:true,watched:['74'],local:{markRank:false,markManager:true,markWatched:false}})
 const rank=ids=>emit(e,'topUsers','','1',{data:ids.map(userID=>({userInfo:{userID}}))})
 rank([75,74,76]);emit(e,'danmaku','你好','74',{userInfo:{managerType:1}})
 assert.deepEqual(e.publicData().lines[0].marks,['特别关心','贡献榜第2名','房管'])
 assert.deepEqual(e.publicData(true).lines[0].marks,['房管'])
 rank([75,76,77,74]);assert.deepEqual(e.publicData().lines[0].marks,['特别关心','房管'])
})
test('R04 四种合并、分端行数、时间过期、任意顺序的独立显示',()=>{
 const e=setup();e.update({keepSeconds:5,combineEnter:true,combineGift:true,combineLike:true,rows:4,local:{rows:2,keepSeconds:0,reverse:true}})
 for(const kind of ['danmaku','like','enter','gift'])for(let i=0;i<2;i++)emit(e,kind,'字')
 const web=e.publicData().lines
 assert.deepEqual(web.map(x=>x.kind==='gift'?x.count:x.repeat),[2,2,2,2])
 assert.equal(e.publicData(true).lines.length,2);assert(e.publicData(true).visual.reverse)
 e.lines[0].at-=6000;assert.equal(e.publicData().lines.length,3)
})
test('R05 清理保留已用、草稿、备份、普通文件，账号隔离，重复恢复无覆盖',()=>{
 const e=setup(),dir=path.join(e.dir,'assets')
 fs.mkdirSync(dir,{recursive:true})
 const names=Array.from({length:4},()=>randomUUID()+'.png')
 for(const n of [...names,'别动.png'])fs.writeFileSync(path.join(dir,n),'abc')
 e.update({background:'/assets/'+names[0]})
 fs.writeFileSync(path.join(e.dir,'before-reset-1.json'),JSON.stringify(names[1]))
 const draft={image:'/assets/'+names[2]}
 assert.deepEqual(run(e,'scan',draft),{count:1,bytes:3,stored:0})
 run(e,'collect',draft);assert(!fs.existsSync(path.join(dir,names[3])))
 assert(fs.existsSync(path.join(dir,'别动.png')))
 e.switchOwner('1002');assert.equal(run(e,'scan').stored,0)
 e.switchOwner(account);run(e,'restore');run(e,'restore')
 for(const n of names)assert.equal(fs.readFileSync(path.join(dir,n),'utf8'),'abc')
})
test('R06 旧版 ZIP 内分散小程序 JSON、目录网页、脚本和图片可完整往返',()=>{
 const e=setup(),z=new Zip()
 const add=(name,value)=>z.addFile(name,Buffer.from(typeof value==='string'?value:JSON.stringify(value)))
 add('config.json',{common:{blackList:[]}})
 add('applets/限时抽奖.json',{title:'抽奖',keyword:'桃子',countDown:3})
 add('applets/弹幕投票.json',{title:'晚饭',voteItem:[{keyword:'鱼'},{keyword:'肉'}],norepeat:true})
 add('selfDanmaku/index.html','hello');add('selfDanmaku/nested/a.html','inner')
 add('selfDanmaku/nested/b.js','document.title=1');add('selfDanmaku/nested/c.png','png')
 const f=path.join(dir(),'old.zip');z.writeZip(f)
 const c=unpack(Zip,e,f).config
 assert.equal(c.forms.draw.keyword,'桃子');assert.equal(c.forms.vote.options,'鱼\n肉')
 assert.equal(c.html,'hello');assert.equal(c.customPages['nested/a.html'],'inner')
 assert.equal(c.customFiles['nested/c.png'],'cG5n')
 e.update(c)
 const g=path.join(dir(),'r2.zip');pack(Zip,e).writeZip(g)
 const next=unpack(Zip,setup(),g).config
 assert.equal(next.customFiles['nested/b.js'],'document.title=1')
 assert.throws(()=>files({'../a.js':'x'}));assert.throws(()=>files({'app.exe':'1'}))
})

test('R07 高级模板取值、表情数量和大小、富文本、房管及入团信息',()=>{
 const e=setup(),env={_:require('./native/lib/lodash.min.js')}
 require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,'native/helpers.js'),'utf8'),env)
 const {getters:g,testers:h}=env.legacyHelpers(null,e.room,{emoOn:true,emoMax:1,emotes:[{key:'[桃]',scale:72,value:'/assets/test.png'}]})
 const append=(kind,msg,raw)=>{
  emit(e,kind,msg,'74',raw)
  return customEvent({room:e.room,types},e.lines.at(-1))
 }
 const x=append('danmaku','[桃]<b>[桃]',{userInfo:{managerType:1}})
 const html=g.getContentWithEmoji(x)
 assert.equal(html.split('<img').length,2);assert.match(html,/72px/);assert.match(html,/&lt;b&gt;/)
 assert.equal(g.getBackendMsgType(x),0);assert(h.isManager(x))
 const y=append('richText','',{segments:[{segment:{userInfo:{nickname:'阿明',userID:74}}},{segment:{text:'来了'}}]})
 assert.equal(g.getRichText(y),'阿明 来了')
 const z=append('joinClub','',{userInfo:{medal:{clubName:'小桃',level:9}}})
 assert.equal(g.getUID(z),74);assert.equal(g.getMedalLevel(z),9);assert(h.hasTime(z))
})
test('R08 歌回同歌多人去重、置顶、待唱、已唱、不想唱与移除',()=>{
 const e=setup(),g=e.games
 const add=(title,uid)=>e.game('addSong',{title,uid,name:'用户'+uid})
 add('春','1');add('夏','2');add('夏','3');add('夏','2')
 assert.equal(g.songs.length,2);assert.deepEqual(g.songs[1].uids,['2','3'])
 const id=g.songs[1].id,op=op=>e.game('song',{id,op})
 op('置顶');assert.equal(g.songs[0].id,id)
 op('播放');assert.equal(g.playing.id,id)
 for(const state of ['已唱','待唱','不想唱']){op(state);assert.equal(g.songs[0].status,state)}
 add('夏','4');assert.deepEqual(e.publicData().songs,['春'])
 op('删除');assert.equal(g.songs.length,1)
})
test('R09 半数淘汰、保留获奖名额、从剩余池重抽、隐藏 UID',()=>{
 const e=setup()
 e.game('draw',{keyword:'参加',count:2,seconds:0,battle:true})
 for(let n=1;n<=10;n++)emit(e,'danmaku','参加',String(n))
 e.game('round',{n:5});assert.equal(e.entries.size,5)
 e.game('round',{n:2});assert.equal(e.entries.size,3)
 e.game('finish');e.game('redraw')
 assert.equal(e.games.draw.selected.length,2)
 assert(e.games.draw.selected.every(w=>e.entries.has(w.uid)))
 assert.equal(e.publicData().draw.selected,undefined)
 e.game('cancelDraw');assert.equal(e.entries.size,0)
})
test('R10 语音忽略本人和纯表情、关键词音频、同人短句、礼物门槛',()=>{
 const e=setup(),list=[]
 e.signal=(k,v)=>{if(k==='speak')list.push(v)}
 e.update({tts:true,speakMin:66,wordMute:['忽略'],combineVoice:true,audio:[{key:'欢迎',value:'/assets/test.wav'}],emotes:[{key:'桃',value:'/assets/test.png'}]})
 emit(e,'danmaku','本人',account);emit(e,'danmaku','桃桃');emit(e,'danmaku','忽略')
 peach(e,10,'g1');assert.equal(list.length,0)
 emit(e,'danmaku','欢迎忽略');assert.equal(list[0].short,'欢迎');assert.equal(list[0].audio,'/assets/test.wav')
 peach(e,66,'g2');assert.equal(list[1].kind,'gift')
})
test('R11 图片、字体和音频选择、按 UID 回读、取消与非白名单格式',async()=>{
 const e=setup(),asset=require('./native/assets.cjs')
 let pick
 const electron={dialog:{showOpenDialog:async()=>({filePaths:[pick]})}}
 for(const [kind,ext,mime] of [['image','png','image/png'],['font','ttf','font/ttf'],['sound','wav','audio/wav']]){
  pick=path.join(dir(),'fixture.'+ext);fs.writeFileSync(pick,kind)
  const url=await asset.pick(kind,null,electron,e,()=>true)
  assert.equal(asset.serve(url,e,(code,data,type)=>[code,data.toString(),type].join('|')),'200|'+kind+'|'+mime)
  assert.equal(await asset.pick(kind,null,electron,e,()=>false),undefined)
 }
 await assert.rejects(asset.pick('image',null,electron,e,()=>true))
 assert.equal(asset.serve('/assets/../demo',e,code=>code),404)
})
test('R12 OBS 模拟录制、停止录制、接管、断开和切换账号保护',async()=>{
 const methods=[]
 let active=true,recording=false
 class FakeOBS{
  async connect(){}
  async call(cmd){methods.push(cmd);if(cmd==='GetRecordStatus')return {outputActive:recording};if(cmd==='StartRecord')recording=true;if(cmd==='StopRecord')recording=false;if(cmd==='StopStream')active=false;return {outputActive:active}}
  async disconnect(){methods.push('disconnect')}
 }
 const execute=(cmd,valid=true)=>obs(FakeOBS,'ws://127.0.0.1',cmd,{url:'rtmps://test.invalid',key:'fixture',takeover:true},()=>valid)
 await execute('record');await execute('stopRecord');await execute('start')
 await assert.rejects(execute('record',false))
 assert.deepEqual(methods.filter(x=>x!=='GetStreamStatus'&&x!=='disconnect'),['GetRecordStatus','StartRecord','GetRecordStatus','StopRecord','StopStream','SetStreamServiceSettings','StartStream'])
 assert.equal(methods.filter(x=>x==='disconnect').length,4)
})

const settle=()=>new Promise(r=>setImmediate(r))
test('R13 使用二代模拟账号验证发言、礼物和房管，推流工具选择、关联与移除，快速重启与登出',async t=>{
 const app=new EventEmitter(),auth=new EventEmitter(),root=dir(),events=[],tool=path.join(root,'mock.exe')
 fs.writeFileSync(tool,'not a real executable')
 let info={userID:123},handler
 const ok=data=>({success:true,data})
 const record=k=>(...args)=>{events.push([k,...args]);return ok(true)}
 const api={
   manager:{getManagerList:()=>ok([{uid:74}]),addManager:record('add'),deleteManager:record('remove'),authorKick:record('kick')},
   danmu:{sendDanmu:record('send')},gift:{getLiveGiftList:id=>ok({giftList:[{id:1,name:'小桃',price:50,private:1}]})}
 }
 Object.assign(auth,{getTokenInfo:async()=>info,isAuthenticated:()=>!!info,getApiInstance:()=>api})
 Object.assign(app,{getPath:()=>root,getAppPath:()=>__dirname,relaunch:record('relaunch'),quit:record('quit')})
 const wc={isDestroyed:()=>false,mainFrame:{},send:()=>{}},event={sender:wc,senderFrame:wc.mainFrame}
 const free=async()=>{const net=require('node:net').createServer().listen(0,'127.0.0.1');await once(net,'listening');const port=net.address().port;net.close();await once(net,'close');return port}
 process.env.ACL_TEST_PORT=String(await free())
 const host=install({tokenManager:auth,roomManager:{getRoomInfo:()=>({liveId:'mock'}),getAllRooms:()=>[]},peachGiftMonitor:{getStatus:()=>({})},getMainWindow:()=>({webContents:wc}),electron:{app,dialog:{showOpenDialog:async()=>({filePaths:[tool]})},shell:{openPath:f=>{events.push(['tool',f]);return ''}},ipcMain:{handle:(n,f)=>handler=f,removeHandler:()=>{}}}})
 t.after(()=>app.emit('before-quit'))
 await host.ready;await settle()
 const state=()=>handler(event,'state'),s=await state(),call=(name,d={})=>handler(event,name,{...d,version:s.version,epoch:s.epoch})
 assert.equal(s.owner,'123')
 await call('send',{value:'  消息  '});assert.deepEqual(events.pop(),['send','mock','消息'])
 await assert.rejects(call('send',{value:' '}));assert.deepEqual(await call('gifts'),['小桃'])
 assert.deepEqual(await call('gifts',{details:true}),[{giftId:1,giftID:1,giftName:'小桃',price:50}])
 assert.equal((await call('managers'))[0].uid,74)
 for(const name of ['add','remove','kick'])await call(name,{uid:'74'})
 assert.deepEqual(events.splice(0),[['add',74],['remove',74],['kick','mock',74]])
 await assert.rejects(call('add',{uid:'bad'}))
 await call('streamTool',{cmd:'choose'});await call('streamTool',{cmd:'sync',enabled:true})
 assert((await state()).streamTool.enabled)
 await call('streamTool',{cmd:'open'});assert.deepEqual(events.pop(),['tool',tool])
 await call('streamTool',{cmd:'clear'});await assert.rejects(call('streamTool',{cmd:'open'}))
 const port=await free()
 await call('signalPort',{value:port});assert.equal((await state()).signal.port,port)
 const occupied=require('node:net').createServer().listen(0,'127.0.0.1');await once(occupied,'listening');t.after(()=>occupied.close())
 await assert.rejects(call('signalPort',{value:occupied.address().port}));assert.equal((await state()).signal.port,port)
 const id=randomUUID()
 await call('config',{value:{applets:[{id,name:'测试',main:'<template>ok</template>'}]}})
 await call('appletSettings',{id,value:{a:10}})
 assert.equal((await state()).config.applets[0].settings.a,10)
 await assert.rejects(call('appletSettings',{id,value:{a:'x'.repeat(65537)}}))
 await assert.rejects(handler({...event,senderFrame:{}},'state'))
 await call('restart');assert.deepEqual(events.splice(0),[['relaunch'],['quit']])
 info=null;auth.emit('logout');await settle();assert.equal((await state()).owner,'')
 await assert.rejects(call('send',{value:'不可发送'}));assert.equal(events.length,0)
})
const renderer=p=>require(require.resolve(p,{paths:[path.join(__dirname,'packages/renderer')]}))
const vue=renderer('vue'),ts=renderer('typescript')
function logic(file,names,mocks={}){
 const src=fs.readFileSync(path.join(__dirname,'packages/renderer/src',file),'utf8')
 const body=(file.endsWith('.vue')?src.split('<script setup lang="ts">')[1].split('</script>')[0]:src).replace(/^import .*$/gm,'').replace(/^export /gm,'')
 const code=ts.transpileModule(body,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true})
 assert.equal(code.diagnostics.length,0)
 const e=setup(),copyObj=v=>JSON.parse(JSON.stringify(v))
 const env={...vue,crypto:require('node:crypto'),cfg:vue.ref(copyObj(e.config)),assets:vue.ref({styles,localStyles:require('./native/assets/styles/toolBox.json'),tiers:{peach:rulesFrom('peach')}}),copyObj,
   ask:(s,cb)=>cb(),save:()=>e.update(copyObj(env.cfg.value)),MessagePlugin:{error:msg=>{throw Error(msg)}},...mocks}
 if(['components/StudioThemes.vue','components/StudioDesigner.vue'].includes(file)){
   delete env.cfg
   env.assets.value.fields=require('./native/parity.cjs').fields
   env.state=vue.ref({config:e.config,lines:[],cards:[]})
   env.savedFields=keys=>copyObj(Object.fromEntries(keys.map(k=>[k,e.config[k]])))
   env.saveFields=value=>{e.update(copyObj(value));env.state.value.config=e.config;return true}
   env.useStudioDraft=(read,write)=>{
     const draft=vue.ref(read())
     return {draft,dirty:vue.ref(false),busy:vue.ref(false),previous:vue.ref(null),commit:()=>write(copyObj(draft.value))}
   }
 }
 if(file==='stores/studio.ts')Object.assign(env,require('./packages/renderer/src/stores/health.ts'))
 if(file==='stores/studio.ts')for(const name of ['cfg','assets','save','ask','copyObj'])delete env[name]
 return {e,env,...new Function(...Object.keys(env),code.outputText+'\nreturn {'+names+'}')( ...Object.values(env))}
}
test('R14 执行样式编辑器的组件增删、复制、移动、模板、JSON 预设和双端同步',()=>{
 const s=logic('components/StudioDesigner.vue','load,add,change,side,widgets,createTemplate,group,toOther,parse')
 s.load('web');const n=s.widgets.value.length
 s.add();s.change('duplicate');const a=s.widgets.value
 assert.equal(a.length,n+2);assert.notEqual(a[n].id,a[n+1].id)
 const last=a[n+1].id;s.change('up');assert.equal(a[n].id,last)
 s.change('down');s.change('remove');assert.equal(a.length,n+1)
 s.createTemplate();assert.match(s.group.value.advHtml,/getContent/)
 s.toOther();assert.deepEqual(s.e.config.toolWidgets,s.e.config.widgets)
 const json=JSON.stringify(s.e.config.toolWidgets)
 s.side.value='toolWidgets';s.load('local');s.parse(json)
 assert.equal(s.group.value.widgets.length,n+1);assert.throws(()=>s.parse('{"bad":[] }'))
})
test('R15 在皮肤与挂件新建、应用、更新、删除超级聊主题，保留各档留言与触发规则',()=>{
 const e=setup(),book=vue.reactive(JSON.parse(JSON.stringify(e.config)))
 const triggers=()=>book.rules.map(({min,seconds,title})=>[min,seconds,title])
 const before=triggers()
 const s=logic('components/StudioPinStyle.vue','selectRule,chosen,name,rule,apply,store,remove',{
   defineProps:()=>({book}),defineEmits:()=>()=>{},defineModel:key=>vue.ref(key==='source'?'peach':0),
   state:vue.ref({config:e.config})
 })
 s.name.value='桃花';s.rule.value.color='#ff8899';s.store()
 assert.equal(book.themes.length,1)
 s.selectRule(1);s.apply('桃花');assert.equal(s.rule.value.color,'#ff8899')
 s.rule.value.color='#acefff';s.store()
 assert(book.rules.slice(0,2).every(x=>x.color==='#acefff'))
 s.remove();assert.equal(book.themes.length,0)
 assert(book.rules.slice(0,2).every(x=>!x.themeName&&x.color==='#acefff'&&x.theme.config.text===x.title))
 assert.deepEqual(triggers(),before)
})
test('R526 通用超级聊可独立跟随两端皮肤，自定义和一代布局保留原卡片',()=>{
 const e=setup()
 assert(!e.publicData().visual.pinSkin)
 e.update({skin:'lucky-lamb',useBasicSkin:true,skinSC:true,local:{...e.config,skinSC:false,useBasicSkin:true}})
 assert.equal(e.publicData().visual.pinSkin.id,'lucky-lamb')
 assert(!e.publicData(true).visual.pinSkin)
 const saved=settings(JSON.parse(JSON.stringify(e.config)))
 assert.equal(saved.skinSC,true);assert.equal(saved.local.skinSC,false)
 e.update({useBasicSkin:false})
 assert(!e.publicData().visual.pinSkin)
})
test('R16 读取一代双端高亮配置，验证全部皮肤、独立字号和备份恢复',()=>{
 const e=setup()
 const c=migrate({common:{blackList:[]},web:{hightLight:{boss:true,concerned:false}},toolBox:{hightLight:{manager:true,boss:false}}},e.config).config
 assert(c.markRank&&!c.markWatched&&c.local.markManager&&!c.local.markRank)
 for(const skin of SKIN_PACKS){
   e.update({...c,skin:skin.id,fontSize:35,opacity:44,local:{...c.local,fontSize:22}})
   const d=e.publicData(),local=e.publicData(true)
   assert.equal(d.skin.id,skin.id);assert.equal(d.visual.opacity,44);assert.equal(d.visual.fontSize,35)
   assert.equal(local.visual.fontSize,22)
   const restored=settings(JSON.parse(JSON.stringify(e.config)))
   assert.equal(restored.skin,skin.id);assert.equal(restored.local.markManager,true)
 }
})
test('R17 实际语音队列上限、同人连读、音量和语速，离线语音引擎替身',async()=>{
 const spoken=[]
 const speechSynthesis={getVoices:()=>[],speak:u=>spoken.push(u),cancel:()=>{}}
 class MockAudio{pause(){}load(){}removeAttribute(){}}
 const s=logic('stores/studio.ts','state,speak,clear,queue',{window:{speechSynthesis},speechSynthesis,Audio:MockAudio,SpeechSynthesisUtterance:class{constructor(text){this.text=text}}})
 s.state.value={config:{voiceQueue:2,rate:1.2,volume:60}}
 for(const text of ['一','二','三','四'])s.speak({uid:'7',kind:'danmaku',short:text,text:'观众说'+text})
 assert.equal(s.queue.length,2)
 for(let i=0;i<3;i++){spoken[i].onend();await settle()}
 assert.deepEqual(spoken.map(x=>x.text),['观众说一','三','四'])
 assert.equal(spoken[0].volume,0.6);assert.equal(spoken[0].rate,1.2)
 s.clear()
})

test('R18 模拟音乐服务与播放器，翻译歌词、暂停、跳转、自动下一首和随机歌单',async()=>{
 const e=setup(),calls=[]
 e.update({autoNext:true,songApi:'http://127.0.0.1:6999',translation:true,playlist:[{title:'备用',id:'901',artist:'匿名'}]})
 e.game('addSong',{title:'第一首'});e.game('addSong',{title:'第二首',id:'802'})
 const snap=()=>({config:e.config,epoch:e.roomEpoch,version:e.version,games:structuredClone(e.games)})
 const api={studio:async(name,d)=>{
  if(name==='state')return snap()
  if(name==='game'){e.game(d.name,d.value);return true}
  if(name==='music'){calls.push([d.cmd,d.value]);return d.cmd==='search'?[{id:'801'}]:{url:'mock://local/'+d.value,lyrics:'[00:01]原文',translation:'[00:00]起始\n[00:06]翻译'}}
  throw Error(name)
 }}
 class Player{
  currentTime=0;duration=100
  async play(){this.paused=false;this.onplay()}
  pause(){this.paused=true;this.onpause()}
 }
 const s=logic('stores/studio.ts','state,player,playSong,seek,toggleSong,finishSong,randomTrack,playback',{window:{electronApi:api},Audio:Player})
 s.state.value=snap()
 const first=e.games.songs[0]
 await s.playSong(first);assert.equal(s.player.src,'mock://local/801')
 s.toggleSong();assert(!s.playback.value.active);s.toggleSong();assert(s.playback.value.active)
 s.seek(7);s.player.ontimeupdate();await settle()
 assert.equal(e.games.lyrics,'翻译')
 await s.finishSong(first.id);await settle()
 assert.equal(first.status,'已唱');assert.equal(s.player.src,'mock://local/802')
 await s.randomTrack();assert.equal(s.player.src,'mock://local/901')
})
function extract(file,parts,names,dependencies={}){
 const src=fs.readFileSync(path.join(__dirname,'packages/renderer/src',file),'utf8')
 const js=parts.map(([start,end])=>{const i=src.indexOf(start),k=src.indexOf(end,i+1);assert(i>=0&&k>i,start);return src.slice(i,k)}).join('\n')
 const code=ts.transpileModule(js,{compilerOptions:{target:ts.ScriptTarget.ES2022},reportDiagnostics:true})
 assert.equal(code.diagnostics.length,0)
 const env={console:{log(){},warn(){},error(){}},...dependencies}
 return new Function(...Object.keys(env),code.outputText+'\nreturn {'+names+'}')(...Object.values(env))
}
test('R19 二代退出时清除账号资料、二维码和缓存，用户设置保持不变',async()=>{
 let called=0
 const userInfo=vue.ref({userID:123}),fullUserInfo=vue.ref({userID:123}),loginState=vue.ref({isLoggedIn:true,isLogging:true,qrCode:'temp',loginError:'temp'})
 const cache=new Map([['userInfo','fixture'],['sidebarState','1']])
 const s=extract('stores/account.ts',[['async function logout()', 'async function handleLoginSuccess']],'logout',{window:{electronApi:{login:{logout:async()=>{called++}}}},userInfo,fullUserInfo,loginState,localStorage:{removeItem:k=>cache.delete(k)}})
 await s.logout();assert.equal(called,1);assert(!cache.has('userInfo'));assert(cache.has('sidebarState'))
 assert.equal(userInfo.value,null);assert.equal(fullUserInfo.value,null)
 assert(!loginState.value.isLoggedIn&&!loginState.value.qrCode&&!loginState.value.isLogging)
})
test('R20 创建直播表单草稿、标题分区与封面引用，测试流地址拆分与复制，模拟转码就绪',async()=>{
 const basicForm={title:'本地试播',category:[1,2],cover:'fixture.jpg',mode:'landscape'}
 const streamInfo=vue.ref(null),streamStatus=vue.ref(''),transcodeInfo=vue.ref([]),copied=[]
 let stored,tick,success=false,data=[]
 const {splitRtmpUrlAndKey,signalResolution}=logic('utils/streamAddress.ts','splitRtmpUrlAndKey,signalResolution')
 const f=extract('pages/LiveCreatePage.vue',[
  ['function loadDraft()','function normalizeCategoryDraft()'],
  ['async function copyField(', 'function formatExpiry('],
  ['function formatRtmpServer(', 'function getModeText('],
  ['function platformCheckFailed()', 'async function loadStreamInfo(']
 ],'saveDraft,flushDraft,loadDraft,formatRtmpServer,splitRtmpUrlAndKey,copyStreamUrl,copyStreamKey,startStreamStatusCheck',{
  splitRtmpUrlAndKey,signalResolution,waitingForObs:vue.ref(false),quickStage:vue.ref(''),automatic:false,startLiveLoading:vue.ref(false),cancelAutoStart(){},pollRevision:0,basicForm,streamInfo,streamStatus,transcodeInfo,canStartLive:vue.computed(()=>streamStatus.value==='streaming'),transcodeStreamName:vue.ref('mock-stream'),streamCheckTimer:vue.ref(null),
  MessagePlugin:{success(){}},isRestoringDraft:vue.ref(false),DRAFT_KEY:'fixture',draftTimer:0,draftExtra:{},disposed:false,route:{path:'/live/create'},
  localStorage:{getItem:()=>stored,setItem:(_,v)=>stored=v},navigator:{clipboard:{writeText:x=>copied.push(x)}},setTimeout:()=>1,clearTimeout(){}, 
  getApiBase:()=> 'http://localhost:1',setInterval:fn=>{tick=fn;return 1},clearInterval:()=>{},
  fetch:async url=>({json:async()=>url.includes('auth/status')?{success:true,data:{authenticated:success}}:{success:true,data}})
 })
 f.saveDraft();f.flushDraft();basicForm.title='';basicForm.category=[];basicForm.cover='';f.loadDraft()
 assert.equal(basicForm.title,'本地试播');assert.deepEqual(basicForm.category,[1,2]);assert.equal(basicForm.cover,'fixture.jpg')
 basicForm.title='';basicForm.cover='';f.saveDraft();f.flushDraft();f.loadDraft();assert.equal(basicForm.title,'');assert.equal(basicForm.cover,'')
 assert.equal(f.formatRtmpServer('test.invalid'),'rtmp://test.invalid/live')
 const parts=f.splitRtmpUrlAndKey('rtmps://test.invalid/live/fixture?abc=1')
 assert.deepEqual(parts,{server:'rtmps://test.invalid/live',key:'fixture?abc=1'})
 streamInfo.value={rtmpUrl:parts.server,streamKey:parts.key}
 await f.copyStreamUrl();await f.copyStreamKey();assert.deepEqual(copied,[parts.server,parts.key])
 await f.startStreamStatusCheck();assert.equal(streamStatus.value,'error')
 success=true;await f.startStreamStatusCheck();await tick();assert.equal(streamStatus.value,'connecting')
 data=[{id:2}];await tick();assert.equal(streamStatus.value,'connecting')
 data=[{id:2,resolution:'1920x1080'}];await tick();assert.equal(streamStatus.value,'streaming')
})
test('R21 官方来源三套主题、房间、头像及粉丝牌参数、拒绝非数字 UID',()=>{
 const state=vue.ref({room:'1001'}),values={uid:vue.ref(''),avatar:vue.ref(false),club:vue.ref(true),theme:vue.ref('default')}
 const s=extract('pages/StudioGames.vue',[['const officialUid=','const gifts=']],'officialUrl',{...vue,state,field:(_,k)=>values[k]})
 for(const t of ['default','hanyi','lanting']){
  values.theme.value=t;const url=new URL(s.officialUrl.value)
  assert.equal(url.pathname,'/room/1001');assert.equal(url.searchParams.get('theme'),t);assert.equal(url.searchParams.get('showAvatar'),'false');assert.equal(url.searchParams.get('showAuthorclubOnly'),'true')
 }
 values.uid.value='123?';assert.equal(s.officialUrl.value,'')
})
test('R22 目录导入使用相对路径，过滤隐藏文件及 node_modules，校验单文件和总容量',async()=>{
 const s=logic('utils/studioFiles.ts','readStudioFolder')
 const file=(name,size=1)=>({webkitRelativePath:'root/'+name,size,text:async()=>'ok',arrayBuffer:async()=>new Uint8Array([97]).buffer})
 const files=[file('index.html'),file('css/a.css'),file('sub/test.vue'),file('a.png'),file('.env'),file('node_modules/bad.js')]
 const site=await s.readStudioFolder(files),app=await s.readStudioFolder(files,true)
 assert.deepEqual(Object.keys(site),['index.html','css/a.css','a.png']);assert.equal(site['a.png'],'YQ==');assert.equal(app['sub/test.vue'],'ok')
 await assert.rejects(s.readStudioFolder([file('a.js',4000001)]))
 await assert.rejects(s.readStudioFolder([file('a.js',4000000),file('b.js',4000000),file('c.html')]))
})

test('R23 二代插件文件选择、空路径校验、安装请求、刷新列表和打开目录，模拟本机安装接口',async()=>{
 const events=[],installForm=vue.ref({filePath:''}),showInstallDialog=vue.ref(true)
 const f=extract('pages/PluginManagementPage.vue',[['const installPlugin = async','function getRandomIcon(']],'pickPluginFile,installPlugin,openPluginFolder',{
  installFormRef:vue.ref({validate:()=>true,clearValidate:()=>{}}),installForm,showInstallDialog,
  pluginStore:{installPluginFromFilePath:async file=>events.push(file)},refreshPlugins:async()=>events.push('refresh'),
  window:{electronApi:{dialog:{showOpenDialog:async()=>({filePaths:['example.zip']})},plugin:{openPluginsDir:async()=>events.push('open')}}}
 })
 await f.installPlugin();assert.equal(events.length,0)
 await f.pickPluginFile();await f.installPlugin();assert(!showInstallDialog.value)
 assert.equal(installForm.value.filePath,'');await f.openPluginFolder()
 assert.deepEqual(events,['example.zip','refresh','open'])
})
test('R24 桌面窗口大小、置顶、Ctrl+F1 至 F3、穿透与快捷键释放，模拟系统窗口',async t=>{
 const root=dir(),auth=new EventEmitter(),app=new EventEmitter(),keys=new Map()
 let handler,current
 class Window extends EventEmitter{
   constructor(options){super();this.opts=options;this.webContents={setWindowOpenHandler(){},on(){}};current=this}
   isVisible(){return this.visible}
   showInactive(){this.visible=true}
   hide(){this.visible=false}
   isDestroyed(){return !!this.dead}
   destroy(){this.dead=true;this.emit('closed')}
   setIgnoreMouseEvents(v){this.ignore=v}
   loadURL(url){this.url=url;this.emit('ready-to-show')}
 }
 Object.assign(auth,{getTokenInfo:async()=>null,isAuthenticated:()=>false})
 Object.assign(app,{getPath:()=>root,getAppPath:()=>__dirname})
 const wc={isDestroyed:()=>false,mainFrame:{},send:()=>{}},event={sender:wc,senderFrame:wc.mainFrame}
 const port=require('node:net').createServer().listen(0,'127.0.0.1');await once(port,'listening')
 process.env.ACL_TEST_PORT=String(port.address().port);port.close();await once(port,'close')
 const host=install({tokenManager:auth,roomManager:{getRoomInfo:()=>null,getAllRooms:()=>[]},peachGiftMonitor:{getStatus:()=>({})},getMainWindow:()=>({webContents:wc}),electron:{app,BrowserWindow:Window,globalShortcut:{register:(k,f)=>keys.set(k,f),unregister:k=>keys.delete(k)},ipcMain:{handle:(n,f)=>handler=f,removeHandler:()=>{}}}})
 t.after(()=>app.emit('before-quit'))
 await host.ready;await settle()
 const state=()=>handler(event,'state'),s=await state(),call=(name,d={})=>handler(event,name,{...d,version:s.version,epoch:s.epoch})
 await call('config',{value:{desktopWidth:350,desktopHeight:570,alwaysTop:true,hotkeys:true}})
 await call('desktop',{value:'danmaku'})
 assert.equal(current.opts.width,350);assert.equal(current.opts.height,570);assert(current.opts.alwaysOnTop)
 assert.match(current.url,/danmaku\?desktop=1/);assert.equal(keys.size,3)
 keys.get('Ctrl+F1')();assert(!current.visible);keys.get('Ctrl+F1')();assert(current.visible)
 keys.get('Ctrl+F2')();assert(current.ignore);keys.get('Ctrl+F3')()
 assert.equal(keys.size,0);assert(current.dead)
})
