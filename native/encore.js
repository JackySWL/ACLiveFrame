'use strict'
// Same ornaments and typography in OBS, the desktop, the skin editor and the
// offline lookbook. Text and links always use the host's existing safe DOM helpers.
window.encore=(()=>{
 const ids=new Map([['encore-pop','pop'],['encore-bit','bit'],['encore-moon','moon']])
 function put(node,tag,css='',text=''){
   const e=document.createElement(tag)
   if(css)e.className=css
   if(text)e.textContent=text
   node.append(e)
   return e
 }
 function mount(node,id,type,v){
   const t=ids.get(id)
   if(!t)return
   node.dataset.en=t
   node.dataset.event=type
   node.dataset.motion=v.skinMotion===false?'off':'on'
   const art=put(node,'i','en-art')
   art.setAttribute('aria-hidden','true')
   put(art,'i','en-land')
   const plain=type==='chat'||type==='like'
   if(!plain)put(art,'i','en-light')
   if(t==='pop'){
     const eq=put(art,'i','en-eq')
     for(let j=0;j<7;j++)put(eq,'i')
   }
   put(art,'i','en-symbol')
   if(!plain)put(art,'i','en-ribbon')
   put(art,'i','en-dust')
   return t
 }
 // Match the first-generation peach count boundaries, including merged rows.
 function peachTier(count){
   const n=Number(count)
   return n>=520?520:n>=233?233:n>=66?66:10
 }
 function peachIcon(count,look){
   const tier=peachTier(count)
   const fallback='/imgs/common/peach-tier'+([10,66,233,520].indexOf(tier)+1)+'.png'
   const custom=look?.mode==='custom'&&look.icons?.[tier]
   const src=typeof custom==='string'&&/^\/assets\/[\da-f-]{36}\.(?:png|jpe?g|gif|webp)$/.test(custom)?custom:fallback
   return {tier,src,fallback}
 }
 function paintPeach(node,count,v,cls,asset=url=>url){
   const {src,fallback}=peachIcon(count,v.peachLook)
   const pic=put(node,'img',cls)
   pic.alt=''
   pic.decoding='async'
   pic.onerror=()=>{
     if(pic.getAttribute('src')===asset(fallback))pic.remove()
     else pic.src=asset(fallback)
   }
   pic.src=asset(src)
 }
 function frame(r,x,v){
   r.dataset.tier=String(peachTier(x.count))
   if(v.peachLook?.motion===false||v.skinMotion===false)r.dataset.motion='off'
   else r.dataset.peachMotion='on'
   const edge=put(r,'i','peach-edge')
   edge.setAttribute('aria-hidden','true')
 }
 function giftArt(r,src){
   r.dataset.noArt='true'
   if(typeof src!=='string'||! /^(https?:\/\/|\/(?:assets|imgs)\/)/i.test(src))return
   const slot=r.querySelector('.en-symbol')
   const art=put(slot,'img','en-official')
   art.alt=''
   art.referrerPolicy='no-referrer'
   art.decoding='async'
   art.onload=()=>{delete r.dataset.noArt}
   art.onerror=()=>{art.remove();r.dataset.noArt='true'}
   art.src=src
 }

 // All general-skin overlays and the offline lookbook use this renderer.
 const stories={
   'lucky-lamb':['桃福临门','红包咩咩','醒狮献瑞','金玉满堂','新春贺礼'],
   'snowy-cabin':['初雪围巾','雪人来信','暖灯小屋','极光水晶球','冬日来信'],
   'star-whale':['月牙小桃','鲸吹星泡','星海巡游','银河鲸冠','银河来信'],
   'hanabi-night':['风铃轻响','点灯祈愿','花火折扇','夏夜千灯','夏夜寄语'],
   'sakura-glass':['初樱绽放','樱露香水','花下纸伞','樱羽加冕','樱花笺'],
   'cream-sweet':['桃桃马卡龙','草莓纸杯','蜜桃芭菲','庆典蛋糕','甜点时光'],
   'cyber-neon':['桃芯启动','掌机过关','霓虹节拍','满级飞翼','霓虹频道'],
   'obsidian-gold':['鎏金胸针','星钻吊坠','珍藏宝匣','黑金加冕','金箔请柬']
 }
 const levels=[10,66,233,520]
 function scene(node,id,tier,v,asset=url=>url){
   const rank=tier?levels.indexOf(tier):4
   const title=stories[id][rank]
   node.dataset.story=id
   node.dataset.grade=String(tier||'gift')
   node.dataset.motion=(v.skinMotion===false||tier&&v.peachLook?.motion===false)?'off':'on'
   const fx=put(node,'span','story-fx')
   fx.setAttribute('aria-hidden','true')
   put(fx,'i','story-horizon')
   put(fx,'i','story-trail')
   put(fx,'i','story-weather')
   if(tier){
     const holder=put(node,'span','reward-seal story-art')
     holder.setAttribute('aria-hidden','true')
     if(v.peachLook?.mode==='custom'||v.peachLook?.mode==='classic'){
       node.dataset.iconMode='personal'
       paintPeach(holder,tier,v,'icon peach-icon',asset)
     }else{
       const art=put(holder,'img','icon peach-icon')
       art.alt='';art.decoding='async'
       art.onerror=()=>{
         art.remove()
         node.dataset.iconMode='personal'
         paintPeach(holder,tier,v,'icon peach-icon',asset)
       }
       art.src=asset('/imgs/skin/'+id+'-'+tier+'.webp')
     }
   }
   return title
 }
 function heading(node,title,tier){
   const label=put(node,'span','reward-tag story-name',title)
   if(tier){
     const marks=put(label,'span','reward-rank')
     marks.setAttribute('aria-hidden','true')
     for(let n=0;n<=levels.indexOf(tier);n++)put(marks,'i')
   }
 }
 function storyCard(node,x,v,image,asset,small=false){
   const id=v.pinSkin?.id
   if(!Object.hasOwn(stories,id))return false
   const tier=x.peach?peachTier(x.amount):0
   node.dataset.pinSkin=id
   if(small){
     node.dataset.story=id;node.dataset.grade=String(tier||'gift')
     return true
   }
   const title=scene(node,id,tier,v,asset)
   const head=put(node,'div','pin-head')
   const group=put(head,'span','story-ticket')
   heading(group,title,tier)
   const time=put(group,'span',x.frozen?'frozen':'timer',Math.max(0,Math.ceil((x.end-Date.now())/1000))+' 秒')
   time.dataset.end=x.end
   const sender=put(head,'span','pin-author')
   if(v.avatars!==false&&x.avatar)image(sender,x.avatar)
   put(sender,'b','',(x.test?'排练 · ':'')+x.name)
   put(sender,'strong','',x.amount+unit(x))
   pinBody(node,x,{...v,skinMotion:node.dataset.motion==='on'})
   return true
 }
 // Standard skins keep the platform icon and use a separate frame for the reward.
 function reward(r,s,x,v,image,asset){
   const peach=!!x.peach
   const tier=peach?peachTier(x.count):0
   r.dataset.reward=peach?'peach':'gift'
   r.dataset.skin=s.id
   if(peach&&Object.hasOwn(stories,s.id)&&v.useBasicSkin!==false){
     frame(r,x,v)
     r.style.removeProperty('color')
     heading(r,scene(r,s.id,tier,v,asset),tier)
     return
   }
   if(peach){
     frame(r,x,v)
     paintPeach(r,x.count,v,'icon peach-icon',asset)
     return
   }
   r.dataset.motion=v.skinMotion===false||peach&&v.peachLook?.motion===false?'off':'on'
   r.style.color=s.giftTextColor
   r.style.setProperty('--gift-panel',s.giftPillGradient)
   r.style.setProperty('--gift-rim',s.giftAvatarBorder)
   r.style.setProperty('--gift-ink',s.giftNickColor)
   const trim=put(r,'i','reward-trim')
   trim.setAttribute('aria-hidden','true')
   put(trim,'i','reward-sweep')
   const seal=put(r,'span','reward-seal')
   seal.setAttribute('aria-hidden','true')
   image(seal,x.giftIcon,'icon official-gift')
   const combo=Number.isSafeInteger(x.combo)&&x.combo>1?' · '+x.combo+' 连击':''
   put(r,'span','reward-tag','礼物'+combo)
 }
 function row(r,id,x,v){
   const type=x.kind==='gift'?(x.peach?'peach':'gift'):x.kind==='like'?'like':
     ['follow','enter','joinClub','shareLive'].includes(x.kind)?'welcome':'chat'
   if(!mount(r,id,type,v))return
   if(type==='gift')giftArt(r,x.giftIcon)
   if(type==='peach'){
     frame(r,x,v)
     if(['classic','custom'].includes(v.peachLook?.mode)){
       r.dataset.peachOverride='true'
       paintPeach(r.querySelector('.en-symbol'),x.count,v,'en-peach-icon')
     }
   }
   if(type==='gift'||type==='peach'){
     const label=type==='peach'?'投桃':'礼物'
     const combo=Number.isSafeInteger(x.combo)&&x.combo>1?' · '+x.combo+' 连击':''
     put(r,'span','en-flag',label+combo)
   }
 }
 const unit=x=>x.peach?' 桃':x.unit==='件'?' 件':' AC币'
 function cap(e,x,v){
   const key=ids.get(v.encore)
   if(!key)return false
   e.dataset.en=key
   return true
 }
 function pin(box,x,v,image){
   if(!mount(box,v.encore,'pin',v))return false
   const head=put(box,'div','en-head')
   put(head,'span','en-label',x.test?'排练 · 超级聊':'超级聊')
   put(head,'strong','en-amount',x.amount+unit(x))
   const timer=put(head,'span',x.frozen?'frozen':'timer',Math.max(0,Math.ceil((x.end-Date.now())/1000))+' 秒')
   timer.dataset.end=x.end
   const who=put(box,'div','en-who')
   if(v.avatars!==false&&x.avatar)image(who,x.avatar)
   put(who,'b','',x.name)
   pinBody(box,x,v)
   return true
 }
 function pinBody(box,x,v){
   const copy=put(box,'div','en-copy')
   const msg=put(copy,'div','en-msg',x.content||x.rule.title)
   if(v.showNext&&x.next)put(box,'small','en-more','距离下一档还差 '+(Math.round((x.next-x.amount)*1000)/1000)+' '+(x.unit||unit(x).trim()))
   // Observe the visible block and its natural contents. Resizing an OBS source
   // or finishing a delayed font load can change wrapping after first layout.
   if(v.skinMotion!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     const measure=()=>{
       if(!copy.isConnected)return
       const style=getComputedStyle(copy)
       const distance=msg.offsetHeight-copy.clientHeight+parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)
       msg.classList.toggle('en-long',distance>2)
       if(distance>2){
         msg.style.setProperty('--read-end',-distance+'px')
         msg.style.setProperty('--read-time',Math.max(7,4+distance/21)+'s')
       }
     }
     requestAnimationFrame(measure)
     const resize=new ResizeObserver(measure)
     resize.observe(copy)
     resize.observe(msg)
     box.encoreResize=resize
   }
 }
 return {row,pin,storyCard,stories,cap,peachTier,peachIcon,paintPeach,frame,reward}
})()
