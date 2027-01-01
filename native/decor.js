'use strict'
function paintCard(a,x,small=false){
 const t=x.rule.theme||{},bg=t.background||{}
 a.style.position='relative';a.style.isolation='isolate';a.style.overflow='hidden'
 const layer=el('div','','',a)
 Object.assign(layer.style,{position:'absolute',inset:0,zIndex:'-1',background:x.rule.color,opacity:(bg.backgroundOpacity??100)/100,overflow:'hidden'})
 if(/^(\/(?:assets|imgs)\/|https?:\/\/)/.test(bg.backgroundImage))Object.assign(layer.style,{backgroundImage:'url("'+encodeURI(bg.backgroundImage)+'")',backgroundSize:(bg.backgroundSize||100)+'%',backgroundPosition:bg.backgroundPosition||'center'})
 const fx=window.scEffects[bg.backgroundDynamic]
 if(bg.backgroundType===1&&fx&&!small){
   const root=layer.attachShadow({mode:'open'})
   const st=document.createElement('style');st.textContent=fx.css;root.appendChild(st)
   const tpl=document.createElement('template');tpl.innerHTML=fx.html;root.appendChild(tpl.content)
 }
 decorate(a,{style:small?t.listStyle:t.panelStyle})
}
let emoteKey='',emoteIndex=new Map()
function prepareEmotes(v){
 const key=v.emoOn?JSON.stringify(v.emotes||[]):''
 if(emoteKey===key)return
 emoteKey=key;emoteIndex=new Map()
 if(!key)return
 for(const item of (v.emotes||[]).slice().sort((a,b)=>b.key.length-a.key.length)){
  if(!item.key)continue
  const c=item.key[0]
  if(!emoteIndex.has(c))emoteIndex.set(c,[])
  emoteIndex.get(c).push(item)
 }
}
function makeText(p,x,v){
 let n=0
 const msg=x.message
 if(!emoteIndex.size){p.append(msg);return}
 let start=0
 for(let i=0;i<msg.length&&n<v.emoMax;){
  const a=emoteIndex.get(msg[i])?.find(o=>msg.startsWith(o.key,i))
  if(!a){i++;continue}
  p.append(msg.slice(start,i));n++
  if(/^(https?:\/\/|\/(?:assets|imgs)\/)/i.test(a.value)){
    img(p,a.value,'icon')
    if(p.lastElementChild)Object.assign(p.lastElementChild.style,{width:'auto',height:'auto',maxWidth:(a.scale||48)+'px',maxHeight:(a.scale||48)+'px'})
  }else p.append(a.value)
  i+=a.key.length;start=i
 }
 p.append(msg.slice(start))
}
const advancedFrames=new WeakMap()
window.addEventListener('message',e=>{
 const frame=advancedFrames.get(e.source)
 if(frame&&Number.isFinite(e.data?.height))frame.style.height=Math.min(1800,Math.max(22,Math.ceil(e.data.height)))+'px'
})
function renderWidgets(d,x,r){
 const group=d.widgets?.[d.types[x.kind]]
 if(!group)return false
 const v=d.visual
 if(group.advHtml){
   const frame=el('iframe','','',r)
   frame.sandbox='allow-scripts';frame.style.cssText='display:block;border:0;width:100%;height:44px'
   const payload={danmaku:customEvent(d,x),room:d.room,visual:{emoOn:v.emoOn,emotes:v.emotes,emoMax:v.emoMax},template:group.advHtml,css:group.advCss}
   frame.onload=()=>{if(frame.contentWindow){advancedFrames.set(frame.contentWindow,frame);frame.contentWindow.postMessage(payload,'*')}}
   frame.src='/advanced'
   return true
 }
 if(!group.widgets?.length)return false
 for(const w of group.widgets){
   const k=w.labelEn,o=w.value,c=o.config||{},type=c.type
   if(c.show===false)continue
   if(k==='mainBlock')continue
   let str=''
   if(k==='content')str=x.message
   else if(k==='nickName')str=x.name.slice(0,v.nameLimit)
   else if(k==='avatar'){if(!v.avatars||!x.avatar)continue}
   else if(k==='medal'||k==='medalDegree'){
    if(!v.medals||!x.medal||c.owner&&x.medalOwner!==d.room)continue
    str=(c.name===false?'':x.medal)+(c.degree===false?'':' '+x.level)
   }else if(k==='giftBlock')str=type==='picture'?'':type==='name'?x.giftName:type==='price'?(x.pay?x.pay+' AC币':'免费'):type==='value'?String(x.pay):type==='combo'?String(x.combo):String(x.count)
   else if(k==='role')str=x.uid===d.room?(c.owner===false?'':c.ownerTitle||'主播'):x.manager&&c.manager!==false?c.managerTitle||'房管':''
   else if(k==='timestamp')str=new Date(x.time).toLocaleTimeString('zh-CN',{hour12:false})
   else if(k==='richText'||k==='shareText')str=x.message
   else if(k==='sharePic'){if(!x.sharePic)continue}
   else str=c.text||''
   if(!str&&k==='role')continue
   const item=el('span',k,c.preffix||c.prefix||'',r)
   if(o.style?.width||o.style?.height||o.style?.rotateZ)item.style.display='inline-block'
   decorate(item,o)
   if(k==='avatar')img(item,x.avatar)
   else if(k==='sharePic')img(item,x.sharePic,'icon')
   else if(k==='giftBlock'&&type==='picture'){
    // Preserve the dimensions and position of an imported v1 gift widget.
    if(x.kind==='gift'&&x.peach&&v.peachLook?.mode==='custom')window.encore.paintPeach(item,x.count,v,'icon')
    else img(item,x.giftIcon,'icon')
   }
   else if(k==='content')makeText(item,x,v)
   else item.append(str)
   const picture=item.querySelector('img')
   if(picture){
    if(o.style?.width)picture.style.width='100%'
    if(o.style?.height)picture.style.height='100%'
    picture.style.marginRight='0'
   }
   if(k.startsWith('medal')&&Array.isArray(c.color)){
    const tier=c.color.filter(t=>Number(t.level)<=x.level).at(-1)
    if(tier)item.style.background=tier.color
   }
   item.append(c.affix||'')
 }
 if(x.repeat)el('small','',' × '+x.repeat,r)
 return true
}
