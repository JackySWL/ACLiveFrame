'use strict'
// Driver is only loaded by the hidden --aclive-simulation-check launch.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const assert=require('node:assert/strict')
module.exports=async function smoke(w,lab,blocked,errors){
 const out=path.join(os.tmpdir(),'simulation-check.log')
 const log=(...items)=>fs.appendFileSync(out,items.join(' ')+'\n')
 const timer=setTimeout(()=>{log('timeout');require('electron').app.exit(2)},70000)
 const pause=ms=>new Promise(r=>setTimeout(r,ms))
 const wc=w.webContents
 wc.setBackgroundThrottling(false)
 const js=(s)=>wc.executeJavaScript(s)
 const wait=async (name,test,n=160)=>{
  for(let i=0;i<n;i++){if(await test())return;await pause(75)}
  throw Error('Timed out '+name+' '+JSON.stringify(errors.slice(-3))+' '+(await js('document.body.innerText.slice(0,230)')))
 }
 const click=async sel=>{
  const key=JSON.stringify('['+sel+']')
  await wait(sel,()=>js('!!document.querySelector('+key+')?.matches(":enabled")'))
  const hit=await js('(()=>{const b=document.querySelector('+key+');b.scrollIntoView({block:"center"});const r=b.getBoundingClientRect(); const x=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(!b.contains(x))return x?.outerHTML?.slice(0,160)||"miss";x.click();return true})()')
  assert.equal(hit,true,sel+' '+hit)
  await pause(110)
 }
 const shot=async name=>{
  await js('scrollTo(0,0)')
  await pause(260)
  wc.invalidate()
  await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})
  await pause(320)
  const pic=await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})
  fs.writeFileSync(path.join(os.tmpdir(),name+'.png'),pic.toPNG())
  return pic
 }
 try{
  assert.equal(await js('typeof window.electronApi'),'undefined')
  await wait('ready',()=>js('!!document.querySelector("[data-start]:enabled")'))
  const checkWidth=async()=>assert(await js('document.documentElement.scrollWidth<=innerWidth+1'))
  await checkWidth()
  await click('data-start')
  await wait('demo',()=>lab.room?.total>=10)
  assert.equal(lab.room.studio.goal.getSnapshot().activeSession.peachCount>=66,true)
  await wait('feed',async()=>wc.mainFrame.frames[0]&&wc.mainFrame.frames[0].executeJavaScript('!!document.querySelector("#stage")?.innerText.trim()'))
  await shot('simulation-overview')
  log('PASS isolated offline entry, initial controls, demo data and first overlay')
  await click('data-grid')
  const frames=()=>wc.mainFrame.frames
  const content={}
  await wait('eight frames',async()=>{
   if(frames().length!==8)return false
   for(const f of frames()){
    if(!f.url.includes('/obs/'))return false
    const key=new URL(f.url).pathname.split('/').pop()
    if(!await f.executeJavaScript('!!document.querySelector("#lab-badge")'))return false
    const target=key==='danmakuSelf'?f.frames[0]:f
    if(!target)return false
    const value=await target.executeJavaScript(key==='danmakuSelf'?'document.body?.innerText':'document.getElementById("stage")?.innerText')
    content[key]=value?.trim()?.slice(0,48)
    if(!content[key])return false
   }
   return Object.keys(content).length===8
  })
  assert.match(content.danmakuSelf,/小桃/)
  assert.match(content.tools,/模拟在线观众/)
  assert.match(content.peachGoal,/520/)
  assert.match(content.applets,/练习曲/)
  await js('scrollTo(0,0)')
  // Count bright foreground pixels INSIDE each tile. Exclude the badge, label and border.
  const tiles=await js('[...document.querySelectorAll("[data-overlay]")].map(f=>{const b=f.parentElement.getBoundingClientRect();return [f.dataset.overlay,(b.left+6)/innerWidth,(b.top+15)/innerHeight,(b.right-6)/innerWidth,(b.bottom-6)/innerHeight]})')
  const counts={}
  for(let i=0;i<6;i++){
   const pic=await shot('simulation-grid'),raw=pic.toBitmap(),size=pic.getSize()
   const scale=Math.sqrt(raw.length/(4*size.height*size.width))
   const width=Math.round(size.width*scale),height=Math.round(size.height*scale)
   for(const [key,x1,y1,x2,y2] of tiles){
    let pixels=0
    for(let y=Math.ceil(y1*height);y<Math.min(height,Math.floor(y2*height));y++)
     for(let x=Math.ceil(x1*width);x<Math.floor(x2*width);x++){
      const ix=(y*width+x)*4
      if(raw[ix]>140&&raw[ix+1]>140&&raw[ix+2]>140)pixels++
     }
    counts[key]=pixels
   }
   if(Object.values(counts).every(n=>n>=20))break
  }
  log('Live foreground pixels',JSON.stringify(counts))
  assert.equal(Object.keys(counts).length,8)
  assert(Object.values(counts).every(n=>n>=20),'An overlay rendered no visible foreground')
  log('PASS 8 live frames incl. nested custom sample',JSON.stringify(content))
  await click('data-grid');await click('data-pause')
  const n=lab.room.total
  const badge=()=>wc.mainFrame.frames[0].executeJavaScript('document.querySelector(".frozen")?.innerText')
  await wait('paused timer',badge)
  const frozen=await badge()
  await pause(1170);assert.equal(lab.room.total,n);assert.equal(await badge(),frozen)
  await click('data-resume');await click('data-drop')
  const m=lab.room.total
  await pause(550);assert.equal(lab.room.total,m)
  await click('data-recover')
  await wait('reconnect',()=>lab.room.total>m)
  await click('data-abort')
  assert.equal(lab.room.status,'aborted')
  assert.equal(lab.web,null)
  log('PASS pause, reconnect, abnormal termination')
  await js('(()=>{const el=document.querySelector("[data-preset]");el.value="manual";el.dispatchEvent(new Event("change"))})()')
  await click('data-start')
  assert.equal(lab.room.total,0)
  await js('(()=>{const el=document.querySelector("[data-text]");el.value="P7-hidden-check";el.dispatchEvent(new Event("input"))})()')
  await click('data-send')
  await wait('message',()=>js('document.querySelector("[data-lines]").innerText.includes("P7-hidden-check")'))
  for(const key of ['enter','like','follow','gift','banana','joinClub','shareLive','richText','leave'])await click('data-action="'+key+'"')
  await click('data-peach="520"');await click('data-vote="2"');await click('data-draw');await click('data-song')
  assert.equal(lab.room.total,14)
  assert.equal(lab.room.snapshot().queue,1)
  assert.equal(lab.room.snapshot().vote.options[1].votes,1)
  assert.equal(lab.room.snapshot().peaches,520)
  await click('data-sung');await click('data-finish')
  assert.equal(lab.room.snapshot().draw.winners.length,1)
  await click('data-round')
  assert.equal(lab.room.snapshot().draw.total,0)
  w.setSize(884,680);await pause(270);await checkWidth()
  w.setSize(1260,884)
  await click('data-end')
  assert.equal(lab.room.status,'ended')
  log('PASS manual 14 event types, vote, lottery, requests, 2 sizes, normal end')
  await click('data-check="24"');await click('data-cancel')
  assert.equal(lab.report.state,'cancelled')
  for(const hours of [0,8,24]){
   await click('data-check="'+hours+'"')
   await wait('worker '+hours,()=>lab.report?.state!=='working',400)
   assert.equal(lab.report.state,'done',lab.report.reason)
   await wait('worker UI',()=>js('!!document.querySelector("[data-result=done]")'))
   log('PASS worker',hours,lab.report.checks.length,lab.report.total,lab.report.ms+'ms')
  }
  const target=path.join(os.tmpdir(),'simulation-summary.json')
  wc.session.once('will-download',(_e,item)=>item.setSavePath(target))
  await click('data-export')
  await wait('export',()=>fs.existsSync(target)&&fs.statSync(target).size>50)
  const raw=fs.readFileSync(target,'utf8'),json=JSON.parse(raw)
  assert.equal(json.summary.total,14);assert.equal(json.checks.hours,24)
  assert.doesNotMatch(raw,/P7-hidden-check|userId|preview=|127\.0\.0\.1/)
  log('PASS sanitized JSON export')
  assert.deepEqual(blocked,[])
  assert.deepEqual(errors,[])
  log('PASS P7 offline window, zero external requests, no renderer errors')
 }catch(e){log('FAILED',e.stack,JSON.stringify(errors.slice(-6)),JSON.stringify(blocked.slice(-6)));await shot('simulation-failed').catch(()=>{});throw e}
 finally{clearTimeout(timer)}
}
