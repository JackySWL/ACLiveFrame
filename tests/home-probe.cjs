const {app,session,BrowserWindow}=require('electron')
const os=require('node:os'),fs=require('node:fs'),p=require('node:path'),assert=require('node:assert/strict')
const temp=fs.mkdtempSync(p.join(os.tmpdir(),'acl-perf-')),start=+process.env.ACL_T0
app.setPath('userData',temp);app.setPath('sessionData',temp);app.disableHardwareAcceleration()
Object.assign(process.env,{ACFRAME_INSTALL_VUE_DEVTOOLS:'0',ACFRAME_OPEN_DEVTOOLS:'0',ACFRAME_API_PORT:'27399',ACL_TEST_PORT:'27299',ACL_SIGNAL_TEST_PORT:'27496'})
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const delta=()=>Date.now()-start,metrics={},idle=process.env.ACL_LONG==='1'
let started=false
setTimeout(()=>app.exit(9),65000)
app.on('browser-window-created',(_,w)=>{
 w.show=()=>{};w.showInactive=()=>{};w.webContents.setBackgroundThrottling(false)
 if(started)return
 started=true;metrics.window=delta()
 w.webContents.once('did-finish-load',async()=>{
  try{
   const exec=s=>w.webContents.executeJavaScript(s)
   metrics.loaded=delta()
   async function waitFor(expr){for(let i=0;i<240;i++){if(await exec('!!('+expr+')'))return;await sleep(20)}throw Error(expr)}
   await waitFor("document.querySelector('.home-page .home-grid')||document.querySelector('.home-page .home-card')")
   metrics.home=delta()
   const state=await exec("window.electronApi.studio('state')")
   assert(!state.owner);assert(state.obs.base==='http://127.0.0.1:27299')
   await sleep(650)
   metrics.resources=await exec("performance.getEntriesByType('resource').filter(x=>x.name.includes('/assets/')).map(x=>x.name.split('/').pop().split('?')[0])")
   const sum=(arr,f)=>arr.reduce((s,v)=>s+f(v),0)
   async function measure(n){
    const cpu=process.cpuUsage(),a=Date.now()
    const rows=[]
    app.getAppMetrics()
    for(let i=0;i<n;i++){
     await sleep(1000)
     const group=app.getAppMetrics()
     rows.push([sum(group,x=>x.cpu.percentCPUUsage),sum(group,x=>x.memory.workingSetSize)/1024,sum(group,x=>(x.memory.privateBytes||0))/1024])
    }
    const diff=process.cpuUsage(cpu)
    return {ms:Date.now()-a,mainMs:Math.round((diff.user+diff.system)/1000),avgCpu:+(sum(rows,x=>x[0])/n).toFixed(4),avgWorkingMiB:+(sum(rows,x=>x[1])/n).toFixed(2),avgPrivateMiB:+(sum(rows,x=>x[2])/n).toFixed(2)}
   }
   if(idle){await sleep(1500);metrics.idle=await measure(9)}
   const nav=Date.now()
   await exec("location.hash='/live/danmu?tab=feed'")
   await waitFor("document.querySelector('.workspace .studio h2')?.innerText.includes('实时弹幕')")
   metrics.toFeed=Date.now()-nav
   if(idle){
    for(let i=0;i<40;i++)await exec("window.electronApi.studio('rehearse',"+JSON.stringify({kind:'danmaku',version:state.version,epoch:state.epoch})+")")
    await sleep(1800)
    metrics.feed=await measure(8)
   }
   console.log('RESULT '+JSON.stringify(metrics));app.exit(0)
  }catch(e){console.log('PROBE-FAIL '+e.stack);app.exit(3)}
 })
})
app.whenReady().then(()=>{
 session.defaultSession.webRequest.onBeforeRequest((d,cb)=>cb({cancel:/^(ws|http)s?:/.test(d.url)&&!/^(?:http|ws):\/\/(localhost|127\.0\.0\.1):/.test(d.url)}))
 require('./packages/main/dist/index.cjs')
})