'use strict'
// Runs only inside the existing offline self-check profile.
const assert=require('node:assert/strict')
const {BrowserWindow,dialog}=require('electron')
const fs=require('node:fs'),path=require('node:path')
module.exports=async function({exec,waitFor,w,hasView,call,capture,out,sleep,s,temp}){
 const go=async (route,selector)=>{
  await exec('location.hash='+JSON.stringify(route))
  await waitFor(()=>hasView(selector))
  await sleep(170)
 }
 const click=async selector=>{
  const q=JSON.stringify(selector)
  await waitFor(()=>exec('!!document.querySelector('+q+')?.matches(":enabled")'))
  await exec('document.querySelector('+q+').click()')
  await sleep(130)
 }
 const press=async title=>{
  const q=JSON.stringify(title)
  await waitFor(()=>exec('(()=>{const b=[...document.querySelectorAll(".studio button")].find(n=>!n.disabled&&n.offsetWidth&&n.innerText.replace(/\\s/g,"").includes('+q+'));if(!b)return false;b.click();return true})()'))
  await sleep(200)
 }
 const text=(sel,value)=>exec("(()=>{const e=document.querySelector("+JSON.stringify(sel)+");if(!e)throw Error('Missing '+ "+JSON.stringify(sel)+");e.value="+JSON.stringify(value)+";e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));e.blur()})()")
 const state=()=>call('state')
 const screens={}
 const read=(key,js='document.getElementById("stage").innerText')=>screens[key].webContents.executeJavaScript(js)
 const flow=key=>read(key,'!!document.getElementById("rehearsal-flag")')
 try{
  await go('/live/danmu?tab=emote','[data-emote-editor]')
  const content=fs.readFileSync(path.join(__dirname,'assets/imgs/common/avatar.png')).toString('base64')
  const gif='R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='
  const drop=async()=>exec('(()=>{const dt=new DataTransfer();for(const [b,n] of '+JSON.stringify([[content,'跑快快.png'],[gif,'牛.gif']])+'){const file=new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],n);dt.items.add(file)}document.querySelector("[data-emote-editor]").dispatchEvent(new DragEvent("drop",{bubbles:true,dataTransfer:dt}))})()')
  await drop()
  await waitFor(()=>exec('document.querySelectorAll("[data-emote-tag]").length===2'))
  assert.equal(await exec('document.querySelector("[data-emote-tag]").value'),'#跑快快')
  assert.equal(await exec('document.querySelector("[data-emote-size]").value'),'48')
  await waitFor(()=>exec('[...document.querySelectorAll(".thumb img")].every(x=>x.naturalWidth>0)'))
  const icon='!!Array.from(document.images).find(i=>i.naturalWidth>0&&i.src.includes("/assets/"))'
  await waitFor(()=>w.webContents.mainFrame.frames.find(f=>f.url.includes('/obs/danmaku'))?.executeJavaScript(icon))
  await text('[data-emote-tag]','')
  await click('[data-save-emotes]')
  assert((await state()).config.emotes.length===0)
  await text('[data-emote-tag]','跑快快')
  await click('[data-save-emotes]')
  await waitFor(async()=>(await state()).config.emotes[0]?.key==='#跑快快')
  await waitFor(()=>exec("!document.querySelector('.t-message')"))
  await exec("document.querySelector('.emote-editor .tester').scrollIntoView()")
  await capture('522-emotes')
  const file=path.join(temp,'emotes.zip')
  const save=dialog.showSaveDialog,open=dialog.showOpenDialog
  try{
   dialog.showSaveDialog=async()=>({canceled:false,filePath:file})
   dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]})
   await press('导出表情包')
   await waitFor(()=>fs.existsSync(file))
   await press('导入表情包')
   await waitFor(()=>exec('document.querySelectorAll("[data-emote-tag]").length===4'))
   assert.equal(await exec('document.querySelector("[data-emote-tag]").value'),'#跑快快-2')
   await press('撤销修改')
  }finally{dialog.showSaveDialog=save;dialog.showOpenDialog=open}
  out('PASS emote drop, two images, automatic tags, 48px, preview, missing tag, saving, export, import, duplicate, undo')
  const before=await state()
  for(const key of ['interaction','tools','danmaku','superChat','peachGoal','peachLeaderboard','applets','danmakuSelf']){
   const win=screens[key]=new BrowserWindow({width:720,height:560,show:false,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,backgroundThrottling:false}})
   await win.loadURL(s.obs.base+'/obs/'+key)
   assert(!await flow(key))
  }
  await go('/live/room?tab=simulation','[data-start]')
  await exec('const sel=document.querySelector("[data-preset]");sel.value="manual";sel.dispatchEvent(new Event("change",{bubbles:true}))')
  await click('[data-start]')
  await waitFor(()=>hasView('.lab-strip'))
  for(const key of Object.keys(screens))await waitFor(()=>flow(key))
  const session=(await state()).rehearsal
  assert.equal(session.viewers,10)
  await text('[data-text]','#跑快快')
  await click('[data-send]')
  await waitFor(()=>read('danmaku',icon))
  await click('[data-peach="520"]')
  await waitFor(async()=>(await read('superChat')).length>0)
  await waitFor(()=>exec("!document.querySelector('.t-message')"))
  await capture('522-rehearsal')
  out('PASS same 8 URLs, dynamic badge, mapped image, superchat')
  await go('/plugins/management?tab=vote','.studio .st-label input')
  await text('.studio .st-label input','想看哪个？')
  await text('.studio textarea','西瓜\n葡萄\n桃子')
  await press('开始计票')
  await waitFor(async()=>(await read('interaction')).includes('想看哪个'))
  await press('模拟投「桃子」')
  await waitFor(async()=>(await read('interaction')).includes('桃子 · 1 票'))
  await capture('522-vote')
  await go('/plugins/management?tab=draw','[data-start-draw]')
  await text('.st-fields input','彩排小礼物')
  await click('[data-start-draw]')
  await waitFor(async()=>(await read('interaction')).includes('彩排小礼物'))
  await press('模拟观众参加')
  await waitFor(async()=>(await read('interaction')).includes('彩排小礼物 · 1 人'))
  await press('立即开奖')
  await waitFor(async()=>(await read('interaction')).includes('小桃'))
  await capture('522-draw')
  out('PASS plugin navigation, three custom options, manual vote, custom draw, entry, winner')
  await go('/plugins/management?tab=tools','[data-toolbox]')
  for(const [tab,selectors,label] of [
    ['clock',['[data-clock-show]'],'当地时间'],
    ['random',['[data-roll]'],'随机数'],
    ['calc',['0','+','0','='].map(k=>'[data-calc-key="'+k+'"]'),'0 + 0'],
    ['down',['[data-timer-start]'],'倒计时']
  ]){
    await click('[data-tool='+tab+']')
    for(const selector of selectors)await click(selector)
    await waitFor(async()=>(await read('tools')).includes(label))
    await sleep(1150)
    assert((await read('tools')).includes(label))
  }
  await capture('522-tools')
  await go('/live/room?tab=simulation','[data-end]')
  assert.equal((await state()).rehearsal.id,session.id)
  await click('[data-end]')
  for(const key of Object.keys(screens))await waitFor(async()=>!await flow(key))
  await waitFor(()=>exec("document.querySelector('[data-lab]')?.innerText.includes('原地址可继续使用')"))
  const after=await state()
  assert.equal(after.rehearsal,null)
  assert.deepEqual(after.games,before.games)
  assert.equal(after.goal.todayTotal,before.goal.todayTotal)
  assert.deepEqual(after.history,before.history)
  assert.deepEqual(after.lines,before.lines)
  assert.deepEqual(after.config.emotes,before.config.emotes)
  assert(!await read('danmaku',icon))
  out('PASS time, random, calculator and countdown stay visible, all sources revert, formal history unchanged')
  await go('/live/room?tab=obs','.st-obs')
  assert(await exec('!document.querySelector(".st-obs").closest("details").open'))
  await capture('522-obs')
  await go('/plugins/management?tab=tools','[data-plugin-rehearsal]')
  await click('[data-plugin-rehearsal]')
  await waitFor(()=>exec("(()=>{const b=[...document.querySelectorAll('.t-dialog button')].find(b=>b.offsetWidth&&b.innerText.trim()==='确认');b?.click();return !!b})()"))
  await waitFor(()=>flow('tools'))
  await call('simulation',{op:'abort',id:(await state()).rehearsal.id})
  for(const key of Object.keys(screens))await waitFor(async()=>!await flow(key))
  out('PASS plugin shortcut, abort releases all eight shared feeds')
 }catch(e){
   out('REHEARSAL FAILED',await exec('location.hash+" "+document.body.innerText.slice(-750)'))
   for(const k of ['interaction','tools'])if(screens[k])out(k,await read(k))
   await capture('522-error')
   throw e
 }finally{for(const win of Object.values(screens))win.destroy()}
}
