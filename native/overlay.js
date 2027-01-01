'use strict'
const stage=document.getElementById('stage'),kind=location.pathname.split('/').pop(),params=new URLSearchParams(location.search)
if(params.has('desktop')&&!params.has('preview'))document.body.className='desktop'
const el=(tag,cls='',value='',parent=stage)=>{
 const e=document.createElement(tag);if(cls)e.className=cls;e.textContent=value;parent.appendChild(e);return e
}
const img=(p,src,cls='face')=>{if(!src||! /^(https?:\/\/|\/(?:assets|imgs)\/)/i.test(src))return;const i=el('img',cls,'',p);i.src=src;i.onerror=()=>i.remove()}
const left=t=>Math.max(0,Math.ceil((t-Date.now())/1000))
const loaded=new Map()
function font(file){
 if(!file||!/^\/(?:assets|fonts)\/[^/]+\.(ttf|otf|woff2?)$/i.test(file))return ''
 if(!loaded.has(file)){
   const name='ac'+loaded.size
   const face=new FontFace(name,'url("'+encodeURI(file)+'")',{display:'swap'})
   document.fonts.add(face);face.load().catch(()=>{});loaded.set(file,name)
 }
 return loaded.get(file)+', "Microsoft YaHei", sans-serif'
}
function bar(p,pct,color){
 const fill=el('div','fill','',el('div','bar','',p));fill.style.width=Math.min(100,pct)+'%';fill.style.background=color
}
function decorate(e,o){
 const s=o?.style||{}
 const pos=window.widgetLayout.position(s)
 if(!['absolute','static','relative'].includes(pos.position))delete pos.position
 if(!pos.display)delete pos.display
 if(!Number.isFinite(Number(pos.zIndex)))delete pos.zIndex
 Object.assign(e.style,pos,window.widgetLayout.size(s))
 if(/^(https?:\/\/|\/(?:assets|imgs)\/)/.test(s.backgroundImage)){
  e.style.backgroundImage='url("'+encodeURI(s.backgroundImage)+'")'
  e.style.backgroundSize='100% 100%'
 }
 for(const [key,v] of Object.entries(s)){
  if(key==='font')e.style.fontFamily=font(v)
  if(['color','fontWeight','fontStyle','textDecoration','verticalAlign','textAlign','overflow','borderColor','display','opacity','lineHeight'].includes(key))e.style[key]=v
  if(key==='backgroundColor'&&!s.backgroundImage)e.style.background=v
  if(/^(padding(Top|Right|Left|Bottom)?|margin(Top|Right|Left|Bottom)?|borderWidth|borderRadius|fontSize)$/.test(key)&&v!=null&&v!==''&&Number.isFinite(Number(v))&&(Number(v)!==0||key!=='fontSize'))e.style[key]=Number(v)+'px'
 }
 if(s.textShadowWidth)e.style.textShadow='0 0 '+s.textShadowWidth+'px '+s.textShadowColor
 if(s.rotateZ)e.style.transform='rotate('+s.rotateZ+'deg)'
 if(s.borderWidth)e.style.borderStyle='solid'
}
let flow, rowTheme='', cardKey='', cardBox,clubBar,clubTimer,clubKey=''
function addClubBadge(parent,t){
 const mark=el('span','ac-peach-mark',t.glyph||'',parent)
 mark.setAttribute('aria-label',t.name)
 if(t.image){
  img(mark,t.image,'ac-crest')
  const picture=mark.querySelector('img')
  if(picture)picture.onerror=()=>picture.replaceWith(document.createTextNode('桃'))
 }
 for(let j=0;j<t.petals;j++)el('i','ac-lobe','',mark).style.transform='rotate('+(j*72)+'deg)'
 return mark
}
function clubEffects(data){
 const now=Date.now()
 const next=data?.curtain,finale=next?.until>now?next:null
 const banners=(data?.banners||[]).filter(a=>a.until>now)
 const page=finale?.page||0
 const key=finale?finale.id+'/'+page:JSON.stringify(banners.map(b=>b.id))
 if(key===clubKey&&clubBar?.isConnected)return
 if(!data&&!clubBar)return
 clearTimeout(clubTimer)
 clubBar?.remove();clubBar=null;clubKey=key
 if(!banners.length&&!finale)return
 const bar=clubBar=document.createElement('div')
 bar.className='ac-peach-notices'
 if(finale){
  const sheet=el('div','ac-peach-finale','',bar)
  el('div','ac-month',finale.month.replace('-',' 年 ')+' 月 · 桃友会',sheet)
  el('strong','','桃花为你而开',sheet)
  el('div','','谢谢 '+finale.count+' 位桃友，一起点亮了 '+finale.count+' 朵花',sheet)
  if(finale.names.length)el('div','ac-names',finale.names.join('　'),sheet)
  for(let k=0;k<Math.min(finale.count,42);k++){
   const dot=el('i','ac-dot','✿',sheet)
   Object.assign(dot.style,{top:8+(k*47%76)+'%',right:3+(k*23%29)+'%',animationDelay:Math.min(1.1,.038*k)+'s'})
  }
 }else for(const b of banners){
  const banner=el('div','ac-peach-welcome '+b.reason,'',bar)
  if(b.member.layout!=='silent')addClubBadge(banner,b.member)
  el('span','',b.body,banner)
 }
 if(flow?.isConnected)stage.insertBefore(bar,flow)
 else stage.append(bar)
 const until=finale?finale.until:Math.min(...banners.map(b=>b.until))
 clubTimer=setTimeout(()=>clubEffects(data),Math.max(30,until-now+5))
}
function tintMember(node,t,v){
 if(!t?.color)return
 const hex=/^#([\da-f]{6})$/i.exec(v.bg||'')
 const [r,g,b]=hex?hex[1].match(/../g).map(s=>parseInt(s,16)):[0,0,0]
 const luma=.2126*r+.7152*g+.0722*b,bright=luma>150
 // Transparent and mid-tone surfaces vary with the underlying capture.
 // Put a predictable small backing behind the text in those cases.
 if(!hex||v.opacity<86||v.background||luma>74&&luma<200){
  node.style.backgroundColor=bright?'#fff5ed':'#141b37'
  node.style.borderRadius='.22em';node.style.padding='0 .15em'
 }
 if(t.color==='rainbow'){
  const inside=document.createElement('span')
  inside.className='ac-peach-multi'+(bright?' light':'')
  inside.append(...Array.from(node.childNodes));node.append(inside)
 }else node.style.color=bright?t.light:t.dark
}
function widgetPerks(root,t,v,group){
 // Preserve advanced HTML, custom script boundaries and the coordinates of
 // absolutely positioned layers. Only decorate existing, visible slots.
 if(!t||group?.advHtml||!group?.widgets?.length)return
 const slot=name=>{
  const e=root.querySelector(':scope > .'+name)
  return e&&e.style.display!=='none'?e:null
 }
 const body=slot('content')
 if(body&&t.color){
  const ink=document.createElement('span')
  ink.className='ac-peach-widget-ink'
  ink.append(...Array.from(body.childNodes));body.append(ink)
  tintMember(ink,t,{...v,opacity:0})
  ink.style.padding='0'
 }
 if(t.layout==='silent')return
 const nick=slot('nickName'),avatar=slot('avatar'),medal=slot('medal')||slot('medalDegree')||slot('role')
 const fixed=Array.from(root.children).some(el=>el.style.position==='absolute'||el.style.transform)
 if(avatar?.querySelector('img')&&t.layout!=='after'&&(medal||t.layout==='corner'||fixed||!nick)){
  if(!avatar.style.position||avatar.style.position==='static')avatar.style.position='relative'
  addClubBadge(avatar,t).classList.add('ac-peach-widget-corner')
 }else if(nick&&!fixed){
  if(t.layout==='smart'&&!medal){
   const label=document.createElement('span')
   label.className='ac-peach-name'
   addClubBadge(label,t);label.append(t.name);nick.before(label)
  }else nick.after(addClubBadge(root,t))
 }
}
function messages(d){
 const v=d.visual,s=d.skin
 prepareEmotes(v)
 const theme=JSON.stringify([d.room,d.epoch,v,s,d.widgets,d.types])
 if(!flow?.isConnected||rowTheme!==theme){
  flow?.remove()
  flow=el('section','flow');rowTheme=theme
  flow.classList.toggle('newest-first',!!v.reverse)
   // Only editing previews can scroll. Long examples start at the top.
   if(params.has('preview')&&params.has('draft')){
     flow.style.justifyContent='flex-start'
     flow.style.overflowY='auto'
     flow.style.scrollbarWidth='thin'
   }
 }
 // Keep existing images, advanced templates and animations alive as the feed scrolls.
 const available=new Map()
 for(const node of Array.from(flow.children))available.set(node.rowKey,node)
 const rows=(v.reverse?[...d.lines].reverse():d.lines).map(x=>({x,key:JSON.stringify(x)}))
 const desired=new Set(rows.map(entry=>entry.key))
 for(const [key,node] of available)if(!desired.has(key))node.remove()
 let anchor=flow.firstElementChild
 for(const {x,key} of rows){
   const saved=available.get(key)
   if(saved){
    if(saved!==anchor)flow.insertBefore(saved,anchor)
    anchor=saved.nextElementSibling;available.delete(key);continue
   }
   const r=document.createElement('article')
   r.className=x.kind;r.rowKey=key;flow.insertBefore(r,anchor)
   const widgets=d.widgets?.[d.types[x.kind]]?.widgets||[],config=k=>widgets.find(o=>o.labelEn===k)?.value
   r.style.background=(x.kind==='gift'?s.giftPillGradient:v.bg)
   if(x.kind!=='gift')r.style.background='color-mix(in srgb, '+v.bg+' '+v.opacity+'%, transparent)'
   r.style.border='1px solid '+s.previewBorder
   r.style.position='relative'
   if(s.illustrated&&!widgets.length&&!d.widgets?.[d.types[x.kind]]?.advHtml){
     r.classList.add('af-bubble')
     r.dataset.skin=s.id
     if(s.id==='snowy-cabin'||s.id==='lucky-lamb')el('span','af-mascot','',r).setAttribute('aria-hidden','true')
     if(s.motion&&v.skinMotion!==false)r.dataset.motion='on'
     if(x.kind==='gift')r.style.color=s.giftTextColor
   }
   if(s.encore&&v.useBasicSkin&&!widgets.length&&!d.widgets?.[d.types[x.kind]]?.advHtml){
     if(x.kind==='gift')r.style.color=s.giftTextColor
     window.encore.row(r,s.id,x,v)
   }
   const main=config('mainBlock')
   if(main?.config?.show===false){r.style.background='none';r.style.border='none'}
   else if(main)decorate(r,main)
   if(x.marks?.length){
     r.style.boxShadow='inset 4px 0 #ffc054'
     for(const text of x.marks){
       const tag=el('small','highlight',text,r)
       tag.style.cssText='position:relative;z-index:20;display:inline-block;background:#ffdb95;color:#422c13;font:600 12px sans-serif;border-radius:5px;margin-right:6px;padding:3px 5px'
     }
   }
   if(x.test)el('small','','[排练] ',r)
  if(renderWidgets(d,x,r)){widgetPerks(r,x.club,v,d.widgets?.[d.types[x.kind]]);continue}
   if(x.kind==='gift'&&!r.dataset.en&&!widgets.length&&!d.widgets?.[d.types[x.kind]]?.advHtml)
     window.encore.reward(r,s,x,v,img)
   const t=x.club,fan=!!(v.medals&&x.level),face=!!(v.avatars&&x.avatar)
   const pos=!t||t.layout==='silent'?'off':t.layout==='smart'&&!fan&&!x.manager?'label':t.layout==='after'||!face?'after':'corner'
   if(pos==='corner'){
    const wrap=el('span','ac-peach-face','',r)
    img(wrap,x.avatar)
    const icon=addClubBadge(wrap,t)
    const avatar=wrap.querySelector('.face')
    if(avatar)avatar.onerror=()=>{wrap.remove();const nick=r.querySelector('.nickName');if(nick)nick.after(icon)}
   }else if(v.avatars)img(r,x.avatar)
   const add=(k,t,tag='span')=>{
    const o=config(k),a=o?.config||{}
    if(a.show===false)return
    const e=el(tag,k,(a.preffix||'')+t+(a.affix??(k==='nickName'?'  ':'')),r)
    if(k==='nickName')e.style.color=x.kind==='gift'?s.giftNickColor:v.accent
    decorate(e,o)
   }
   if(x.manager)add('role','房管 ','small')
   if(v.medals&&x.level)add('medalDegree',x.medal+' '+x.level+' ','small')
   if(pos==='label'){
    const label=el('span','ac-peach-name','',r)
    addClubBadge(label,t);label.append(t.name)
   }
   add('nickName',x.name.slice(0,v.nameLimit),'b')
   if(pos==='after')addClubBadge(r,t)
   const detail=x.kind==='gift'&&r.dataset.en?el('span','en-item','',r):r
   if(!r.dataset.en&&!r.dataset.reward){
    if(x.kind==='gift'&&x.peach){
     window.encore.frame(r,x,v)
     window.encore.paintPeach(detail,x.count,v,'icon peach-icon')
    }else img(detail,x.giftIcon,'icon')
   }
   const msg=el('span','content','',detail)
   makeText(msg,x,v);tintMember(msg,t,x.kind==='gift'&&r.dataset.en?{...v,bg:'#171526',opacity:100}:v)
   if(x.repeat)el('small','',' × '+x.repeat,r)
 }
}
function cardFace(node,x,v,small=false){
 if(window.encore.storyCard(node,x,v,img,undefined,small))return true
 paintCard(node,x,small)
 return false
}
function cards(d){
 const key=JSON.stringify([d.room,d.epoch,d.cards,d.capsules,d.visual.showNext,d.visual.encore,d.visual.pinSkin?.id,d.visual.avatars,d.visual.skinMotion,d.visual.peachLook])
 if(cardBox?.isConnected && key===cardKey){updateTimers();return}
 cardKey=key
 cardBox?.querySelectorAll('.card').forEach(card=>card.encoreResize?.disconnect())
 cardBox?.remove()
 const p=cardBox=document.createElement('section')
 if(params.has('preview')&&params.has('draft')&&!d.lines?.length){
  Object.assign(p.style,{overflowY:'auto',maxHeight:'calc(100vh - 12px)',scrollbarWidth:'thin'})
  p.classList.add('pin-preview')
 }
 stage.prepend(p)
 if(d.capsules?.length){
   const caps=el('div','capsules','',p);caps.style.cssText='display:flex;gap:6px;overflow:hidden'
   for(const x of d.capsules){
     const e=el('span','capsule',(x.test?'排练 · ':'')+x.name+' · '+x.amount+(x.peach?'桃':x.unit==='件'?'件':' AC币'),caps)
     e.style.cssText='flex:none;border-radius:25px;padding:4px 10px'
     if(!window.encore.cap(e,x,d.visual))cardFace(e,x,d.visual,true)
     if(x.avatar&&(!d.visual.pinSkin||d.visual.avatars!==false)){img(e,x.avatar);if(e.lastElementChild?.tagName==='IMG')e.prepend(e.lastElementChild)}
     const meter=el('i','sc-elapsed','',e)
     const elapsed=window.widgetLayout.computeSuperChatElapsedRatio(x.end,x.rule.seconds*1000,Date.now())
     meter.style.cssText='position:absolute;inset:0;pointer-events:none;transform-origin:right center;background:#0005'
     const animation=meter.animate([{transform:'scaleX('+elapsed+')'},{transform:'scaleX(1)'}],{duration:Math.max(1,x.end-Date.now()),fill:'both'})
     if(x.frozen)animation.pause()
   }
 }
 for(const x of d.cards){
   const a=el('div','card','',p)
   if(window.encore.pin(a,x,d.visual,img)||cardFace(a,x,d.visual))continue
   const amount=el('strong','',x.amount+(x.peach?' 桃':x.unit==='件'?' 件':' AC币')+' · ',a);el('span',x.frozen?'frozen':'timer',left(x.end)+' 秒',amount).dataset.end=x.end
   img(a,x.avatar);el('b','',(x.test?'排练 · ':'')+x.name,a)
   el('div','',x.content||x.rule.title,a)
   if(d.visual.showNext&&x.next)el('small','','距离下一档还差 '+(Math.round((x.next-x.amount)*1000)/1000)+' '+(x.unit||(x.peach?'桃':'AC币')),a)
 }
}

