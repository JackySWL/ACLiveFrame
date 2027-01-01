'use strict'
// Only these three per-account files may be replaced together. The marker is
// removed last. If Windows exits halfway through, reopen the pre-import set.
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto')
const files=new Map([['settings.json','.new'],['peach-goal.json','.tmp'],['history.json','.new']])
const marker='.import-pending.json'
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const asset=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:png|jpe?g|gif|webp|ttf|otf|woff2?|mp3|wav|ogg)$/
const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false})
function regular(file){
 const s=stat(file)
 if(s&&(!s.isFile()||s.isSymbolicLink()))throw Error('保存位置不是普通文件，请检查数据目录')
 return s
}
function folder(dir){
 fs.mkdirSync(dir,{recursive:true})
 const s=stat(dir)
 if(!s?.isDirectory()||s.isSymbolicLink())throw Error('请选择本机普通文件夹保存设置和素材')
}
function erase(file){try{if(regular(file))fs.unlinkSync(file)}catch{}}
function create(file,bytes){
 const fd=fs.openSync(file,'wx')
 try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd)}
 catch(e){try{fs.closeSync(fd)}finally{erase(file)}throw e}
 fs.closeSync(fd)
}
function mediaWrite(dir,media,created){
 if(!media?.length)return
 const folderName=path.join(dir,'assets')
 folder(folderName)
 for(const [name,bytes] of media){
  if(!asset.test(name)||!(bytes instanceof Uint8Array)||bytes.byteLength>24*1024*1024)throw Error('素材格式或大小不支持')
  const dest=path.join(folderName,name)
  const existing=regular(dest)
  if(existing){
   if(existing.size!==bytes.length||!fs.readFileSync(dest).equals(bytes))throw Error('本机有同名但内容不同的素材，未覆盖原文件')
   continue
  }
  create(dest,bytes)
  created.push(dest)
 }
}
function paths(dir,id,name,v=2){
 const f=path.join(dir,name),backup=path.join(dir,'.import-'+id+'-'+name)
 // Ordinary saves own the shared .new/.tmp names. A crash before the
 // journal exists must never block the next import or consume a draft.
 return {f,tmp:v===2?backup+'.stage':f+files.get(name),backup,recover:backup+'.restore'}
}
function snapshot(dir,id,at,failed=false){
 if(!uuid.test(id)||!Number.isSafeInteger(at)||at<=0)throw Error('恢复时间无效')
 return path.join(dir,(failed?'before-transition-failed-':'before-transition-')+at+'-'+id+'.json')
}
function recover(dir){
 const flag=path.join(dir,marker),entry=regular(flag)
 if(!entry)return false
 if(entry.size>1024||fs.lstatSync(dir).isSymbolicLink())throw Error('恢复标记无效')
 const {id,original,v=1,undoAt}=JSON.parse(fs.readFileSync(flag,'utf8'))
 if((v!==1&&v!==2)||typeof id!=='string'||!uuid.test(id)||!Array.isArray(original)||!original.length||original.length>files.size||
    !original.every(x=>Array.isArray(x)&&files.has(x[0])&&typeof x[1]==='boolean')||
    new Set(original.map(x=>x[0])).size!==original.length)throw Error('恢复清单无效')
 const undone=v===2&&undoAt!==undefined?snapshot(dir,id,undoAt):null
 const rows=original.map(([name,existed])=>({...paths(dir,id,name,v),existed})).filter(({tmp})=>!regular(tmp))
 // Verify and stage *all* old files before reverting any replacement.
 for(const {f,tmp,backup,recover,existed} of rows){
  regular(f);regular(tmp)
  if(!existed)continue
  if(!regular(backup))throw Error('恢复副本缺失')
  erase(recover)
  fs.copyFileSync(backup,recover,fs.constants.COPYFILE_EXCL)
 }
 for(const {f,recover,existed} of rows){
  if(existed)fs.renameSync(recover,f)
  else if(regular(f))fs.unlinkSync(f)
 }
 // Hide exactly this attempt's undo snapshot, including after a crash.
 if(undone&&regular(undone)){
  const retained=snapshot(dir,id,undoAt,true)
  if(stat(retained))throw Error('恢复副本重名')
  fs.renameSync(undone,retained)
 }
 fs.unlinkSync(flag)
 for(const [name] of original){const {tmp,backup}=paths(dir,id,name,v);erase(tmp);erase(backup)}
 return true
}
function lock(engine){
 engine.error='上一次导入还没有完全恢复。请关闭占用文件的程序，检查磁盘和目录权限后重启工具箱。'
 engine.blockedFiles.add('settings');engine.blockedFiles.add('history')
 engine.goal?.pauseWrites(engine.error)
}
function write(engine,changes,media=[],undo,stats){
 const dir=engine.dir,id=undo?undo.id:randomUUID(),flag=path.join(dir,marker)
 const point=undo?snapshot(dir,id,undo.at):null
 const fallback=undo?snapshot(dir,id,undo.at,true):null
 const original=[],created=[],temporary=[]
 let marked=false
 folder(dir)
 if(stat(flag))throw Error('上一次导入尚未恢复，请重启工具箱后再试')
 try{
  // Keep an offline copy even for a rejected write. Failed attempts must
  // never replace the Undo button's most recent completed transaction.
  if(point)create(fallback,JSON.stringify(undo.value))
  for(const [name,value] of Object.entries(changes)){
   if(!files.has(name))throw Error('不支持的数据类型')
   const {f,tmp,backup}=paths(dir,id,name)
   const normal=stat(f+files.get(name))
   if(normal&&(!normal.isFile()||normal.isSymbolicLink()))throw Error('没有完成导入，原数据已保留。请检查保存目录或临时文件占用。')
   const existed=!!regular(f)
   original.push([name,existed])
   create(tmp,JSON.stringify(value));temporary.push(tmp)
   if(existed){
    fs.copyFileSync(f,backup,fs.constants.COPYFILE_EXCL)
    temporary.push(backup)
   }
  }
  if(!original.length){mediaWrite(dir,media,created);return}
  if(point&&stat(point))throw Error('已有同名快照，请重试')
  const flagTemp=flag+'.'+id
  create(flagTemp,JSON.stringify({v:2,id,original,undoAt:undo?.at}));temporary.push(flagTemp)
  fs.renameSync(flagTemp,flag);marked=true
  // A new restore point may become visible only once we can roll it back.
  if(point)fs.renameSync(fallback,point)
  if(stats){
   const prior=path.join(dir,'before-import-'+Date.now()+'-'+id+'.json')
   create(prior,JSON.stringify(stats));created.push(prior)
  }
  mediaWrite(dir,media,created)
  for(const [name] of original){
   const {f,tmp}=paths(dir,id,name)
   fs.renameSync(tmp,f)
  }
  fs.unlinkSync(flag);marked=false
 }catch(e){
  if(marked){
   try{recover(dir);marked=false}catch{lock(engine);throw Error(engine.error)}
  }
  for(const file of created)erase(file)
  if(e.code)throw Error('没有完成导入，原数据已保留。请检查磁盘剩余空间、文件占用和写入权限。')
  throw e
 }finally{
  if(!marked)for(const file of temporary)erase(file)
 }
}
function apply(engine,{config,goal,media=[],history},undo){
 if(engine.goal.writeError||config&&engine.blockedFiles.has('settings')||
    history&&(engine.blockedFiles.has('history')||engine.historyRetry))throw Error('当前数据无法安全保存，请检查目录权限后重试')
 const cfg=config?engine.prepareUpdate(config):null
 const changes={}
 if(cfg)changes['settings.json']=cfg
 const draft=goal||history?engine.goal.draftImport():null
 if(goal)draft.updateConfig(goal)
 let next,stats
 if(history){
  const archive=require('./archive.cjs')
  next=archive.prepare(engine,history,draft)
  if(next.changed){
   stats=archive.archive(engine)
   changes['history.json']=next.meta
  }
 }
 if(goal||next?.goalChanged)changes['peach-goal.json']=draft.exportArchive()
 if(Object.keys(changes).length||media.length)write(engine,changes,media,undo,stats)
 if(changes['peach-goal.json'])engine.goal.acceptImport(draft)
 if(next?.changed){engine.meta=next.meta;engine.seen=next.dedup}
 if(cfg)engine.acceptUpdate(cfg)
 if(goal||next?.changed)engine.signal('goal')
 return {message:next?.message}
}
module.exports={recover,lock,write,apply}
