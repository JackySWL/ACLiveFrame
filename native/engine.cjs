'use strict'
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto')
const {PeachGoalCore}=require('./lib/goal')
const {buildPeachPresetRules}=require('./lib/peachThemes')
const {SKIN_PACKS,buildSuperChatRulesFromSkin,buildDanmakuStyleFromSkin,migrateIllustratedSkin}=require('./lib/skinPacks')
const {LEADERBOARD_STYLE_PRESETS}=require('./lib/peachLeaderboardTheme')
const requests=require('./requests.cjs')
const {SongDesk,key:songKey}=require('./song-desk.cjs')
const parity=require('./parity.cjs')
const {audiencePeach,canDisplay}=require('./distribution.cjs')
const superChat=require('./super-chat.cjs')
const {Club}=require('./club.cjs')
const {restricted}=require('./club-ledger.cjs')
const {clubDefaults,cleanClub}=require('./lib/club')
const styles=require('./assets/styles/web.json')
const types={danmaku:1000,like:1001,enter:1002,follow:1003,gift:1005,richText:1006,joinClub:1007,shareLive:1008}
const text=(a,max=250)=>String(a??'').trim().slice(0,max)
const clamp=(a,l,h)=>Math.max(l,Math.min(h,Number(a)||0))
const uid=a=>/^\d{1,20}$/.test(String(a))?String(a):''
const cleanURL=v=>/^https?:\/\//i.test(v)?text(v,1200):''
function eventGiftIcon(gift){
 // Use the SDK's own gift art. Some gifts expose only smallPngPic.
 for(const value of [gift.pngPic,gift.webpPic,gift.smallPngPic,gift.pngPicList?.[0]?.url,gift.webpPicList?.[0]?.url,gift.smallPngPicList?.[0]?.url]){
  if(typeof value!=='string')continue
  const url=cleanURL(value.trim().replace(/^\/\/(?=[^/])/,'https://'))
  if(url)return url
 }
 return ''
}
const arr=v=>Array.isArray(v)?v:[]
function read(file,fallback){try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw Error('无法读取 '+path.basename(file));return fallback}}
function save(file,data){
 fs.mkdirSync(path.dirname(file),{recursive:true})
 fs.writeFileSync(file+'.new',JSON.stringify(data));fs.renameSync(file+'.new',file)
}
function rulesFrom(id){
 const base=id==='peach'?buildPeachPresetRules():buildSuperChatRulesFromSkin(id)
 return base.map(x=>({theme:x.theme,min:x.triggerValue,seconds:x.listDuration/1000,color:x.theme?.background?.backgroundColor||'#e45779',title:x.theme?.config?.text||''})).sort((a,b)=>a.min-b.min)
}
function defaults(){
 return {...structuredClone(parity.options),...structuredClone(superChat.defaults),club:clubDefaults(),room:'',visible:Object.keys(types),showPeach:true,blocked:[],watched:[],words:[],emoOn:true,emoMax:5,emotes:[],enabled:true,scWeb:true,slots:2,rules:rulesFrom('peach'),showNext:false,
   skin:'sakura-glass',skinMotion:true,encoreSC:true,useBasicSkin:false,font:'',fontSize:19,rows:25,bg:'#241222',ink:'#ffffff',accent:'#ffb7d5',opacity:78,avatars:true,medals:true,combine:true,combineGift:false,combineLike:false,combineEnter:false,clubOnly:false,clubLevel:0,reverse:false,
   html:'',css:'',widgets:null,board:{},nameLimit:18,keepSeconds:0,tts:false,voice:'',rate:1,volume:70,speakKinds:['danmaku','gift'],speakMin:0,ignoreSelf:true,readTemplate:'{昵称}说，{内容}',voiceMode:'system',audio:[],combineVoice:false,
   alwaysTop:true,hotkeys:true,desktopWidth:420,desktopHeight:620,songPrice:0,skipSong:false,skipCooldown:60,songWords:[],songUsers:[],songAuto:false,lyricsColor:'#ffffff',lyricsSize:28,songKeyword:'点歌',songCooldown:10,source:'',queueMax:50,obsUrl:'ws://127.0.0.1:4455',obsSync:false,background:'',voiceRules:{},songApi:'',toolWidgets:null,autoNext:true}
}
function settings(input,{fromDisk=false}={}){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('无效的配置文件')
 const def=defaults(),out={...def}
 for(const key of Object.keys(def))if(Object.hasOwn(input,key)&&typeof input[key]===typeof def[key])out[key]=input[key]
 out.room=uid(out.room)
 try{out.club=cleanClub(out.club)}catch(e){
  if(!fromDisk)throw e
  // An unreadable welcome draft must not discard the host's existing tiers.
  try{
   out.club=cleanClub({...out.club,customWelcome:false,welcomeMessage:undefined,welcomeOverrides:[]})
  }catch{out.club=clubDefaults()}
 }
 for(const key of ['visible','speakKinds'])out[key]=arr(out[key]).filter(x=>Object.hasOwn(types,x))
 if(typeof input.showPeach!=='boolean')out.showPeach=out.visible.includes('gift')
 for(const key of ['blocked','watched','songUsers'])out[key]=[...new Set(arr(out[key]).map(uid).filter(Boolean))]
 out.songWords=arr(out.songWords).map(s=>text(s,45)).filter(Boolean)
 out.words=arr(out.words).map(s=>text(s,60)).filter(Boolean)
 out.words=[...new Set(out.words)];out.songWords=[...new Set(out.songWords)]
 out.emotes=arr(out.emotes).filter(x=>x?.key && x.value).map(x=>({scale:clamp(x.scale||48,8,200),key:text(x.key,40),value:text(x.value,500)})).filter(x=>x.key&&x.value).slice(0,500)
 out.audio=arr(out.audio).filter(x=>x?.key&&x.value).map(x=>({key:text(x.key,45),value:text(x.value,400)})).filter(x=>x.key&&x.value).slice(0,150)
 superChat.validate(out)
 for(const [key,a,b] of [['lyricsSize',10,100],['clubLevel',0,100],['songPrice',0,1e7],['skipCooldown',0,7200],['emoMax',1,20],['rows',1,120],['slots',1,5],['fontSize',10,80],['rate',0.4,3],['volume',0,100],['opacity',0,100],['songCooldown',0,86400],['queueMax',1,200],['nameLimit',2,80],['desktopWidth',220,2100],['desktopHeight',160,1800],['keepSeconds',0,3600]])out[key]=clamp(out[key],a,b)
 for(const key of ['rows','slots','queueMax','nameLimit','emoMax','desktopWidth','desktopHeight'])out[key]=Math.floor(out[key])
 if(out.songPrice>0)out.songPrice=Math.max(1e-9,Number(out.songPrice.toFixed(9)))
 out.speakMin=clamp(out.speakMin,0,1e7)
 out.songKeyword=text(out.songKeyword,45)||'点歌'
 out.songApi=out.songApi.trim()
 parity.validate(out,types)
 migrateIllustratedSkin(out)
 if(out.local)migrateIllustratedSkin(out.local)
 if(!out.board||Array.isArray(out.board))out.board={}
 if(!out.voiceRules||Array.isArray(out.voiceRules))out.voiceRules={}
 out.obsUrl=out.obsUrl.trim()
 if(/^\d+$/.test(out.obsUrl))out.obsUrl='ws://127.0.0.1:'+Number(out.obsUrl)
 else if(/^(?:localhost|127\.0\.0\.1):\d+\/?$/i.test(out.obsUrl))out.obsUrl='ws://'+out.obsUrl
 if(!/^wss?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/i.test(out.obsUrl))throw Error('OBS 连接地址必须是本机 WebSocket 地址')
 const obsPort=out.obsUrl.match(/:(\d+)\/?$/)?.[1]
 if(obsPort&&(+obsPort<1||+obsPort>65535)){
   // Older versions accepted out-of-range ports. Preserve unrelated user preferences.
   if(!fromDisk)throw Error('OBS 端口应为 1 至 65535 之间的整数')
   out.obsUrl=def.obsUrl
 }
 if(Buffer.byteLength(JSON.stringify(out))>20000000)throw Error('配置过大，请使用素材文件')
 return out
}
function parse(e){
 if(!e||typeof e!=='object')return
 const raw=e.raw||{},kind=({comment:'danmaku',danmu:'danmaku',share:'shareLive',rich_text:'richText'})[e.event_type]||e.event_type
 if(!Object.hasOwn(types,kind))return
 const user=raw.userInfo||raw.danmuInfo?.userInfo||{},gift=raw.giftDetail||raw.gift||{}
 const peach=kind==='gift' && raw.peachSource==='homepage_gift_message'
 const key=text(raw.messageKey||raw.messageId||raw.danmuInfo?.messageId,180)
 if(peach && (!key||!Number.isSafeInteger(Number(raw.count))||Number(raw.count)<=0))return
 const rawCount=Number(raw.count??raw.giftCount??gift.count??1)
 if(kind==='gift'&&(!Number.isSafeInteger(rawCount)||rawCount<1||rawCount>1e8))return
 const count=kind==='gift'?rawCount:1
 let senderId=text(e.user_id||user.userID||user.userId||raw.userId,30)
 let name=text(e.user_name||user.nickname||user.name||'观众',70)
 if(peach){
   const nested=raw.danmuInfo?.userInfo
   const real=[e.user_id,user.userID,user.userId,nested?.userID,nested?.userId,raw.userId]
     .map(v=>text(v,30)).find(v=>/^[1-9]\d{0,15}$/.test(v)&&Number.isSafeInteger(Number(v)))
   const label=[e.user_name,user.nickname,user.name,nested?.nickname,nested?.name,raw.username]
     .map(v=>text(v,70)).find(v=>v&&!/^(?:热心(?:ACer|观众)|匿名(?:用户|观众)?|未识别观众|观众)$/i.test(v))
   if(raw.anonymousUser||(!real&&!label)){
     senderId='unknown-'+crypto.createHash('sha256').update(key).digest('hex').slice(0,20)
     name='未识别观众'
   }else{
     senderId=real||senderId
     name=label||'观众 UID '+real
   }
 }
 const giftName=peach?'主页桃子':text(gift.giftName||gift.name||raw.giftName||raw.gift?.name||'礼物',55)
 const wallet=peach?1:Number(gift.payWalletType??raw.payWalletType??0)
 const priced=Number(raw.value??(gift.price??gift.giftPrice??0)*count)
 const pay=peach?count:(wallet===2||!Number.isFinite(priced)?0:clamp(priced,0,1e11)/1000)
 const segments=arr(raw.segments||raw.richText?.segments).slice(0,40).map(s=>{
   const value=s?.segment||s||{},u=value.userInfo
   return u?{type:1900,segment:{userInfo:{nickname:text(u.nickname,60),userID:Number(u.userID)||0}}}:{type:1901,segment:{text:text(value.text||value.content,240)}}
 })
 const rich=segments.map(s=>s.segment.text||s.segment.userInfo?.nickname||'').join(' ')
 const label={richText:rich,like:'点赞',enter:'进入直播间',follow:'关注了主播',shareLive:'分享了直播间',joinClub:'加入守护团'}[kind]
 return {id:crypto.randomUUID(),segments:kind==='richText'?segments:undefined,time:Number.isFinite(+e.ts)&&+e.ts>0&&+e.ts<8640000000000000?+e.ts:Date.now(),kind,key,uid:senderId,name,
   message:text(kind==='gift'?('送出 '+giftName+' × '+count):(e.content||raw.content||label||''),500),
   avatar:cleanURL(user.avatar),medal:text(user.medal?.clubName,24),level:Number(user.medal?.level)||0,sharePic:cleanURL(raw.sharePic||raw.cover||raw.picture),combo:Number(raw.combo)||1,medalOwner:String(user.medal?.uperID||user.medal?.uperId||''),manager:!!user.managerType,
   giftId:peach?999001:Number(gift.giftID||gift.giftId||gift.id||raw.giftID||raw.giftId||0),wallet,giftName,giftIcon:peach?'/imgs/common/peach-tier'+(count>=520?4:count>=233?3:count>=66?2:1)+'.png':eventGiftIcon(gift),
   count,pay,peach,test:key.startsWith('test:')||raw.isTest===true}
}
function audienceRow(item){
 const u=item?.userInfo||item||{},anonymous=!!item?.anonymousUser
 return {uid:anonymous?'':uid(u.userID||u.userId),name:anonymous?'匿名观众':text(u.nickname||'观众',70),avatar:anonymous?'':cleanURL(u.avatar),manager:!anonymous&&!!u.managerType,amount:text(item?.displaySendAmount,32),level:anonymous?0:Number(u.medal?.level||u.level||0),experience:Number(item?.experience)||0}
}
function blank(){return {vote:null,draw:null,notice:null,songs:[],lyrics:'',playing:null,lyricsIndex:0,announcement:'',counter:0,tool:null}}
class Studio {
 constructor(root,signal=()=>{},now=()=>Date.now()){this.now=now;this.root=root;this.signal=signal;this.owner=null;this.version=0;this.switchOwner('')}
 switchOwner(id){
   const next=uid(id)
   if(this.owner===next)return
   this.club?.close()
   this.club=null
   this.goal?.retryWrite(true)
   if(this.historyRetry)this.persist()
   this.version++;this.owner=next;this.dir=path.join(this.root,next||'guest')
   this.error='';this.config=defaults();this.meta={history:[],records:[],keys:[]}
   this.historyRetry=0;this.migrationTime=null;this.configSerial=0
   const protect=(name,e)=>{
    const file=this.file(name)
    this.error=e.message
    try{fs.copyFileSync(file,file+'.damaged-'+Date.now(),fs.constants.COPYFILE_EXCL)}
    catch{this.blockedFiles.add(name);this.error='原文件暂时不可读取，已暂停覆盖 '+name}
   }
   this.blockedFiles=new Set()
   const store=require('./import-store.cjs')
   let incomplete=false
   try{store.recover(this.dir)}catch{incomplete=true}
   try{this.config=settings(read(this.file('settings'),{}),{fromDisk:true})}catch(e){protect('settings',e)}
   try{
    const meta=read(this.file('history'),{})
    if(!meta||Array.isArray(meta)||typeof meta!=='object'||['keys','history','records'].some(k=>k in meta&&!Array.isArray(meta[k])))throw Error('历史记录格式异常')
    this.meta={history:arr(meta.history).filter(h=>h&&Number.isFinite(+h.time)).slice(0,2000),
     records:arr(meta.records).filter(r=>r&&r.liveId).slice(0,1000),keys:arr(meta.keys).filter(k=>typeof k==='string'&&k.length<=180).slice(-4000)}
   }catch(e){protect('history',e)}
   this.seen=new Set(this.meta.keys);this.transient=new Set()
   this.goal=new PeachGoalCore({memoryOnly:incomplete,dataFilePath:this.file('peach-goal'),historyFilePath:this.file('peach-history')})
   if(incomplete)store.lock(this)
   this.resetRoom();this.club=new Club(this);this.signal('owner')
 }
 file(name){return path.join(this.dir,name+'.json')}
 resetRoom(){this.songDesk?.close();this.scTotals=new Map();this.nextScPrune=0;this.topUsers=[];this.metrics={};this.pending=new Set();this.greeted=new Set();this.localLines=[];this.lines=[];this.cards=[];this.games=blank();this.songDesk=new SongDesk(this,read,save);this.voters=new Set();this.entries=new Map();this.cooldown=new Map();this.credits=new Map();this.nextPrune=0;this.skipped=0;this.transient?.clear();this.speech=[];this.lastRoom=this.room;this.roomEpoch=(this.roomEpoch||0)+1}
 get room(){return this.config.room||this.owner}
 prepareUpdate(data){
   const previous=this.config
   if(this.blockedFiles.has('settings'))throw Error(this.error)
   const cfg=settings({...previous,...data})
   if(cfg.club.enabled&&!this.owner)throw Error('请先登录二代账号，再启用桃友会')
   if(cfg.club.enabled&&!previous.club.enabled){
    try{this.club.open()}catch{throw Error('无法打开当前账号的会员账本，请检查磁盘空间和目录权限')}
   }
   return cfg
 }
 update(data){
   const cfg=this.prepareUpdate(data)
   save(this.file('settings'),cfg)
   this.acceptUpdate(cfg)
 }
 acceptUpdate(cfg){
   const old=this.room,previous=this.config
   this.config=cfg;this.configSerial++
   if(old!==this.room)this.resetRoom()
   else if(['songApi','songPrice','songKeyword','songCooldown','songAuto','switchTicket'].some(k=>previous[k]!==cfg[k])||
     ['songWords','songUsers','words','blocked'].some(k=>JSON.stringify(previous[k])!==JSON.stringify(cfg[k])))this.pending=new Set()
   if(old!==this.room)this.club?.reset()
   if(old!==this.room||JSON.stringify(previous.club)!==JSON.stringify(cfg.club))this.club?.sync()
  if(this.club&&(JSON.stringify(previous.blocked)!==JSON.stringify(cfg.blocked)||JSON.stringify(previous.words)!==JSON.stringify(cfg.words))){
   this.club.curtain=null;this.club.preview=null;this.club.banners=[]
  }
   if(!cfg.tts&&previous.tts)this.signal('stopVoice')
   superChat.reconcile(this,previous,cfg)
   const local=cfg.local?{...cfg,...cfg.local}:cfg
   this.lines=this.lines.filter(x=>canDisplay(x)&&parity.accepts(cfg,x,this.room)).slice(-cfg.rows);this.localLines=this.localLines.filter(x=>parity.accepts(local,x,this.room)).slice(-(cfg.local?.rows||cfg.rows))
   this.signal('config')
 }
 persist(){
   if(this.blockedFiles.has('history'))return
   if(this.goal.writeError){this.historyRetry=Date.now()+5000;return}
   while(this.seen.size>4000)this.seen.delete(this.seen.values().next().value)
   this.meta.keys=Array.from(this.seen)
   try{save(this.file('history'),this.meta);if(this.historyRetry)this.error='';this.historyRetry=0}catch(e){this.error='历史写入失败，重启前请检查磁盘';this.historyRetry=Date.now()+5000}
 }
 stream(id,start,title=''){
   if(!id||!this.owner)return
   const liveId=text(id,150),current=this.goal.getSnapshot().activeSession
   if(start){
     if(this.room===this.owner)this.songDesk.session(liveId)
   if(current?.liveId===liveId)return
     if(current?.liveId)this.stream(current.liveId,false)
     this.goal.startStreamSession(liveId)
     this.club?.live(liveId)
     if(!this.meta.records.find(x=>x.liveId===liveId))this.meta.records.unshift({liveId,title:text(title),started:Date.now()})
     this.meta.records.length=Math.min(this.meta.records.length,1000)
   }else if(current?.liveId===liveId){
     this.goal.endStreamSession(liveId)
   this.songDesk.flush()
     this.club?.reset()
     const r=this.meta.records.find(x=>x.liveId===liveId);if(r)r.ended=Date.now()
     this.games.notice=null
   }else return
   this.persist();this.signal('goal')
 }
 allowed(x){const c=this.config;return canDisplay(x)&&parity.showsKind(c,x)&&!parity.has(c.blocked,x.uid)&&!c.words.some(s=>x.message.includes(s)||x.name.includes(s))}
 receive(e){
   if(!e||typeof e!=='object'||e.isHistory===true||e.raw?.isHistory===true||e.raw?.danmuInfo?.isHistory===true||e.raw?.raw?.isHistory===true)return
   if(String(e.room_id)===this.room&&this.room&&['displayInfo','bananaCount','end','topUsers'].includes(e.event_type)){
     if(e.event_type==='topUsers'){this.topUsers=arr(e.raw?.data||e.raw).slice(0,100).map(audienceRow)}
     else if(e.event_type==='end'){this.topUsers=[];this.metrics={};this.games.notice=null;this.games.feedback=false;this.club?.reset()}
     else{
       const raw=e.raw??e,data=raw?.data??raw
       const values=e.event_type==='bananaCount'?{bananaCount:data?.bananaCount??data}:{watchingCount:data?.watchingCount,likeCount:data?.likeCount,diamondCount:data?.diamondCount}
       for(const [k,v] of Object.entries(values))if(v!=null&&Number.isFinite(+v)&&+v>=0)this.metrics[k]=+v
     }
     this.signal('live');return
   }
   const room=String(e.room_id||'')
   if(room&&room!==this.room&&room!==this.owner)return
   const x=parse(e);if(!x)return
   if(!x.test && (!room||room!==(x.peach?this.owner:this.room)))return
   const c=this.config,now=this.now()
   if(!x.test&&!x.peach&&room===this.room&&!restricted(e)){
    const id=e.live_id||e.raw?.liveId
    if(id&&this.songDesk.live!==String(id)){
     const active=this.owner===room&&this.goal.getLiveSnapshot().activeSession?.liveId
     if(!active||String(active)===String(id))this.songDesk.session(text(id,150))
    }
   }
   const muted=parity.has(c.blocked,x.uid)||c.words.some(s=>x.message.includes(s)||x.name.includes(s))
  if(restricted(e))x.noMember=true
   const visible=canDisplay(x)
   const accepted=visible&&parity.accepts(c,x,this.room)
   const local=c.local?{...c,...c.local}:c
   const localAccepted=local===c&&visible?accepted:parity.accepts(local,x,this.room)
  if(this.club?.here&&!this.club.session&&!x.noMember&&!x.test&&!x.peach)this.club.live(e.live_id||e.raw?.liveId)
   if(x.peach&&!x.test){
     if(this.seen.has(x.key)||this.goal.alreadyCounted(x.key))return
   if(this.club?.enabled&&!x.noMember)this.club.record(e,x,muted||!accepted,muted||!localAccepted)
     this.seen.add(x.key);if(this.seen.size>4000)this.seen.delete(this.seen.values().next().value)
     this.goal.recordPeach(x.count,x.time,{userId:Number(x.uid),nickname:x.name,avatar:x.avatar},x.key)
   this.meta.history.unshift({key:x.key,uid:x.uid,name:x.name,time:x.time,count:x.count,...(x.noMember?{noMember:true}:{})});this.meta.history.length=Math.min(this.meta.history.length,2000)
     this.persist()
     if(this.room!==this.owner){this.signal('goal');return}
   }else if(x.key&&!x.test){
     const id=x.kind+':'+x.key
     if(this.transient.has(id))return
     this.transient.add(id);if(this.transient.size>3000)this.transient.delete(this.transient.values().next().value)
   }
  if(x.kind==='gift'&&!x.peach&&!x.test&&!x.noMember&&this.club?.enabled)this.club.record(e,x,muted||!accepted,muted||!localAccepted)
  x.watched=parity.has(c.watched,x.uid);x.at=now
   if(this.onVisible&&accepted)this.onVisible(x)
   parity.append(c,this.lines,x,this.room,accepted)
   parity.append(local,this.localLines,x,this.room,localAccepted)
   if(muted){this.signal(x.peach?'goal':'live');return}
   if(this.club?.here)this.club.interact(e,x,accepted)
   if(x.kind==='enter'&&!x.test&&x.watched&&c.watchReminder&&!this.greeted.has(x.uid)){
     this.greeted.add(x.uid);this.signal('arrival',x.name)
   }
   if(!x.test && x.uid && x.uid!=='0')this.play(x)
   if(c.enabled&&x.uid&&x.uid!=='0'&&(x.kind==='danmaku'&&this.cards.length||x.kind==='gift')){
     this.cards=this.cards.filter(s=>s.end>now)
     if(x.kind==='danmaku')for(const s of this.cards)if(s.uid===x.uid&&s.test===x.test)s.content=x.message
     if(x.kind==='gift'&&(visible||x.peach))superChat.receive(this,x,now)
   }
   if(c.tts&&visible&&!x.test&&c.speakKinds.includes(x.kind)&&(!c.ignoreSelf||x.uid!==this.owner)&&(x.kind!=='gift'||x.pay>=c.speakMin)){
     const item=parity.speech(c,x,line=>this.phrase(line));if(item)this.signal('speak',item)
   }
   this.signal(x.peach?'goal':'live');return x
 }
 card({id,cmd}){
   const i=this.cards.findIndex(x=>x.id===id&&x.end>this.now())
   if(i<0||!['show','hide'].includes(cmd))return
   const [item]=this.cards.splice(i,1)
   if(cmd==='show')this.cards.unshift(item)
   this.signal('live')
 }
 phrase(x){const t=this.config.voiceRules[x.kind]||this.config.readTemplate;return String(t).replace(/\{(昵称|内容|数量|礼物|UID)\}/g,(_,k)=>({'昵称':x.name,'内容':x.message,'礼物':x.giftName,'数量':x.count,UID:x.uid}[k])).slice(0,240)}
 rehearse(kind){
   if(kind==='peach')return this.sample(10)
   if(!Object.hasOwn(types,kind))throw Error('未知的排练类型')
   const content={danmaku:'今天也要加油！',richText:'排练观众点亮了粉丝牌',shareLive:'分享了直播间'}[kind]||''
   this.receive({event_type:kind,room_id:this.room,user_id:'demo-kind-'+kind,user_name:'排练观众',content,
     raw:{isTest:true,messageKey:'test:'+crypto.randomUUID(),count:1,value:kind==='gift'?10000:0,
       userInfo:{medal:{clubName:'桃桃',level:9,uperID:this.room},managerType:1},
       giftDetail:kind==='gift'?{giftName:'排练礼物',payWalletType:1}:undefined}})
 }
 sample(n,content=''){
   if(![10,66,233,520].includes(n)&&!content)throw Error('无效测试档位')
   this.receive({event_type:content?'danmaku':'gift',room_id:this.room,user_id:'demo-'+n,user_name:'排练观众',content,raw:{count:n,peachSource:'homepage_gift_message',messageKey:'test:'+crypto.randomUUID()}})
 }
 play(x){
   const g=this.games,v=g.vote,d=g.draw,txt=x.message.trim(),now=this.now()
   if(v?.active&&(!v.until||v.until>now)){
     if(v.gift&&x.kind==='gift'&&canDisplay(x)&&x.giftName===v.gift&&(!v.unique||!this.voters.has(x.uid)))v.eligible[x.uid]=true
     if(x.kind==='danmaku'&&(!v.gift||v.eligible[x.uid])&&(!v.unique||!this.voters.has(x.uid))){
       const answer=txt.replace(/^投票[@＠]/,'')
       const option=/^[1-9]\d*$/.test(answer)&&v.options[Number(answer)-1]||v.options.find(o=>o.name===answer)
       if(option){option.votes++;if(option.people.length<300)option.people.push(x.name);if(v.unique)this.voters.add(x.uid);if(v.gift)delete v.eligible[x.uid]}
     }
   }
   if(d?.active&&(!d.until||now<d.until)&&(!d.medal||x.level>0&&x.medalOwner===this.room)&&((x.kind==='danmaku'&&d.keyword&&(d.contains?txt.includes(d.keyword):txt===d.keyword))||(x.kind==='gift'&&d.gift&&canDisplay(x)&&x.giftName===d.gift)||(x.kind==='follow'&&d.follow))){
    if(!d.memberGate||(!this.entries.has(x.uid)&&this.club?.eligible(d.memberGate,x))){
     const tier=d.memberGate?this.club.member(x.uid)?.tier:null
     this.entries.set(x.uid,{uid:x.uid,name:x.name,...(tier?{member:tier.name,tierId:tier.id}:{})});d.total=this.entries.size
      }
   }
   const cfg=this.config
   if(!g.accept||parity.has(cfg.songUsers,x.uid))return
   if(x.kind==='danmaku'&&this.club?.here&&cfg.club.encore&&/^返场[@＠]/.test(txt))return
   if(g.songMode!=='sing'&&(cfg.songPrice||cfg.switchTicket)&&x.kind==='gift'&&x.pay>0)requests.adjustCredit(this,x.uid,x.pay)
   if(x.kind==='danmaku'&&txt==='@切歌@'){if(g.songMode!=='sing')requests.skip(this,x);return}
   const keyword=this.config.songKeyword||'点歌'
   const match=x.kind==='danmaku'&&(txt.startsWith(keyword)&&txt.length>keyword.length?[txt,'点歌',txt.slice(keyword.length).replace(/^[@＠ ]/,'')]:txt.match(/^(点歌|编号点歌|查歌)[@＠](.+)/))
   if(match)void requests.request(this,x,match,this.resolveMusic||require('./services.cjs').music)
 }
 addSong(s,row){
   const g=this.games,title=text(s.title,120)
   const folded=songKey(title),matches=x=>s.id&&x.trackId?String(s.id)===x.trackId:songKey(x.title)===folded
   if(!title||g.songs.some(x=>matches(x)&&x.status==='不想唱'))return
   const hit=g.songs.find(x=>matches(x)&&x.status==='待唱')
   if(hit){if(hit===g.playing&&(s.uid||s.localChoice)||hit.users.length>=500)return false;
    if(s.localChoice){hit.localChoice=s.localChoice;this.songDesk.local.link(hit);this.songDesk.touch();return true}
    if(s.uid?!hit.uids.includes(s.uid):!hit.users.includes(text(s.name||'主播',60))){hit.users.push(text(s.name||'主播',60));if(s.uid){hit.uids.push(s.uid);hit.viewer=true}this.songDesk.link(hit,row);return true}return false}
   if(g.songs.filter(x=>x.status==='待唱').length>=this.config.queueMax)return
   g.songs.push({id:crypto.randomUUID(),title,outside:row?.outside??!this.songDesk.contains(title),uids:s.uid?[s.uid]:[],users:[text(s.name||'主播',60)],status:'待唱',viewer:!!s.uid,trackId:s.id?text(s.id,80):'',number:!!s.number,lookup:!!s.lookup})
   if(s.localChoice)g.songs.at(-1).localChoice=s.localChoice
   this.songDesk.local.link(g.songs.at(-1))
   this.songDesk.link(g.songs.at(-1),row)
  if(g.songs.length>400){const drop=g.songs.findIndex(x=>x.status!=='待唱'&&x!==g.playing);if(drop>=0)g.songs.splice(drop,1)}
   return true
 }
 game(action,d={}){
   if(!audiencePeach&&['vote','draw'].includes(action)&&text(d.gift,40)==='主页桃子')throw Error('当前模式投桃仅在主播后台可见，请换成普通礼物或弹幕口令')
   const g=this.games
   switch(action){
    case 'vote':{
     const options=[...new Set(arr(d.options).map(v=>text(v,35)).filter(Boolean))].slice(0,10)
     if(options.length<2)throw Error('至少需要两个不同选项')
     this.voters.clear();g.vote={title:text(d.title,80)||'弹幕投票',active:true,options:options.map(name=>({name,votes:0,people:[]})),unique:!!d.unique,gift:text(d.gift,40),eligible:Object.create(null),until:Number(d.seconds)>0?this.now()+clamp(d.seconds,1,86400)*1000:0};break
    }
    case 'endVote':if(g.vote)g.vote.active=false;break
    case 'draw':{
     if(d.memberScope&&d.memberScope!=='all'&&!this.club)throw Error('此模式未启用桃友会')
     const memberGate=this.club?.drawGate(d)
     const gift=text(d.gift,40);this.entries.clear();g.draw={active:true,total:0,prize:text(d.prize,90)||'幸运观众',keyword:text(d.keyword,45)||((gift||d.follow)?'':'参加'),follow:!!d.follow,medal:!!d.medal,gift,until:Number(d.seconds)===0?null:this.now()+1000*clamp(d.seconds,1,86400),count:Math.floor(clamp(d.count,1,100)),contains:!!d.contains,battle:!!d.battle,winners:[],selected:[]}
     if(memberGate)g.draw.memberGate=memberGate
     break
    }
    case 'clubEncore':{
     if(!this.club)throw Error('请先启用桃友会')
     this.club.selectEncore(d);break
    }
    case 'redraw':if(!g.draw||g.draw.active||g.draw.round)break;g.draw.winners=[];g.draw.selected=[];g.draw.round=true;this.game('finish');break
    case 'finish':{
      if(!g.draw||(!g.draw.active&&!g.draw.round))break
      const pool=Array.from(this.entries.values());g.draw.active=false;g.draw.round=false
      while(pool.length&&g.draw.winners.length<g.draw.count){const pos=crypto.randomInt(pool.length),x=pool[pos];pool[pos]=pool[pool.length-1];pool.pop();g.draw.selected.push(x);g.draw.winners.push(x.name)}break
    }
    case 'round':{
      if(!g.draw||(!g.draw.active&&!g.draw.round))break
      g.draw.active=false;g.draw.round=true
      const n=Math.min(this.entries.size-g.draw.count,Math.max(0,Math.floor(Number(d.n)||0)))
      if(n>0){
       const pool=Array.from(this.entries.keys())
       for(let k=0;k<n;k++){
        const pos=crypto.randomInt(pool.length)
        this.entries.delete(pool[pos]);pool[pos]=pool[pool.length-1];pool.pop()
       }
      }
      g.draw.total=this.entries.size;if(this.entries.size<=g.draw.count)this.game('finish');break
    }
    case 'clearVote':g.vote=null;this.voters.clear();break
    case 'cancelDraw':g.draw=null;this.entries.clear();break
    case 'notice':if(!text(d.value,120))g.notice=null;else{if(!this.owner||!this.room)throw Error('请先登录并选好房间');g.notice={value:text(d.value,120),interval:clamp(d.interval,10,3600),next:this.now()+clamp(d.interval,10,3600)*1000}}break
    case 'accept':g.accept=!!d.enabled;if(!g.accept){g.feedback=false;this.pending=new Set()}break
    case 'feedback':if(d.enabled&&(!this.owner||!g.accept))throw Error('请先登录并开启点歌');g.feedback=!!d.enabled;break
    case 'timer':requests.timer(g,d,this.timerNow?.()??this.now());break
    case 'addSong':if(!this.addSong(this.songDesk.local.chooseEntry(d)))return false;break
    case 'addList':for(const x of arr(d.items))this.addSong(x);break
    case 'clearSongs':this.songDesk.clear();break
   case 'localVersion':this.songDesk.local.select(d.songId,d.id);break
   case 'songMode':this.songDesk.switchMode(d.mode);break
   case 'libraryOnly':this.songDesk.setOption('only',d.enabled);break
   case 'showRequester':this.songDesk.setOption('show',d.enabled);break
   case 'randomWaiting':this.songDesk.randomWaiting();break
   case 'newSongSession':this.songDesk.restart();break
    case 'song':{
      const s=g.songs.find(x=>x.id===d.id);if(d.onlyPlaying&&(!s||g.playing!==s))break
     if(!s)throw Error('歌曲已从列表移除')
      if(d.op==='播放'&&d.localId&&(!['song','backing'].includes(d.kind)||s[d.kind==='song'?'localSong':'localBacking']!==d.localId))throw Error('歌曲已变化，请重试')
     if(d.op==='播放'&&(s.status!=='待唱'||s.lookup))throw Error('只能播放待唱歌曲')
      if(d.op==='待唱'&&s.status!=='待唱'&&g.songs.some(x=>x.status==='待唱'&&(s.trackId&&x.trackId?s.trackId===x.trackId:songKey(s.title)===songKey(x.title))))throw Error('这首歌已经在队列中，请直接使用原有记录')
     if(d.op==='待唱'&&s.status!=='待唱'&&g.songs.filter(x=>x.status==='待唱').length>=this.config.queueMax)throw Error('待唱队列已满')
      if(d.op==='删除')g.songs=g.songs.filter(x=>x!==s)
      if(d.op==='置顶'){g.songs=g.songs.filter(x=>x!==s);g.songs.unshift(s)}
      if(['已唱','待唱','不想唱','不会唱','跳过'].includes(d.op)){s.status=d.op;this.songDesk.status(s,d.op)}
    if(d.op==='删除'){if(s.status==='待唱')this.songDesk.status(s,'已移除');else this.songDesk.touch()}
    if(d.op==='置顶')this.songDesk.touch()
      if(d.op==='播放'){
     if(g.playing&&g.playing!==s)this.songDesk.status(g.playing,'待唱')
     g.playing=s;g.lyrics='';this.songDesk.status(s,g.songMode==='sing'?'演唱中':'播放中')
    }
      else if(g.playing===s&&d.op!=='置顶'){g.playing=null;g.lyrics=''}
      break
    }
    case 'lyrics':if(!d.id||g.playing?.id===d.id)g.lyrics=text(d.value,300);break
    case 'tool':g.tool=d.clear===true?null:{label:text(d.label,110),value:text(d.value,100),until:Number(d.until)||0};break
    case 'clear':this.songDesk.clear(true);this.skipped=0;this.pending=new Set();g.feedback=false;g.matches=[];g.result='';g.timers={};this.credits.clear();this.cooldown.clear();this.entries.clear();this.voters.clear();Object.assign(g,blank(),{accept:false});break
    default:throw Error('无效互动操作')
   }
   this.signal('game')
 }
 tick(){
   const now=this.now(),g=this.games
   this.club?.tick(now)
   this.goal.retryWrite()
   if(this.scTotals.size&&now>=this.nextScPrune){
     this.nextScPrune=now+15000
     for(const [key,record] of this.scTotals)if(record.until<=now)this.scTotals.delete(key)
   }
   if(this.historyRetry&&now>=this.historyRetry)this.persist()
   // Expiry is a state change even in a quiet room. Never revive expired lines by changing a setting.
   let expired=false
   const prune=(rows,keep)=>{
    if(!keep||!rows.length)return rows
    const cutoff=now-keep*1000
    if(!rows.some(x=>x.at<=cutoff))return rows
    expired=true
    return rows.filter(x=>x.at>cutoff)
   }
   this.lines=prune(this.lines,this.config.keepSeconds)
   this.localLines=prune(this.localLines,this.config.local?.keepSeconds??this.config.keepSeconds)
   if(this.cards.some(x=>x.end<=now)){this.cards=this.cards.filter(x=>x.end>now);expired=true}
   if(expired)this.signal('live')
   const down=g.timers?.down
   if(down?.started&&now-down.started+down.elapsed>=down.span){
    down.elapsed=down.span;down.started=0;this.signal('game')
   }
   if(this.cooldown.size&&(!this.nextPrune||now>=this.nextPrune)){
    this.nextPrune=now+30000
    for(const [key,until] of this.cooldown)if(until<=now)this.cooldown.delete(key)
   }
   if(g.draw?.active&&g.draw.until!==null&&now>=g.draw.until){if(g.draw.battle)this.game('round',{n:0});else this.game('finish')}
   if(g.vote?.active&&g.vote.until&&now>=g.vote.until)this.game('endVote')
   if(g.notice&&now>=g.notice.next){g.notice.next=now+g.notice.interval*1000;this.signal('notice',g.notice)}
   if(this.goal.checkDailyRollover())this.signal('goal')
 }
 displayLines(local=false,stripPrivate=false){
   const c=local&&this.config.local?{...this.config,...this.config.local}:this.config,now=this.now()
   const top=this.topUsers.slice(0,3).map(x=>x.uid)
   const mark=line=>{
     const position=line.uid?top.indexOf(line.uid):-1
     const tags=[]
     if(c.markWatched&&parity.has(c.watched,line.uid))tags.push('特别关心')
     if(c.markRank&&position>=0)tags.push('贡献榜第'+(position+1)+'名')
     if(c.markManager&&line.manager)tags.push('房管')
     const badge=this.club?.line(line,local)
     if(badge)line={...line,club:badge}
   if(stripPrivate){const {key,watched,noMember,...safe}=line;return {...safe,marks:tags}}
     return {...line,marks:tags}
   }
   const source=local?this.localLines:this.lines
   return (c.keepSeconds?source.filter(x=>x.at+c.keepSeconds*1000>now):source).map(mark)
 }
 publicData(local=false,stripPrivate=false){
   const c=local?{...this.config,...this.config.local}:this.config,g=this.games,now=this.now(),s=this.goal.getLiveSnapshot()
   const {dailyHistory,streamHistory,...goal}=s
   const skin=SKIN_PACKS.find(k=>k.id===c.skin)||SKIN_PACKS[0]
   const visual={}
   for(const key of ['skinMotion','useBasicSkin','font','fontSize','bg','ink','accent','opacity','avatars','medals','reverse','css','board','nameLimit','lyricsColor','lyricsSize','emotes','emoOn','emoMax','background','showNext','capsules','gameZoom','gameOpacity','gameBg','trackColor','trackSize','trackStroke','trackOutline','lyricStroke','lyricOutline'])visual[key]=c[key]
   if(c.useBasicSkin)visual.css=''
   if(c.useBasicSkin&&skin.encore&&c.encoreSC!==false)visual.encore=skin.id
   if(c.useBasicSkin&&!skin.encore&&c.skinSC===true)visual.pinSkin=skin
   if(!audiencePeach)delete visual.board
  else visual.peachLook=c.peachLook
   const active=local||c.scWeb?this.cards.filter(x=>x.end>now&&canDisplay(x)):[]
   const club=this.club?.broadcast(local)
   const lines=this.displayLines(local,stripPrivate)
  const songLabel=s=>s?(/^https?:\/\//i.test(s.title)?'主播自选音频':s.title)+(g.showRequester&&s.viewer&&s.users.length?'　· '+s.users.slice(0,3).map(n=>text(n,16)).join('、')+(s.users.length>3?'等':''):''):''
   return {room:this.room,...(audiencePeach?{goal}:{}),visual,skin,...(club?{club}:{}),lines:audiencePeach?lines:lines.filter(canDisplay),capsules:c.capsules?active.slice(c.slots,15):[],cards:active.slice(0,c.slots),
    vote:g.vote?{...g.vote,eligible:undefined,options:g.vote.options.map(({name,votes})=>({name,votes}))}:null,draw:g.draw?{...g.draw,selected:undefined}:null,playing:songLabel(g.playing),lyrics:g.lyrics,songs:g.songs.filter(x=>x!==g.playing&&x.status==='待唱'&&!x.lookup).slice(0,10).map(songLabel)}
 }
}
module.exports={audienceRow,Studio,save,read,types,rulesFrom,styles,SKIN_PACKS,LEADERBOARD_STYLE_PRESETS,buildDanmakuStyleFromSkin,settings,parse}

