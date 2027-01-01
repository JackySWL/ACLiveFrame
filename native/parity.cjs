'use strict'
const labels=require('./lib/labels.json')
const fields=['markWatched','markRank','markManager','rows','visible','showPeach','filter','blockUsers','blockWords','combineGift','combineLike','combineEnter','combine','clubOnly','clubLevel','reverse','avatars','medals','keepSeconds','nameLimit','skin','skinMotion','encoreSC','skinSC','useBasicSkin','font','fontSize','bg','ink','accent','opacity','background','css']
const forms={
  official:{uid:'',club:true,avatar:true,theme:'default'},
  vote:{title:'下一场播什么？',unique:true,gift:'',seconds:120,options:'聊天\n唱歌',paid:0},
  draw:{prize:'幸运观众',count:1,seconds:60,keyword:'参加',gift:'',medal:false,follow:false,contains:true,battle:false,chance:false,showPool:false,memberScope:'all',tierId:''},
  notice:{value:'',interval:60}
}
const options={forms,applets:[],markWatched:true,markRank:false,markManager:false,filter:true,blockUsers:true,blockWords:true,local:null,chains:{},themes:[],capsules:true,
  skinSC:false,peachLook:{mode:'skin',motion:true,icons:{}},
  switchTicket:false,lyricOffset:0,playlist:[],randomIdle:false,translation:false,trackColor:'#ffffff',trackSize:24,trackStroke:1,lyricStroke:1,trackOutline:'#171717',lyricOutline:'#171717',
  gameBg:'',gameZoom:100,gameOpacity:85,songControls:false,watchReminder:true,slotTime:20,templates:{},customPages:{},customFiles:{},voiceQueue:10,wordMute:[]}
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x)
const clamp=(v,min,max)=>Math.min(max,Math.max(min,Number(v)||0))
const string=(s,n=240)=>String(s??'').slice(0,n)
const list=a=>Array.isArray(a)?a:[]
const pick=(o,k)=>Object.fromEntries(k.filter(a=>Object.hasOwn(o,a)).map(a=>[a,o[a]]))
function design(x){
 const t=plain(x)?x:{},bg=t.background||{}
 const font=s=>({font:string(s?.font),fontSize:clamp(s?.fontSize||16,9,84),fontWeight:string(s?.fontWeight||'bold'),color:string(s?.color||'#ffffff'),textShadowWidth:clamp(s?.textShadowWidth,0,8),textShadowColor:string(s?.textShadowColor||'#15151b')})
 return {background:{backgroundColor:string(bg.backgroundColor||'#e55788',600),backgroundType:Number(bg.backgroundType)===1?1:0,backgroundDynamic:Object.hasOwn(labels,bg.backgroundDynamic)?bg.backgroundDynamic:'default',backgroundImage:string(bg.backgroundImage,600),backgroundSize:clamp(bg.backgroundSize||100,5,500),backgroundOpacity:clamp(bg.backgroundOpacity??100,0,100),backgroundPosition:string(bg.backgroundPosition||'center')},panelStyle:font(t.panelStyle),listStyle:font(t.listStyle),config:{text:string(t.config?.text)}}
}
function validate(o,types){
 // Store one icon set, separate from both surfaces' visibility and theme.
 // Only allow paths returned by the local image picker, even on restore.
 const look=plain(o.peachLook)?o.peachLook:{},icons={}
 if(plain(look.icons))for(const tier of [10,66,233,520]){
   const src=look.icons[tier]
   if(typeof src==='string'&&/^\/assets\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.(?:png|jpe?g|gif|webp)$/.test(src))icons[tier]=src
 }
 o.peachLook={mode:['classic','custom'].includes(look.mode)?look.mode:'skin',motion:look.motion!==false,icons}
 o.applets=list(o.applets).filter(x=>/^[0-9a-f-]{36}$/.test(x?.id)&&typeof x.main==='string').map(x=>({id:String(x.id),revision:Number(x.revision)||0,name:string(x.name,60),description:string(x.description,140),liveOnly:!!x.liveOnly,main:x.main,obs:string(x.obs,4000000),files:require('./site.cjs').files(x.files,true),multiple:!!x.multiple,folder:string(x.folder,90),settings:plain(x.settings)?x.settings:{}}))
 const normalized=structuredClone(forms)
 for(const [name,keys] of Object.entries(forms)){
   const src=o.forms?.[name]
   if(!plain(src))continue
   for(const [k,v] of Object.entries(keys)){
     if(typeof src[k]!==typeof v)continue
     normalized[name][k]=typeof v==='string'?string(src[k],k==='options'?600:150):src[k]
   }
 }
 if(!/^\d{0,20}$/.test(normalized.official.uid))normalized.official.uid=''
 if(!['default','hanyi','lanting'].includes(normalized.official.theme))normalized.official.theme='default'
 normalized.vote.paid=normalized.vote.paid?1:0
 if(!['all','active','exact','min'].includes(normalized.draw.memberScope))normalized.draw.memberScope='all'
 normalized.notice.interval=clamp(normalized.notice.interval,10,3600)
 o.forms=normalized
 o.chains=plain(o.chains)?pick(o.chains,Object.keys(types)):{}
 for(const kind in o.chains)o.chains[kind]=list(o.chains[kind]).filter(x=>['text','variable','voice'].includes(x?.type)).slice(0,35).map(x=>({type:x.type,value:string(x.value,500)}))
 o.themes=list(o.themes).filter(x=>x?.name).slice(0,100).map(x=>({name:string(x.name,70),theme:design(x.theme)}))
 o.playlist=list(o.playlist).filter(x=>/^\d+$/.test(x?.id)).slice(0,2000).map(x=>({title:string(x.title),id:String(x.id),artist:string(x.artist)}))
 o.wordMute=list(o.wordMute).map(x=>string(x,80)).filter(Boolean)
 for(const [key,min,max] of [['gameZoom',50,300],['gameOpacity',10,100],['trackSize',10,100],['trackStroke',0,10],['lyricStroke',0,10],['voiceQueue',1,50]])o[key]=clamp(o[key],min,max)
 o.voiceQueue=Math.trunc(o.voiceQueue)
 if(!plain(o.customPages))o.customPages={}
 const site=require('./site.cjs')
 o.customFiles=site.files(o.customFiles)
 for(const [k,v] of Object.entries(o.customPages))if(!site.valid(k)||!(/\.html?$/i.test(k))||typeof v!=='string')throw Error('自定义网页需要有效的 HTML 相对路径')
 if(o.local&&plain(o.local)){
  const local=pick(o.local,fields)
  if(typeof local.showPeach!=='boolean'&&Array.isArray(local.visible))local.showPeach=local.visible.includes('gift')
  for(const k of fields)if(typeof local[k]!==typeof o[k])local[k]=o[k]
  local.visible=list(local.visible).filter(x=>Object.hasOwn(types,x));local.rows=Math.trunc(clamp(local.rows,1,120));local.opacity=clamp(local.opacity,0,100);local.fontSize=clamp(local.fontSize,10,80);local.nameLimit=Math.trunc(clamp(local.nameLimit,2,80));local.clubLevel=clamp(local.clubLevel,0,100);local.keepSeconds=clamp(local.keepSeconds,0,3600)
  o.local=local
 }else o.local=null
 for(const key of ['toolWidgets','widgets']){
   if(plain(o[key]?.peachLeaderboard)){
     const {peachLeaderboard,...styles}=o[key]
     o.board=peachLeaderboard
     o[key]=Object.keys(styles).length?styles:null
   }
 }
 for(const map of [o.widgets,o.toolWidgets])if(map&&(!plain(map)||!Object.values(map).every(x=>x&&((Array.isArray(x.widgets)&&x.widgets.length<150&&x.widgets.every(w=>plain(w)&&plain(w.value)))||typeof x.advHtml==='string'))))throw Error('挂件需要组件列表或高级模板')
 return o
}
// Settings lists are replaced when saved. Avoid linear scans for long user lists.
const userSets=new WeakMap()
function has(list,uid){
 if(list.length<32)return list.includes(uid)
 let index=userSets.get(list)
 if(!index||index.length!==list.length){index={length:list.length,values:new Set(list)};userSets.set(list,index)}
 return index.values.has(uid)
}
function showsKind(c,x){
 if(x.kind==='gift'&&x.peach)return typeof c.showPeach==='boolean'?c.showPeach:c.visible.includes('gift')
 return c.visible.includes(x.kind)
}
function accepts(c,x,room){
 // The two display switches remain meaningful even if keyword filters are paused.
 if(x.kind==='gift'&&!showsKind(c,x))return false
 return !c.filter||((!c.blockUsers||!has(c.blocked,x.uid))&&(!c.blockWords||!c.words.some(w=>x.message.includes(w)||x.name.includes(w)))&&(x.kind==='gift'||showsKind(c,x))&&(x.test||x.peach||x.uid===room||((!c.clubOnly||x.medal&&(!x.medalOwner||x.medalOwner===room))&&x.level>=c.clubLevel)))
}
// Adjacent duplicate gifts compare the original batch size, never the running
// total. Keep that detail private to the row, outside the OBS / plugin payload.
const giftBatches=new WeakMap()
function sameGift(row,x){
 return row.kind==='gift'&&row.uid===x.uid&&row.test===x.test&&row.peach===x.peach&&
  row.giftId===x.giftId&&row.giftName===x.giftName&&row.wallet===x.wallet&&
  x.at>=row.at&&x.at-row.at<5000
}
function append(c,lines,x,room,accepted=accepts(c,x,room)){
 if(!accepted)return
 const last=lines.at(-1)
 let merged
 if(c.filter&&x.uid){
  if(x.kind==='gift'){
   if(x.uid!=='0'){
    if(c.combineGift)merged=lines.findLast(k=>sameGift(k,x))
    else if(c.combine&&last&&sameGift(last,x)&&(giftBatches.get(last)??last.count)===x.count)merged=last
   }
  }else{
   if((x.kind==='like'&&c.combineLike)||(x.kind==='enter'&&c.combineEnter)){
    merged=lines.findLast(k=>k.kind===x.kind&&k.test===x.test&&k.uid===x.uid&&k.giftName===x.giftName&&
     k.giftId===x.giftId&&k.peach===x.peach&&x.at>=k.at&&x.at-k.at<5000)
   }
   if(!merged&&c.combine&&last&&last.uid===x.uid&&last.giftId===x.giftId&&last.peach===x.peach&&
    last.kind===x.kind&&last.message===x.message&&last.test===x.test&&x.at>=last.at&&x.at-last.at<5000)merged=last
  }
 }
 if(merged){
  merged.at=x.at
  if(x.kind==='gift'){
   // Only the display copy is aggregated. Each event still reaches accounting
   // with its original count/value. The platform combo is a label, not a factor.
   const batch=giftBatches.get(merged)??merged.count
   giftBatches.set(merged,batch===x.count?batch:0)
   merged.combo=x.combo
   merged.count+=x.count;merged.pay+=x.pay;merged.message='送出 '+merged.giftName+' × '+merged.count
   if(merged.peach)merged.giftIcon='/imgs/common/peach-tier'+(merged.count>=520?4:merged.count>=233?3:merged.count>=66?2:1)+'.png'
  }else merged.repeat=(merged.repeat||1)+1
 }else lines.push({...x})
 if(lines.length>c.rows)lines.splice(0,lines.length-c.rows)
}
function speech(c,x,fallback){
 let message=x.message
 if(x.kind==='danmaku'){
  for(const w of [...c.wordMute,...(c.emoOn?c.emotes.map(e=>e.key):[])])message=message.replaceAll(w,'')
  if(!/[\p{L}\p{N}]/u.test(message))return
 }
 const vars={getTime:new Date(x.time).toLocaleTimeString('zh-CN',{hour12:false}),getMedalLevel:x.level,getMedalName:x.medal,getNickName:x.name,getContent:message,getGiftName:x.giftName,getGiftNumber:x.count,getGiftValue:x.pay,getRichText:message,getUID:x.uid,getGiftCombo:x.combo}
 const chain=c.chains[x.kind]||[],parts=[]
 let buffer=''
 const flush=()=>{if(buffer.trim())parts.push({text:buffer.slice(0,240)});buffer=''}
 for(const item of chain){
  if(item.type==='text')buffer+=item.value
  if(item.type==='variable')buffer+=Object.hasOwn(vars,item.value)?vars[item.value]??'':''
  if(item.type==='voice'&&item.value){flush();parts.push({audio:item.value})}
 }
 flush()
 if(!parts.length)parts.push({text:fallback({...x,message}),audio:c.audio.find(a=>x.message.includes(a.key))?.value})
 return {...parts[0],parts,uid:x.uid,kind:x.kind,short:c.combineVoice&&x.kind==='danmaku'?message:''}
}
function importFilters(src,types){
 const f=src.filter||{},out={},marks=src.hightLight||src.highlight||{}
 for(const [from,to] of Object.entries({concerned:'markWatched',boss:'markRank',manager:'markManager'}))if(typeof marks[from]==='boolean')out[to]=marks[from]
 for(const [k,v] of Object.entries({open:'filter',keyword:'blockWords',blackList:'blockUsers',clubOnly:'clubOnly',combineEnter:'combineEnter',combineLike:'combineLike',combineGift:'combineGift'}))if(typeof f[k]==='boolean')out[v]=f[k]
 if(Array.isArray(f.types)){
  out.visible=Object.keys(types).filter(k=>f.types.map(Number).includes(types[k]))
  out.showPeach=out.visible.includes('gift')
 }
 if(src.maxNum)out.rows=+src.maxNum
 if(src.direction)out.reverse=src.direction==='addToTop'
 if(src.clubLevel!=null)out.clubLevel=+src.clubLevel
 return out
}
module.exports={has,labels,fields,options,validate,design,showsKind,accepts,append,speech,importFilters}
