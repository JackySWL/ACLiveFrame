'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{EventEmitter}=require('node:events')
const {Studio,audienceRow}=require('./native/engine.cjs')
const ts=require(require.resolve('typescript',{paths:[path.resolve('packages/renderer')]}))
const sdk=path.join(process.env.PHASE4_APP||__dirname,'node_modules/acfunlive-http-api/dist')
function src(file,imports={}) {
 const code=fs.readFileSync(path.join('packages/main/src',file+'.ts'),'utf8')
 const result=ts.transpileModule(code,{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}})
 assert.equal(result.diagnostics.length,0)
 const exports={}
 const quiet={info(){},error(){},warn(){},log(){},debug(){}}
 new Function('require','exports','console',result.outputText)(name=>imports[name]||{},exports,quiet)
 return exports
}
const {readBadgeRank}=src('server/readBadgeRank',{'acfunlive-http-api/dist/core/ApiUtils':require(path.join(sdk,'core/ApiUtils'))})
const lookup=(data,uid=101,auth=true)=>readBadgeRank({getHttpClient:()=>({
 getAuthHeader:()=>auth?'fixture':'',
 async get(url) {
  assert.equal(url,'https://live.acfun.cn/rest/pc-direct/fansClub/friendshipDegreeRankInfo?uperId=101')
  return {success:true,data}
 }
})},uid)
test('Q01 守护榜真实字段名与嵌套用户信息，保留排名与亲密度',async()=>{
 const result=await lookup({result:0,friendshipDegreeRank:[
  {userId:99,medalLevel:17,userInfo:{id:'99',name:'示例',headUrl:'https://static.invalid/a.png'},friendshipDegree:14620},
  {userInfo:{id:'102',name:'示例二'},medalLevel:3,friendshipDegree:200}],rankList:[]})
 assert(result.success)
 assert.deepEqual(result.data.map(r=>[r.userID,r.level,r.experience,r.rank]),[[99,17,14620,1],[102,3,200,2]])
 const user=audienceRow(result.data[0])
 assert.equal(user.name,'示例');assert.equal(user.level,17);assert.equal(user.avatar,'https://static.invalid/a.png')
})
test('Q02 旧版榜单、无粉丝团及明确的空列表',async()=>{
 assert.equal((await lookup({result:0,rankList:[{userId:44,nickname:'旧格式',level:6,friendshipDegree:950}]})).data[0].nickname,'旧格式')
 for(const data of [{hasFansClub:false},{friendshipDegreeRank:[]},{rankList:[]}])assert.deepEqual((await lookup(data)).data,[])
})
test('Q03 不把缺少授权、错误回执和未知字段误显示为空榜',async()=>{
 for(const data of [{result:2},{},{friendshipDegreeRank:'x'},{friendshipDegreeRank:[null]}])assert.equal((await lookup(data)).success,false)
 assert.equal((await lookup({},-2)).success,false)
 assert.equal((await lookup({rankList:[]},101,false)).success,false)
})
const norm=src('events/normalize')
const {AcfunAdapter}=src('adapter/AcfunAdapter',{'events':{EventEmitter},'../events/normalize':norm,'acfunlive-http-api':require(sdk)})
test('Q04 SDK 补发的历史消息及其批次不能再次产生实时弹幕',()=>{
 const received=[],adapter=Object.create(AcfunAdapter.prototype)
 adapter.config={roomId:'101',debug:false}
 adapter.safeEmit=(kind,e)=>{if(kind==='event')received.push(e)}
 const e={content:'投票@A',userInfo:{userID:33,nickname:'示例'},sendTime:Date.now()}
 const previous={...e,isHistory:true}
 for(let i=0;i<2;i++) {
  adapter.handleDanmuEvent(previous)
  adapter.handleDanmuEvent({type:'recentComment',data:[previous]})
  adapter.handleDanmuEvent({type:'comment',raw:previous})
  adapter.handleDanmuEvent({danmuInfo:previous})
 }
 assert.equal(received.length,0)
 adapter.handleDanmuEvent({...e,type:'comment'})
 assert.equal(received.length,1);assert.equal(received[0].event_type,'danmaku');assert.equal(received[0].content,e.content)
})
test('Q05 另一入口的历史消息不触发语音、点歌、投票或旧版挂件',()=>{
 const engine=new Studio(fs.mkdtempSync(path.join(os.tmpdir(),'acl-q05-')))
 engine.config.room='101'
 let played=0,visible=0,speech=0
 engine.config.tts=true;engine.config.speakKinds=['danmaku'];engine.play=()=>played++;engine.onVisible=()=>visible++
 engine.signal=t=>{if(t==='speak')speech++}
 const e={room_id:'101',user_id:'33',user_name:'示例',event_type:'danmaku',content:'点歌@示例',ts:Date.now()}
 for(const flags of [{isHistory:true},{raw:{isHistory:true}},{raw:{danmuInfo:{isHistory:true}}},{raw:{raw:{isHistory:true}}}])engine.receive({...e,...flags})
 assert.deepEqual([engine.lines.length,engine.localLines.length,played,visible,speech],[0,0,0,0,0])
 engine.receive(e)
 assert.deepEqual([engine.lines.length,engine.localLines.length,played,visible,speech],[1,1,1,1,1])
})
const {officialURL,officialPreview}=require('./native/official.cjs')
const base='https://live.acfun.cn/room/101?theme=default&showAuthorclubOnly=false&showAvatar=true'
test('Q06 官方来源仅允许本站数字房间和固定主题，忽略未定义参数',()=>{
 for(const name of ['default','hanyi','lanting']){
  const url=base.replace('default',name)
  assert.equal(officialURL(url+'&unrelated=extra'),url)
 }
 for(const bad of ['http://localhost',base.replace('101','abc'),base.replace('default','x'),base.replace('live.acfun.cn','127.0.0.1'),base.replace('https:','http:'),base.replace('true','1')])assert.throws(()=>officialURL(bad))
})
test('Q07 官方预览隔离窗口、隐藏、切换主题和清理，不重开重复连接',()=>{
 const win=new EventEmitter(),parent=win.webContents=new EventEmitter()
 parent.getZoomFactor=()=>1
 win.isDestroyed=()=>false;win.getContentSize=()=>[1000,680]
 const list=[]
 win.contentView={addChildView:v=>list.push(v),removeChildView:v=>list.splice(list.indexOf(v),1)}
 const session={setPermissionCheckHandler(){},setPermissionRequestHandler(){},on(){},webRequest:{onBeforeRequest(){}}}
 const calls=[]
 class View{
  constructor({webPreferences:options}){
   assert(options.sandbox&&options.contextIsolation&&options.webSecurity&&!options.nodeIntegration)
   assert.equal(options.session,session)
   const wc=this.webContents=new EventEmitter()
   wc.isDestroyed=()=>!!wc.destroyed
   wc.close=()=>wc.destroyed=true
   wc.setWindowOpenHandler=f=>assert.equal(f().action,'deny')
   wc.loadURL=async url=>{calls.push(url)}
   wc.setAudioMuted=b=>assert(b)
  }
  setVisible(b){this.visible=b}
  setBackgroundColor(){}
  setBounds(r){this.bounds=r}
 }
 const ctx=officialPreview({WebContentsView:View,session:{fromPartition:k=>{assert(!k.startsWith('persist:'));return session}}},()=>win,()=>assert.fail())
 const d={url:base,x:10,y:15,width:400,height:260}
 ctx.update(d);ctx.update({...d,y:20});assert.equal(list.length,1);assert.equal(calls.length,1)
 assert.equal(list[0].bounds.y,20);ctx.update({hide:true});assert.equal(list[0].visible,false)
 ctx.update({...d,url:base.replace('default','hanyi')});assert.equal(calls.length,2)
 assert.equal(list[0].visible,true)
 const item=list[0]
 ctx.update({close:true});assert.equal(list.length,0);assert(item.webContents.destroyed)
 assert.equal(parent.listenerCount('did-start-navigation'),0)
 ctx.update(d);parent.emit('render-process-gone');assert.equal(list.length,0)
})

