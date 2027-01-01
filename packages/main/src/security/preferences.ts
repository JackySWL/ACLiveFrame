import * as fs from 'node:fs'
import * as path from 'node:path'
import { randomUUID } from 'node:crypto'

const spec:Record<string, [number,number]|null>={
  'ui.minimizeToTray':null,'peachMonitor.enabled':null,'peachMonitor.pollIntervalSec':[3,60],'server.port':[1,65535]
}
export function portableSettings(input: any) {
  const out: Record<string,boolean|number>={}
  if(input && typeof input==='object')for(const [key,range] of Object.entries(spec)){
    const [a,b]=key.split('.')
    const v=input[key]??input[a]?.[b]
    if(range?Number.isInteger(v)&&v>=range[0]&&v<=range[1]:typeof v==='boolean')out[key]=v
  }
  if(!Object.keys(out).length)throw Error('没有可导入的常用偏好')
  return out
}
function zipPath(f:string){
  if(!path.isAbsolute(f)||/^[/\\]{2}/.test(f)||path.extname(f).toLowerCase()!=='.zip')throw Error('请选择本地 ZIP 文件')
}
export async function writePrefs(f:string,data:unknown){
  zipPath(f)
  const Zip=(await import('adm-zip')).default, z=new Zip()
  z.addFile('config.json',Buffer.from(JSON.stringify(portableSettings(data))))
  const tmp=f+'.'+randomUUID()+'.tmp'
  try{fs.writeFileSync(tmp,z.toBuffer(),{flag:'wx'});fs.renameSync(tmp,f)}
  finally{try{fs.unlinkSync(tmp)}catch{}}
}
export async function readPrefs(f:string){
  zipPath(f)
  const info=fs.lstatSync(f)
  if(!info.isFile()||info.size>2*1024*1024)throw Error('配置文件无效或超出 2 MB')
  const z=await (await import('unzipper')).Open.file(f)
  const entries=z.files.filter(x=>x.path==='config.json'&&x.type==='File')
  if(z.files.length>8||entries.length!==1||entries[0].uncompressedSize>1024*1024)throw Error('配置包格式异常')
  const chunks: Buffer[]=[]
  let bytes=0
  for await(const b of entries[0].stream() as any){
    bytes+=b.length
    if(bytes>1024*1024)throw Error('配置数据过大')
    chunks.push(b)
  }
  if(bytes!==entries[0].uncompressedSize)throw Error('配置内容不完整')
  return portableSettings(JSON.parse(Buffer.concat(chunks).toString('utf8')))
}
