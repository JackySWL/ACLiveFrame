'use strict'
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto')
const MAX_TRACKS=5000,MAX_ENTRIES=30000,MAX_DEPTH=12,MAX_INDEX=8*1024*1024
const media=/\.(?:mp3|wav|ogg|m4a|flac)$/i
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const key=s=>s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase()
const unsafe='请选择本机普通音乐文件夹，不支持网络路径、磁盘根目录或链接'
const changed='本地歌曲已移动或更改，请重新扫描音乐文件夹'
const cancelled='账号或模拟状态已变化，本次扫描已取消'
const limit='文件夹太大，请选择更小的音乐子目录（最多 5000 首）'
const supported=s=>!!s&&!/[<>:"|?*\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(s)&&
 !/[. ]$/.test(s)&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s)
function folderPath(raw){
 if(typeof raw!=='string'||!path.isAbsolute(raw)||/^[/\\]{2}/.test(raw)||
   (process.platform==='win32'&&!/^[a-z]:[/\\]/i.test(raw)))throw Error(unsafe)
 const root=path.parse(raw).root
 const parts=raw.slice(root.length).replace(/[/\\]+$/u,'').split(/[/\\]/)
 if(!parts.every(supported))throw Error(unsafe)
 return path.join(root,...parts)
}
const samePath=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b
// Do not trust the root recorded on disk, or a directory replaced by a junction
// since scanning. Check each segment, not just the leaf of the path.
function checkedFolder(raw,create=false){
 const dir=folderPath(raw)
 let cursor=path.parse(dir).root
 for(const segment of dir.slice(cursor.length).split(path.sep)){
  cursor=path.join(cursor,segment)
  if(create&&!fs.lstatSync(cursor,{throwIfNoEntry:false}))fs.mkdirSync(cursor)
  const st=fs.lstatSync(cursor)
  if(st.isSymbolicLink()||!st.isDirectory())throw Error(unsafe)
 }
 if(!samePath(fs.realpathSync.native(dir),dir))throw Error(unsafe)
 return dir
}
const regular=st=>st?.isFile()&&!st.isSymbolicLink()&&Number(st.nlink)===1
const stamp=st=>[st.dev,st.ino,st.size,st.mtimeNs,st.ctimeNs].join(':')
const tag=/^(伴奏(?:版)?|纯音乐(?:版)?|纯伴奏|instrumental|backing(?: track)?|karaoke|off[ -]?vocal|原唱(?:版)?|原版|original|on[ -]?vocal)$/i
function kindOf(s){
 const value=key(s)
 return !tag.test(value)?'':/^(?:原唱|原版|original|on[ -]?vocal)/.test(value)?'song':'backing'
}
function parseName(rel,folder){
 if(typeof rel!=='string'||rel.length>2048||!media.test(rel))return
 const parts=rel.split('/')
 if(parts.length>MAX_DEPTH+1||!parts.every(supported))return
 let name=parts.pop().replace(media,'').trim()
 // Keep version qualifiers (Live, remix, different covers) in the title.
 // Only a standalone, explicit suffix/prefix or folder selects a backing track.
 let kind=''
 const postfix=/\s*[\[【(（]([^【】[\]()（）]+)[\]】)）]$/u.exec(name)
 const prefix=/^[\[【(（]([^【】[\]()（）]+)[\]】)）]\s*/u.exec(name)
 const tail=/(?:\s*[-_–—]\s*|\s+)(伴奏(?:版)?|纯音乐(?:版)?|纯伴奏|instrumental|backing(?: track)?|karaoke|off[ -]?vocal|原唱(?:版)?|原版|original|on[ -]?vocal)$/i.exec(name)
 for(const mark of [postfix,prefix,tail]){
  if(mark&&kindOf(mark[1])&&mark[0].length<name.length){
   kind=kindOf(mark[1])
   name=(name.slice(0,mark.index)+name.slice(mark.index+mark[0].length)).trim()
   break
  }
 }
 if(!kind)kind=parts.reverse().map(kindOf).find(Boolean)||kindOf(path.basename(folder))||'song'
 const pair=/^(.+?)\s+[-–—]\s+(.+)$/u.exec(name)
 const title=(pair?.[2]||name).trim(),artist=(pair?.[1]||'').trim()
 if(!title)return
 return {title,artist,kind}
}
function trackOf({id,title,artist,kind}){return {id,title,artist,kind}}
function bind(map,k,row){map.set(k,map.has(k)?null:row)}
function blank(){return {folder:'',count:0,tracks:[]}}
class LocalMusic{
 constructor(engine){
  this.engine=engine
  this.dir=engine?.dir
  this.version=engine?.version
  this.revision=0
  this.generation=0
  this.install('',[])
  if(!this.active())return
  try{
   const file=this.indexFile(false)
   if(!file)return
   const data=JSON.parse(fs.readFileSync(file,'utf8'))
   if(data.version!==1||!Array.isArray(data.files)||data.files.length>MAX_TRACKS)return
   const folder=folderPath(data.folder)
   const ids=new Set()
   const rows=data.files.map(({id,rel,stamp})=>{
    const info=parseName(rel,folder)
    if(!info||typeof id!=='string'||!uuid.test(id)||ids.has(id)||typeof stamp!=='string'||stamp.length>150||!/^\d+(?::\d+){4}$/.test(stamp))throw Error()
    ids.add(id)
    return {id,rel,stamp,...info}
   })
   this.install(folder,rows)
  }catch{
   // A stale or damaged cache must never prevent startup. Keep it intact until
   // the broadcaster chooses to rescan or clear the index.
  }
 }
 active(){
  return !!this.dir&&this.engine.dir===this.dir&&this.engine.version===this.version&&
   !this.engine.simulation&&!this.engine.isSimulation&&!this.engine.memoryOnly
 }
 get count(){return this.active()?this.rows.size:0}
 indexFile(create){
  const dir=checkedFolder(this.dir,create),filename=path.join(dir,'local-music.json')
  const st=fs.lstatSync(filename,{throwIfNoEntry:false})
  if(st&&(!regular(st)||!create&&st.size>MAX_INDEX))throw Error('本地音乐索引异常，请检查账号文件夹')
  return st||create?filename:''
 }
 install(folder,rows){
  this.folder=folder
  this.rows=new Map()
  this.byTitle=new Map()
  this.byPair=new Map()
  for(const row of rows){
   this.rows.set(row.id,row)
   const name=row.kind+'\0'+key(row.title)
   bind(this.byTitle,name,row)
   bind(this.byPair,name+'\0'+key(row.artist),row)
  }
 }
 summary(){
  if(!this.active())return blank()
  return {folder:path.basename(this.folder),count:this.rows.size,tracks:Array.from(this.rows.values(),row=>{
      const track=trackOf(row)
      if(this.byPair.get(row.kind+'\0'+key(row.title)+'\0'+key(row.artist))===null)track.hint=row.rel.split('/').join(' / ')
      return track
    })}
 }
 match(title,artist='',kind='song'){
  if(!this.active()||typeof title!=='string'||typeof artist!=='string'||!['song','backing'].includes(kind)||
    !title.trim()||title.length>512||artist.length>512||/[\x00-\x1f]/.test(title+artist))return null
  let name=key(title),person=key(artist)
  if(!person&&!this.byTitle.has(kind+'\0'+name)){
   const pair=name.split(/\s*\|\s*|\s+·\s+/)
   if(pair.length===2&&pair[0]&&pair[1])[name,person]=pair
  }
  const index=kind+'\0'+name
  const unique=this.byTitle.get(index)
  // A sole uncredited track may fill a titled request with an artist. Never
  // substitute another artist or choose between two editions of a recording.
  const row=person?this.byPair.get(index+'\0'+person)||(unique?.artist===''?unique:null):unique
  return row?trackOf(row):null
 }
 resolve(id){
  if(!this.active())throw Error('模拟房间或已切换的账号不能播放本地音乐')
  const row=typeof id==='string'&&this.rows.get(id)
  if(!row)throw Error('找不到这首本地音乐，请重新选择')
  try{
   const file=path.join(this.folder,...row.rel.split('/'))
   if(path.relative(this.folder,file).split(path.sep).join('/')!==row.rel||!parseName(row.rel,this.folder))throw Error()
   checkedFolder(path.dirname(file))
   const st=fs.lstatSync(file,{bigint:true})
   if(!regular(st)||stamp(st)!==row.stamp||!samePath(fs.realpathSync.native(file),file))throw Error()
   return file
  }catch{throw Error(changed)}
 }
 async scan(folder,valid=()=>true){
  const generation=++this.generation
  const check=()=>{
   if(!this.active()||this.generation!==generation||!valid())throw Error(cancelled)
  }
  check()
  let root
  try{root=checkedFolder(folder)}catch{throw Error(unsafe)}
  const prior=new Map()
  if(root===this.folder)for(const row of this.rows.values())prior.set(row.rel,row)
  const rows=[],pending=[{dir:root,prefix:'',depth:0}]
  let visited=0
  try{
   while(pending.length){
    check()
    const {dir,prefix,depth}=pending.pop()
    checkedFolder(dir)
    const items=await fs.promises.opendir(dir)
    for await(const item of items){
     if(++visited>MAX_ENTRIES)throw Error(limit)
     check()
     if(item.isSymbolicLink()||item.name.startsWith('.')||!supported(item.name))continue
     const rel=prefix+item.name,file=path.join(dir,item.name)
     if(item.isDirectory()){
      if(depth>=MAX_DEPTH)throw Error(limit)
      pending.push({dir:file,prefix:rel+'/',depth:depth+1})
      continue
     }
     if(!item.isFile())continue
     const info=parseName(rel,root)
     if(!info)continue
     const st=await fs.promises.lstat(file,{bigint:true})
     if(!regular(st))continue
     if(rows.length>=MAX_TRACKS)throw Error(limit)
     const previous=prior.get(rel),identity=stamp(st)
     rows.push({id:previous?.stamp===identity?previous.id:randomUUID(),rel,stamp:identity,...info})
    }
   }
   checkedFolder(root)
  }catch(e){
   if([limit,cancelled,unsafe].includes(e.message))throw e
   throw Error('无法读取音乐文件夹，请检查权限后重试。原索引已保留')
  }
  check()
  if(!rows.length)throw Error('这个文件夹里没有支持的音乐，原索引已保留。请选择 MP3、WAV、OGG、M4A 或 FLAC 所在的文件夹')
  rows.sort((a,b)=>a.rel<b.rel?-1:a.rel>b.rel?1:0)
  const json=JSON.stringify({version:1,folder:root,files:rows.map(({id,rel,stamp})=>({id,rel,stamp}))})
  if(Buffer.byteLength(json)>MAX_INDEX)throw Error(limit)
  let temp,created=false
  try{
   const index=this.indexFile(true)
   temp=index+'.'+randomUUID()+'.tmp'
   check()
   fs.writeFileSync(temp,json,{flag:'wx',mode:0o600})
   created=true
   fs.renameSync(temp,index)
  }catch(e){
   if(created)try{fs.unlinkSync(temp)}catch{}
   if(e.message===cancelled)throw e
   throw Error('本地音乐索引未保存，请检查可用空间和账号文件夹权限')
  }
  this.install(root,rows)
  this.revision++
  return this.summary()
 }
 clear(){
  this.generation++
  if(!this.active())return blank()
  try{
   const file=this.indexFile(false)
   if(file)fs.unlinkSync(file)
  }catch(e){if(e.code!=='ENOENT')throw Error('索引未清空，请检查账号文件夹权限')}
  this.install('',[])
  this.revision++
  return this.summary()
 }
}
module.exports={LocalMusic}