test('R3 使用应用自带的 SDK 和二代事件适配器核对真实结构的礼物与后续弹幕',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'acl-r3-gifts-'))
 t.after(()=>fs.rmSync(dir,{force:true,recursive:true}))
 const e=new Studio(dir);e.switchOwner('101')
 const {parseGift,parseComment}=require(path.join(sdk,'core/EventParser'))
 const adapter=Object.create(AcfunAdapter.prototype)
 adapter.config={roomId:'101',debug:false}
 const received=[]
 adapter.safeEmit=(kind,data)=>{if(kind==='event'){received.push(data);e.receive(data)}}
 const userInfo={userId:503,nickname:'晚风'}
 function send(n,rank,name='甜甜圈',wallet=1){
   const gift=parseGift({userInfo,giftId:573,rank,batchSize:n,comboCount:n+3,sendTimeMs:Date.now()},
    {giftID:573,giftName:name,payWalletType:wallet,price:1000})
   adapter.handleDanmuEvent({...gift,type:'gift'})
 }
 e.update({scGiftMode:'count',scGiftNames:['甜甜圈'],scGiftWindow:45,giftRules:[{min:3,seconds:48}]})
 send(1,0,'甜甜圈',2)
 send(30,30000,'其他礼物')
 assert.equal(received.length,2)
 assert.equal(e.cards.length,0)
 send(2,0,'甜甜圈',2)
 assert.deepEqual(e.cards.map(x=>[x.name,x.uid,x.unit,x.amount]),[['晚风','503','件',3]])
 adapter.handleDanmuEvent({...parseComment({userInfo,content:'晚上好',sendTimeMs:Date.now()}),type:'comment'})
 assert.equal(e.cards[0].content,'晚上好')
 e.update({scGiftMode:'value',giftRules:[{min:3,seconds:60}]})
 send(20,20000,'甜甜圈',2);assert.equal(e.cards.length,0)
 send(3,3000)
 assert.deepEqual(e.cards.map(x=>[x.uid,x.unit,x.amount]),[['503','AC币',3]])
 assert.equal(e.goal.getLiveSnapshot().todayRealCount,0)
})
