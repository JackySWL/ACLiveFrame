'use strict'
// Only called by --aclive-self-check, in a disposable profile with a fake login.
const assert=require('node:assert/strict')
const {BrowserWindow}=require('electron')
const {audiencePeach}=require('./distribution.cjs')
module.exports=async({fixture,exec,waitFor,w,hasView,capture,out,sleep,mouseClick,s,temp})=>{
 const engine=fixture.engine,rooms=fixture.rooms,q=JSON.stringify
 const tag=require('../package.json').displayChannel,owner='90000521'
 assert(['public','internal','host-only'].includes(tag))
 assert.equal(audiencePeach,tag!=='host-only')
 const has=selector=>waitFor(()=>hasView(selector))
 const go=async(tab,selector)=>{
  await exec('location.hash='+q('/live/danmu?tab='+tab))
  await has(selector);await sleep(250)
 }
 const scroll=async selector=>{
  await exec('document.querySelector('+q(selector)+').scrollIntoView({block:"center",behavior:"instant"})')
  await sleep(160)
 }
 const click=async selector=>{
  await scroll(selector);await mouseClick(selector);await sleep(170)
 }
 const destination=async side=>{
  if(await hasView('[data-display-side="'+side+'"]'))return
  await scroll('[data-display-switch]')
  await mouseClick('[data-display-switch] label',side==='web'?'观众端':'主播端')
  await has('[data-display-side="'+side+'"]')
 }
 const control=kind=>'[data-message-kind="'+kind+'"]'
 const check=async (gift,peach,locked=false)=>{
  const flags=await exec('["gift","peach"].flatMap(k=>{const x=document.querySelector("[data-message-kind="+k+"] input");return [x.checked,x.disabled]})')
  assert.deepEqual(flags,[gift,false,peach,locked])
 }
 const captureSide=async side=>{
  const selector='[data-display-side="'+side+'"]'
  await scroll(selector)
  assert(await exec('(()=>{const box=document.querySelector('+q(selector)+').parentElement;return box.scrollWidth<=box.clientWidth+2})()'))
  await capture('r51-'+tag+'-'+side)
 }
 const save=async condition=>{
  await click('[data-save-display]');await waitFor(condition);await sleep(260)
 }
 const frame=async(path,verify)=>{
  const o=new BrowserWindow({width:540,height:680,show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}})
  try{
   await o.loadURL(s.obs.base+path)
   const run=a=>o.webContents.executeJavaScript(a)
   await verify(run)
  }finally{o.destroy()}
 }
 const api='http://127.0.0.1:26399'
 const emit=async (peach,id,name,amount)=>{
  const raw={messageKey:'private-case-'+id,count:peach?amount:1,value:amount*1000,
   giftDetail:{giftID:peach?999001:102,giftName:peach?'主页桃子':'花束',payWalletType:1,price:1000},
   ...(peach?{peachSource:'homepage_gift_message'}:{})}
  await rooms.ingestExternalEvent({event_type:'gift',room_id:owner,source:'acfun',user_id:id,user_name:name,ts:Date.now(),content:peach?'仅后台记录':'花束',raw},{liveId:'offline-51'})
 }
 const publicEvents=[]
 const collect=e=>publicEvents.push(e.user_id)
 try{
  assert.equal(s.audiencePeach,audiencePeach);assert(engine.dir.startsWith(temp))
  const pkg=require('../package.json')
  assert.equal(pkg.displayChannel,tag)
  fixture.login(owner)
  await waitFor(()=>exec('window.electronApi.studio("state").then(x=>x.owner==='+q(owner)+')'))
  await go('feed','[data-save-display]');await sleep(200)
  await check(true,audiencePeach,!audiencePeach)
  assert.equal(await hasView('[data-private-peach]'),!audiencePeach)
  await captureSide('web')
  if(audiencePeach){
   await click(control('peach'));await check(true,false)
   await save(()=>!engine.config.showPeach&&engine.config.local?.showPeach)
  }else{
   await exec('document.querySelector("[data-message-kind=peach] input").click()')
   await check(true,false,true)
  }
  await destination('local');await check(true,true)
  await captureSide('local')
  await click(control('gift'));await check(false,true)
  await save(()=>engine.config.local&&!engine.config.local.visible.includes('gift'))
  await destination('web');await check(true,false,!audiencePeach)
  engine.rehearse('gift');engine.rehearse('peach')
  assert.deepEqual(engine.lines.map(x=>x.peach),[false])
  assert.deepEqual(engine.localLines.map(x=>x.peach),[true])
  assert.equal(engine.goal.getLiveSnapshot().todayRealCount,0)
  out('R5.1',tag,'gift-only viewer, peach-only host and no sample accounting OK')
  await click(control('gift'));await check(false,false,!audiencePeach)
  if(audiencePeach)await click(control('peach'))
  await save(()=>!engine.config.visible.includes('gift')&&engine.config.showPeach)
  await destination('local');await check(false,true)
  await click(control('peach'));await click(control('gift'));await check(true,false)
  await save(()=>engine.config.local.visible.includes('gift')&&!engine.config.local.showPeach)
  engine.rehearse('gift');engine.rehearse('peach')
  assert.deepEqual(engine.lines.map(x=>x.peach),audiencePeach?[true]:[])
  assert.deepEqual(engine.localLines.map(x=>x.peach),[false])
  await destination('web');await check(false,audiencePeach,!audiencePeach)
  await click(control('gift'));await save(()=>engine.config.visible.includes('gift'))
  await destination('local');await click(control('peach'))
  await save(()=>engine.config.local.showPeach)
  await go('peach','[data-peach-page="ranks"]')
  if(!audiencePeach){
   await has('[data-private-target]');await has('[data-peach-private-note]')
   assert(!await hasView('iframe[src*="peachGoal"]'))
   await click('[data-peach-page="ranks"]');await has('[data-private-rank]')
   assert(!await hasView('iframe[src*="peachLeaderboard"]'))
   await capture('r51-public-board')
   await go('sc','[data-private-sc]')
  }
  await go('feed','[data-save-display]')
  await check(true,audiencePeach,!audiencePeach)
  await destination('local');await check(true,true)
  out('R5.1',tag,'reverse filters, save, switch pages and read-back OK')
  engine.update({club:{...engine.config.club,enabled:true,cheer:true,web:true,local:true},filter:false,showPeach:true,scWeb:true,scPeach:true,scGift:true,slots:1,capsules:true})
  engine.lines=[];engine.localLines=[];engine.cards=[]
  rooms.on('event',collect)
  await emit(false,'90041','礼物观众',66)
  await emit(true,'90042','投桃专用样本',520)
  await waitFor(()=>engine.displayLines(true).some(x=>x.uid==='90042'))
  assert.equal(engine.goal.getLiveSnapshot().todayRealCount,520)
  assert(engine.club.member('90042'))
  assert.deepEqual(publicEvents,audiencePeach?['90041','90042']:['90041'])
  const state=await exec('window.electronApi.studio("state")')
  assert.equal(state.cards.filter(x=>x.peach).length,1)
  assert(state.lines.some(x=>x.peach&&x.count===520))
  assert.equal(state.audiencePeach,audiencePeach)
  for(const desktop of [false,true]){
   const shown=engine.publicData(desktop,true)
   assert.equal(shown.lines.some(x=>x.peach),audiencePeach)
   assert.equal(shown.cards[0].peach,audiencePeach)
   if(!audiencePeach)assert.doesNotMatch(JSON.stringify(shown),/90042|投桃专用样本|主页桃子|peachCount/)
   await frame('/obs/danmaku'+(desktop?'?desktop=1':''),async run=>{
    await waitFor(()=>run('document.body.innerText.includes("礼物观众")'))
    const text=await run('document.body.innerText')
    assert.equal(text.includes('投桃专用样本'),audiencePeach)
   })
  }
  if(!audiencePeach){
   await frame('/obs/peachGoal?desktop=1',async run=>assert.equal(await run('document.body.innerText'),''))
  }else{
   for(const source of ['peachGoal','peachLeaderboard']){
    await frame('/obs/'+source,async run=>{
     await waitFor(()=>run('document.body.innerText.includes("520")'))
     if(source==='peachLeaderboard')assert(await run('document.body.innerText.includes("投桃专用样本")'))
    })
   }
  }
  {
   for(const endpoint of ['/api/peach-monitor/status','/api/events','/api/export','/api/stats/events','/api/users']){
    assert.equal((await fetch(api+endpoint)).status,403,endpoint)
   }
   assert.equal(await exec('fetch('+q(api+'/api/peach-monitor/status')+').then(r=>r.status)'),200)
  }
  out('R5.1',tag,'real RoomManager ingress, trusted host, private ledger, OBS, desktop and history access OK')
 }catch(error){
  out('R5.1 controls',await exec('location.hash+" "+(document.querySelector("[data-display-switch]")?.outerHTML.slice(0,800)||document.body.innerText.slice(0,430))').catch(()=>''))
  await capture('r51-'+tag+'-fail').catch(()=>{})
  throw error
 }finally{rooms.off('event',collect);fixture.login('')}
}
