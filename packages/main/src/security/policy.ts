import {randomBytes} from 'node:crypto'
let apiPort=0,capability=randomBytes(32).toString('hex')
export function bindShell(port:number){apiPort=port;capability=randomBytes(32).toString('hex')}
export function authorizedShell(key?:string){return !!key&&key===capability}
import { app, shell, dialog, type WebContents, type Session } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

export function browserURL(value: unknown): URL {
  if(typeof value!=='string' || !/^https?:\/\//i.test(value) || /[\\\x00-\x20\x7f]/.test(value) || value.length>4096)throw Error('只允许网页链接')
  const u=new URL(value)
  if(!u.hostname || u.username || u.password)throw Error('网页地址无效')
  return u
}
export async function openBrowser(value: unknown) {
  const u=browserURL(value)
  const {response}=await dialog.showMessageBox({type:'question',title:'打开外部浏览器',message:'即将访问 '+u.origin,detail:'请确认你信任该网站。',buttons:['取消','在浏览器打开'],defaultId:0,cancelId:0})
  if(response!==1)throw Error('已取消')
  await shell.openExternal(u.href)
}
const sessions=new WeakSet<Session>()
const trusted=new WeakSet<WebContents>()
export function isShell(url: string) {
  try {
    const target=new URL(url)
    if(!app.isPackaged && process.env.VITE_DEV_SERVER_URL && target.origin===new URL(process.env.VITE_DEV_SERVER_URL).origin && ['127.0.0.1','localhost','[::1]'].includes(target.hostname))return true
    return target.protocol==='file:' && !target.hostname && path.resolve(fileURLToPath(target))===path.resolve(__dirname,'../../renderer/dist/index.html')
  }catch{return false}
}
export function checkSender(event: Electron.IpcMainInvokeEvent) {
  return trusted.has(event.sender) && !!event.senderFrame && event.senderFrame===event.sender.mainFrame && isShell(event.senderFrame.url)
}
export function guardWindow(wc: WebContents) {
  trusted.add(wc)
  wc.on('will-navigate',e=>e.preventDefault())
  wc.on('will-redirect',e=>e.preventDefault())
  wc.on('will-attach-webview',e=>e.preventDefault())
  wc.setWindowOpenHandler(({url})=>{void openBrowser(url).catch(()=>{});return {action:'deny'}})
  const ses=wc.session
  if(sessions.has(ses))return
  sessions.add(ses)
  ses.setPermissionCheckHandler((contents,permission)=>!!contents&&trusted.has(contents)&&permission==='clipboard-sanitized-write')
  ses.setPermissionRequestHandler((contents,permission,done,details)=>done(trusted.has(contents)&&details.isMainFrame&&permission==='clipboard-sanitized-write'))
  // Only Electron's local shell may make opaque-origin requests to the loopback API.
  ses.webRequest.onBeforeSendHeaders({urls:['http://127.0.0.1/*','http://localhost/*']},(d,cb)=>{
    const h=d.requestHeaders
    for(const k of Object.keys(h))if(k.toLowerCase()==='x-acframe-shell')delete h[k]
    if(d.webContents && trusted.has(d.webContents) && d.frame && d.frame===d.webContents.mainFrame && isShell(d.frame.url)&&new URL(d.url).origin==='http://127.0.0.1:'+apiPort)h['X-ACFrame-Shell']=capability
    cb({requestHeaders:h})
  })
}
export function localRequest(host: string, origin: string|undefined, port: number, shellMark: string|undefined, site: string|undefined, method: string) {
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(host.toLowerCase()))return false
  if(origin==='null')return authorizedShell(shellMark)||method==='OPTIONS'
  if(!origin)return !site||site==='none'||site==='same-origin'||authorizedShell(shellMark)
  if(origin==='http://127.0.0.1:'+port||origin==='http://localhost:'+port)return true
  return !app.isPackaged && !!process.env.VITE_DEV_SERVER_URL && isShell(origin)
}
