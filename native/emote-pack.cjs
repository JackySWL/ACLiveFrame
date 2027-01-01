'use strict'
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto')
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads')
const MB=1024*1024,limit=128*MB
const local=/^\/assets\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(png|jpe?g|webp|gif)$/i
function check(bytes,ext){
 const n=bytes.length
 if(!n||n>24*MB)throw Error('单张图片不能超过 24 MB')
 const head=bytes.subarray(0,12).toString('hex')
 if(!({png:head.startsWith('89504e470d0a1a0a'),jpg:head.startsWith('ffd8ff'),jpeg:head.startsWith('ffd8ff'),gif:/^47494638(37|39)61/.test(head),webp:/^52494646.{8}57454250/.test(head)})[ext])
  throw Error('图片内容和格式不符，请选 PNG、JPG、GIF 或 WebP')
}
function store(dir,files){
 if(!Array.isArray(files)||!files.length||files.length>500)throw Error('每套最多 500 个表情')
 const folder=path.join(dir,'assets')
 fs.mkdirSync(folder,{recursive:true})
 const st=fs.lstatSync(folder)
 if(!st.isDirectory()||st.isSymbolicLink())throw Error('请检查本机素材目录')
 let total=0
 const items=files.map(f=>{
  if(!(f.bytes instanceof Uint8Array)||!/^(png|jpe?g|gif|webp)$/.test(f.ext))throw Error('请选择支持的图片')
  const bytes=Buffer.from(f.bytes.buffer,f.bytes.byteOffset,f.bytes.byteLength)
  check(bytes,f.ext)
  if((total+=bytes.length)>limit)throw Error('图片总大小超过 128 MB，请分批添加')
  return {bytes,name:randomUUID()+'.'+f.ext}
 })
 const created=[]
 try{
  for(const {bytes,name} of items){
   const dest=path.join(folder,name)
   fs.writeFileSync(dest,bytes,{flag:'wx'})
   created.push(dest)
  }
  return items.map(x=>'/assets/'+x.name)
 }catch(e){for(const file of created)try{fs.unlinkSync(file)}catch{};throw e}
}
function build(dir,rows){
 if(!rows?.length||rows.length>500)throw Error('请先保存表情')
 const Zip=require('adm-zip'),zip=new Zip()
 let sum=0
 const data=rows.map(({key,value,scale},i)=>{
  const ext=local.exec(value)?.[1]
  if(!ext){
   if(/^\/assets\//i.test(value))throw Error('请先重新选择「'+key+'」的本地图片')
   return {key,scale,text:value}
  }
  const folder=path.join(dir,'assets'),f=path.join(folder,path.basename(value))
  const st=fs.lstatSync(f,{throwIfNoEntry:false})
  if(!st?.isFile()||!fs.lstatSync(folder).isDirectory()||st.size>24*MB)throw Error('请重新选择「'+key+'」的图片')
  if((sum+=st.size)>limit)throw Error('表情包超过 128 MB')
  const bytes=fs.readFileSync(f),file='images/'+i+'.'+ext
  check(bytes,ext)
  zip.addFile(file,bytes)
  return {key,scale,file}
 })
 zip.addFile('emotes.json',Buffer.from(JSON.stringify({format:'aclive-emotes-1',rows:data})))
 return zip.toBuffer()
}
function parse(file){
 if(fs.statSync(file).size>limit+4*MB)throw Error('表情压缩包过大')
 const Zip=require('adm-zip'),z=new Zip(file)
 const entries=require('./legacy-input.cjs').archiveEntries(z)
 const meta=entries.get('emotes.json')
 if(!meta||meta.header.size>2*MB)throw Error('请选择由「导出表情包」生成的 ZIP')
 const {format,rows}=JSON.parse(meta.getData().toString('utf8'))
 if(format!=='aclive-emotes-1'||!Array.isArray(rows)||!rows.length||rows.length>500)throw Error('表情包内容无效')
 let sum=0
 const files=[]
 const emotes=rows.map(x=>{
  const key=String(x.key||'').trim()
  if(!key||key.length>40)throw Error('表情关键词无效')
  const scale=Math.max(8,Math.min(200,Math.round(Number(x.scale)||48)))
  if(x.file){
   const ext=/^images\/\d{1,3}\.(png|jpg|jpeg|gif|webp)$/.exec(x.file)?.[1]
   const item=entries.get(x.file)
   if(!ext||!item||item.header.size>24*MB||(sum+=item.header.size)>limit)throw Error('表情图片缺失或过大')
   const bytes=item.getData()
   check(bytes,ext)
   return {key,scale,index:files.push({ext,bytes})-1}
  }
  if(typeof x.text!=='string'||!x.text.trim()||x.text.length>500||/^\/assets\//i.test(x.text.trim()))throw Error('无效的替换内容')
  return {key,scale,value:x.text}
 })
 return {files,emotes}
}
function run(data){
 return new Promise((resolve,reject)=>{
  const w=new Worker(__filename,{workerData:data,resourceLimits:{maxOldGenerationSizeMb:256}})
  const timeout=setTimeout(()=>{void w.terminate();reject(Error('表情处理超时，请分批上传'))},45000)
  w.once('message',r=>r.error?reject(Error(r.error)):resolve(r.value))
  w.once('error',reject)
  w.once('exit',()=>{clearTimeout(timeout);reject(Error('表情处理已中断'))})
 })
}
async function command(engine,d,dialog,win,valid){
 const dir=engine.dir,config=engine.config
 const current=()=>valid()&&dir===engine.dir&&config===engine.config
 const filters=[{name:'工具箱表情包',extensions:['zip']}]
 if(d.op==='images'){
  if(!Array.isArray(d.files)||d.files.length>50||d.files.reduce((n,f)=>n+f.bytes.byteLength,0)>48*MB)throw Error('一次最多选 50 张图片，合计 48 MB')
  return run({op:'store',dir,files:d.files})
 }
 if(d.op==='export'){
  const {canceled,filePath}=await dialog.showSaveDialog(win,{title:'仅导出已保存的表情和关键词',defaultPath:'我的弹幕表情.zip',filters})
  if(canceled||!current())return
  const buf=await run({op:'export',dir,rows:config.emotes})
  if(!current())throw Error('设置已变化，请重新导出')
  await fs.promises.writeFile(filePath,buf)
  return true
 }
 if(d.op==='import'){
  const {canceled,filePaths}=await dialog.showOpenDialog(win,{title:'选择工具箱表情包',properties:['openFile'],filters})
  if(canceled||!current())return
  const {files,emotes}=await run({op:'import',file:filePaths[0]})
  if(!current())throw Error('账号或设置已变化，请重新导入')
  if(emotes.length+(Number(d.count)||0)>500)throw Error('导入后会超过 500 个表情，请先精简')
  const urls=files.length?await run({op:'store',dir,files}):[]
  return emotes.map(({key,scale,index,value})=>({key,scale,value:value||urls[index]}))
 }
 throw Error('未知的表情操作')
}
if(!isMainThread&&require.main===module){
 const d=workerData
 try{parentPort.postMessage({value:d.op==='store'?store(d.dir,d.files):d.op==='import'?parse(d.file):build(d.dir,d.rows)})}
 catch(e){parentPort.postMessage({error:e.code?'请检查图片、文件权限和可用空间':e.message})}
}
module.exports={command,build,parse,store,check}
