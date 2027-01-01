'use strict'
// Only invoked by --aclive-self-check, with a temporary profile and inert platform.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {BrowserWindow}=require('electron')
module.exports=async function({exec,waitFor,w,hasView,call,capture,out,sleep,mouseClick,s,temp}){
 const q=JSON.stringify
 const state=()=>call('state')
 const go=async(route,selector)=>{
  await exec('location.hash='+q(route))
  await waitFor(()=>hasView(selector))
  await sleep(180)
 }
 const click=async selector=>{
  await waitFor(()=>exec('(()=>{const n=document.querySelector('+q(selector)+');return !!(n&&!n.disabled&&n.offsetWidth)})()')).catch(()=>assert.fail('Control unavailable '+selector))
  await exec('document.querySelector('+q(selector)+').click()')
  await sleep(140)
 }
 const input=async(sel,value)=>{
  await exec('(()=>{const e=document.querySelector('+q(sel)+');e.value='+q(value)+';e.dispatchEvent(new Event("input",{bubbles:true}));e.blur()})()')
  await sleep(65)
 }
 const count=sel=>exec('document.querySelectorAll('+q(sel)+').length')
 const waitCount=(sel,n)=>waitFor(async()=>(await count(sel))===n).catch(()=>assert.fail(sel+' count != '+n))
 const upload=(sel,name,base64,mime)=>exec('(()=>{const e=document.querySelector('+q(sel)+');const f=new DataTransfer();f.items.add(new File([Uint8Array.from(atob('+q(base64)+'),c=>c.charCodeAt(0))],'+q(name)+',{type:'+q(mime)+'}));e.files=f.files;e.dispatchEvent(new Event("change",{bubbles:true}))})()')
 const download=async(sel,file)=>{
  const dest=path.join(temp,file)
  let received=false
  const handler=(evt,item)=>{
   item.setSavePath(dest)
   item.once('done',(_,status)=>{received=status==='completed'})
  }
  const session=w.webContents.session
  session.once('will-download',handler)
  try{await click(sel);await waitFor(()=>received).catch(()=>assert.fail('Download failed '+file))}
  finally{session.removeListener('will-download',handler)}
  return fs.readFileSync(dest,'utf8')
 }
 const narrow=async name=>{
  const overflow=await exec('(()=>{const e=document.querySelector(".studio");return e.scrollWidth-e.clientWidth})()')
  assert(overflow<=3,name+' overflows by '+overflow)
 }
 const frame=async code=>{
  const f=w.webContents.mainFrame.frames.find(f=>f.url.includes('/obs/danmaku?preview='))
  return f?f.executeJavaScript(code).catch(()=>null):null
 }
 const songs='/plugins/management?tab=songs'
 const tab=tag=>click('[data-song-tab="'+tag+'"]')
 w.setContentSize(1240,920)
 await go(songs,'[data-song-guide]')
 await mouseClick('[data-song-guide]')
 await waitCount('[data-song-steps] article',3)
 await narrow('Guide')
 await capture('524-guide')
 await click('[data-song-guide-close]')
 await click('[data-song-mode=sing]')
 await waitFor(async()=>(await state()).games.songMode==='sing')
 await tab('library')
 assert.match(await download('[data-song-template]','template.txt'),/月亮来信/)
 await upload('[data-song-file]','首批.txt',Buffer.from('\uFEFF南风 | 桃子\r\n海蓝\n海蓝\n | 缺歌名\r\n').toString('base64'),'text/plain')
 await waitCount('[data-song-entry]',2)
 const text=await exec('document.querySelector("[data-song-result]").innerText')
 assert.match(text,/新增 2 首.*跳过重复 1 首.*格式错误 1 行.*4/)
 for(const [i,title] of ['云间','新芽','星光','原野'].entries()){
  await input('[data-song-title] input',title)
  await click('[data-song-manual]')
  await waitCount('[data-song-entry]',3+i)
 }
 await waitCount('[data-song-new]',3)
 await narrow('Library')
 const backup=await download('[data-song-backup]','all.txt')
 assert.match(backup,/南风 \| 桃子/);assert.equal(backup.trim().split(/\r?\n/).length,6)
 await capture('524-library')
 out('PASS TXT template, file import, duplicates and line errors, 4 manual adds, 3 NEW markers and reimportable export')
 await tab('desk')
 await call('simulation',{op:'start',preset:'manual',demo:false})
 const labId=(await state()).rehearsal.id
 const inject=(text,position)=>call('simulation',{op:'inject',kind:'song',text,id:labId,position})
 const rows=async()=> (await call('songDesk',{op:'stats',labId})).rows
 await waitFor(()=>hasView('[data-song-simulate]'))
 const view=new BrowserWindow({width:720,height:480,show:false,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,backgroundThrottling:false}})
 const screen=()=>view.webContents.executeJavaScript('document.body.innerText')
 try{
  await view.loadURL(s.obs.base+'/obs/applets')
  await inject('海蓝',1);await inject('海蓝',2)
  await input('[data-song-sim-title] input','远山');await click('[data-song-simulate]')
  await waitCount('[data-song-row]',2)
  await click('[data-song-play]')
  await waitFor(async()=>(await state()).rehearsal.games.playing?.title==='海蓝')
  await waitFor(async()=>/下一首\s*远山/.test(await screen()))
  assert.equal(((await screen()).match(/海蓝/g)||[]).length,1)
  const first=(await rows())[0]
  assert.equal(first.outside,true);assert.ok(!(await screen()).includes(first.name))
  await click('[data-song-obs] > summary');await click('[data-song-show-requester]')
  await waitFor(async()=>(await screen()).includes(first.name))
  await click('[data-song-op="已唱"]')
  await waitFor(async()=>(await rows()).filter(x=>x.status==='已唱').length===2)
  await click('[data-song-op="不会唱"]')
  await waitFor(async()=>(await rows())[0].status==='不会唱')
  await tab('library')
  await input('[data-song-title] input','远山')
  await click('[data-song-manual]');await waitCount('[data-song-entry]',7)
  await click('[data-song-only]')
  await waitFor(async()=>(await state()).rehearsal.games.libraryOnly)
  await inject('=练习',4)
  await tab('stats');await waitCount('[data-song-stat]',4)
  await waitCount('[data-song-outside]',2)
  await narrow('Stats')
  await capture('524-stats')
  await click('[data-song-filter="outside"]');await waitCount('[data-song-stat]',2)
  const detail=await download('[data-song-export]','stats.csv')
  assert.match(detail,/不会唱/);assert.match(detail,/未入队/);assert.match(detail,/'=练习/)
  assert.equal(detail.trim().split(/\r?\n/).length,5)
  const learn=await download('[data-song-learn]','learn.txt')
  assert.equal(learn.trim().split(/\r?\n/).length,2);assert.ok(!learn.includes('海蓝'))
  const list=await download('[data-song-list]','unique.txt')
  assert.equal(list.trim().split(/\r?\n/).length,3)
  out('PASS OBS browser source current / next / optional nickname, per-viewer stats, frozen scope, denied songs, export and filtering')
 }finally{view.destroy();await call('simulation',{op:'abort',id:labId})}
 assert.equal((await call('songDesk',{op:'library'})).items.length,6)
 assert.equal((await call('songDesk',{op:'stats'})).rows.length,0)
 await waitFor(async()=>!(await hasView('[data-song-simulate]')))
 await go('/plugins/management?tab=sing','[data-song-mode=sing]')
 await tab('desk')
 w.setContentSize(1010,768);await sleep(320);await narrow('Compact desk')
 await tab('library');await narrow('Compact library')
 await tab('settings');await narrow('Compact settings')
 await go('/live/danmu?tab=peach&section=look','[data-peach-mode=classic]')
 await click('[data-peach-mode=classic]')
 const art=n=>'(()=>{const e=document.querySelector(\'article[data-tier="'+n+'"] img.peach-icon\');return e&&e.naturalWidth>0&&e.getAttribute("src")})()'
 for(const [i,n] of [10,66,233,520].entries()){
  await click('[data-look-tier="'+n+'"]')
  await waitFor(async()=>String(await frame(art(n))).includes('peach-tier'+(i+1)+'.png')).catch(()=>assert.fail('Missing peach tier '+n))
 }
 await narrow('Compact peach')
 w.setContentSize(1240,920);await sleep(300)
 await capture('524-peaches')
 await click('[data-peach-mode=custom]')
 const img=fs.readFileSync(path.join(__dirname,'assets/imgs/common/peach-tier1.png')).toString('base64')
 await upload('[data-look-file]','测试图.png',img,'image/png')
 await waitFor(()=>hasView('[data-look-reset="520"]'))
 await waitFor(async()=>String(await frame(art(520))).includes('/assets/'))
 await click('[data-look-save]')
 await waitFor(async()=>!!(await state()).config.peachLook.icons['520'])
 await click('[data-look-reset="520"]');await click('[data-peach-mode=skin]');await click('[data-look-save]')
 await waitFor(async()=>!(await state()).config.peachLook.icons['520'])
 out('PASS rehearsal isolation, compact viewport, classic four-tier live preview, upload and restore')
}
