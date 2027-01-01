import { promises as fs } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import AdmZip from 'adm-zip'
import type { LogEntry } from './LogManager'
import type { diagnosticSummary } from './DiagnosticsService'

// IPC input, adapter logs and console messages are untrusted. Only emit closed
// vocabulary, generated timestamps, booleans and the existing system summary.
// In particular never serialize a message, path, stack, source or correlation ID.
const issues = {
  general:'其他 / 不确定', obs:'OBS 连接', live:'开播或推流', chat:'弹幕收不到',
  overlay:'挂件不显示', settings:'设置不对', migrate:'一代迁移', slow:'卡顿或闪退'
}
const areas = {
  app:'工具箱', account:'登录', room:'房间连接', chat:'弹幕', obs:'OBS', live:'开播',
  overlay:'挂件', settings:'偏好设置', migrate:'一代迁移', database:'本地存储',
  club:'桃友会', peach:'投桃', plugin:'插件', recovery:'恢复点', ui:'界面', network:'网络'
}
const screens={
  home:'首页',obs:'OBS 设置',simulation:'模拟直播',room:'房间管理',create:'创建直播',
  manage:'直播管理',skin:'皮肤',peach:'投桃',sc:'超级聊',chat:'弹幕管理',club:'桃友会',
  rescue:'故障自救',migrate:'一代迁移',settings:'系统设置',help:'帮助',plugins:'插件',unknown:''
}
const reasons = {
  type:'类型错误',range:'范围错误',syntax:'语法错误',reference:'引用错误',
  ok:'操作完成', request:'已发出请求', ready:'检查通过', fail:'操作未完成',
  deprecated:'运行环境兼容性提醒', unknown:'未分类异常', refused:'连接被拒绝', closed:'连接中断', timeout:'操作超时',
  offline:'网络不可用', port:'端口被占用', auth:'身份认证失败', permission:'没有写入权限',
  full:'磁盘空间不足', missing:'找不到文件', locked:'文件或数据库被占用', damaged:'数据读取异常',
  runtime:'界面运行异常', memory:'内存不足', unsupported:'服务协议不匹配',
  platform380008:'平台码 380008，暂时不允许开播', pending:'平台尚未确认开播',
  obsIdle:'OBS 连接成功，未推流', obsActive:'OBS 连接成功，正在推流',
  obsCheckFailed:'OBS 状态未确认', reconnect:'已请求重新连接', saved:'已保存设置',
  mark:'已记住当前设置', restore:'已恢复设置', undo:'已撤销恢复', config:'OBS 配置已核对'
}
type Area = keyof typeof areas
type Reason = keyof typeof reasons
type Row = { time:string; screen?:keyof typeof screens; session:'current'|'previous'; area:Area; level:'warn'|'error'|'info'; reason:Reason }
const values = ['ready','attention','unknown','idle','optional','running','checking','off'] as const
const labels:Record<(typeof values)[number],string> = {
  ready:'正常',attention:'需要检查',unknown:'未确认',idle:'未开播',optional:'可选',running:'推流中',checking:'检查中',off:'未开启'
}
const uniqueKeys = ['settings','overlay','room','obs','account'] as const
function allowed<T extends string>(v:unknown, set:readonly T[], fallback:T):T {
  return typeof v==='string' && (set as readonly string[]).includes(v) ? v as T : fallback
}
function known<T extends object>(set:T,v:unknown):v is keyof T {
  return typeof v==='string' && Object.hasOwn(set,v)
}
function readMap(v:unknown):Record<string,unknown> {
  return v !== null && typeof v==='object' && !Array.isArray(v) ? v as Record<string,unknown> : {}
}
function rowTime(ts:unknown,now:number):string | undefined {
  if(typeof ts!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(ts))return
  const t=Date.parse(ts)
  if(Number.isFinite(t)&&t>0&&t<=now+5000&&new Date(t).toISOString()===ts)return ts
}
function component(source:string,text:string):Area {
  if(source==='renderer-plugin')return 'plugin'
  if(/^(?:acfunDanmu|danmaku)$/i.test(source))return 'chat'
  if(/PeachGiftMonitor|投桃/i.test(source))return 'peach'
  if(/\bobs\b|websocket 5/i.test(text))return 'obs'
  if(/挂件|overlay|browser source/i.test(text))return 'overlay'
  if(/直播权限|开播|startLive\b/.test(text))return 'live'
  if(/sqlite|database|ENOSPC|EACCES|EPERM/i.test(text))return 'database'
  if(/登录|qrlogin|Startup auth|token unavailable|login failed|\bauth\b/i.test(text))return 'account'
  if(/RoomManager|直播间|弹幕连接/i.test(text))return 'room'
  if(/plugin|插件/i.test(text))return 'plugin'
  if(/TypeError|ReferenceError|renderer|SyntaxError|RangeError/i.test(text))return 'ui'
  if(/ETIMEDOUT|ECONN|ERR_NETWORK|fetch failed/i.test(text))return 'network'
  return 'app'
}
function classify(s:string):Reason {
  if(/\(electron\).{0,120}is deprecated/i.test(s))return 'deprecated'
  if(/(?:平台码|resultCode|开播失败)[\s"'：:=]*380008\b/i.test(s))return 'platform380008'
  if(/EADDRINUSE|端口被占用/i.test(s))return 'port'
  if(/ECONNREFUSED|ERR_CONNECTION_REFUSED|连接被拒绝/i.test(s))return 'refused'
  if(/ECONNRESET|EPIPE|ERR_CONNECTION_RESET|连接已断开/i.test(s))return 'closed'
  if(/ETIMEDOUT|timeout|timed out|超时/i.test(s))return 'timeout'
  if(/ENOTFOUND|ENETUNREACH|ERR_INTERNET_DISCONNECTED|fetch failed/i.test(s))return 'offline'
  if(/身份认证|登录已过期|authentication failed/i.test(s))return 'auth'
  if(/协议不匹配|5\.x 握手/.test(s))return 'unsupported'
  if(/EACCES|EPERM|写入权限|access denied/i.test(s))return 'permission'
  if(/ENOSPC|SQLITE_FULL|磁盘空间不足/i.test(s))return 'full'
  if(/ENOENT|找不到文件/i.test(s))return 'missing'
  if(/EBUSY|SQLITE_BUSY|SQLITE_LOCKED|database is locked/i.test(s))return 'locked'
  if(/SQLITE_CORRUPT|SQLITE_NOTADB|数据损坏/.test(s))return 'damaged'
  if(/out of memory|ENOMEM|heap limit/i.test(s))return 'memory'
  if(/TypeError/.test(s))return 'type'
  if(/RangeError/.test(s))return 'range'
  if(/ReferenceError/.test(s))return 'reference'
  if(/SyntaxError/.test(s))return 'syntax'
  if(/UnhandledPromiseRejection/.test(s))return 'runtime'
  return 'unknown'
}
function logRow(log:LogEntry,session:Row['session'],now:number):Row|undefined {
  if(log.level!=='error'&&log.level!=='warn')return
  const time=rowTime(log.timestamp,now)
  if(!time)return
  const source=typeof log.source==='string'?log.source.slice(0,96):''
  const raw=typeof log.message==='string'?log.message.slice(0,2048):''
  // Ignore a renderer location before classifying. Folder names can contain
  // words like "obs". Exclude two benign guest and navigation messages in older logs.
  const message=source.startsWith('renderer')?raw.replace(/^\[[^\r\n]{0,1500}:\d+\]\s*/,''):raw
  if(source==='renderer'&&/^(?:Menu changed: [\w-]+|Startup auth check failed: No token)\s*$/.test(message))return
  const combined=source+' '+message
  return {time,session,level:log.level,area:component(source,combined),reason:classify(combined)}
}
export function makeSupportReport(summary:ReturnType<typeof diagnosticSummary>, recent:LogEntry[], input:unknown, prior:LogEntry[]|null=null, now=Date.now()) {
  const ctx=readMap(input), checks=readMap(ctx.checks)
  const statuses=uniqueKeys.map(key=>({key,status:allowed(checks[key],values,'unknown')}))
  const topic=known(issues,ctx.issue)?ctx.issue:'general'
  const timeline:Row[]=[]
  const collect=(list:LogEntry[],session:Row['session'],limit:number)=>{
    const events:Row[]=[]
    for(const log of list.slice(-500)){
      const row=logRow(log,session,now)
      if(row)events.push(row)
    }
    timeline.push(...events.slice(-limit))
  }
  if(ctx.previous===true&&prior)collect(prior,'previous',40)
  collect(recent,'current',120)
  for(const raw of Array.isArray(ctx.actions)?ctx.actions.slice(-60):[]){
    const v=readMap(raw), time=rowTime(v.time,now)
    if(!time||!known(areas,v.area)||!known(reasons,v.reason))continue
    timeline.push({time,session:'current',screen:known(screens,v.screen)?v.screen:'unknown',level:allowed(v.level,['warn','error','info'] as const,'info'),area:v.area,reason:v.reason})
  }
  timeline.sort((a,b)=>a.time<b.time?-1:a.time>b.time?1:0)
  const previous=ctx.previous===true ? (prior?'included':'unavailable') : 'off'
  return {format:2,edition:'R5.2.3',generatedAt:new Date(now).toISOString(),issue:topic,previous,
    system:summary,flow:allowed(ctx.flow,['obs','portrait','manual','unknown'] as const,'unknown'),
    pace:allowed(ctx.pace,['eco','balanced','fast','unknown'] as const,'unknown'),
    channel:allowed(ctx.channel,['public','internal','host-only','unknown'] as const,'unknown'),statuses,timeline}
}

function localClock(iso:string){
  const d=new Date(iso)
  const two=(n:number)=>String(n).padStart(2,'0')
  return [d.getFullYear(),two(d.getMonth()+1),two(d.getDate())].join('-')+' '+
    [two(d.getHours()),two(d.getMinutes()),two(d.getSeconds())].join(':')+'.'+String(d.getMilliseconds()).padStart(3,'0')
}
export function readableLog(r:ReturnType<typeof makeSupportReport>) {
  const s=r.system, counts=s.recentLogCounts
  return '\uFEFF'+[
    'ACLiveFrame 故障日志  ·  '+r.edition+'  '+s.version,
    '导出时间（本机）  '+localClock(r.generatedAt)+'   / UTC '+r.generatedAt, '反馈问题  '+issues[r.issue],
    '系统  '+s.platform+' '+s.arch+'   Electron '+s.electron+'   Node '+s.node,
    '内存  可用 '+s.freeMemoryMiB+' MiB / 共 '+s.totalMemoryMiB+' MiB   逻辑处理器 '+s.cpuCount,
    '模式  '+r.channel+' / '+r.flow+' / '+r.pace,
    '当前运行最近 500 条以内   错误 '+counts.error+'   警告 '+counts.warn+'   信息 '+counts.info+'   调试 '+counts.debug,
    '', '导出时的状态（OBS 使用最近一次检测结果）',
    ...r.statuses.map(({key,status})=>areas[key]+'  '+labels[status]),
    '', '时间线（本机时间，按记录分类，仅供排查）',
    r.previous==='off'?'仅本次运行':r.previous==='included'?'含上一份运行日志的近期异常分类':'未找到可用的上一份运行日志',
    ...r.timeline.map(x=>[localClock(x.time),x.session==='previous'?'上次':'本次',x.level.toUpperCase(),x.screen?screens[x.screen]:'',areas[x.area],reasons[x.reason],'['+x.reason+']'].join('  ')),
    ...(!r.timeline.length?['暂无可识别的记录。可在问题再次出现后立即导出。']:[]),
    '', '不含原始日志、聊天内容、账号、凭据和本机路径。请单独说明遇到问题的时间和操作。',''
  ].join('\r\n')
}

// A restart can help reproduce a crash. Only read a bounded tail of a generated
// runtime log, on explicit request. No renderer-provided file path is accepted.
export async function previousWarnings(root:string,current:string):Promise<LogEntry[]|null> {
  const dir=path.join(root,'logs')
  try {
    const parent=await fs.lstat(dir)
    if(!parent.isDirectory()||parent.isSymbolicLink())return null
    const names=(await fs.readdir(dir,{withFileTypes:true})).filter(f=>f.isFile()&&
      /^runtime-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z\.log$/.test(f.name)&&f.name<current).map(f=>f.name).sort()
    const name=names.at(-1)
    if(!name)return null
    const file=path.join(dir,name)
    const stat=await fs.lstat(file)
    if(!stat.isFile()||stat.isSymbolicLink())return null
    const fd=await fs.open(file,'r')
    try{
      const size=(await fd.stat()).size, start=Math.max(size-192*1024,0)
      const buf=Buffer.alloc(size-start)
      const {bytesRead}=await fd.read(buf,0,buf.length,start)
      const lines=buf.toString('utf8',0,bytesRead).split('\n').slice(start?1:0).slice(-501)
      const found:LogEntry[]=[]
      for(const line of lines){
        const m=/^\[([^\]]{24})\] \[(WARN|ERROR)\] \[([^\]]{1,96})\] (.*)$/.exec(line)
        if(m)found.push({timestamp:m[1]!,level:m[2]==='ERROR'?'error':'warn',source:m[3]!,message:m[4]!})
      }
      return found
    }finally{await fd.close()}
  }catch{return null}
}
export async function saveSupportReport(root:string, report:ReturnType<typeof makeSupportReport>){
  const dir=path.join(root,'diagnostics')
  await fs.mkdir(dir,{recursive:true})
  const stat=await fs.lstat(dir)
  if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Invalid diagnostic folder')
  const date=localClock(report.generatedAt).slice(0,19).replace(/[-:]/g,'').replace(' ','-')
  const name='ACLiveFrame-故障日志-R5.2.3-'+date+'-'+randomUUID().slice(0,8)+'.zip'
  const dest=path.join(dir,name)
  const zip=new AdmZip()
  zip.addFile('support.log',Buffer.from(readableLog(report),'utf8'))
  zip.addFile('diagnostic-data.json',Buffer.from(JSON.stringify(report,null,2),'utf8'))
  const data=zip.toBuffer()
  const fd=await fs.open(dest,'wx',0o600)
  try {
    try{await fd.writeFile(data)}finally{await fd.close()}
  }catch(e){
    await fs.unlink(dest).catch(()=>undefined)
    throw e
  }
  return {name,path:dest,count:report.timeline.length,previous:report.previous}
}
