'use strict'
const {BrowserWindow}=require('electron')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
module.exports=async function({exec,waitFor,w,hasView,call,capture,out,sleep,s}){
 const q=JSON.stringify
 const tmp=process.env.ACL_SCREENSHOT
 const frame=async code=>{
   const child=w.webContents.mainFrame.frames.find(f=>f.url.includes('/obs/danmaku?preview=')&&f.url.includes('draft=1'))
   return child?child.executeJavaScript(code).catch(()=>null):null
 }
 const click=async sel=>{
   assert(await exec('(()=>{const e=document.querySelector('+q(sel)+');if(!e||e.disabled||!e.offsetWidth)return false;e.click();return true})()'),sel)
   await sleep(130)
 }
 const win=()=>new BrowserWindow({show:false,useContentSize:true,width:420,height:620,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}})
 const chat=win(),pin=win(),watch=(b,js)=>b.webContents.executeJavaScript(js)
 const snap=async(b,name)=>{
   await b.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true});await sleep(160)
   fs.writeFileSync(path.join(tmp,name+'.png'),(await b.webContents.capturePage(undefined,{stayHidden:true})).toPNG())
 }
 const elCount=(sel)=>'document.querySelectorAll('+q(sel)+').length'
 const conf=async value=>call('config',{value})
 const before=(await call('state')).config
 const conditional=c=>q([c.scGift,c.scGiftMode,c.scPeach,c.rules,c.giftRules,c.slots,c.scWeb])
 try{
  w.setContentSize(1100,780)
  await chat.loadURL(s.obs.base+'/obs/danmaku')
  await pin.loadURL(s.obs.base+'/obs/superChat')
  await exec('location.hash="/live/danmu?tab=skin"')
  await waitFor(()=>hasView('.enc-grid button'))
  await sleep(360)
  assert.equal(await exec(elCount('.enc-grid button')),3)
  assert.equal(await exec(elCount('.skin-grid button')),8)
  await call('sample',{n:66})
  await call('sample',{n:66,content:'今天的星空真好看！'})
  await call('rehearse',{kind:'gift'})
  await call('rehearse',{kind:'enter'})
  await call('rehearse',{kind:'follow'})
  const motion='document.querySelectorAll("[data-en]").length && [...document.querySelectorAll("[data-en]")].some(e=>e.getAnimations({subtree:true}).some(a=>a.playState==="running"&&a.effect.getTiming().iterations===Infinity))'
  const limits='[...document.querySelectorAll("[data-en],.en-who,.en-copy,.en-head")].filter(e=>e.scrollWidth-e.clientWidth>2).map(e=>[e.className,e.scrollWidth,e.clientWidth])'
  const art='[...new Set([...document.querySelectorAll(".en-symbol,.en-land")].map(e=>getComputedStyle(e).backgroundImage.split(String.fromCharCode(34))[1]).filter(Boolean))]'
  for(const id of ['pop','bit','moon']){
   const choose='[data-skin-choice=encore-'+id+']'
   await click(choose)
   await waitFor(()=>frame(elCount('.card[data-en='+id+']')))
   await sleep(600)
   assert.equal(await frame(elCount('article[data-en='+id+']')),2)
   await exec('document.querySelector(".studio").scrollTop=0')
   if(id==='pop'||id==='moon')await capture('encore-'+id)
   assert.deepEqual(await frame(limits),[])
   assert(await frame(motion))
   assert.notEqual((await call('state')).config.skin,'encore-'+id)
   for(const [mode,num] of [['welcome',3],['gifts',2],['pin',2],['all',1]]){
     await click('[data-demo='+mode+']')
     const query=mode==='welcome'?'[data-event=welcome]':mode==='gifts'?'.gift[data-en]':'.card[data-en]'
     await waitFor(async()=>await frame(elCount(query))===num)
     if(mode==='gifts'){
       assert((await frame('document.body.innerText')).includes('3 连击'))
       for(const [n,name] of [[10,'peach.svg'],[66,'gift.webp'],[233,'233.webp'],[520,'520.webp']]){
         await click('[data-try-peach="'+n+'"]')
         const search='article[data-event=peach][data-tier="'+n+'"]'
         await waitFor(()=>frame(elCount(search)))
         const url=await frame('getComputedStyle(document.querySelector('+q(search+' .en-symbol')+')).backgroundImage.split(String.fromCharCode(34))[1]')
         assert(url.endsWith('en-'+id+'-'+name),url)
         assert(await frame('(async()=>{const pic=new Image();pic.src='+q(url)+';await pic.decode();return pic.naturalWidth>0})()'))
         assert.equal(await frame(elCount(search+' img.icon')),0)

         if(n===520 && (id==='bit'||id==='moon')){
           const anim=await frame('document.querySelector('+q(search)+').getAnimations({subtree:true}).map(a=>a.animationName)')
           for(const effect of id==='bit'?['en-life','en-coin']:['en-moonlit','en-floret']) assert(anim.includes(effect),effect)
           if(id==='bit')assert.equal(await frame('getComputedStyle(document.querySelector('+q(search+' .en-symbol')+')).imageRendering'),'pixelated')
         }
         assert.deepEqual(await frame(limits),[])
       }
       assert.equal(await frame('getComputedStyle(document.querySelector("[data-event=gift] .en-symbol")).backgroundImage'),'none')
     }
     if(mode==='pin'){
       const time='document.querySelector(".card .timer").dataset.end'
       const before=await frame(time)
       const message='今晚的高音太稳了！\n想听下一首 <星光> '+id
       await exec('(()=>{const e=document.querySelector("[data-try-pin]");e.value='+q(message)+';e.dispatchEvent(new Event("input",{bubbles:true}))})()')
       await waitFor(async()=>await frame('document.querySelector(".en-msg").textContent')===message)
       assert.equal(await frame(time),before)
       assert.equal(await frame('document.querySelectorAll(".en-msg")[1].textContent'),'这首歌很好听！')
       assert.equal(await frame(elCount('.en-msg *')),0)
     }
     assert.deepEqual(await frame(limits),[])
   }
   await click('[data-skin-motion]')
   await waitFor(async()=>!(await frame(motion)))
   await click('[data-skin-motion]')
   await click('[data-encore-sc]')
   await waitFor(async()=>await frame(elCount('.card:not([data-en])'))>0)
   await click('[data-encore-sc]')
   await waitFor(()=>frame(elCount('.card[data-en]')))
   await click('.skin-save')
   await waitFor(async()=>(await call('state')).config.skin==='encore-'+id)
   assert.equal(conditional((await call('state')).config),conditional(before))
   for(const b of [chat,pin]){
     await waitFor(()=>watch(b,elCount('.card[data-en='+id+']')))
     await waitFor(()=>watch(b,motion))
     const urls=await watch(b,art)
     assert(urls.length>=2)
     for(const url of urls){
       assert(url&&url.startsWith(s.obs.base+'/imgs/skin/en-'),url)
       assert(await watch(b,'(async()=>{const a=new Image();a.src='+q(url)+';await a.decode();return a.naturalWidth>0})()'))
     }
     assert.deepEqual(await watch(b,limits),[])
   }
   await waitFor(()=>watch(chat,elCount('article[data-event=peach]')))
   await waitFor(()=>watch(chat,elCount('article[data-event=welcome]')))
   await waitFor(()=>watch(chat,elCount('article[data-event=gift]')))
   assert((await watch(chat,'getComputedStyle(document.querySelector("article[data-event=peach] .en-symbol")).backgroundImage')).includes('en-'+id+'-gift.webp'))
   const fixture=await watch(chat,'('+giftFixture.toString()+')('+q('encore-'+id)+')')
   assert.deepEqual(fixture,[true,1,true,true,true,'none',0,true])
   out('PASS '+id+' four peach thresholds, official image and missing image, multiline superchat, unchanged end time')
   const contrast=await watch(chat,'(()=>{const r=document.querySelector("article[data-event=gift]");return [getComputedStyle(r.querySelector(".content")).color,getComputedStyle(r.querySelector(".en-flag"),"::before").backgroundImage]})()')
   assert.equal(contrast[0],{pop:'rgb(255, 245, 249)',bit:'rgb(255, 253, 231)',moon:'rgb(255, 247, 217)'}[id])
   if(id!=='pop')assert(contrast[1].includes('/imgs/skin/en-'))
   await sleep(430)
   // Hidden windows can suspend compositor frames even when wall-clock timers advance.
   await watch(chat,'document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).forEach(a=>a.finish())')
   await sleep(140)
   await snap(chat,'obs-'+id)
   const first=await watch(pin,'document.querySelector(".timer").innerText')
   await sleep(1100)
   assert.notEqual(first,await watch(pin,'document.querySelector(".timer").innerText'))
   await conf({skinMotion:false})
   for(const b of [chat,pin])await waitFor(async()=>!(await watch(b,motion)))
   await conf({skinMotion:true})
   await waitFor(()=>watch(chat,motion))
   out('PASS '+id+' draft modes, independent SC, animation on/off, unchanged rules, local OBS sources and image decoding')
  }
  await call('sample',{n:66,content:'很长的留言'.repeat(22)+'结束'})
  chat.setContentSize(260,550)
  pin.setContentSize(260,550)
  await waitFor(()=>watch(pin,'!!document.querySelector(".en-long")'))
  await sleep(550)
  for(const b of [chat,pin])assert.deepEqual(await watch(b,limits),[])
  await snap(pin,'long')
  for(let i=0;i<9;i++)await call('sample',{n:900+i,content:'轮次 '+i})
  const counts='[...document.querySelectorAll("article[data-en]")].map(e=>e.getAnimations({subtree:true}).length>0)'
  await waitFor(async()=>(await watch(chat,counts)).length>8)
  for(const reverse of [false,true]){
   await conf({reverse})
   await waitFor(()=>watch(chat,'document.querySelector(".flow").classList.contains("newest-first")==='+reverse))
   await sleep(440)
   const active=await watch(chat,counts)
   assert(active.filter(Boolean).length<=4)
   assert(active[reverse?0:active.length-1])
  }
  await conf({encoreSC:false})
  await waitFor(()=>watch(pin,elCount('.card:not([data-en])')))
  assert(await watch(chat,elCount('article[data-en]')))
  await conf({encoreSC:true,skin:'lucky-lamb'})
  await waitFor(()=>watch(chat,elCount('[data-skin=lucky-lamb]')))
  assert.equal(await watch(chat,elCount('[data-en]')),0)
  out('PASS narrow, wrapped long text, four moving rows in either direction, return to original SC and standard skin')
  const overflow='[...document.querySelectorAll("article[data-reward],.card[data-pin-skin],.pin-head")].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth,e.clientWidth])'
  const activeGifts='document.querySelectorAll(".flow [data-reward][data-motion=on]").length'
  const general=require('./engine.cjs').SKIN_PACKS.filter(s=>!s.encore)
  for(const {id} of general){
    await conf({skin:id,skinSC:true,skinMotion:true})
    await waitFor(()=>watch(chat,elCount('article[data-reward=gift][data-skin="'+id+'"]')))
    await waitFor(()=>watch(chat,elCount('article[data-reward=peach][data-skin="'+id+'"] .reward-seal img')))
    for(const b of [chat,pin]){
      await waitFor(()=>watch(b,elCount('.card[data-pin-skin="'+id+'"] .pin-head')))
      if(!await watch(b,'matchMedia("(prefers-reduced-motion: reduce)").matches'))await waitFor(()=>watch(b,elCount('.card[data-pin-skin] .en-long')))
      assert.deepEqual(await watch(b,overflow),[],id+' 260px')
    }
    assert(await watch(chat,activeGifts))
  }
  await conf({reverse:true})
  await call('rehearse',{kind:'gift'})
  await waitFor(()=>watch(chat,'!!document.querySelector(".flow.newest-first article[data-reward=gift]:first-child")'))
  for(const reverse of [true,false]){
    await conf({reverse})
    await waitFor(()=>watch(chat,'document.querySelector(".flow").classList.contains("newest-first")==='+reverse))
    const playing=await watch(chat,'[...document.querySelectorAll(".flow article")].map(e=>getComputedStyle(e.querySelector(".reward-sweep")||e).animationName==="reward-glide")')
    assert(playing.filter(Boolean).length<=4)
    if(!await watch(chat,'matchMedia("(prefers-reduced-motion:reduce)").matches'))assert(playing.some(Boolean))
  }
  await conf({skinSC:false,skinMotion:false})
  await waitFor(async()=>!(await watch(chat,activeGifts)))
  await waitFor(()=>watch(pin,elCount('.card:not([data-pin-skin])')))
  out('PASS R526 all '+general.length+' general skins, narrow OBS gifts / peach and both SC sources, animation budget and custom fallback')
 }catch(e){
   await capture('encore-error');await snap(chat,'error-obs')
   out('ENCORE FAILED',e.stack,await frame('document.body.innerText.slice(0,350)'),await watch(chat,'document.body.innerText.slice(0,350)'))
   throw e
 }finally{chat.destroy();pin.destroy()}
}

