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
 const narrow=async name=>{
  const overflow=await exec('(()=>{const e=document.querySelector(".studio");return e.scrollWidth-e.clientWidth})()')
  assert(overflow<=3,name+' overflows by '+overflow)
 }
 const songs='/plugins/management?tab=songs'
 const tab=tag=>click('[data-song-tab="'+tag+'"]')
 const add=async title=>{
  await input('[data-song-add-input] input',title)
  await click('[data-song-add]')
  await waitFor(async()=>(await state()).games.songs.some(x=>x.title===title&&x.status==='待唱'))
 }
 const directory=path.join(temp,'我的歌回')
 fs.mkdirSync(directory,{recursive:true})
 function silent(name,seconds=8){
  const n=seconds*16000,b=Buffer.alloc(n+44)
  b.write('RIFF');b.writeUInt32LE(n+36,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22)
  b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34)
  b.write('data',36);b.writeUInt32LE(n,40)
  const file=path.join(directory,name+'.wav')
  fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,b)
 }
 silent('小桃 - 月亮来信');silent('小桃 - 月亮来信 (伴奏)');silent('星舟')
 for(const group of ['录音室','巡演'])silent(group+'/夏日信箱')
 const {dialog}=require('electron'),pick=dialog.showOpenDialog
 const folder=async dir=>{
  dialog.showOpenDialog=async(_,opts)=>{assert.deepEqual(opts.properties,['openDirectory']);return {canceled:false,filePaths:[dir]}}
  try{await click('[data-local-choose]')}finally{dialog.showOpenDialog=pick}
 }
 const titleNow=async()=> (await state()).games.playing?.title
 const audible=async title=>waitFor(()=>exec('(()=>{const a=window.testPlayback;return !!(a&&!a.paused&&a.currentTime>0&&decodeURIComponent(a.src).endsWith('+q(title)+'))})()')).catch(async()=>assert.fail('No decoded playback '+title+' '+await exec('document.body.innerText.slice(-140)')))
 const end=async()=>{
  await waitFor(()=>exec("Number(document.querySelector('[data-song-seek]')?.max)>2"))
  return exec("(()=>{const slider=document.querySelector('[data-song-seek]');slider.value=window.testPlayback.duration-0.4;slider.dispatchEvent(new Event('input',{bubbles:true}))})()")
 }
 const mode=async name=>{
  await click('[data-song-mode='+name+']')
  await waitFor(async()=>(await state()).games.songMode===name)
 }
 w.setContentSize(1240,920)
 await go(songs,'[data-song-empty]')
 await exec("(()=>{const run=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.testPlayback=this;if(!this.testLog){this.testLog=[];for(const evt of ['ended','pause','play','playing','waiting','error','seeking','seeked','stalled'])this.addEventListener(evt,()=>this.testLog.push(evt+' '+this.currentTime))}return run.call(this)}})()")
 await capture('525-music');await mode('sing')
 await narrow('start');await capture('525-start')
 await click('[data-song-guide]')
 await waitCount('[data-song-steps] article',3);await capture('525-guide')
 await click('[data-song-guide-close]')
 await call('songDesk',{op:'manual',title:'月亮来信',artist:'小桃'})
 await folder(directory)
 await waitCount('[data-song-entry] [data-local-song]',1);await waitCount('[data-song-entry] [data-local-backing]',1)
 const info=await call('localMusic',{op:'summary'})
 assert.equal(info.count,5);assert(!JSON.stringify(info).includes(temp))
 await narrow('matched library');await capture('525-library')
 await click('[data-local-import]')
 await waitCount('[data-song-entry]',3);await waitCount('[data-song-new]',1)
 await click('[data-local-files]');await waitCount('[data-local-track]',5)
 await waitCount('[data-local-hint]',2)
 assert.equal(new Set(await exec("Array.from(document.querySelectorAll('[data-local-hint]'),n=>n.innerText)")).size,2)
 await narrow('versions');await capture('525-versions')
 await tab('desk')
 await add('月亮来信')
 await waitCount('[data-song-backing]',1);await click('[data-song-more]');await waitCount('[data-song-local]',1);await click('[data-song-more]')
 await narrow('queue');await capture('525-queue')
 await click('[data-song-play]')
 assert.equal(await titleNow(),'月亮来信')
 assert(!await exec('!!window.testPlayback'),'sing must not start a sound')
 await click('[data-song-op="已唱"]')
 await waitFor(async()=>!await titleNow())
 await add('月亮来信')
 await click('[data-song-backing]');await audible('月亮来信 (伴奏).wav')
 await click('[data-song-toggle]');assert(await exec('window.testPlayback.paused'))
 await click('[data-song-toggle]');await audible('月亮来信 (伴奏).wav')
 assert(await exec('window.testPlayback.testLog.filter(e=>e.startsWith("seeking ")).length<3'))
 await capture('525-singing')
 await end();await waitCount('[data-song-toggle]',0).catch(async err=>{out('Audio state',await exec('JSON.stringify((a=>[a.currentTime,a.duration,a.ended,a.paused,a.readyState,a.testLog.slice(-10)])(window.testPlayback))'));throw err})
 assert.equal(await titleNow(),'月亮来信')
 await click('[data-song-op="已唱"]')
 out('PASS singing silent start, matched backing, decoder, pause/resume, natural ending still requires singer confirmation')
 await mode('music')
 await add('月亮来信');await add('星舟')
 await click('[data-song-play]');await audible('小桃 - 月亮来信.wav')
 await end()
 await waitFor(async()=>await titleNow()==='星舟').catch(async err=>{const s=await state();out('After end',JSON.stringify([s.games.playing?.title,s.config.autoNext,s.games.songs.map(x=>[x.status,!!x.localSong]),await exec('window.testPlayback.testLog.slice(-10)')]));throw err});await audible('星舟.wav')
 await click('[data-song-op="跳过"]')
 await waitFor(async()=>!await titleNow())
 await add('未收录的歌')
 await waitCount('[data-song-copy]',1);await click('[data-music-clients] > summary')
 await narrow('client choice');await capture('525-clients')
 await click('[data-song-play]')
 assert.equal(await titleNow(),'未收录的歌')
 assert(await exec('window.testPlayback.paused'))
 await click('[data-song-op="已唱"]')
 await waitFor(async()=>!await titleNow())
 await tab('library')
 await click('[data-local-files]')
 await exec("document.querySelector('[data-local-hint]').closest('[data-local-track]').querySelector('[data-local-add]').click()")
 await waitFor(async()=>(await state()).games.songs.some(s=>s.localChoice))
 await tab('desk');await click('[data-song-play]');await audible('夏日信箱.wav')
 await click('[data-song-op="已唱"]')
 await waitFor(async()=>!await titleNow())
 await add('夏日信箱');await click('[data-song-versions]');await waitCount('[data-version-candidate]',2)
 await capture('525-pick')
 await click('[data-version-candidate]');await waitCount('[data-version-list]',0)
 assert(!await titleNow());await click('[data-song-play]');await audible('夏日信箱.wav');await click('[data-song-op="已唱"]')
 await waitFor(async()=>!await titleNow())
 out('PASS matched original, auto-next, manual client fallback silent, explicit duplicate version selected')
 w.setContentSize(1010,768);await sleep(240)
 await narrow('compact local desk');await tab('library');await narrow('compact local library')
 const more=process.env.ACL_SILENT_FORMATS
 if(more){
  await folder(more)
  await waitFor(async()=>(await state()).games.localCount===4)
  await tab('desk')
  for(const name of ['静音一.mp3','静音二.ogg','静音三.m4a','静音四.flac']){
   await add(name.split('.')[0]);await click('[data-song-play]');await audible(name)
   await waitFor(async()=>!await titleNow())
  }
  out('PASS Electron decode of silent WAV, MP3, OGG, M4A and FLAC')
 }
 await call('localMusic',{op:'clear'})
 assert.equal((await state()).games.localCount,0);assert(fs.existsSync(path.join(directory,'星舟.wav')))
 assert.equal((await call('songDesk',{op:'library'})).items.length,3)
 out('PASS unlink retains all audio and the personal song list')
}
