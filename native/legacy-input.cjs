'use strict'
// One Windows-style name lookup for discovery, review and statistics. Never
// extract a ZIP to disk, and never select two different backup roots by basename.
const fs=require('node:fs'),path=require('node:path')
const site=require('./site.cjs')
const MB=1024*1024,fold=s=>s.normalize('NFC').toLowerCase()
const stats=['peach-goal.json','peach-history.json','recordList.json']
const auxiliary=/^(?:applets|selfDanmaku|styles|images|fonts|audio|sounds|voices|node_modules|__MACOSX)$/i
const normalize=k=>k.replaceAll('\\','/').replace(/^(?:\.\/)+/,'').normalize('NFC')
function archiveEntries(zip,statsOnly=false){
 const all=zip.getEntries()
 if(all.length>5000)throw Error('压缩包内文件过多，请只选择一份备份')
 const entries=[],roots=new Map(),extra=new Map()
 for(const entry of all){
  if(entry.isDirectory)continue
  const key=normalize(entry.entryName),parts=key.split('/'),name=parts.pop()
  if(!name||/[<>:"|?*\x00-\x1f]/.test(key)||parts.length>16||parts.some(s=>!s||s==='.'||s==='..'||/^(__MACOSX|node_modules)$/i.test(s)))continue
  entries.push([key,entry])
  if(parts.some(p=>auxiliary.test(p)))continue
  const root=key.slice(0,-name.length)
  if(/^config\.json$/i.test(name))roots.set(fold(root),root)
  if(/^(?:aclive-stats|peach-goal|peach-history|recordList)\.json$/i.test(name))extra.set(fold(root),root)
 }
 const candidates=roots.size?roots:extra
 if(candidates.size>1)throw Error('压缩包里有多份一代数据，请解压后只选择其中一份数据文件夹')
 const root=candidates.values().next().value||''
 const selected=new Map(),seen=new Set()
 for(const [key,entry] of entries){
  if(!fold(key).startsWith(fold(root)))continue
  const name=key.slice(root.length),lower=fold(name)
  if(statsOnly&&!/^(aclive-stats|peach-goal|peach-history|recordList)\.json$/i.test(name))continue
  if(seen.has(lower))throw Error('压缩包里有重名文件，请重新从一代备份')
  seen.add(lower)
  selected.set(name,entry)
 }
 return selected
}
function stamp(f){
 const s=fs.lstatSync(f,{throwIfNoEntry:false})
 if(!s||s.isSymbolicLink()||(!s.isFile()&&!s.isDirectory()))return ''
 return [s.size,s.mtimeMs,s.ctimeMs,s.ino,s.isDirectory()?1:0].join(':')
}
function verify(sources){
 try{
  for(const [f,expected] of sources||[])if(stamp(f)!==expected)throw Error()
 }catch{throw Error('一代文件有变化，请先退出一代，再重新查找并核对预览')}
}
function source(file,mode,statsOnly=false){
 if(!path.isAbsolute(file)||/^[/\\]{2}/.test(file))throw Error('请先把一代备份复制到本机再导入')
 const files=new Map(),index=new Map(),watched=new Map()
 let total=0,visited=0
 const track=f=>{
  const s=stamp(f)
  if(!s)throw Error('请选择本机普通文件或文件夹')
  watched.set(f,s)
 }
 const allowed=k=>statsOnly?/^(?:peach-goal|peach-history|recordList)\.json$/i.test(k):
    mode==='apps'||/^(?:[^/]+\.json|applets\/[^/]+\.json|(?:styles|images|voices|sounds|audio|fonts|selfDanmaku)\/.+)$/i.test(k)
 function add(key,size,load){
  if(!allowed(key)||!site.valid(key,true)||key.split('/').includes('node_modules'))return
  if(/^selfdanmaku\//i.test(key))key='selfDanmaku/'+key.slice(12)
  const lowered=fold(key)
  if(index.has(lowered))throw Error('目录或 ZIP 含同名文件，无法判断来源')
  index.set(lowered,key)
  let charged=false
  files.set(key,{size,read(){
   if(!Number.isSafeInteger(size)||size<0||size>24*MB||!charged&&total+size>150*MB)throw Error('文件过大，请拆分后导入（单项 24 MB，合计 150 MB）')
   if(!charged){total+=size;charged=true}
   const buf=load()
   if(buf.length!==size)throw Error('文件发生变化，请重新预览')
   return buf
  }})
 }
 if(mode==='zip'){
  track(file)
  if(fs.statSync(file).size>150*MB)throw Error('ZIP 超过 150 MB')
  let zip
  try{zip=new (require('adm-zip'))(file)}catch{throw Error('备份无法打开，请确认已下载完整的 ZIP')}
  for(const [key,e] of archiveEntries(zip,statsOnly))add(key,e.header.size,()=>e.getData())
 }else{
  const walk=(dir,prefix='',depth=0)=>{
   if(depth>12)throw Error('子目录层级过多')
   track(dir)
   for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    if(++visited>5000)throw Error('文件太多，请直接选择一代数据目录或 applets 文件夹')
    if(entry.isSymbolicLink()||entry.name.startsWith('.')||entry.name==='node_modules')continue
    const key=prefix+entry.name,f=path.join(dir,entry.name)
    if(entry.isDirectory()){
     if(!statsOnly&&(mode==='apps'||prefix||allowed(key+'/x.json')))walk(f,key+'/',depth+1)
    }else if(entry.isFile()&&allowed(key)){
     const size=fs.lstatSync(f).size
     add(key,size,()=>{track(f);return fs.readFileSync(f)})
    }
   }
  }
  walk(file)
 }
 const lookup=k=>index.get(fold(k))
 files.get=k=>Map.prototype.get.call(files,lookup(k))
 files.has=k=>index.has(fold(k))
 files.watched=()=>[...watched]
 return files
}
function hasRecords(goal,history,records){
 return !!(Array.isArray(history)&&history.some(h=>h&&!h.isTest&&!h.test&&!String(h.dedupKey||h.key||'').startsWith('test:')&&
  Number(h.peachCount??h.count)>0&&Number(h.sendTime||h.time||h.capturedAt)>0)||
  Array.isArray(records)&&records.some(r=>r?.liveID||r?.liveId)||
  goal?.currentDate&&(Number(goal.todayRealCount)>0||Number(goal.todayGiftEvents)>0||Number(goal.todayManualOffset))||
  Array.isArray(goal?.dailyHistory)&&goal.dailyHistory.some(r=>r?.date&&(Number(r.realCount)>0||Number(r.total)>0||Number(r.giftEvents)>0||Number(r.manualOffset)))||
  Array.isArray(goal?.streamHistory)&&goal.streamHistory.some(s=>s?.id&&s.status==='ended'))
}
function historyInfo(read){
 let damaged=false
 const data=stats.map(k=>{
  try{
   const bytes=read(k)
   if(!bytes)return
   if(bytes.length>15e6)throw Error()
   return JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''))
  }catch{damaged=true}
 })
 return {hasHistory:hasRecords(...data),historyIssue:damaged}
}
module.exports={source,verify,stamp,archiveEntries,hasRecords,historyInfo,stats,fold}