async function giftFixture(id){
 const holder=document.createElement('div')
 holder.style.cssText='position:fixed;width:380px;left:-1000px;top:0'
 document.body.append(holder)
 try{
  const make=src=>{
    const gift=document.createElement('article')
    gift.className='gift'
    window.encore.row(gift,id,{kind:'gift',giftIcon:src,combo:2,count:520},{skinMotion:false})
    holder.append(gift)
    return gift
  }
  const local='/imgs/common/peach-tier4.png'
  const ok=make(local)
  const icon=ok.querySelector('img.en-official')
  await icon.decode()
  await new Promise(r=>setTimeout(r,60))
  const bad=make('/imgs/common/missing-encore-fixture.png')
  const failed=bad.querySelector('img.en-official')
  await failed.decode().catch(()=>{})
  await new Promise(r=>setTimeout(r,80))
  const rect=icon.getBoundingClientRect()
  const el=ok.querySelector('.en-symbol').getBoundingClientRect()
  return [icon.getAttribute('src')===local,ok.querySelectorAll('img').length,
    !ok.dataset.noArt&&!ok.dataset.tier,rect.width>20&&rect.height>20,
    rect.left>=el.left-1&&rect.right<=el.right+1&&rect.bottom<=el.bottom+1,
    getComputedStyle(ok.querySelector('.en-symbol')).backgroundImage,
    bad.querySelectorAll('img').length,bad.dataset.noArt==='true']
 }finally{holder.remove()}
}
