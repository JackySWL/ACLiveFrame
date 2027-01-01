'use strict'
const {randomUUID,randomInt}=require('node:crypto')
const {LocalPlayback}=require('./local-playback.cjs')
const MAX=5000,HISTORY=10000
const key=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase()
const valid=(v,n)=>typeof v==='string'&&v.length<=n&&!/[|｜\u0000-\u001f\u007f\ufffd]/.test(v)
const itemKey=item=>key(item.title)+'\0'+key(item.artist)
const makeIndex=items=>{
 const titles=new Set(),versions=new Set()
 for(const row of items){titles.add(key(row.title));versions.add(itemKey(row))}
 return {titles,versions}
}
// Title alone matches all versions. An explicit artist must match that version
// or a title-only entry. Keep the index immutable during asynchronous searches.
function includes(index,name,artist=''){
 let title=key(name)
 if(!artist&&index.titles.has(title))return true
 if(!artist){
  const parts=title.split(/\s*\|\s*|\s+·\s+/)
  if(parts.length!==2)return false
  ;[title,artist]=parts
 }
 return index.versions.has(title+'\0'+key(artist))||index.versions.has(title+'\0')
}
function importRows(data,manual){
 if(manual){
  const title=String(data.title??'').trim(),artist=String(data.artist??'').trim()
  if(!valid(title,80)||!title||!valid(artist,36))throw Error('请填 1–80 字的歌名，歌手可留空，最长 36 字。内容不含竖线或换行。')
  return [{title,artist}]
 }
 if(typeof data.text!=='string'||Buffer.byteLength(data.text)>1048576)throw Error('请选择不超过 1 MB 的 TXT 文件')
 if(/[\u0000\ufffd]/.test(data.text))throw Error('文件有乱码，请用记事本另存为 UTF-8 文本后重试')
 const result=[]
 for(const [i,line] of data.text.replace(/^\uFEFF/,'').split(/\r\n|\r|\n/).entries()){
  if(!line.trim())continue
  if(result.length>=MAX)throw Error('一次最多导入 5000 首，请分批导入')
  const parts=line.split(/[|｜]/).map(x=>x.trim()),[title,artist='']=parts
  result.push(parts.length>2||!title||!valid(title,80)||!valid(artist,36)?{invalid:i+1}:{title,artist})
 }
 if(!result.length)throw Error('文件里没有歌曲。请先填写歌名，每首占一行。')
 return result
}
const blankLibrary=()=>({mode:'music',only:false,show:false,items:[]})
const blankQueues=()=>({sing:[],music:[]})
const playingStatus=mode=>mode==='sing'?'演唱中':'播放中'
class SongDesk {
 constructor(engine,read,save){
  this.engine=engine
  this.g=engine.games
  this.save=save
  this.lib=blankLibrary()
  this.queues=blankQueues()
  this.rows=[]
  this.since=Date.now()
  this.omitted=0
  this.live=''
  this.g.libraryRev=this.g.statsRev=0
  if(engine.dir){
   this.file=engine.file('song-library')
   this.sessionFile=engine.file('song-session-'+(engine.room||'guest'))
   try{
    const lib=read(this.file,blankLibrary())
    if(!Array.isArray(lib.items)||lib.items.length>MAX||lib.items.some(x=>!x?.title||!valid(x.title,80)||!valid(x.artist,36)||typeof x.id!=='string'))throw Error()
    this.lib=lib
   }catch{this.libraryError='曲库文件读取失败，已保护原文件，请检查文件后重启';engine.error=this.libraryError}
   try{
    const r=read(this.sessionFile,null)
    if(r){
     if(!Array.isArray(r.rows)||!Array.isArray(r.queues?.music)||!Array.isArray(r.queues?.sing)||!Number.isFinite(r.since))throw Error()
     for(const mode of ['sing','music']){
      if(r.queues[mode].some(x=>!x||typeof x.title!=='string'||!Array.isArray(x.uids)||!Array.isArray(x.users)))throw Error()
     }
     if(r.rows.some(x=>typeof x?.title!=='string'||typeof x.name!=='string'))throw Error()
     this.live=String(r.live||'')
     this.since=r.since
     this.omitted=Number(r.omitted)||0
     this.rows=r.rows.slice(-HISTORY)
     this.queues=r.queues
     // Restoring never starts playback or enables acceptance.
     for(const row of this.rows){
      if(row.status===playingStatus(row.mode))row.status='待唱'
      if(row.status==='处理中'){row.status='未入队';row.reason='请求中断'}
     }
    }
   }catch{this.sessionError='本场点歌记录读取失败，已保护原文件，请备份后重试';engine.error=this.sessionError}
  }
  this.local=new LocalPlayback(this)
  this.applyLibrary(this.lib)
  this.g.songs=this.queues[this.g.songMode]
 }
 applyLibrary(lib){
  this.lib=lib
  const changed=this.index?.source!==lib.items
  if(changed){this.index={...makeIndex(lib.items),source:lib.items};this.local.libraryChanged()}
  Object.assign(this.g,{songMode:lib.mode==='sing'?'sing':'music',libraryOnly:!!lib.only,showRequester:!!lib.show})
  this.g.libraryRev++
 }
 seed(other){
  if(this.file||!other)return
  this.applyLibrary(structuredClone(other.lib))
  this.g.songs=this.queues[this.g.songMode]
 }
 store(lib){
  if(this.libraryError)throw Error(this.libraryError)
  if(this.file){try{this.save(this.file,lib)}catch{throw Error('本次未保存，请检查可用磁盘空间和文件夹写入权限')}}
  this.applyLibrary(lib)
 }
 library(){
  const recent=new Set(this.lib.items.filter(x=>x.manual).slice(-3).map(x=>x.id))
  return this.lib.items.map(({id,title,artist})=>({id,title,artist,fresh:recent.has(id),...this.local.match(title,artist)})).reverse()
 }
 command(op,d={}){
  if(op==='stats')return {since:this.since,omitted:this.omitted,rows:this.rows.map(({songId,...row})=>row).reverse()}
  if(this.libraryError)throw Error(this.libraryError)
  if(op==='library')return {items:this.library()}
  const result={added:0,duplicates:0,invalid:0,invalidLines:[],removed:0}
  let items=this.lib.items.slice()
  if(op==='remove'){
   items=items.filter(x=>x.id!==d.id)
   result.removed=this.lib.items.length-items.length
  }else if(op==='manual'||op==='import'||op==='localImport'){
   const manual=op==='manual',seen=new Set(items.map(itemKey))
   const local=op==='localImport'
   const rows=local?this.local.index.summary().tracks:importRows(d,manual)
   // Do not erase hand-entered names or promote a scanned file to NEW.
   const hasArtist=new Set(local?rows.filter(x=>x.artist).map(x=>key(x.title)):[])
   for(const entry of rows){
    if(local&&(!valid(entry.title,80)||!valid(entry.artist,36))){result.invalid++;continue}
    const row=local?{title:entry.title,artist:entry.artist}:entry
    if(local&&(!row.artist&&hasArtist.has(key(row.title))||includes(this.index,row.title,row.artist))){result.duplicates++;continue}
    if(row.invalid){result.invalid++;if(result.invalidLines.length<20)result.invalidLines.push(row.invalid);continue}
    const tag=itemKey(row)
    if(seen.has(tag)){result.duplicates++;continue}
    if(items.length>=MAX)throw Error('曲库最多 5000 首，这次没有写入。请先移除部分歌曲。')
    seen.add(tag)
    items.push({id:randomUUID(),...row,manual})
    result.added++
   }
  }else throw Error('请选择曲库操作')
  if(result.added||result.removed){this.store({...this.lib,items});this.engine.signal('game')}
  return {...result,items:this.library()}
 }
 contains(title,artist){return includes(this.index,title,artist)}
 record(title,x,number=false){
  const row={id:randomUUID(),at:Date.now(),title:title.slice(0,120),name:String(x.name||'观众').slice(0,60),
   mode:this.g.songMode,outside:number||!this.contains(title),status:'处理中',reason:''}
  this.rows.push(row)
  if(this.rows.length>HISTORY){this.rows.shift();this.omitted++}
  this.touch()
  return row
 }
 reject(row,reason){
  if(!row||row.status!=='处理中')return
  row.status='未入队'
  row.reason=reason
  this.touch()
 }
 link(song,row){
  if(row){row.songId=song.id;row.status='待唱'}
  this.touch()
 }
 status(song,status){
  if(!song)return
  if(status==='已唱'&&this.g.songMode==='music')status='已播放'
  for(const row of this.rows)if(row.songId===song.id)row.status=status
  this.touch()
 }
 close(){this.flush();this.closed=true}
 touch(){
  if(this.closed)return
  this.g.statsRev++
  if(!this.sessionFile||this.sessionError)return
  this.dirty=true
  if(!this.timeout)this.timeout=setTimeout(()=>this.flush(),1000).unref()
 }
 sync(){this.queues[this.g.songMode]=this.g.songs}
 flush(){
  clearTimeout(this.timeout);this.timeout=null
  if(!this.dirty||this.sessionError)return
  this.sync()
  try{
   const {live,since,omitted,rows,queues}=this
   this.save(this.sessionFile,{live,since,omitted,rows,queues})
   this.dirty=false
  }catch{this.engine.error='点歌记录保存失败，请检查磁盘并导出本场统计'}
 }
 resetPlayer(){
  this.engine.pending=new Set()
  Object.assign(this.g,{playing:null,lyrics:'',lyricsIndex:0,matches:[],result:''})
 }
 switchMode(mode){
  if(!['sing','music'].includes(mode))throw Error('请选择点歌模式')
  if(this.g.songMode===mode)return
  this.sync()
  this.store({...this.lib,mode})
  if(this.g.playing)this.status(this.g.playing,'待唱')
  this.resetPlayer()
  this.g.accept=false
  this.g.feedback=false
  this.g.songs=this.queues[mode]
  this.touch()
 }
 setOption(key,enabled){
  this.store({...this.lib,[key]:!!enabled})
  if(key==='only')this.engine.pending=new Set()
 }
 randomWaiting(){
  const g=this.g,choices=g.songs.filter(x=>x!==g.playing&&x.status==='待唱'&&!x.lookup)
  if(!choices.length)throw Error('还没有等待中的歌曲')
  const first=choices[randomInt(choices.length)]
  g.songs=[first,...g.songs.filter(x=>x!==first)]
  this.touch()
 }
 clear(all=false){
  const g=this.g
  for(const row of this.rows){
   if(!all&&row.mode!==g.songMode)continue
   if(['待唱','播放中','演唱中'].includes(row.status))row.status='已移除'
   else if(row.status==='处理中')this.reject(row,'队列已清空')
  }
  this.resetPlayer()
  if(all)this.queues=blankQueues()
  g.songs=this.queues[g.songMode]=[]
  if(all||g.songMode==='music'){this.engine.credits.clear();this.engine.skipped=0}
  this.engine.cooldown.clear()
  this.touch()
 }
 session(id){
  if(!id||id===this.live)return
  // First connection preserves queue preparation. A different live ID starts a fresh show.
  if(this.live)this.restart(id)
  else{this.live=id;this.touch()}
 }
 restart(id=''){
  this.clear(true)
  this.rows=[]
  this.omitted=0
  this.since=Date.now()
  this.live=id
  this.g.feedback=false
  this.touch()
  this.flush()
 }
}
module.exports={SongDesk,includes,key}