function resizeGoal(){
 const a=stage.querySelector('.goal')
 if(!a)return
 const h=Math.max(innerHeight-(params.has('desktop')?26:0),40)
 const m=window.goalLayout.computePeachGoalLayout(innerWidth,h)
 const strip=m.mode==='strip',stacked=m.mode==='stacked'
 stage.style.padding=strip?'0':'4px'
 a.dataset.layout=m.mode
 Object.assign(a.style,{padding:(strip?Math.max(2,Math.min(m.padY,(h-m.barHeight-m.countSize-6)/2)):m.padY)+'px '+m.padX+'px',lineHeight:'1.1',borderRadius:m.radius+'px'})
 const title=a.querySelector('.title')
 Object.assign(title.style,{flexDirection:stacked?'column':'row',fontSize:m.titleSize+'px',gap:strip?'4px':'8px'})
 Object.assign(title.firstChild.style,{minWidth:'0',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',maxWidth:'100%'})
 Object.assign(title.lastChild.style,{whiteSpace:'nowrap',fontSize:m.countSize+'px'})
 const icon=title.querySelector('img')
 if(icon)Object.assign(icon.style,{width:m.iconSize+'px',height:m.iconSize+'px'})
 Object.assign(a.querySelector('.bar').style,{height:m.barHeight+'px',marginTop:strip?'4px':m.gap+'px'})
 if(title.scrollWidth>title.clientWidth)title.lastChild.style.fontSize=Math.max(10,Math.floor(m.countSize*title.clientWidth/title.scrollWidth))+'px'
}
function sizeBoard(){
 const board=stage.querySelector('.board')
 if(!board)return
 board.style.zoom='1'
 const height=Math.max(60,innerHeight-(params.has('desktop')?26:0)-14)
 const natural=board.offsetHeight
 if(natural>height)board.style.zoom=String(Math.max(.08,height/natural))
}
window.addEventListener('resize',kind==='peachLeaderboard'?sizeBoard:resizeGoal)
let rotationKey='',rotationStart=0
function peach({goal:g,visual:v,widgets}){
 const c=g.config,a=el('div',kind==='peachGoal'?'goal':'board'),top=el('div','title','',a)
 if(kind==='peachGoal'){
   a.style.background=c.bgColor;a.style.color=c.textColor
   const name=el('span','','',top);if(c.showIcon)img(name,'/imgs/common/peach.svg','icon')
   name.append(c.title)
   const pct=Math.round(100*g.todayTotal/Math.max(1,g.target))
   el('strong','',g.todayTotal+' / '+g.target+(c.showPercent?'  '+pct+'%':''),top);bar(a,pct,c.barColor);resizeGoal();return
 }
 const custom=v.board||{},query=(params.get('mode')||'').trim().toLowerCase()
 const mode=query==='auto'?'both':['today','session','both'].includes(query)?query:c.leaderboardMode
 const requested=Number(params.get('interval'))
 const seconds=Math.min(600,Math.max(5,Math.floor(Number.isFinite(requested)&&requested>0?requested:c.leaderboardIntervalSec||60)))
 const key=mode+'/'+seconds
 if(key!==rotationKey){rotationKey=key;rotationStart=Date.now()}
 const style=widgets?.[1000]||{widgets:[{labelEn:'mainBlock',value:{style:{backgroundColor:v.bg}}},{labelEn:'nickName',value:{style:{color:v.accent}}},{labelEn:'content',value:{style:{font:v.font,color:v.ink}}}]}
 const board={...custom,followDanmakuTheme:custom.followDanmakuTheme??!Object.keys(custom).length}
 const b=window.boardTheme.resolvePeachLeaderboardTheme({1000:style,peachLeaderboard:board},params.get('theme'))
 a.dataset.mode=mode;a.dataset.interval=String(seconds);a.dataset.theme=b.source
 a.style.background=b.backgroundColor;a.style.boxShadow=b.boxShadow
 a.style.border=(b.borderWidth??1)+'px solid '+(b.borderColor||'#ffffff38');a.style.borderRadius=(b.borderRadius??14)+'px'
 a.style.color=b.textColor||v.ink;a.style.fontFamily=font(b.font||v.font);a.style.textShadow=b.textShadow
 a.classList.toggle('compact',c.leaderboardCompact===true)
 a.style.fontSize=(c.leaderboardFontSize||(c.leaderboardCompact?16:Math.min(36,Math.max(12,v.fontSize))))+'px'
 const session=mode==='session'||(mode==='both'&&Math.floor((Date.now()-rotationStart)/(seconds*1000))%2===1)
 const list=session?g.sessionTop:g.todayTop
 el('span','',session?'本场投桃榜':'今日投桃榜',top);if(c.leaderboardShowTotal!==false)el('strong','',(session?g.activeSession?.peachCount||0:g.todayTotal)+' 桃',top)
 if(!list.length)el('small','',session&&!g.activeSession?'当前未开播，开播后自动统计本场投桃':'等待第一颗桃子',a)
 const show=Math.max(1,Math.min(20,Math.trunc(c.leaderboardLimit)||3))
 a.dataset.limit=String(show)
 list.slice(0,show).forEach((x,i)=>{
   const row=el('div','row','',a);row.style.background=(i===0?b.rank1Bg:b.rowBg)||'#ffffff18'
   el('b','',String(i+1),row).style.color=b.accentColor||v.accent
   if(!i&&b.rank1Border)row.style.border='1px solid '+b.rank1Border
   if(c.leaderboardAvatars!==false)img(row,x.avatar);el('span','',x.nickname,row);el('strong','',x.peachCount+' 桃',row).style.color=i===0?b.rank1CountColor:b.textColor
 })
 sizeBoard()
}
let custom,last='',sent=new Set(),previousRoom,latest,peer,clientScript
function forgetFrame(){
 clearTimeout(clubTimer);clubBar=null;clubKey=''
 peer?.disconnect()
 peer=null
 custom=null
 sent.clear()
 stage.replaceChildren()
}
function post(value){custom?.contentWindow?.postMessage(value,'*')}
function connectPeer(app,frame,port){
 if(!port)return
 clientScript??=new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.src='/io-client.js'
   script.onload=resolve
   script.onerror=e=>{clientScript=null;script.remove();reject(e)}
   document.head.appendChild(script)
 })
 clientScript.then(()=>{
   if(custom!==frame)return
   const id=app.name+(params.has('panel')?'':'-obs')
   const s=peer=window.io('http://127.0.0.1:'+port,{query:{id},transports:['websocket','polling']})
   s.on('connect',()=>{if(peer!==s)return
    if(frame.ready)post({connected:true})
    for(const msg of frame.queue)s.emit('transmit',msg)
    frame.queue=[]
   })
   s.on('disconnect',()=>{if(peer===s)post({connected:false})})
   s.on('transmit',raw=>{
    if(peer!==s)return
    try{post({relay:JSON.parse(raw)})}catch{}
   })
 }).catch(()=>post({connected:false}))
}
if(kind==='danmakuSelf'&&params.get('applet'))window.addEventListener('message',e=>{
 const m=e.data
 if(!custom||!m)return
 if(parent!==window&&e.source===parent&&m.studioAnswer){post({answer:m.studioAnswer});return}
 if(e.source!==custom.contentWindow||m.applet!==true)return
 if(m.type==='ready'&&!custom.ready){
  custom.ready=true
  render(latest)
  if(peer?.connected)post({connected:true})
 }else if(m.type==='relay'&&typeof m.value?.event==='string'&&typeof m.value.to==='string'){
  const raw=JSON.stringify({event:m.value.event,to:m.value.to,data:m.value.data})
  if(raw.length>64000)return
  if(peer?.connected)peer.emit('transmit',raw)
  else if(custom.queue.length<16)custom.queue.push(raw)
 }else if(m.type==='request'&&m.value){
  if(params.has('panel')&&params.has('preview')&&parent!==window)
   parent.postMessage({studioRequest:m.value,applet:params.get('applet')},'*')
  // Legacy components auto-save on mount, including in standalone OBS views.
  // Only the authenticated parent UI can persist a change or request real gifts.
  else if(m.value.type==='settings')post({answer:{id:m.value.id,value:false}})
  else if(m.value.type==='gifts')post({answer:{id:m.value.id,value:[]}})
  else post({answer:{id:m.value.id,error:'请在二代小程序面板操作'}})
 }
})
function updateTimers(){
 for(const span of document.querySelectorAll('.timer')){
  const value=left(+span.dataset.end)+' 秒'
  if(span.textContent!==value)span.textContent=value
 }
}
function render(d){
 let badge=document.getElementById('rehearsal-flag')
 if(d.rehearsal&&!badge){
   stage.classList.add('is-rehearsal')
   badge=document.createElement('aside')
   badge.id='rehearsal-flag'
   badge.textContent='模拟直播 · 仅供彩排'
   badge.style.cssText='position:fixed;right:6px;top:3px;z-index:2147483647;background:#7b3906;color:white;border-radius:5px;padding:3px 8px;font:13px sans-serif;pointer-events:none'
   document.body.append(badge)
 }else if(!d.rehearsal&&badge){badge.remove();stage.classList.remove('is-rehearsal')}
 if(kind==='danmakuSelf'){
   latest=d
   const applet=params.get('applet')
   const app=d.applets?.find(v=>v.id===applet)
   if(applet&&(!app||app.liveOnly&&!d.context.liveID)){forgetFrame();return}
   const key=JSON.stringify([d.epoch,d.context?.socket,d.context?.liveID,app?.revision])
   if(previousRoom!==key){previousRoom=key;forgetFrame()}
   if(!custom){
    const frame=custom=el('iframe')
    frame.queue=[]
    frame.sandbox='allow-scripts'
    frame.src=applet?'/widget?id='+encodeURIComponent(applet)+(params.has('panel')?'&panel=1':''):'/configFiles/selfDanmaku/'+(params.get('file')||'index.html').split('/').map(encodeURIComponent).join('/')+'?'+new URLSearchParams({liverUID:d.room,liveID:d.context?.liveID||'',clubName:d.context?.clubName||''})
    if(applet)connectPeer(app,frame,d.context.socket)
    else frame.onload=()=>{if(frame===custom&&!frame.ready){frame.ready=true;render(latest)}}
   }
   if(custom.ready){
    const items=d.lines.filter(x=>!sent.has(x.id)).map(x=>customEvent(d,x))
    sent=new Set(d.lines.map(x=>x.id))
    if(applet){
      const rankKey=JSON.stringify(d.topUsers||[])
      if(items.length||!custom.started||custom.rankKey!==rankKey)post({roomProfile:{liverUID:Number(d.room)||0,liveID:d.context.liveID,clubName:d.context.clubName},userSession:{userID:Number(d.context.userID)||0},userProfile:{userID:Number(d.context.userID)||0},changedDanmaku:items,rankList:d.topUsers||[]})
      custom.rankKey=rankKey;custom.started=true
      return
    }
    for(const item of items)post(JSON.stringify(item))
   }
   return
 }
 if(params.has('monitor')&&params.has('desktop')){
  const m=d.metrics||{},dt=m.startedAt?Math.max(0,Math.floor((Date.now()-m.startedAt)/1000)):null
  const time=dt===null?'':[Math.floor(dt/3600),Math.floor(dt/60)%60,dt%60].map(v=>String(v).padStart(2,'0')).join(':')
  const header=document.querySelector('header')
  header.style.cssText='opacity:1;height:auto;font-size:13px;padding:6px'
  header.textContent=[time,'观众 '+(m.watchingCount??'—'),'点赞 '+(m.likeCount??'—'),'香蕉 '+(m.bananaCount??'—'),m.diamondCount!=null?(m.diamondCount/100)+' AC币':''].filter(Boolean).join('　')
  stage.style.maxHeight='calc(100vh - 38px)'
 }
 let clock=0
 if(kind==='interaction'&&(d.vote?.active&&d.vote.until||d.draw?.active&&d.draw.until))clock=Math.floor(Date.now()/1000)
 if(kind==='peachLeaderboard'&&rotationKey.startsWith('both/'))clock=Math.floor((Date.now()-rotationStart)/(Number(rotationKey.split('/')[1])*1000))%2
 const now=JSON.stringify({...d,metrics:undefined})+clock
 if(last===now){updateTimers();return}last=now
 if(kind!=='danmaku'&&kind!=='superChat')stage.replaceChildren()
 const v=d.visual
 stage.style.fontFamily=font(v.font);stage.style.setProperty('--en-font',v.font?stage.style.fontFamily:'');stage.style.color=v.ink;stage.style.fontSize=v.fontSize+'px'
 stage.style.backgroundImage=/^(https?:\/\/|\/(?:assets|imgs)\/)/.test(v.background)?'url("'+encodeURI(v.background)+'")':'none'
 const sheet=document.getElementById('custom')
 if(sheet.textContent!==(v.css||''))sheet.textContent=v.css||''
 if(kind.startsWith('peach'))return peach(d)
 if(kind==='danmaku'||kind==='superChat'){cards(d);if(kind==='danmaku'){messages(d);clubEffects(d.club)}return}
 const panel=el('div','panel')
 panel.style.zoom=v.gameZoom/100
 panel.style.backgroundColor='rgba(26,26,38,'+(v.gameOpacity/100)+')'
 if(/^(https?:\/\/|\/(?:assets|imgs)\/)/.test(v.gameBg))panel.style.backgroundImage='url("'+encodeURI(v.gameBg)+'")'
 panel.style.backgroundSize='cover'
 const {vote,draw,tool}=d
 if(kind==='applets'){
   Object.assign(el('h3','',d.playing||'点歌台',panel).style,{fontSize:v.trackSize+'px',color:v.trackColor,webkitTextStroke:v.trackStroke+'px '+v.trackOutline,paintOrder:'stroke fill'})
   Object.assign(el('p','',d.lyrics,panel).style,{fontSize:v.lyricsSize+'px',color:v.lyricsColor,webkitTextStroke:v.lyricStroke+'px '+v.lyricOutline,paintOrder:'stroke fill'})
   for(const [i,x] of d.songs.entries())el('div','',(i===0?'下一首　':(i+1)+'  ')+x,panel)
 }
 if(kind==='tools'&&tool){
   el('small','',tool.label,panel)
   const value=el('h3','tool-reading',window.toolTime.toolText(tool,Date.now()),panel)
   value.style.fontVariantNumeric='tabular-nums'
 }
 if(kind==='interaction'){
  if(vote){
   el('h3','',vote.title+(vote.active?(vote.until?' · '+(vote.frozenSeconds??left(vote.until))+' 秒':''):' · 已结束'),panel)
   const n=vote.options.reduce((sum,x)=>sum+x.votes,0)||1
   vote.options.forEach((x,i)=>{el('div','',(i+1)+'  '+x.name+' · '+x.votes+' 票',panel);bar(panel,x.votes*100/n,v.accent)})
  }
  if(draw){
   el('h3','',draw.prize+' · '+draw.total+' 人',panel)
   if(draw.memberGate||draw.medal)el('small','',[(draw.memberGate?.label||''),draw.medal?'需本房间粉丝牌':''].filter(Boolean).join(' · '),panel)
   el('p','',draw.active?[draw.keyword?'发送「'+draw.keyword+'」':'',draw.gift?'赠送 '+draw.gift:'',draw.follow?'关注':'',draw.until?(draw.frozenSeconds??left(draw.until))+' 秒':'等待手动开奖'].filter(Boolean).join(' · '):draw.round?'逐轮淘汰中':draw.winners.join('、')||'无人参与',panel)
  }
 }
 if(!panel.childElementCount)panel.remove()
}
if(params.has('draft')){
 window.addEventListener('message',e=>{
  if(e.source!==parent||!e.data?.fixture)return
  const d=e.data.fixture
  render(d)
 })
}else{
const query='?source='+encodeURIComponent(kind)+(params.has('desktop')?'&desktop=1':'')
let feed,retry,attempt=0,paused=false,snapshot,clockTimer,toolPeriod=0
function receive(e){
 if(e.target!==feed)return
 try{snapshot=JSON.parse(e.data);render(snapshot);setClock(snapshot);attempt=0}catch{last=''}
}
function clearFeed(){
 document.getElementById('rehearsal-flag')?.remove();stage.classList.remove('is-rehearsal')
 last='';snapshot=null;toolPeriod=0;clearInterval(clockTimer);clockTimer=undefined;forgetFrame()
}
function openFeed(){
 if(paused||feed)return
 if(typeof WebSocket==='function'){
  try{
   const url=new URL('/obs-feed'+query,location.href)
   url.protocol=location.protocol==='https:'?'wss:':'ws:'
   const socket=new WebSocket(url)
   feed=socket
   socket.onmessage=receive
   socket.onclose=()=>{
    if(feed!==socket)return
    feed=null
    clearFeed()
    if(!paused)retry=setTimeout(openFeed,Math.min(5000,400*2**Math.min(4,attempt++))+Math.random()*250)
   }
   return
  }catch{}
 }
 // Compatibility with embedded clients where WebSocket is unavailable.
 const events=new EventSource('/events'+query)
 feed=events
 events.onmessage=receive
 events.onerror=()=>{if(feed===events)clearFeed()}
}
window.addEventListener('pagehide',()=>{
 paused=true;clearTimeout(retry)
 const previous=feed
 feed=null
 previous?.close()
 clearFeed()
})
window.addEventListener('pageshow',()=>{paused=false;openFeed()})
openFeed()
function setClock(d){
 if(kind==='tools'){
   // Only change the text node, never rebuild the panel or poll IPC on every tick.
   const period=window.toolTime.refreshMs(d.tool)
   if(period===toolPeriod)return
   clearInterval(clockTimer);clockTimer=undefined
   toolPeriod=period
   if(period)clockTimer=setInterval(()=>{
     const node=stage.querySelector('.tool-reading')
     if(!snapshot?.tool||!node)return
     const text=window.toolTime.toolText(snapshot.tool,Date.now())
     if(node.textContent!==text)node.textContent=text
   },period)
   return
 }
 const timerOn=params.has('monitor') ||
   (kind==='interaction'&&(d.vote?.active&&d.vote.until||d.draw?.active&&d.draw.until)) ||
   (kind==='peachLeaderboard'&&rotationKey.startsWith('both/')) ||
   (kind==='danmaku'||kind==='superChat')&&d.cards?.length&&!d.cards[0].frozen
 if(!timerOn){clearInterval(clockTimer);clockTimer=undefined;return}
 if(clockTimer)return
 clockTimer=setInterval(()=>{
   if(!snapshot)return
   if(params.has('monitor')||kind==='interaction'||kind==='peachLeaderboard')render(snapshot)
   else updateTimers()
 },1000)
}
}
