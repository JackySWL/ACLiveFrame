'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {settings}=require('./engine.cjs')
const {migrate}=require('./services.cjs')
const {archiveEntries,fold}=require('./legacy-input.cjs')
const MB=1024*1024
const link=/\/assets\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:png|jpe?g|webp|gif|ttf|otf|woff2?|mp3|wav|ogg))(?=$|[^a-zA-Z0-9._-])/gi
function portable(engine){return {format:'aclive-native-1',config:engine.config,goal:engine.goal.getLiveSnapshot().config}}
function pack(Zip,engine,current=portable(engine)){
 const zip=new Zip(),src=JSON.stringify(current)
 const entries=new Set([...src.matchAll(link)].map(x=>x[1]))
 const dir=path.join(engine.dir,'assets')
 let size=Buffer.byteLength(src)
 if(size>24*MB||entries.size>=5000)throw Error('设置或素材数量超过备份上限，请先精简后再导出')
 zip.addFile('config.json',Buffer.from(src))
 if(entries.size){
  const parent=fs.lstatSync(dir,{throwIfNoEntry:false})
  if(!parent?.isDirectory()||parent.isSymbolicLink())throw Error('未找到本机素材文件夹，请先检查已保存的图片和音效')
 }
 for(const name of entries){
  const file=path.join(dir,name),s=fs.lstatSync(file,{throwIfNoEntry:false})
  if(!s?.isFile()||s.isSymbolicLink()||s.size>24*MB)throw Error('备份缺少可读取的本机素材，请先检查或重新选择图片、字体及音效')
  if((size+=s.size)>300*MB)throw Error('备份解压后超过 300 MB，请减少素材')
  zip.addFile('assets/'+name,fs.readFileSync(file))
 }
 return zip
}
function prepare(Zip,engine,file,{web=false,current=portable(engine)}={}){
 if(fs.statSync(file).size>150*MB)throw Error('备份文件超过 150 MB')
 const files=new Map([...archiveEntries(new Zip(file))].map(([k,f])=>[fold(k),f]))
 const main=files.get('config.json')
 if(!main||main.header.size>24*MB)throw Error('未找到有效的 config.json')
 let input
 try{input=JSON.parse(main.getData().toString('utf8').replace(/^\uFEFF/,''))}
 catch{throw Error('备份中的 config.json 无法读取，请重新备份')}
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('这份设置格式无效')
 if(!input.format){
  const r=require('./transition.cjs').plan({file,mode:'zip',current,overwrite:true,web})
  if(!r.preview.canApply&&r.preview.notes.length)throw Error('没有可直接导入的偏好，请到「从一代迁移」核对备份')
  return r
 }
 if(input.format!=='aclive-native-1'||!input.config||typeof input.config!=='object'||Array.isArray(input.config))throw Error('不支持此备份格式')
 const r=migrate(input,current.config),media=[],mapped=new Map()
 // Only a referenced asset in this profile's own assets/ subfolder qualifies.
 // Same basenames elsewhere in the archive are never substituted.
 let total=main.header.size
 const src=JSON.stringify(r.config),original=new Set([...JSON.stringify(input.config).matchAll(link)].map(x=>x[0]))
 const cfg=src.replace(link,(match,name)=>{
  if(!original.has(match))return match
  if(mapped.has(name))return mapped.get(name)
  const f=files.get('assets/'+fold(name))
  if(!f||f.header.size>24*MB)throw Error('备份中的图片、字体或音效不完整，原设置已保留')
  if((total+=f.header.size)>300*MB)throw Error('备份解压后过大')
  const dest=crypto.randomUUID()+path.extname(name).toLowerCase()
  const bytes=f.getData()
  if(bytes.length!==f.header.size)throw Error('素材文件不完整')
  media.push([dest,bytes])
  mapped.set(name,'/assets/'+dest)
  return mapped.get(name)
 })
 return {config:settings(JSON.parse(cfg)),goal:r.goal,media}
}
function fromJson(current,input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('请选择有效的设置备份')
 if(input.format){
  if(input.format!=='aclive-native-1'||!input.config||typeof input.config!=='object'||Array.isArray(input.config))throw Error('不支持此备份格式')
  return {...migrate(input,current.config),media:[]}
 }
 return require('./transition.cjs').plan({mode:'json',json:input,current,overwrite:true,web:true})
}
function unpack(Zip,engine,file){
 // Backwards-compatible API for trusted local files. The UI uses prepare +
 // commit, so disk writes occur only after final account and live checks.
 const r=prepare(Zip,engine,file,{web:true})
 require('./import-store.cjs').write(engine,{},r.media)
 return {config:r.config,goal:r.goal}
}
module.exports={pack,unpack,prepare,portable,fromJson}
