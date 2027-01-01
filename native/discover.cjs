'use strict'
// Discover only well-known, local v1 locations. Only main-process selections can authorize reads.
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto')
const {archiveEntries,historyInfo,stamp:stampOf,fold}=require('./legacy-input.cjs')
const names=['ACFUN直播工具箱','acfunlive-toolbox','acfun-live-toolbox']
const local=s=>typeof s==='string'&&path.isAbsolute(s)&&!/^[/\\]{2}/.test(s)
function locations({app,shell}){
 const get=k=>{try{return app.getPath(k)}catch{return ''}}
 const env=process.env
 const home=get('home'),desktop=get('desktop')
 const homes=[env.USERPROFILE,home].filter(local)
 const archiveDirs=[[get('downloads'),'下载'],[desktop,'桌面'],[get('documents'),'文档']]
 const installs=[]
 for(const dir of [env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA&&path.join(env.LOCALAPPDATA,'Programs'),desktop,path.dirname(get('exe'))]){
  if(local(dir))for(const name of names)installs.push(path.join(dir,name))
 }
 // A shortcut can point to an installation on a different drive. Never open the target.
 const start=path.join(get('appData'),'Microsoft','Windows','Start Menu','Programs')
 for(const folder of [desktop,start,path.join(start,names[0]),env.PUBLIC&&path.join(env.PUBLIC,'Desktop')]){
  if(!local(folder))continue
  try{
   const link=path.join(folder,names[0]+'.lnk')
   if(!fs.lstatSync(link,{throwIfNoEntry:false})?.isFile())continue
   const target=shell.readShortcutLink(link)?.target
   if(local(target)&&path.basename(target).toLowerCase()===names[0].toLowerCase()+'.exe')installs.push(path.dirname(target))
  }catch{}
 }
 return {homes,archiveDirs,installs}
}
const regular=(file,dir=false)=>{
 try{
  const s=fs.lstatSync(file,{throwIfNoEntry:false})
  if(s&&!s.isSymbolicLink()&&(dir?s.isDirectory():s.isFile()))return s
 }catch{}
}
function statKey(base,mode){
 if(mode==='zip')return stampOf(base)
 const main=stampOf(base)
 if(!main)return ''
 return [main,...(mode==='directory'?['config.json','peach-goal.json','recordList.json','peach-history.json','superchat.json','applets.json']:['config.json','index.vue','../package.json']).map(k=>stampOf(path.join(base,k)))].join('|')
}
function selected(file,mode){
 const m=regular(file,mode!=='zip'),stamp=statKey(file,mode)
 if(!m||!stamp)throw Error('找不到这份备份，请重新选择')
 return {file,mode,stamp,id:crypto.randomUUID(),label:'手动选择的 '+path.basename(file),modified:m.mtimeMs,hasHistory:false,appCount:0}
}
function parse(raw){
 return JSON.parse(raw.toString('utf8').replace(/^\uFEFF/,''))
}
function validProfile(data){
 if(!data||typeof data!=='object'||data.format)return false
 const s=data.config||data
 return !!(s.web?.settingOfType||s.toolBox?.settingOfType||s.toolBox?.robotSetting||
  (s.common&&typeof s.common==='object'&&(s.web||s.toolBox)&&('blackList' in s.common||'emojis' in s.common||'superChat' in s.common))||
  (s.common&&typeof s.common==='object'&&('likeList' in s.common||'emojis' in s.common||'superChat' in s.common||Array.isArray(s.common.blackList)&&Array.isArray(s.common.keywords)))||
  Array.isArray(s.web?.filter?.types)||Array.isArray(s.toolBox?.filter?.types))
}
function detect({homes=[],archiveDirs=[],installs=[]}){
 const rows=[],programs=[],seen=new Set()
 
 function add(file,mode,label){
  if(!local(file)||seen.has(path.resolve(file).toLowerCase()))return
  seen.add(path.resolve(file).toLowerCase())
  try{
   const s=regular(file,mode!=='zip')
   if(!s)return
   let modified=s.mtimeMs,info={hasHistory:false},appCount=0
   if(mode==='directory'){
    const config=path.join(file,'config.json'),stat=regular(config)
    if(!stat||stat.size>24000000||!validProfile(parse(fs.readFileSync(config))))return
    modified=stat.mtimeMs
    info=historyInfo(name=>{
     const f=path.join(file,name),s=regular(f)
     if(!s)return
     if(s.size>15e6)throw Error()
     return fs.readFileSync(f)
    })
   }else if(mode==='zip'){
    if(s.size>150*1024*1024)return
    const Zip=require('adm-zip'),list=archiveEntries(new Zip(file))
    const lookup=new Map([...list].map(([k,v])=>[fold(k),v]))
    const main=lookup.get('config.json')
    if(!main||main.header.size>24*1024*1024||!validProfile(parse(main.getData())))return
    info=historyInfo(name=>{
     const f=lookup.get(fold(name))
     if(!f)return
     if(f.header.size>15e6)throw Error()
     return f.getData()
    })
   }else{
    appCount=fs.readdirSync(file,{withFileTypes:true}).filter(d=>d.isDirectory()&&!d.isSymbolicLink()&&regular(path.join(file,d.name,'index.vue'))&&regular(path.join(file,d.name,'config.json'))).length
    if(!appCount)return
   }
   const stamp=statKey(file,mode)
   if(stamp)(mode==='apps'?programs:rows).push({id:crypto.randomUUID(),mode,file,label,modified,...info,appCount,stamp})
  }catch{} // Ignore invalid or locked files. Other profiles remain usable.
 }
 for(const base of homes.filter(local))for(const name of ['acfun-live-toolbox','.acfunlive-toolbox','acfunlive-toolbox']){
  add(path.join(base,name),'directory','本机一代配置')
 }
 for(const dir of new Set(installs.filter(local))){
  const root=path.join(dir,'resources','app')
  try{
   if(!regular(dir,true)||!regular(path.join(dir,'resources'),true)||!regular(root,true))continue
   const manifest=path.join(root,'package.json'),stat=regular(manifest)
   if(!stat||stat.size>1024*1024)continue
   const pkg=parse(fs.readFileSync(manifest))
   if(pkg.name!=='acfunlive-toolbox'||!/^1\./.test(pkg.version))continue
   add(path.join(root,'applets'),'apps','一代 '+pkg.version+' 的小程序')
   add(path.join(root,'backup.zip'),'zip','一代 '+pkg.version+' 生成的备份')
  }catch{}
 }
 for(const [dir,place] of archiveDirs){
  if(!local(dir)||!regular(dir,true))continue
  try{
   const candidates=fs.readdirSync(dir,{withFileTypes:true}).filter(f=>f.isFile()&&/^backup(?: ?\(\d{1,4}\))?\.zip$/i.test(f.name))
    .map(f=>({name:f.name,time:regular(path.join(dir,f.name))?.mtimeMs||0})).sort((a,b)=>b.time-a.time).slice(0,5)
   for(const f of candidates)add(path.join(dir,f.name),'zip',place+'里的 '+f.name)
  }catch{}
 }
 rows.sort((a,b)=>Number(a.mode!=='directory')-Number(b.mode!=='directory')||b.modified-a.modified)
 programs.sort((a,b)=>b.modified-a.modified)
 return {rows,programs}
}
function catalog(engine,found){
 const {version,roomEpoch}=engine
 const expires=Date.now()+10*60*1000
 function resolve(id,group='rows'){
  const item=found[group]?.find(i=>i.id===id)
  if(!item||engine.version!==version||engine.roomEpoch!==roomEpoch||Date.now()>expires)throw Error('选择已失效，请重新查找一代数据')
  if(!regular(item.file,item.mode!=='zip')||statKey(item.file,item.mode)!==item.stamp)throw Error('一代数据有变化，请重新查找后再导入')
  return {mode:item.mode,file:item.file}
 }
 const display=({id,mode,label,modified,hasHistory,historyIssue,appCount,file})=>({id,mode,label,modified,hasHistory,historyIssue,appCount,location:file})
 return {resolve,display:{rows:found.rows.map(display),programs:found.programs.map(display)}}
}
module.exports={locations,detect,catalog,selected}
