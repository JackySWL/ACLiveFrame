// Isolated full-window checks. Deliberately never touches an existing profile.
const {app,session,BrowserWindow}=require('electron')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'aclive-native-'))
app.setPath('userData',temp);app.setPath('sessionData',temp);app.disableHardwareAcceleration()
Object.assign(process.env,{ACFRAME_INSTALL_VUE_DEVTOOLS:'0',ACFRAME_OPEN_DEVTOOLS:'0',ACFRAME_API_PORT:'26399',ACL_TEST_PORT:'26299',ACL_SIGNAL_TEST_PORT:'26496'})
const sleep=t=>new Promise(r=>setTimeout(r,t))
const out=(...v)=>{console.log(...v);fs.appendFileSync(path.join(os.tmpdir(),'native-check.log'),v.join(' ')+'\n')}
require('./native/discover.cjs').locations=()=>({homes:[path.join(temp,'migration-fixture')],installs:[path.join(temp,'old-client')],archiveDirs:[]})
// Only self-checks load this module. Never connect to a user's OBS.
const obsProbes=[]
const services=require('./native/services.cjs')
let obsMode='idle'
services.obs=async (_client,_url,cmd,data)=>{
 obsProbes.push(cmd)
 if(cmd!=='check')throw Error('Unexpected OBS command')
 await sleep(110)
 if(data.detail){
  if(obsMode==='offline')return {ok:false,detail:'未能连接 OBS，请核对端口。'}
  return {ok:true,detail:obsMode==='busy'?'OBS 正在推流 · 未录制':obsMode==='recording'?'连接成功，未推流 · 正在录制':'连接成功，OBS 空闲 · 未录制'}
 }
 if(obsMode==='offline')throw Error('OBS is offline in this test')
 return obsMode==='busy'?'OBS 正在推流':'连接成功，OBS 空闲'
}
const viewErrors=[]
let started=false,simulatedRoom=false
const fixture=process.env.ACL_FIXTURES&&(process.env.ACL_R5_ONLY==='1'||process.env.ACL_R51_ONLY==='1'||process.env.ACL_R521_ONLY==='1')?{}:null
if(process.env.ACL_FIXTURES){
 const mod=require('./native/outputs.cjs'),original=mod.outputs
 mod.outputs=(engine,change,port,context,lab)=>{
  if(fixture&&!lab)fixture.engine=engine
  return lab?original(engine,change,port,context,lab):original(engine,change,port,()=>simulatedRoom?{...context(),liveID:'offline-test',clubName:'模拟粉丝团'}:context())
 }
}
if(fixture){
 const mod=require('./native/host.cjs'),install=mod.install
 const fake=new (require('node:events').EventEmitter)()
 let userID=''
 fake.isAuthenticated=()=>!!userID
 fake.getTokenInfo=async()=>userID?{userID}:null
 fake.getApiInstance=()=>{throw Error('Simulation must not call the platform')}
 fixture.login=uid=>{userID=uid;uid?fake.emit('loginSuccess',{tokenInfo:{userID}}):fake.emit('logout')}
 mod.install=opts=>{fixture.rooms=opts.roomManager;return install({...opts,tokenManager:fake})}
}
setTimeout(()=>{out('TIMEOUT');app.exit(2)},195000)
app.on('browser-window-created',(_,w)=>{
 w.show=()=>{};w.showInactive=()=>{};w.webContents.setBackgroundThrottling(false)
 w.webContents.on('preload-error',(_,f,e)=>{viewErrors.push(e.message);out('PRELOAD',e.message)})
 w.webContents.on('console-message',e=>{if(e.level==='error'||/Unhandled|Uncaught|Failed to resolve component/.test(e.message)){viewErrors.push(e.message.slice(0,180));out('VIEW',e.message.slice(0,180))}})
 if(started)return
 started=true
 w.webContents.once('did-finish-load',async()=>{
  const exec=s=>w.webContents.executeJavaScript(s)
  const capture=async name=>{
   if(!process.env.ACL_SCREENSHOT)return
   await sleep(420);w.webContents.invalidate();await sleep(360)
   await w.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true});await sleep(300)
   fs.writeFileSync(path.join(process.env.ACL_SCREENSHOT,'native-'+name+'.png'),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG())
  }
  try{
   await sleep(1150)
   await w.webContents.insertCSS('*, *::after, *::before { transition-duration:0s !important; animation-duration:0s !important }')
   out('HOME',await exec('document.body.innerText.slice(0,110)'))
   const s=await exec("window.electronApi.studio('state')")
   assert.equal(s.owner,'');assert.equal(s.obs.base,'http://127.0.0.1:26299')
   assert.equal(await exec('typeof window.electronApi.classic'),'undefined')
   const call=(name,d)=>exec("window.electronApi.studio("+JSON.stringify(name)+","+JSON.stringify({...d,epoch:s.epoch,version:s.version})+")")
   await call('config',{value:{html:'<body style="background:#142337;color:white;font:600 23px sans-serif;padding:16px;border-radius:10px"><script>onmessage=e=>{const x=JSON.parse(e.data);document.body.textContent=x.type+" "+x.data.danmuInfo.userInfo.nickname}</script>'}})
   const waitFor=async fn=>{let result;for(let i=0;i<48;i++){if(result=await fn())return result;await sleep(125)}throw Error('等待超时 '+String(fn).slice(0,125))}
   const button=async label=>exec("(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.innerText.replace(/\\s+/g,'').includes("+JSON.stringify(label)+")&&x.offsetWidth);b?.click();return !!b})()")
   assert.equal(w.webContents.getLastWebPreferences().sandbox,true)
   assert.equal(await exec("fetch('http://127.0.0.1:26399/api/system/memory').then(r=>r.status)"),200)
   assert.equal(await exec("fetch('http://127.0.0.1:26399/api/acfun/auth/status').then(r=>r.status)"),200)
   assert.equal(await exec("fetch('http://127.0.0.1:26399/api/renderer/readonly-store',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.status!==403)"),true)
   const dump=await exec("window.electronApi.system.genDiagnosticZip()")
   const zip=new (require('adm-zip'))(dump)
   assert.deepEqual(zip.getEntries().map(x=>x.entryName),['diagnostic-data.json'])
   assert.equal(JSON.parse(zip.readAsText('diagnostic-data.json')).version,app.getVersion())
   const storage=require('electron').safeStorage
   assert(storage.isEncryptionAvailable())
   assert.equal(storage.decryptString(storage.encryptString('offline-dummy')),'offline-dummy')
   out('SHELL sandbox IPC API diagnostics safeStorage OK')
   // DOM clicks and injected renderer input both bypass the OS title-bar hit test.
   // Inspect every drag rectangle, including transparent pointer-events:none masks.
   const dragRegions=()=>exec(`Array.from(document.querySelectorAll('*'))
     .filter(e=>getComputedStyle(e).appRegion==='drag')
     .map(e=>{
       const r=e.getBoundingClientRect()
       return {name:e.tagName+' '+e.getAttribute('class'),top:r.top,bottom:r.bottom,width:r.width,height:r.height,
         title:!!e.closest('.app-title,.title-drag-space')}
     }).filter(r=>r.width>0&&r.height>0)`)
   const regions=await dragRegions()
   assert.deepEqual(regions.filter(r=>!r.title||r.top<0||r.bottom>40),[],'A draggable element covers interactive content')
   assert(regions.some(r=>r.name.includes('title-drag-space')&&r.width>0),'No usable title drag space')
   const mouseClick=async(selector,label)=>{
     const findPoint=()=>exec(`(()=>{
       const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(x=>x.offsetWidth&&(!${JSON.stringify(label||'')}||x.innerText.trim()===${JSON.stringify(label||'')}))
       if(!e)return null
       const r=e.getBoundingClientRect(),x=Math.floor(r.left+r.width/2),y=Math.floor(r.top+r.height/2)
       return e.contains(document.elementFromPoint(x,y))?{x,y}:null
     })()`)
     const point=await waitFor(findPoint).catch(()=>assert.fail('Missing or covered control: '+(label||selector)))
     w.webContents.sendInputEvent({type:'mouseMove',...point})
     for(const type of ['mouseDown','mouseUp'])w.webContents.sendInputEvent({type,...point,button:'left',clickCount:1})
   }
   // Exercise the visible entries instead of navigating directly to the docs URL.
   const hasView=selector=>exec("!!document.querySelector("+JSON.stringify(selector)+")")
   if(process.env.ACL_FIXTURES&&process.env.ACL_R525_ONLY==='1'){
    await require('./native/local-music-smoke.cjs')({exec,waitFor,w,hasView,call,capture,out,sleep,mouseClick,s,button,temp})
    assert.deepEqual(viewErrors,[]);assert.deepEqual(obsProbes,[])
    out('PASS R5.2.5 local songs and backing tracks')
    app.exit(0);return
   }
   if(process.env.ACL_FIXTURES&&process.env.ACL_R524_ONLY==='1'){
    await require('./native/song-desk-smoke.cjs')({exec,waitFor,w,hasView,call,capture,out,sleep,mouseClick,s,button,temp})
    assert.deepEqual(viewErrors,[]);assert.deepEqual(obsProbes,[])
    out('PASS R5.2.4 song desk, library, stats and peach looks')
    app.exit(0);return
   }
   if(process.env.ACL_FIXTURES&&process.env.ACL_ENCORE_ONLY==='1'){
    await require('./native/encore-smoke.cjs')({exec,waitFor,w,hasView,call,capture,out,sleep,s})
    assert.deepEqual(viewErrors,[]);assert.deepEqual(obsProbes,[])
    out('PASS Encore three dynamic skins, live preview, danmaku and superChat pages')
    app.exit(0);return
   }
   if(process.env.ACL_FIXTURES&&process.env.ACL_R523_ONLY==='1'){
    await require('./native/tools-smoke.cjs')({exec,waitFor,w,hasView,call,capture,out,sleep,mouseClick,s})
    assert.deepEqual(viewErrors,[]);assert.deepEqual(obsProbes,[])
    out('PASS R5.2.3 tools, keyboard, timers, random numbers and browser source')
    app.exit(0);return
   }
   if(process.env.ACL_FIXTURES&&process.env.ACL_R522_ONLY==='1'){
    await require('./native/rehearsal-smoke.cjs')({exec,waitFor,w,hasView,call,capture,out,sleep,mouseClick,s,button,temp})
    assert.deepEqual(viewErrors,[]);assert.deepEqual(obsProbes,[])
    out('PASS R5.2.2 integrated rehearsal, emote editor and OBS views')
    app.exit(0);return
   }
   if(fixture && process.env.ACL_R521_ONLY==='1'){
    await require('./native/migration-smoke.cjs')({exec,waitFor,w,hasView,capture,out,sleep,mouseClick,button,temp,fixture})
    assert.deepEqual(viewErrors,[]);assert.deepEqual(obsProbes,[])
    out('PASS R5.2.1 migration, history consent, user changes, failure recovery and duplicate protection')
    app.exit(0);return
   }
   if(process.env.ACL_FIXTURES && process.env.ACL_R52_ONLY==='1'){
    assert.deepEqual(viewErrors,[])
    await require('./native/help-smoke.cjs')({exec,waitFor,w,hasView,call,capture,out,sleep,mouseClick,s,button,temp,obsProbes,obsMode:mode=>{obsMode=mode}})
    // This suite deliberately emits exactly one renderer error to test severity and redaction.
    assert.deepEqual(viewErrors,['TypeError: EXCLUDE_PRIVATE_SENTINEL'])
    out('PASS R5.2 help routes, offline illustrated guides, local recovery, OBS probe and shareable ZIP')
    app.exit(0)
    return
   }
   if(fixture){
    const split=process.env.ACL_R51_ONLY==='1'
    await require(split?'./native/peach-smoke.cjs':'./native/club-smoke.cjs')({fixture,exec,waitFor,w,hasView,capture,out,sleep,mouseClick,s,button,temp})
    assert.deepEqual(viewErrors,[])
    out(split?'PASS R5.1 independent filters and channel-safe presentation':'PASS R5 membership, drawings, perks, reports and live overlay on simulated local events')
    app.exit(0)
    return
   }
   if(process.env.ACL_R3_ONLY==='1'||process.env.ACL_R4_ONLY==='1'){
     await require('./native/r3-smoke.cjs')({exec,waitFor,w,hasView,call,capture,out,sleep,mouseClick,s,button})
     assert.deepEqual(viewErrors,[])
     out('PASS R4 design, gift triggers, skins, restoration and leaderboard')
     app.exit(0)
     return
   }
   const homeAgain=async()=>{
     await mouseClick('.main-nav .t-menu__item','首页')
     await waitFor(()=>hasView('.docs-item'))
   }
   await mouseClick('.main-nav .t-menu__item','开发文档')
   await waitFor(()=>hasView('.api-docs #overview'))
   for(const section of ['start','faq','architecture','interfaces','events','messaging','samples','overview']){
     await mouseClick('[data-doc="'+section+'"]')
     await waitFor(()=>hasView('.api-docs #'+section))
     assert(await exec("location.hash.startsWith('#/system/develop') && document.querySelector('.api-docs').scrollWidth <= document.querySelector('.api-docs').clientWidth+1"))
   }
   for(const [i,id] of ['start','faq','interfaces'].entries()){
     await homeAgain()
     await mouseClick('.docs-item:nth-child('+(i+1)+')')
     await waitFor(()=>hasView('.api-docs #'+id))
   }
   await homeAgain()
   out('DOCS sidebar, 8 sections and 3 home links OK')
   await mouseClick('.main-nav .t-menu__item','弹幕管理')
   await waitFor(()=>exec("location.hash==='#/live/danmu' && !!document.querySelector('.live-danmu-page')"))
   await mouseClick('.main-nav .t-menu__item','首页')
   await waitFor(()=>exec("location.hash==='#/home' && !!document.querySelector('.home-page')"))
   await waitFor(()=>hasView('[data-home-link=migrate]'))
   assert(await exec("['peach','simulation','migrate','skin','sc'].every(x=>document.querySelector('[data-home-link='+x+']'))"))
   await capture('r2-home')
   await mouseClick('[data-home-guide]')
   await waitFor(()=>hasView('[data-guide-sim]'))
   assert(await hasView('[data-guide-migrate]'))
   await waitFor(()=>exec("document.body.innerText.includes('准备好再开播')"))
   assert.deepEqual(await dragRegions(),[],'Title drag region is active behind the dialog')
   out('INPUT title bounds, sidebar navigation and assistant OK')
   // Check both success and failure across a real 3.5 s studio state refresh.
   const hasHelp=text=>exec("document.querySelector('.pilot')?.innerText.includes("+JSON.stringify(text)+")")
   await mouseClick('[data-step="help"]')
   await waitFor(()=>hasHelp('两个本机服务已就绪'))
   assert(await hasHelp('尚未检出直播场次'))
   for(const [mode,result] of [['offline','未能连接'],['idle','连接成功，OBS 空闲'],['busy','OBS 正在推流']]){
     obsMode=mode
     assert(await button('测试连接'))
     await waitFor(()=>hasHelp(result))
     if(mode!=='busy')await sleep(3950)
     await call('sample',{n:10,content:'刷新检查'})
     await sleep(650)
     assert(await hasHelp(result),'OBS result lost during polling: '+mode)
   }
   assert.deepEqual(obsProbes,['check','check','check'])
   await call('clearSample')
   await call('config',{value:{obsUrl:'ws://127.0.0.1:4449'}})
   await waitFor(()=>hasHelp('按需测试本机连接'))
   await call('config',{value:{obsUrl:s.config.obsUrl}})
   await mouseClick('[data-step="guide"]')
   await waitFor(()=>hasHelp('准备好再开播'))
   out('DIAGNOSTICS disconnected, idle, busy, timer, refresh, URL invalidation OK')
   await capture('guide')
   const click=selector=>exec("document.querySelector("+JSON.stringify(selector)+").click()")
   await click('[data-step=mode]')
   await click('[data-pace=eco]')
   await click('[data-flow=portrait]')
   await click('#pilot-simple')
   await waitFor(()=>exec("!!document.querySelector('.studio-eco') && !document.querySelector('.sidebar').innerText.includes('开发文档')"))
   assert(await exec("(()=>{const x=document.querySelector('#pilot-simple').getBoundingClientRect().width;return x>15&&x<100})()"))
   await capture('performance')
   await click('#pilot-simple')
   await click('[data-pace=balanced]')
   await click('[data-flow=obs]')
   await click('[data-step=help]')
   await waitFor(()=>exec("document.body.innerText.includes('一键恢复上次正常状态')"))
   await capture('help')
   await click('[data-step=mode]')
   await waitFor(()=>button('完成'))
   {
   // Live sending remains disabled. Exercise the eight local actions through the renderer.
   await waitFor(()=>exec("!document.querySelector('.t-dialog__wrap')?.offsetWidth"))
   await mouseClick('#pilot-open')
   await waitFor(()=>hasHelp('去排练'))
   assert(await button('去排练'))
   await waitFor(()=>hasView('.studio details summary'))
   await exec(`(()=>{
     const input=document.querySelector('input[placeholder="输入要发送或排练的内容"]')
     input.value='测试弹幕123';input.dispatchEvent(new Event('input',{bubbles:true}))
   })()`)
   assert(await exec("[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='发弹幕').disabled"))
   await mouseClick('.studio button','本地排练')
   await waitFor(()=>exec("document.querySelector('.st-list').innerText.includes('测试弹幕123')"))
   await mouseClick('.studio details summary')
   await waitFor(()=>hasView('.studio details[open]'))
   const pointInDetails=async label=>{
     await exec(`[...document.querySelectorAll('.studio details button')].find(x=>x.innerText.trim()===${JSON.stringify(label)}).scrollIntoView({block:'center',behavior:'instant'})`)
     await sleep(110)
     await mouseClick('.studio details button',label)
   }
   let count=1
   for(const label of ['弹幕','礼物','点赞','进入','关注','富文本','入团','分享']){
     await pointInDetails(label)
     count++
     await waitFor(async()=>(await call('state')).lines.length===count)
   }
   const drill=await call('state')
   assert.equal(new Set(drill.lines.map(x=>x.kind)).size,8)
   assert(drill.lines.every(x=>x.test))
   assert.equal(drill.cards[0].amount,10)
   assert.equal(drill.cards[0].peach,false)
   assert.match(drill.cards[0].rule.title,/10 AC币/)
   assert.equal(drill.goal.todayTotal,s.goal.todayTotal)
   assert.equal(drill.goal.todayRealCount,s.goal.todayRealCount)
   await call('desktop',{value:'danmaku'})
   const widget=await waitFor(async()=>BrowserWindow.getAllWindows().find(o=>o!==w&&o.webContents.getURL().includes('/obs/danmaku?desktop=1')))
   const readWidget=code=>widget.webContents.executeJavaScript(code)
   await waitFor(()=>readWidget("document.querySelectorAll('article').length===9"))
   assert(await readWidget("document.querySelector('.card').innerText.includes('10 AC币')&&!document.querySelector('.card').innerText.includes('个桃子')"))
   assert(await readWidget("[...document.querySelectorAll('article')].every(n=>n.innerText.includes('[排练]')&&n.getBoundingClientRect().height>0)"))
   if(process.env.ACL_SCREENSHOT){
     await widget.webContents.capturePage(undefined,{stayHidden:true})
     await sleep(350)
     const pic=await widget.webContents.capturePage(undefined,{stayHidden:true})
     assert(!pic.isEmpty())
     fs.writeFileSync(path.join(process.env.ACL_SCREENSHOT,'round-one-desktop.png'),pic.toPNG())
   }
   await call('lock')
   assert((await call('state')).locked)
   await call('lock')
   assert(!(await call('state')).locked)
   await pointInDetails('清除排练')
   await waitFor(()=>readWidget("!document.querySelector('article,.card,.capsule')"))
   const clean=await call('state')
   assert.equal(clean.cards.length+clean.lines.length,0)
   assert.equal(clean.goal.todayTotal,s.goal.todayTotal)
   await call('desktop',{value:''})
   await waitFor(async()=>BrowserWindow.getAllWindows().length===1)
   assert.equal((await call('state')).keys.length,0)
   await homeAgain()
   out('REHEARSAL 9 messages, desktop render, passthrough, clear, stats unchanged OK')
   if(process.env.ACL_ROUND_ONE_ONLY==='1'){assert.deepEqual(viewErrors,[]);out('PASS round one');app.exit(0);return}
   }
   const before=(await call('state')).config.fontSize
   await call('recovery',{op:'mark',ui:{pace:'balanced'}})
   await call('config',{value:{fontSize:32}})
   await call('recovery',{op:'restore'})
   assert.equal((await call('state')).config.fontSize,before)
   await call('recovery',{op:'undo'})
   assert.equal((await call('state')).config.fontSize,32)
   await call('config',{value:{fontSize:before}})
   out('PILOT guide flow performance simple rescue restore undo OK')
   if(process.env.ACL_FIXTURES){
    const old=path.join(temp,'migration-fixture','acfun-live-toolbox'),install=path.join(temp,'old-client','resources','app')
    const applet=path.join(install,'applets','vote')
    fs.mkdirSync(old,{recursive:true});fs.mkdirSync(applet,{recursive:true})
    fs.writeFileSync(path.join(install,'package.json'),JSON.stringify({name:'acfunlive-toolbox',version:'1.6.37'}))
    for(const key of ['index.vue','config.json'])fs.copyFileSync(path.join(process.env.ACL_FIXTURES,'applets/vote',key),path.join(applet,key))
    const profile=JSON.parse(fs.readFileSync(path.join(process.env.ACL_FIXTURES,'default.json'),'utf8').replace(/^\uFEFF/,''))
    profile.common.likeList=[{userID:4512}]
    fs.writeFileSync(path.join(old,'config.json'),JSON.stringify(profile))
    fs.writeFileSync(path.join(old,'弹幕投票.json'),JSON.stringify({title:'一代投票'}))
    fs.writeFileSync(path.join(old,'recordList.json'),JSON.stringify([{liveID:'offline123',title:'测试记录'}]))
    const dialog=require('electron').dialog,open=dialog.showOpenDialog
    let prompts=0
    dialog.showOpenDialog=async()=>{prompts++;return {canceled:true,filePaths:[]}}
    try{
     assert(await button('从一代迁移'),'home shortcut not visible')
     await waitFor(()=>exec("!!document.querySelector('.transfer-apply')"))
     assert(!(await call('state')).config.watched.includes('4512'))
     assert(await exec("document.querySelector('.transfer').innerText.includes('已找到一代数据')"))
     assert(await exec("!!document.querySelector('.transfer-history')"))
     assert(await exec("location.hash.includes('tab=migrate')&&!!document.querySelector('[data-merge-history]')&&!document.querySelector('[data-merge-history]').checked"))
     await capture('autofind')
     await exec("document.querySelector('.transfer-apply').click()")
     await waitFor(()=>exec("!!document.querySelector('.transfer .done')")).catch(async e=>{
      out('Migration result',await exec("[...document.querySelectorAll('.transfer [role=alert],.t-dialog__body')].filter(e=>e.offsetWidth).map(e=>e.innerText.slice(0,100)).join(' ' )"))
      throw e
     })
     const first=await call('state')
     assert(first.config.watched.includes('4512'))
     assert.equal(first.config.applets.length,0)
     assert(!first.records.some(r=>r.liveId==='offline123'))
     await call('migrationUndo')
     await exec("document.querySelector('.transfer-find').click()")
     await waitFor(()=>exec("!!document.querySelector('.transfer .apps input')"))
     await exec("document.querySelector('.transfer .apps input').click()")
     await waitFor(()=>exec("document.querySelector('.transfer .review')?.innerText.includes('本地小程序')"))
     await exec("document.querySelector('.transfer-apply').click()")
     await waitFor(()=>exec("!!document.querySelector('.transfer .done')"))
     assert.equal((await call('state')).config.applets[0].settings.title,'一代投票')
     await call('migrationUndo')
     assert.equal((await call('state')).config.applets.length,0)
     await exec("document.querySelector('.transfer-history').click()")
     await waitFor(()=>exec("(()=>{const b=Array.from(document.querySelectorAll('.t-dialog button')).find(n=>n.innerText.trim()==='确认'&&n.offsetWidth);if(!b)return false;b.click();return true})()"))
     await waitFor(async()=>(await call('state')).records.some(r=>r.liveId==='offline123'))
     out('AUTOFIND separate history confirmed')
     fs.writeFileSync(path.join(old,'recordList.json'),JSON.stringify([{liveID:'r2onepass',title:'合并演练'}]))
     await exec("document.querySelector('.transfer-find').click()")
     await waitFor(()=>hasView('[data-merge-history]'))
     await exec("document.querySelector('[data-merge-history]').click()")
     await waitFor(()=>exec("document.querySelector('.transfer-apply')?.innerText.includes('合并记录')"))
     await exec("document.querySelector('.transfer-apply').click()")
     await waitFor(async()=> (await call('state')).records.some(r=>r.liveId==='r2onepass'))
     await waitFor(()=>hasView('.transfer .done'))
     assert((await call('state')).config.watched.includes('4512'))
     await capture('r2-imported')
     await call('migrationUndo')
     assert(!(await call('state')).config.watched.includes('4512'))
     assert((await call('state')).records.some(r=>r.liveId==='r2onepass'))
     out('R2 combined migration with explicit history opt-in and undo OK')
     const detector=require('./native/discover.cjs'),getLocations=detector.locations
     detector.locations=()=>({homes:[],archiveDirs:[],installs:[]})
     try{
      await waitFor(()=>exec("!!document.querySelector('.transfer-find')"))
      await exec("document.querySelector('.transfer-find').click()")
      await waitFor(()=>exec("document.querySelector('.transfer')?.innerText.includes('还没找到一代数据')"))
      out('AUTOFIND empty fallback')
     }finally{detector.locations=getLocations}
     assert.equal(prompts,0)
     out('AUTOFIND home preview apply applets settings undo, no file dialogs')
    }finally{dialog.showOpenDialog=open}
    await exec("location.hash='/home'")
    await waitFor(()=>exec("!!document.querySelector('.home-page')"))
    if(process.env.ACL_FIND_ONLY){assert.deepEqual(viewErrors,[]);out('PASS migration');app.exit(0);return}
   }
   // The creation screen is rendered against local fixtures only. The studio stays
   // signed out and the native OBS stub rejects any operation other than check.
   await exec(`(()=>{
    window.labFetch=window.fetch
    window.labLiveWrites=0
    window.fetch=async(input,options)=>{
     const u=new URL(typeof input==='string'?input:input.url,location.href)
     if(!u.pathname.startsWith('/api/acfun/live/'))return window.labFetch(input,options)
     if((options?.method||'GET')!=='GET')window.labLiveWrites++
     const fixtures={'permission':{liveAuth:true},'categories':[{categoryID:1,categoryName:'模拟分类'}],'stream-status':{},'stream-settings':{rtmpServer:'rtmp://fixture.invalid/live',streamKey:'demo-offline-data'}}
     const data=fixtures[u.pathname.split('/').pop()]
     return Response.json({success:!!data,data})
    }
    location.hash='/live/create'
    return true
   })()`)
   obsMode='idle'
   const probesBeforeCreate=obsProbes.length
   try{
    await waitFor(()=>hasView('.live-create-page .st-obs-create input[type=password]'))
    await exec("document.querySelector('.st-obs-create').closest('details').open=true")
    assert(await exec("document.querySelector('.quick-controls').innerText.includes('自动配置 OBS')"))
    await exec("document.querySelector('.st-obs-create .probe-row button').click()")
    await waitFor(()=>exec("document.querySelector('.st-obs-create .obs-result')?.innerText.includes('OBS 空闲')"))
    await waitFor(()=>exec("document.querySelector('.start-live-btn')?.innerText.includes('信号未确认')"))
    assert(await exec("!document.body.innerText.includes('推流失败')"))
    await capture('r2-create')
    await exec("document.querySelector('.quick-controls button').click()")
    await waitFor(()=>exec("document.body.innerText.includes('请先确认主播账号')"))
    assert.deepEqual(obsProbes.slice(probesBeforeCreate),['check'])
    assert.equal(await exec("window.labLiveWrites"),0)
    out('R2 guest create form rendered with local fixture, only read checks, zero writes')
   }finally{
    await exec("location.hash='/home'")
    await waitFor(()=>hasView('.home-page'))
    await exec("window.fetch=window.labFetch;delete window.labFetch;delete window.labLiveWrites;true")
   }
   const ports=await (await fetch(s.obs.base+'/configFiles/config.json')).json()
   assert.deepEqual(ports.general,{port:26299,socket:26496})
   await assert.rejects(call('signalPort',{value:26299}))
   await call('config',{value:{markManager:true,local:{markManager:true}}})
   out('PORTS',ports.general.port,ports.general.socket)
   await call('goal',{value:{target:888,title:'今日投桃目标'}})
   await call('total',{value:362})
   const target=await (await fetch(s.obs.base+'/api/peach-goal')).json()
   assert.equal(target.target,888);assert.equal(target.todayRealCount,0);assert.equal(target.todayTotal,362)
   for(const kind of ['danmaku','like','enter','follow','gift','richText','joinClub','shareLive'])await call('rehearse',{kind})
   assert.equal((await call('state')).lines.length,8);assert((await call('state')).lines.every(x=>x.marks.includes('房管')));out('HIGHLIGHT 8');await call('clearSample')
   assert.equal((await call('state')).lines.length,0);out('REHEARSAL 8')
   await call('sample',{n:66});await call('sample',{n:233})
   await call('game',{name:'vote',value:{title:'今晚播什么',options:['唱歌','游戏','聊天'],unique:true}})
   let o
   if(process.env.ACL_ONLY_APPLETS){
    await call('sample',{n:520})
    o=new BrowserWindow({show:false,width:600,height:520,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}})
   }else{
   await exec("location.hash='/home'")
   await waitFor(()=>exec("document.querySelector('.home-page')?.innerText.includes('362')"))
   for(const folded of [true,false]){
     await exec("document.querySelector('.sidebar-switch').click()")
     await sleep(120)
     assert.equal(await exec("document.querySelector('.layout-sidebar').offsetWidth===0"),folded)
     assert.equal(await exec("JSON.parse(localStorage.sidebarState).collapsed"),folded)
   }
   assert(await button('设置目标'))
   await waitFor(()=>exec("location.hash.includes('/live/danmu?tab=peach&section=goal')"))
   await waitFor(()=>hasView('.peach-nav'))
   const selected=page=>exec("document.querySelector('[data-peach-page='+ "+JSON.stringify(page)+" +']')?.getAttribute('aria-pressed')==='true'")
   assert(await exec("document.querySelectorAll('.peach-nav button').length===4 && Array.from(document.querySelectorAll('.t-tabs__nav-item')).filter(x=>x.textContent.trim()==='投桃').length===1"))
   for(const page of ['ranks','history','goal','look']){
    await mouseClick('[data-peach-page='+page+']')
    await waitFor(()=>selected(page))
    const heading={history:'投桃历史',ranks:'今日贡献榜',goal:'目标与挂件',look:'投桃外观'}[page]
    assert(await exec("document.querySelector('.studio').innerText.includes("+JSON.stringify(heading)+")"))
   }
   for(const page of ['ranks','goal']){
    await exec("location.hash='/live/room?tab="+page+"'")
    await waitFor(()=>selected(page))
    assert(await exec("location.hash.includes('danmu?tab=peach&section="+page+"')"))
   }
   out('R2 single peach tab, four inner pages, home and both old routes OK')
   out('HOME-CHECK 362 goal fold unfold')
   for(const [url,cls] of [['/system/console','console-page'],['/system/develop','api-docs'],['/error','error-page'],['/unknown-test','not-found-page']]){
     await exec('location.hash='+JSON.stringify(url))
     await waitFor(()=>exec("!!document.querySelector('."+cls+"')"))
     out('ROUTE',url,cls)
   }
   await exec("location.hash='/live/room?tab=simulation'")
   await waitFor(()=>exec("!!document.querySelector('[data-start]:enabled')"))
   const beforeLab=await call('state')
   await exec("document.querySelector('[data-start]').click()")
   await waitFor(()=>exec("!!document.querySelector('[data-overlay=danmaku]')"))
   const sim=await call('simulation',{op:'state'})
   assert.equal(sim.feeds[0].url.split('/obs/')[0],beforeLab.obs.base)
   assert.equal(sim.feeds.length,8)
   await exec("document.querySelector('[data-peach=\"520\"]').click()")
   await waitFor(async()=> (await call('simulation',{op:'state'})).room.peaches>=586)
   const afterLab=await call('state')
   assert.equal(afterLab.goal.todayTotal,beforeLab.goal.todayTotal)
   assert.deepEqual(afterLab.games,beforeLab.games)
   assert.equal(afterLab.obs.base,beforeLab.obs.base)
   assert.equal(afterLab.lines.some(x=>x.key?.startsWith('sim:')),false)
   await waitFor(()=>exec("!document.querySelector('.t-message')"))
   await capture('lab-integration')
   await exec("location.hash='/home'")
   await waitFor(()=>hasView('.lab-strip'))
   assert.equal((await call('state')).rehearsal.id,sim.room.id)
   await exec("document.querySelector('.lab-strip button:last-child').click()")
   await waitFor(async()=>!(await call('state')).rehearsal)
   out('SIM stable URLs, isolated goals, games, danmaku, persistent navigation and explicit teardown OK')
   const pages={'/live/room':['main','obs','replay'],'/live/danmu':['main','feed','sc','goal','ranks','history','skin','emote','list','voice'],'/plugins/management':['main','official','songs','sing','vote','draw','notice','tools'],'/system/settings':['main','migrate','data']}
   for(const [url,tabs] of Object.entries(pages))for(const tab of tabs){
     const route=url+(tab==='main'?'':['goal','ranks','history'].includes(tab)?'?tab=peach&section='+tab:'?tab='+tab)
     await exec('location.hash='+JSON.stringify(route))
     let ok=false
     for(let i=0;i<28;i++){
      await sleep(155)
      ok=await exec("!!document.querySelector('"+(tab==='main'?'.native-page > *':'.studio .st-box')+"') && !!location.hash.endsWith("+JSON.stringify(route)+")")
      if(ok)break
     }
     if(!ok){out('FAILED VIEW',await exec('document.body.innerText.slice(-400)'));throw Error('Missing '+route)}
     const body=await exec('document.body.innerText')
     if(body.includes('经典工具箱')||body.includes('打开经典面板'))throw Error('Unexpected old UI')
     const heading=await exec("document.querySelector('.st-head h2')?.textContent||'main'")
     const width=await exec("(()=>{const n=document.querySelector('.studio');return n?n.scrollWidth-n.clientWidth:0})()")
     out('PAGE',route,heading,width)
     if(tab==='obs'){
       assert(await exec("!document.querySelector('.st-obs').closest('details').open"))
       await exec("document.querySelector('.st-obs').closest('details').open=true")
       const addr='input[placeholder="ws://127.0.0.1:4455"]'
       const input=async (selector,value)=>exec(`(()=>{
        const e=document.querySelector(${JSON.stringify(selector)})
        e.value=${JSON.stringify(value)}
        e.dispatchEvent(new Event('input',{bubbles:true}))
       })()`)
       const result=text=>exec("document.querySelector('.obs-result')?.innerText.includes("+JSON.stringify(text)+")")
       const checkBtn='.st-obs button'
       const checkVisible=()=>exec("[...document.querySelectorAll('.st-obs button')].find(b=>b.innerText.trim()==='测试连接')?.scrollIntoView({block:'center'})")
       await waitFor(()=>hasView(addr))
       const orig=await exec("document.querySelector("+JSON.stringify(addr)+").value")
       assert(await exec("!document.querySelector('.obs-controls').open && [...document.querySelectorAll('.obs-controls button')].every(b=>!b.offsetWidth)"))
       await exec("document.querySelector('.obs-controls summary').click()")
       await waitFor(()=>exec("[...document.querySelectorAll('.obs-controls button')].filter(b=>b.offsetWidth).length===5"))
       await exec("document.querySelector('.obs-controls summary').click()")
       const before=obsProbes.length
       await input(addr,'47144')
       await waitFor(()=>result('尚未保存'))
       assert(await exec("[...document.querySelectorAll('.st-obs button')].find(b=>b.innerText.trim()==='测试连接')?.disabled"))
       assert.equal((await call('state')).config.obsUrl,orig)
       const passwd='.st-obs input[type=password]'
       await input(addr,orig)
       await waitFor(()=>exec("!document.querySelector('.st-obs input').disabled"))
       await input(passwd,'fixture-only')
       obsMode='recording'
       await checkVisible()
       await mouseClick(checkBtn,'测试连接')
       await waitFor(()=>result('正在录制'))
       await sleep(3850)
       assert(await result('正在录制'))
       await capture('obs-status')
       await input(passwd,'')
       await waitFor(async()=>!(await hasView('.obs-result')))
       await input(passwd,'fixture-only')
       await input(addr,'47144')
       await waitFor(()=>result('尚未保存'))
       assert(await button('保存地址'))
       await waitFor(()=>exec("!document.querySelector('.st-obs input').disabled && !document.querySelector('.st-obs input').value"))
       assert.equal((await call('state')).config.obsUrl,'ws://127.0.0.1:47144')
       await input(addr,orig)
       await waitFor(()=>result('尚未保存'))
       assert(await button('保存地址'))
       await waitFor(async()=>!(await hasView('.obs-result')))
       assert.equal((await call('state')).config.obsUrl,orig)
       obsMode='offline'
       await checkVisible()
       await mouseClick(checkBtn,'测试连接')
       await waitFor(()=>result('未能连接'))
       assert.deepEqual(obsProbes.slice(before),['check','check'])
       out('OBS ROOM only read checks, recording, refresh, unsaved endpoint, clear password, offline OK')
     }
     if(['goal','ranks','history'].includes(tab)){assert(body.includes('888'));await capture(tab)}
     if(['goal','skin','emote','ranks','sc'].includes(tab)){
       const since=Date.now()
       const preview=await waitFor(async()=>{
        const frame=w.webContents.mainFrame.frames.find(f=>f.url.startsWith(s.obs.base+'/obs/'))
        if(!frame)return false
        const draft=await frame.executeJavaScript("document.getElementById('stage')?.textContent").catch(()=>null)
        if(!draft?.trim())return false
        if(tab==='goal'&&!await frame.executeJavaScript('document.querySelector(".goal img")?.naturalWidth>0').catch(()=>false))return false
        return {frame,draft}
       }).catch(()=>assert.fail('Missing, empty or incomplete preview: '+tab))
       const {frame,draft}=preview
       assert(frame&&draft.trim())
       out('PREVIEW',tab,String(draft).slice(0,55),Date.now()-since+'ms')
       if(tab==='sc'){await exec('document.querySelector(".s-preview").parentElement.scrollIntoView()');await capture('themes')}
     }
     if(['skin','sc','vote','feed'].includes(tab))await capture(tab)
     if(tab==='data'){
       assert(body.includes('信令端口')&&body.includes('清理账号缓存')&&body.includes('快速重启'))
       assert(await button('检查素材'))
       await waitFor(()=>exec("document.body.innerText.includes('0 个可清理')"))
       await exec("document.querySelector('.studio-about').scrollIntoView({block:'center'})")
       await capture('maintenance')
       assert(await button('关于与免责声明'))
       await waitFor(()=>exec("document.body.innerText.includes('一代直播工具箱原始免责声明')"))
       assert(await button('我已阅读'))
       await sleep(370);out('SETTINGS about cache-scan restart logout')
     }
     if(tab==='draw'){
      await exec("[...document.querySelectorAll('.studio button')].find(b=>b.innerText.trim()==='开始抽奖')?.click()")
      await sleep(350);assert((await call('state')).games.draw?.active)
      await capture('draw')
      await call('game',{name:'cancelDraw'})
     }
     if(tab==='tools'){
       const hit=async sel=>{
         await waitFor(()=>exec('(()=>{const b=document.querySelector('+JSON.stringify(sel)+');if(!b||b.disabled)return false;b.click();return true})()'))
         await sleep(110)
       }
       await hit('[data-tool=down]')
       for(const [key,running] of [['start',true],['pause',false],['start',true],['reset',false]]){
         await hit('[data-timer-'+key+']')
         await sleep(220)
         const check=(await call('state')).games.timers?.down
         assert(check,'no timer state')
         assert.equal(!!check.started,running)
         if(key==='pause')assert(check.elapsed>0)
         if(key==='reset')assert.equal(check.elapsed,0)
       }
       out('TIMER start pause resume reset')
       for(const [id,title,selectors] of [
        ['clock','当地时间',['[data-clock-show]']],
        ['random','随机数',['[data-roll]']],
        ['calc','0 + 0',['0','+','0','='].map(k=>'[data-calc-key="'+k+'"]')]
       ]){
         await hit('[data-tool='+id+']')
         for(const selector of selectors)await hit(selector)
         const v=await waitFor(async()=>{const tool=(await call('state')).games.tool;return tool?.label===title&&tool})
         if(id==='calc')assert.equal(v.value,'0')
         if(id==='random')assert(Number.isInteger(+v.value)&&+v.value>=0&&+v.value<=100)
         if(id==='clock')assert.equal(v.value,'clock')
       }
       out('TOOLS clock random calculator')
     }
     if(tab==='vote'){
       await exec("[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='停止计票')?.click()")
       await sleep(250);assert.equal((await exec("window.electronApi.studio('state')")).games.vote.active,false)
     }
     if(tab==='sc'){
       await exec("document.querySelector('[data-sc-sample=\"3\"]').click()")
       await sleep(300)
       const t=await exec("window.electronApi.studio('state')")
       assert.equal(t.goal.todayRealCount,0);assert(t.cards.some(x=>x.amount===520))
       await call('card',{cmd:'show',id:t.cards[2].id})
       assert.equal((await call('state')).cards[0].id,t.cards[2].id)
       await call('card',{cmd:'show',id:t.cards[0].id})
       out('PIN',t.cards.length)
     }
   }
   assert.equal(BrowserWindow.getAllWindows().length,1)
   await call('desktop',{value:'monitor'})
   await sleep(650)
   const monitor=BrowserWindow.getAllWindows().find(v=>v!==w)
   assert(monitor)
   await call('lock');assert((await call('state')).locked)
   await call('lock');assert(!(await call('state')).locked)
   out('LOCK on off')
   const header=await monitor.webContents.executeJavaScript("document.querySelector('header').innerText")
   assert(header.includes('观众')&&header.includes('香蕉'));out('MINI',header)
   await call('desktop',{value:''});await sleep(240)
   assert.equal(BrowserWindow.getAllWindows().length,1)
   await exec("[...document.querySelectorAll('.t-tabs__nav-item')].find(x=>x.textContent.trim()==='系统设置')?.click()")
   await sleep(500);assert(await exec("!!document.querySelector('.settings-page')"))
   await call('game',{name:'tool',value:{label:'倒计时',until:Date.now()+90000}})
   await call('game',{name:'addSong',value:{title:'练习曲'}})
   o=new BrowserWindow({show:false,width:600,height:520,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}})
   // Load all eight sources at once. Sequential page checks missed a shared
   // HTTP connection limit in OBS that left the last two overlays without data.
   {
    const samples=[
     ['danmaku','弹幕流','.flow article'],['superChat','超级聊','.card'],
     ['peachGoal','投桃目标','.goal'],['peachLeaderboard','投桃榜','.board'],
     ['interaction','投票与抽奖','.panel h3'],['applets','点歌与歌词','.panel h3'],
     ['tools','直播小工具','.panel h3'],['danmakuSelf','自定义网页','iframe']
    ]
    const markup=samples.map(([id,label],i)=>'<section><h2>0'+(i+1)+'　'+label+'</h2><iframe title="'+id+'" src="'+s.obs.base+'/obs/'+id+'?preview='+encodeURIComponent(s.obs.previewKey)+'"></iframe></section>').join('')
    const html='<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#101b2c;color:#e6f2ff;font:16px/1.4 "Microsoft YaHei";padding:32px}h1{font-size:25px;margin:0 0 20px}main{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}section{background:#24354d;border:1px solid #39526d;border-radius:12px;padding:10px;min-width:0}h2{color:#9edbcc;font-size:18px;margin:0 0 10px}iframe{border:0;display:block;width:100%;height:290px}</style><h1>ACLiveFrame　·　8 路浏览器来源　/　离线排练</h1><main>'+markup+'</main>'
    const gridFile=path.join(temp,'offline-grid.html')
    fs.writeFileSync(gridFile,html)
    o.setContentSize(1520,860)
    await o.loadFile(gridFile)
    const frames=()=>o.webContents.mainFrame.frames
    const connected=async()=>{
     if(frames().length!==samples.length)return false
     const checks=await Promise.all(samples.map(async ([id,,sel])=>{
      const f=frames().find(v=>v.url.includes('/obs/'+id+'?'))
      return !!f&&await f.executeJavaScript("!!document.querySelector("+JSON.stringify('#stage '+sel)+")").catch(()=>false)
     }))
     return checks.every(Boolean)
    }
    await waitFor(connected).catch(async e=>{
      for(const f of frames())out('GRID',new URL(f.url).pathname,await f.executeJavaScript("document.getElementById('stage')?.innerHTML.slice(0,120)"))
      throw e
    })
    const customReady=async()=>{
     const nested=frames().find(f=>f.url.includes('/obs/danmakuSelf?'))?.frames[0]
     return !!nested&&await nested.executeJavaScript("document.body?.textContent.includes('排练观众')").catch(()=>false)
    }
    await waitFor(customReady)
    await Promise.all(frames().map(f=>f.executeJavaScript("document.fonts.ready.then(()=>true)")))
    if(process.env.ACL_SCREENSHOT){
     // A hidden offscreen window can give us its previous compositor frame on
     // the first capture. Require visible light text in each dark test panel.
     const boxes=await o.webContents.executeJavaScript("[...document.querySelectorAll('iframe')].map(n=>{const r=n.getBoundingClientRect();return [r.left/innerWidth,r.top/innerHeight,r.right/innerWidth,r.bottom/innerHeight]})")
     assert.equal(boxes.length,8)
     let counts=[]
     for(let attempt=0;attempt<8;attempt++){
      o.webContents.invalidate()
      await sleep(340)
      const pic=await o.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})
      if(pic.isEmpty())continue
      const {width,height}=pic.getSize(),raw=pic.toBitmap()
      const scale=Math.sqrt(raw.length/(width*height*4))
      const w=Math.round(width*scale),h=Math.round(height*scale)
      counts=boxes.map(([x1,y1,x2,y2])=>{
       let n=0
       for(let y=Math.ceil(y1*h);y<Math.floor(y2*h);y++)for(let x=Math.ceil(x1*w);x<Math.floor(x2*w);x++){
         const i=4*(y*w+x)
         if(raw[i]>200&&raw[i+1]>200&&raw[i+2]>200)n++
       }
       return n
      })
      fs.writeFileSync(path.join(process.env.ACL_SCREENSHOT,'native-obs-grid.png'),pic.toPNG())
      if(attempt>0&&counts.every(n=>n>35))break
     }
     out('OBS GRID visible pixels',counts.join(','))
     assert(counts.length===8&&counts.every(n=>n>35),'Missing rendered text in simultaneous OBS preview')
    }
    await Promise.all(frames().map(f=>f.executeJavaScript('window.beforeReconnect=document.getElementById("stage").firstElementChild;true')))
    await call('reconnectWeb')
    await waitFor(async()=>await connected()&&(await Promise.all(frames().map(f=>f.executeJavaScript('window.beforeReconnect&&!window.beforeReconnect.isConnected')))).every(Boolean))
    await waitFor(customReady)
    out('OBS GRID 8 simultaneous feeds, nested custom page and reconnect OK')
    o.setContentSize(600,520)
   }
   for(const name of ['peachGoal','peachLeaderboard','danmaku','superChat','interaction','applets','tools','danmakuSelf']){
    await o.loadURL(s.obs.base+'/obs/'+name)
    await sleep(420)
    const contents=await o.webContents.executeJavaScript('document.getElementById("stage").innerText')
    out('OBS',name,contents.slice(0,60))
    if(name==='peachGoal'){
     assert(contents.includes('888'))
     for(const [width,height,expected] of [[460,56,'strip'],[240,160,'stacked'],[460,96,'standard']]){
       o.setContentSize(width,height)
       for(let i=0;i<30;i++){
         await sleep(100)
         if(await o.webContents.executeJavaScript('innerWidth==='+width+'&&innerHeight==='+height+'&&document.querySelector(".goal").dataset.layout==='+JSON.stringify(expected)))break
       }
       const metrics=await o.webContents.executeJavaScript('(()=>{const a=document.querySelector(".goal");return [a.dataset.layout,a.getBoundingClientRect().bottom,innerHeight]})()')
       assert.equal(metrics[0],expected);assert(metrics[1]<=metrics[2]+1,metrics.join(','));out('LAYOUT',...metrics)
     }
     o.setContentSize(600,520)
    }
    if(name==='superChat'){
     assert(contents.includes('520'))
     assert(await o.webContents.executeJavaScript("Array.from(document.fonts).every(face=>!/^ac[0-9]+$/.test(face.family)||face.display==='swap')"))
     assert(await o.webContents.executeJavaScript('document.querySelector(".sc-elapsed")?.getAnimations().length===1'))
     out('CAPSULE elapsed animation')
    }
    if(name==='danmaku')assert(contents.includes('排练观众'))
    if(name==='tools')assert(contents.includes('倒计时'))
    if(name==='applets')assert(contents.includes('练习曲'))
    if(name==='interaction')assert(contents.includes('今晚播什么'))
    if(name==='danmakuSelf'){
     assert(await o.webContents.executeJavaScript('!!document.querySelector("iframe")'))
     await sleep(1350)
     const message=await o.webContents.mainFrame.frames[0].executeJavaScript('document.body.textContent')
     assert.equal(message,'1005 排练观众');out('CUSTOM',message)
    }
   }
   await o.loadURL(s.obs.base+'/obs/peachLeaderboard?mode=auto&interval=5&theme=light')
   await sleep(700)
   const board=()=>o.webContents.executeJavaScript('(()=>{const el=document.querySelector(".board");return [el.dataset.mode,el.dataset.interval,el.dataset.theme,el.innerText]})()')
   const initial=await board()
   assert.deepEqual(initial.slice(0,3),['both','5','query']);assert(initial[3].includes('今日'))
   await sleep(5800)
   const rotated=await board();assert(rotated[3].includes('本场'))
   out('BOARD',...initial.slice(0,3),'today to session')
   await call('config',{value:{widgets:require('./native/assets/styles/web.json')}})
   await o.loadURL(s.obs.base+'/obs/danmaku');await sleep(700)
   const pos=await o.webContents.executeJavaScript('(()=>{const e=document.querySelector(".giftBlock img")?.parentElement;return e?[e.style.position,e.style.top,e.style.right,e.style.zIndex,e.getBoundingClientRect().width]:[]})()')
   out('WIDGET',...pos)
   assert.deepEqual(pos,['absolute','0px','0px','3',80])
   const evaluate=code=>o.webContents.executeJavaScript(code)
   const fx=await evaluate(`Object.keys(window.scEffects).filter(name=>{
      const a=document.createElement('div')
      paintCard(a,{rule:{color:'#001122',theme:{background:{backgroundType:1,backgroundDynamic:name,backgroundOpacity:80}}}})
      const layer=a.firstChild,shadow=layer.shadowRoot
      return layer.style.opacity==='0.8'&&shadow?.querySelector('style')?.textContent&&shadow.childNodes.length>=2
   })`)
   out('EFFECTS',fx.length);assert.equal(fx.length,19)
   const folder='nested/'
   await call('config',{value:{
    customPages:{[folder+'demo.html']:'<link rel="stylesheet" href="theme.css"><body><script src="main.js"></script>'},
    customFiles:{[folder+'theme.css']:'body{color:rgb(7,17,27)}',[folder+'main.js']:'let last="";onmessage=e=>{last=JSON.parse(e.data).data.count;render()};let flag="";fetch("./cfg.json").then(r=>r.json()).then(x=>{flag=x.name;render()});function render(){document.body.textContent=flag+" "+last}',[folder+'cfg.json']:'{"name":"嵌套"}'}
   }})
   await o.loadURL(s.obs.base+'/obs/danmakuSelf?file=nested%2Fdemo.html')
   await sleep(1300)
   const nested=await o.webContents.mainFrame.frames[0].executeJavaScript('[document.body.innerText,getComputedStyle(document.body).color,typeof require,window.origin]')
   out('FOLDER',...nested);assert.deepEqual(nested,['嵌套 520','rgb(7, 17, 27)','undefined','null'])
   await call('config',{value:{widgets:{1005:{widgets:[],advHtml:'<b>{{getNickName(danmaku)}}送了{{getGiftNumber(danmaku)}}桃 {{dateFormat(new Date(2026,11,16),"yyyy-MM-dd EEEE")}} {{getGift(danmaku).giftDetail.giftName}}</b>',advCss:'b{font-size:21px}'}}}})
   await o.loadURL(s.obs.base+'/obs/danmaku');await sleep(1500)
   const advanced=await Promise.all(o.webContents.mainFrame.frames.map(f=>f.executeJavaScript('document.querySelector("#root")?.innerText')))
   out('TEMPLATE',advanced.join('|'));assert(advanced.some(x=>x?.includes('520桃 2026-12-16 Wednesday 主页桃子')))
   }
   const main=`<template><Kid :text="text" @click="save" /></template><script>
     import Kid from './sub/Kid.vue'
     export default {components:{Kid},data:()=>({text:"加载中"}),
       methods:{async save(){
        document.body.dataset.clicked="yes"
        await this.s_saveSettings({value:233})
        this.s_wsevent.wsEmit('lyric-update',{value:520},'兼容测试-obs')
        document.body.dataset.saved=(await this.s_loadSettings()).value
       }},
       mounted(){
        this.s_registerClient(['changedDanmaku'],x=>{this.text=x.changedDanmaku.map(v=>this.s_danmakuGetters.getGiftNumber(v)).join('/')})
        this.s_wsevent.on('lyric-update',x=>{document.body.dataset.peer=x.value})
        this.s_loadSettings().then(x=>{document.body.dataset.loaded=x.value||0})
       }}
    </script>`
   const files={'sub/Kid.vue':'<template><button>{{text}}</button></template><script>export default {props:["text"]}</script><style scoped>button{color:rgb(1,2,3)}</style>'}
   const id=require('node:crypto').randomUUID()
   await call('config',{value:{applets:[{id,name:'兼容测试',main,files,obs:main}]}})
   await exec("location.hash='/plugins/management'")
   await sleep(650)
   assert(await exec("(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.innerText.includes('页面内启动'));b?.click();return !!b})()"),'missing applet start button')
   // The Vue mount can finish before the sandbox receives the first batch.
   // Wait for a concrete result within the bounded waitFor deadline.
   const waitForBatch=async frame=>waitFor(async()=>{
    const value=await frame.executeJavaScript('document.querySelector("#root")?.innerText')
    return value && value!=='加载中' && value
   })
   const panelFrame=await waitFor(()=>w.webContents.mainFrame.framesInSubtree.find(f=>f.url.includes('/widget?id=')))
   await waitForBatch(panelFrame)
   const combined=await panelFrame.executeJavaScript('document.querySelector("#root")?.innerText')
   out('INLINE',combined);assert.equal(combined,'66/233/520')
   for(const panel of ['','&panel=1']){
    await o.loadURL(s.obs.base+'/obs/danmakuSelf?applet='+id+panel)
    const frame=await waitFor(()=>o.webContents.mainFrame.frames.find(f=>f.url.includes('/widget?id='+id)))
    await waitForBatch(frame)
    const test=await frame.executeJavaScript('[document.querySelector("#root")?.innerText,typeof window.electronApi,typeof require,window.origin]')
    out('APPLET',...test)
    assert.deepEqual(test,['66/233/520','undefined','undefined','null'])
    if(!panel){
     out('SIGNAL CLIENTS',(await call('state')).signal.clients)
     await waitFor(async()=> (await call('state')).signal.clients>=2)
     await exec("window.addEventListener('message',e=>{if(e.data?.studioRequest)window.req=[e.origin,e.data.studioRequest.type,document.querySelector('iframe[data-applet]')?.contentWindow===e.source]})")
     await panelFrame.executeJavaScript('document.querySelector("button").click()')
     await sleep(550)
     out('STORE',await panelFrame.executeJavaScript('JSON.stringify([document.body.dataset,document.body.innerText.slice(0,120)])'),await exec("JSON.stringify(window.req)"),JSON.stringify((await call('state')).config.applets[0].settings))
     await waitFor(()=>panelFrame.executeJavaScript("document.body.dataset.saved==='233'"))
     assert.equal((await call('state')).config.applets[0].settings.value,233)
     await waitFor(()=>frame.executeJavaScript("document.body.dataset.peer==='520'"))
     out('PEER settings 233 relay 520')
    }else assert.equal(await frame.executeJavaScript('document.body.dataset.loaded'),'233')
   }
   assert(await button('停止'))
   await sleep(600)
   assert(!w.webContents.mainFrame.framesInSubtree.some(f=>f.url.includes('/widget?id=')))
   if(process.env.ACL_SCREENSHOT){
    const original=fs.readFileSync(path.join(process.env.ACL_SCREENSHOT,'native-v1-vote.vue'),'utf8')
    await call('config',{value:{applets:[{id,name:'弹幕投票',main:original,settings:{title:'兼容性投票'}}]}})
    await sleep(700)
    assert(await button('页面内启动'))
    const originalFrame=await waitFor(()=>w.webContents.mainFrame.framesInSubtree.find(f=>f.url.includes('/widget?id='+id)))
    await waitFor(()=>originalFrame.executeJavaScript("!!document.querySelector('#root[data-mounted] input')"))
    const content=await originalFrame.executeJavaScript('[document.body.innerText.slice(0,85),document.querySelector("input")?.value]')
    out('ORIGINAL',...content)
    assert(content[0].includes('设置投票参数'))
    assert.equal(content[1],'兼容性投票')
    // Hidden nested frames may finish mounting before the first paint requests the font.
    await waitFor(()=>originalFrame.executeJavaScript("!!document.querySelector('#root .shadow')"))
    const fonts=await originalFrame.executeJavaScript("document.fonts.load('16px 站酷快乐体','设置投票参数').then(list=>list.map(f=>f.status))")
    out('ORIGINAL-FONT',...fonts);assert(fonts.includes('loaded'))
    await exec("document.querySelector('iframe[data-applet]').scrollIntoView({block:'center'})")
    await capture('compat')
   }
   if(process.env.ACL_FIXTURES){
    const dialog=require('electron').dialog,open=dialog.showOpenDialog
    const dir=path.join(process.env.ACL_FIXTURES,'applets')
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[dir]})
    let preview
    try{
     preview=await call('migrationPreview',{mode:'apps',overwrite:true})
     assert(preview.canApply)
     assert.equal((await call('state')).config.applets.length,1)
     await call('migrationApply',{token:preview.token})
    }finally{dialog.showOpenDialog=open}
    const items=(await call('state')).config.applets
    assert.equal(items.length,8)
    out('MIGRATION preview, consent, import',items.length)
    await exec("location.hash='/system/settings?tab=data&migrate=1'")
    await waitFor(()=>exec("!!document.querySelector('.transfer-find')"))
    assert(await exec("location.hash.includes('tab=migrate')"))
    await capture('migration')
    await exec("location.hash='/plugins/management'")
    await sleep(550)
    // Give only the display stream a simulated live context. No platform or login state.
    simulatedRoom=true
    const errors=[]
    for(const item of items){
     for(const side of item.obs?['panel','obs']:['panel']){
      try{
       const url=s.obs.base+'/obs/danmakuSelf?applet='+item.id+(side==='panel'?'&panel=1':'')+'&preview='+s.obs.previewKey
       await exec("(()=>{document.querySelector('#matrix')?.remove();const f=document.createElement('iframe');f.id='matrix';f.dataset.applet="+JSON.stringify(item.id)+";f.src="+JSON.stringify(url)+";document.body.appendChild(f)})()")
       await sleep(880)
       const f=await waitFor(()=>w.webContents.mainFrame.framesInSubtree.find(f=>f.url.includes('/widget?id='+item.id)))
       await waitFor(()=>f.executeJavaScript("!!document.querySelector('#root[data-mounted]')||document.body.innerText.includes('失败')"))
       await sleep(520)
       const v=await f.executeJavaScript("[document.querySelector('#root').innerText.trim().slice(0,65),document.querySelector('#root').childElementCount,typeof window.electronApi,typeof require,window.origin]")
       out('MATRIX',item.folder,side,JSON.stringify(v))
       assert(!v[0].includes('小程序执行异常')&&!v[0].includes('小程序加载失败')&&v[1]>0)
       if(item.folder==='toolCollection'){
        const loaded=await f.executeJavaScript("document.fonts.load('16px iconfont').then(list=>list.some(font=>font.status==='loaded'))")
        assert.equal(loaded,true)
        out('MATRIX-FONT iconfont loaded')
       }
       assert.deepEqual(v.slice(2),['undefined','undefined','null'])
      }catch(e){out('MATRIX-ERROR',item.folder,side,e.message);errors.push(item.folder+':'+side)}
     }
    }
    await exec("document.querySelector('#matrix')?.remove()")
    simulatedRoom=false
    await call('migrationUndo')
    assert.equal((await call('state')).config.applets.length,1)
    out('MIGRATION undo restored 1')
    assert.deepEqual(errors,[])
   }
   if(process.env.ACL_FIXTURES){
    const list=fs.readdirSync(path.join(__dirname,'native/assets/imgs'),{recursive:true}).filter(n=>/\.(?:png|gif|svg|jpe?g|webp)$/i.test(n)).map(f=>'/imgs/'+f.replaceAll('\\','/'))
    const skinArt=list.filter(f=>f.startsWith('/imgs/skin/')).map(f=>path.basename(f)).sort()
    const tierArt=require('./native/engine.cjs').SKIN_PACKS.filter(s=>!s.encore).flatMap(s=>[10,66,233,520].map(n=>s.id+'-'+n+'.webp'))
    assert.equal(tierArt.length,32)
    assert(tierArt.every(file=>skinArt.includes(file)))
    const clubArt=list.filter(f=>f.startsWith('/imgs/club/')).map(f=>path.basename(f)).sort()
    assert.deepEqual(clubArt,['cloud.svg','moon.svg','spring.svg','valor.svg'])
    assert.equal(list.length-skinArt.length-clubArt.length,19)
    assert.deepEqual(skinArt.filter(file=>!tierArt.includes(file)),['cabin.svg','citrus.svg','en-bit-233.webp','en-bit-520.webp','en-bit-gift.webp','en-bit-peach.svg','en-bit.webp','en-bloom.svg','en-city.svg','en-heart.svg','en-mist.svg','en-moon-233.webp','en-moon-520.webp','en-moon-gift.webp','en-moon-peach.svg','en-moon.webp','en-pop-233.webp','en-pop-520.webp','en-pop-gift.webp','en-pop-peach.svg','en-pop.webp','en-stage.svg','en-vinyl.svg','hanabi.svg','hills.svg','knot.svg','lamb.svg','lambeyes.svg','lantern.svg','packet.svg','present.svg','snow.svg','snowman.svg','whale.svg','wishes.svg'])
    const icons=JSON.parse(fs.readFileSync(path.join(process.env.ACL_FIXTURES,'default.json'),'utf8').replace(/^\uFEFF/, '')).common.emojis
    assert(icons.every(i=>list.includes(i.url)))
    await call('config',{value:{widgets:null,local:null,visible:['danmaku','gift'],emoOn:true,emotes:[{key:'加油',value:icons[0].url,scale:42}]}})
    await call('rehearse',{kind:'danmaku'})
    await o.loadURL(s.obs.base+'/obs/danmaku')
    await waitFor(()=>o.webContents.executeJavaScript("Array.from(document.images).some(i=>i.src.includes('/imgs/emojis/')&&i.naturalWidth>0)"))
    const n=await o.webContents.executeJavaScript("Promise.all("+JSON.stringify(list)+".map(async src=>{const im=new Image();im.src=src;await im.decode();return im.naturalWidth>0})).then(rows=>rows.filter(Boolean).length)")
    out('V1-IMAGES',n-skinArt.length-clubArt.length,'R4-ART',skinArt.length,'R5-ART',clubArt.length,'default mappings',icons.length,'actual overlay OK')
    assert.equal(n,list.length)
   }
   await call('resetPrefs')
   const clean=await call('state')
   assert.equal(clean.goal.todayTotal,362)
   assert.equal(clean.config.applets.length,0)
   out('RESET kept goal',clean.goal.todayTotal)
   o.destroy()
   assert.deepEqual(viewErrors,[])
   if(process.env.ACL_ONLY_APPLETS){out('PASS applet');app.exit(0);return}
   out('PASS native host, single window, 24 pages, 8 OBS sources, simulated gifts')
   app.exit(0)
  }catch(e){out('FAIL',e.stack);app.exit(1)}
 })
})
app.whenReady().then(()=>{
 session.defaultSession.webRequest.onBeforeRequest((d,cb)=>cb({cancel:/^(ws|http)s?:/.test(d.url)&&!/^(?:http|ws):\/\/(localhost|127\.0\.0\.1):/.test(d.url)}))
 require('./packages/main/dist/index.cjs')
}).catch(e=>{out('FAIL',e.stack);app.exit(1)})
