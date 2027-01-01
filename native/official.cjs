'use strict'
// Official overlay needs a top-level origin for its own visitor session.
// Place it inside the page without sharing the application profile or preload.
const {randomUUID}=require('node:crypto')
function officialURL(value){
 const url=new URL(String(value))
 const theme=url.searchParams.get('theme'),club=url.searchParams.get('showAuthorclubOnly'),avatar=url.searchParams.get('showAvatar')
 if(url.origin!=='https://live.acfun.cn'||url.username||url.password||!/^\/room\/[1-9]\d{0,15}$/.test(url.pathname)||
    !['default','hanyi','lanting'].includes(theme)||![club,avatar].every(v=>v==='true'||v==='false'))throw Error('无效的官方弹幕地址')
 return url.origin+url.pathname+'?theme='+theme+'&showAuthorclubOnly='+club+'&showAvatar='+avatar
}
function officialPreview(electron,getWindow,notify){
 let current,partition
 function close(){
  const old=current
  current=null
  if(!old)return
  const {win,view,parent,wc}=old
  win.removeListener('closed',close)
  parent.removeListener('did-start-navigation',onNavigation)
  parent.removeListener('render-process-gone',close)
  if(!win.isDestroyed())win.contentView.removeChildView(view)
  if(!wc.isDestroyed())wc.close()
 }
 function onNavigation(_event,_url,inPlace,main){if(main&&!inPlace)close()}
 function isolate(){
  if(partition)return partition
  partition=electron.session.fromPartition('official-preview-'+randomUUID(),{cache:false})
  partition.setPermissionRequestHandler((_wc,_perm,cb)=>cb(false))
  partition.setPermissionCheckHandler(()=>false)
  partition.on('will-download',event=>event.preventDefault())
  partition.webRequest.onBeforeRequest((d,cb)=>{
   const url=new URL(d.url)
   const publicHost=['acfun.cn','acfun.com','acfun.com.cn','aixifan.com','acgvideo.com','kuaishouzt.com','kwaizt.com','gifshow.com','kwimgs.com','yximgs.com','ks-cdn.com','kspkg.com','kuaishou.com'].some(x=>url.hostname===x||url.hostname.endsWith('.'+x))
   const allowed=['data:','blob:'].includes(url.protocol)||publicHost&&['https:','wss:'].includes(url.protocol)
   cb({cancel:!allowed})
  })
  return partition
 }
 function update(d){
  if(d.close){close();return true}
  if(d.hide){current?.view.setVisible(false);return true}
  const url=officialURL(d.url)
  const win=getWindow()
  if(!win||win.isDestroyed())throw Error('主窗口不可用')
  const zoom=win.webContents.getZoomFactor()
  const [width,height]=win.getContentSize()
  const [x,y,w,h]=[d.x,d.y,d.width,d.height].map(n=>Math.round(n*zoom))
  if(![x,y,w,h].every(Number.isFinite)||x<0||y<0||w<16||h<16||x+w>width+2||y+h>height+2) {
   current?.view.setVisible(false);return false
  }
  if(current?.win!==win||current?.view.webContents.isDestroyed()){
   close()
   const view=new electron.WebContentsView({webPreferences:{session:isolate(),sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true}})
   const wc=view.webContents
   wc.setWindowOpenHandler(()=>({action:'deny'}))
   wc.on('will-navigate',e=>e.preventDefault())
   wc.on('will-redirect',e=>e.preventDefault())
   wc.setAudioMuted(true)
   view.setBackgroundColor('#282e3a')
   win.contentView.addChildView(view)
   win.once('closed',close)
   win.webContents.on('did-start-navigation',onNavigation)
   win.webContents.once('render-process-gone',close)
   current={win,view,wc,parent:win.webContents}
  }
  const {view}=current
  view.setBounds({x,y,width:Math.min(w,width-x),height:Math.min(h,height-y)})
  view.setVisible(true)
  if(current.url!==url){
   current.url=url
   view.webContents.loadURL(url).catch(()=>{
    if(current?.view!==view||current.url!==url)return
    close()
    notify('error','官方弹幕加载失败，请关闭预览后重试')
   })
  }
  return true
 }
 return {close,update}
}
module.exports={officialURL,officialPreview}
