'use strict'
const {app,BrowserWindow,ipcMain,session}=require('electron')
const path=require('node:path'),fs=require('node:fs')
const {SimulationHost}=require('./simulation-host.cjs')
const testing=process.argv.includes('--aclive-simulation-check')
const home=testing?fs.mkdtempSync(path.join(app.getPath('temp'),'sim-profile-')):path.join(app.getPath('appData'),'ACLiveFrame-Phase7-Offline')
fs.mkdirSync(home,{recursive:true})
app.setPath('userData',home)
app.setPath('sessionData',home)
if(testing)app.disableHardwareAcceleration()
const lab=new SimulationHost()
app.once('before-quit',()=>lab.close())
app.on('window-all-closed',()=>app.quit())
app.whenReady().then(async()=>{
 const ses=session.fromPartition('simulation')
 const blocked=[]
 ses.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false))
 ses.setPermissionCheckHandler(()=>false)
 ses.webRequest.onBeforeRequest((info,reply)=>{
  let ok=false
  try{
   const u=new URL(info.url)
   const base=lab.web?.status.base
   ok=['file:','data:','blob:','about:'].includes(u.protocol)||
    !!base&&[base,base.replace(/^http:/,'ws:')].includes(u.origin)
   if(testing&&!ok&&!['127.0.0.1'].includes(u.hostname))blocked.push(u.protocol)
  }finally{reply({cancel:!ok})}
 })
 const w=new BrowserWindow({width:1260,height:884,minWidth:860,minHeight:640,show:false,autoHideMenuBar:true,
  title:'ACLiveFrame · 模拟直播',backgroundColor:'#f4f6fa',
  webPreferences:{session:ses,contextIsolation:true,nodeIntegration:false,sandbox:true,webviewTag:false,
   preload:path.join(__dirname,'simulation-preload.cjs')}})
 w.setMenu(null)
 w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 w.webContents.on('will-navigate',e=>e.preventDefault())
 w.webContents.on('render-process-gone',()=>lab.close())
 w.on('closed',()=>{lab.close();ipcMain.removeHandler('offline-lab')})
 ipcMain.handle('offline-lab',(e,d)=>{
  if(w.isDestroyed()||e.sender!==w.webContents||e.senderFrame!==w.webContents.mainFrame)throw Error('只允许模拟窗口操作')
  return lab.command(d)
 })
 const errors=[]
 if(testing)w.webContents.on('console-message',details=>{
  if(details.level==='error')errors.push(details.message.slice(0,200))
 })
 await w.loadFile(path.join(__dirname,'../packages/renderer/dist/simulation.html'))
 if(!testing){w.show();return}
 await require('./simulation-smoke.cjs')(w,lab,blocked,errors)
 lab.close()
 app.exit(0)
}).catch(e=>{
 if(testing)fs.writeFileSync(path.join(app.getPath('temp'),'simulation-failure.txt'),String(e.stack||e))
 console.error(e)
 lab.close();app.exit(1)
})
