export const feedbackQQ='2529791070'
export const topics=[
 ['general','其他问题'],['obs','连不上 OBS'],['live','开播没成功'],['chat','没有弹幕'],
 ['overlay','挂件不显示'],['settings','设置改乱了'],['migrate','找不到一代'],['slow','卡顿或闪退']
] as const
export type Topic=typeof topics[number][0]
export const isTopic=(v:unknown):v is Topic=>topics.some(([id])=>v===id)
export type Probe={ok:boolean;detail:string;active?:boolean;recording?:boolean;at?:number}
export function isMyLive(s:any):boolean {
 return !!(s?.goal?.activeSession?.liveId||(s?.owner&&s.room===s.owner&&s.liveId))
}
export function health(s:any,probe:Probe|null,probing:boolean,manual:boolean,stale:boolean,at=Date.now()){
 const room=s?.rooms?.find((r:any)=>r.roomId===s.room), live=isMyLive(s)
 const connected=!!s?.obs?.base&&s?.signal?.ready===true
 const old=!!probe?.at&&at-probe.at>120000
 const noData=!s||stale
 const streaming=!!probe?.ok&&(probe.active===true||/OBS 正在(?:重新连接)?推流/.test(probe.detail))
 const chat=!s?.room?'idle':room?.status==='error'||(s.liveId&&room?.status==='closed')?'attention':
   !s.liveId?'idle':room?.status==='open'?'ready':'unknown'
 const obs=probing?'checking':old?'unknown':!probe?(manual?'optional':'unknown'):
   probe.ok?(streaming?'running':'ready'):'attention'
 return {live,streaming,connected,old,noData,room,checks:{
  settings:noData?'unknown':s.error?'attention':'ready',
  overlay:noData?'unknown':connected?'ready':'attention',
  room:noData?'unknown':chat,obs:noData?'unknown':obs,
  account:noData?'unknown':s.owner?'ready':'off'
 }}
}
// Opening Explorer can expose personal folders during a desktop capture.
// Check both sides of the async export. Unknown and stale states require a click.
export function mayRevealReport(h:ReturnType<typeof health>,probe:Probe|null,started:boolean,now=Date.now()):boolean {
 if(h.live||h.streaming||h.noData||started||h.checks.obs!=='ready'||!probe?.ok||!probe.at)return false
 if(probe.at>now||now-probe.at>15000||probe.active||probe.recording||/正在录制|录制暂停|正在(?:重新连接)?推流/.test(probe.detail))return false
 return (probe.active===false||/OBS 空闲|未推流/.test(probe.detail))&&(probe.recording===false||/未录制/.test(probe.detail))
}
type Area='app'|'room'|'obs'|'overlay'|'live'|'settings'|'migrate'|'club'|'recovery'|'ui'|'chat'|'peach'
type Reason='ok'|'fail'|'refused'|'timeout'|'auth'|'permission'|'unsupported'|'platform380008'|'pending'|'obsIdle'|'obsActive'|'obsCheckFailed'|'reconnect'|'saved'|'mark'|'restore'|'undo'|'config'|'runtime'|'type'|'range'|'syntax'|'reference'|'port'|'full'

let screen='unknown'
export function updateScreen(path:string,tab:unknown){
 // Persist a fixed name only alongside an action. Never keep the route, IDs,
 // query text, page headings, filenames or plugin-provided names.
 if(path==='/home')screen='home'
 else if(path==='/live/room')screen=tab==='obs'?'obs':tab==='simulation'?'simulation':'room'
 else if(path==='/live/create')screen='create'
 else if(path.startsWith('/live/manage'))screen='manage'
 else if(path.startsWith('/live/danmu'))screen=tab==='skin'?'skin':tab==='peach'?'peach':tab==='sc'?'sc':'chat'
 else if(path==='/live/peach-club')screen='club'
 else if(path==='/system/rescue')screen='rescue'
 else if(path==='/system/settings')screen=tab==='migrate'?'migrate':'settings'
 else if(path==='/system/develop')screen='help'
 else if(path.startsWith('/plugins/'))screen='plugins'
 else screen='unknown'
}
export function rememberUiFailure(err:unknown){
 const kind=err instanceof TypeError?'type':err instanceof ReferenceError?'reference':err instanceof RangeError?'range':err instanceof SyntaxError?'syntax':'runtime'
 remember('ui',kind,'error')
}
type Event={time:string;screen:string;area:Area;reason:Reason;level:'warn'|'error'|'info'}
const actions:Event[]=[]
export function clearActions(){actions.length=0}
export function recentActions(){return actions.map(x=>({...x}))}
export function remember(area:Area,reason:Reason,level:Event['level']='info'){
 actions.push({area,reason,level,screen,time:new Date().toISOString()})
 if(actions.length>60)actions.shift()
}
function problem(text:string,other:Reason):Reason{
 if(/平台码\s*380008\b/.test(text))return 'platform380008'
 if(/超时|timeout/i.test(text))return 'timeout'
 if(/身份认证|服务器密码|认证失败/.test(text))return 'auth'
 if(/未能连接|本机没有响应|ECONNREFUSED/.test(text))return 'refused'
 if(/5\.x 握手|协议不匹配/.test(text))return 'unsupported'
 if(/EADDRINUSE|端口被占用/.test(text))return 'port'
 if(/ENOSPC|磁盘空间不足/.test(text))return 'full'
 if(/EPERM|EACCES|写入权限/.test(text))return 'permission'
 return other
}
export function noteLiveFailure(error:unknown){
 remember('live',problem(error instanceof Error?error.message:'','pending'),'error')
}
export function noteOperation(name:string,args:any,result:any,error?:unknown){
 const failed=error!==undefined||result?.ok===false
 const area:Area|undefined=name==='obs'?'obs':name==='reconnectWeb'?'overlay':name==='reconnectRoom'?'room':
   ['config','zip','backup','restore'].includes(name)?'settings':name==='recovery'?'recovery':name.startsWith('migration')||['records','importArchive'].includes(name)?'migrate':
   name==='goal'?'peach':name==='club'?'club':undefined
 if(!area)return
 if(failed){
   const msg=error instanceof Error?error.message:typeof result?.detail==='string'?result.detail:''
   remember(area,problem(msg,name==='obs'&&args?.cmd==='check'?'obsCheckFailed':'fail'),'error')
 }else if(name==='obs'){
   if(args?.cmd==='check'){
     if(result?.ok===true)remember(area,result.active===true||/OBS 正在(?:重新连接)?推流/.test(result.detail)?'obsActive':'obsIdle')
     else remember(area,'obsCheckFailed','warn')
   }else if(args?.cmd==='setup')remember(area,'config')
   else if(args?.cmd==='start')remember(area,'obsActive')
   else if(args?.cmd==='stop')remember(area,'obsIdle')
 }else if(name==='recovery'){
   if(args?.op==='restore'||args?.op==='mark'||args?.op==='undo')remember(area,args.op)
 }else if(name==='config')remember(area,'saved')
 else if(name==='reconnectWeb'||name==='reconnectRoom')remember(area,'reconnect')
 else if(result!=='已取消'&&['migrationApply','migrationUndo','migrationHistory','importArchive','records','zip','restore','goal'].includes(name))remember(area,'ok')
}
