'use strict'
// Manual, narrowly scoped Windows media controls. No title data, sign-in,
// search terms, user paths, global hotkeys or default-session fallback.
const {execFile}=require('node:child_process')
const path=require('node:path')
const fs=require('node:fs')
const clients=['netease','qq']
const actions=['play','pause','previous','next']
function queryWindows(op,client){
 if(process.platform!=='win32')throw Error('播放器控制目前支持 Windows 10 / 11')
 const shell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
 const script=fs.readFileSync(path.join(__dirname,'media-controls.ps1'),'utf8')
 return new Promise((resolve,reject)=>{
  execFile(shell,['-NoLogo','-NonInteractive','-NoProfile','-Command',script],
   {windowsHide:true,timeout:10500,maxBuffer:16384,env:{...process.env,ACL_MUSIC_ACTION:op,ACL_MUSIC_TARGET:client}},
   (err,stdout)=>{
    try{if(err)throw err;resolve(JSON.parse(stdout))}
    catch{reject(Error('Windows 媒体控制不可用，请直接使用音乐软件'))}
   })
 })
}
function mediaController(run=queryWindows){
 let busy=false,targets=new Map()
 return async(d,valid)=>{
  const {op}=d,client=op==='detect'?'':d.client
  if(op!=='detect'&&(!clients.includes(client)||!actions.includes(op)))throw Error('请选择播放器和操作')
  if(!valid())throw Error('请先结束模拟，再控制音乐软件')
  if(busy)throw Error('正在连接播放器，请稍等')
  if(op!=='detect'&&(!targets.get(client)?.[op]||d.epoch!==targets.epoch))throw Error('请先重新检测播放器')
  busy=true
  targets=new Map()
  try{
   const result=await run(op,client)
   if(!valid())return
   const players={}
   targets.epoch=d.epoch
   for(const key of clients){
    const caps=result?.players?.[key]
    if(!caps)continue
    players[key]=Object.fromEntries([...actions,'playing'].map(k=>[k,caps[k]===true]))
    targets.set(key,players[key])
   }
   return {players,accepted:result?.accepted===true}
  }finally{busy=false}
 }
}
module.exports={mediaController,queryWindows}
