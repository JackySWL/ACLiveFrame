'use strict'
// Only the trusted main window can use these commands. OBS, custom applets
// and the simulation have no file resolver and do not receive a media path.
const {pathToFileURL}=require('node:url')
const {LocalMusic}=require('./local-music.cjs')
const normalize=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase()
const songLabel=t=>t.title+(t.artist?' · '+t.artist:'')
const noFile='未匹配到这首歌，请检查歌名、歌手或重新选择文件夹'
const stale='点歌状态已变化，请回到点歌台重试'
class LocalPlayback{
 constructor(desk){
  this.desk=desk
  this.index=desk.engine.dir?new LocalMusic(desk.engine):null
  this.scanId=0
  this.artists=new Map()
  this.ids=new Map()
  this.rebuild()
 }
 rebuild(){
  this.ids.clear()
  this.versions=new Map()
  if(this.index?.count)for(const item of this.index.summary().tracks){
   this.ids.set(item.id,item)
   const name=normalize(item.title)
   if(!this.versions.has(name))this.versions.set(name,[])
   this.versions.get(name).push(item)
  }
  this.desk.g.localCount=this.ids.size
  this.desk.g.localRev=this.index?.revision||0
 }
 libraryChanged(){
  this.artists.clear()
  // A unique artist in the streamer's own library can disambiguate a short request.
  for(const row of this.desk.lib.items){
   const k=normalize(row.title)
   this.artists.set(k,this.artists.has(k)?null:row.artist)
  }
  this.refreshQueue()
 }
 refreshQueue(){
  const {queues,g}=this.desk
  for(const list of new Set([queues.sing,queues.music,g.songs])){
   for(const s of list)this.link(s)
  }
 }
 candidates(name){
  let title=normalize(name),artist=''
  if(!this.versions.has(title)){
   const parts=title.split(/\s*\|\s*|\s+·\s+/)
   if(parts.length!==2)return []
   ;[title,artist]=parts
  }
  const rows=this.versions.get(title)||[]
  return artist?rows.filter(t=>!t.artist||normalize(t.artist)===artist):rows
 }
 match(name,artist=''){
  if(!this.ids.size)return {}
  const k=normalize(name)
  if(!artist&&this.artists.has(k)){
   artist=this.artists.get(k)
   if(artist===null)return {localAmbiguous:this.candidates(name).length>0}
  }
  const orig=this.index.match(name,artist,'song')
  const inst=this.index.match(name,artist,'backing')
  if(orig?.artist&&inst?.artist&&normalize(orig.artist)!==normalize(inst.artist))return {localAmbiguous:true}
  const group=this.candidates(name)
  const compatible=artist?group.filter(t=>!t.artist||normalize(t.artist)===normalize(artist)):group
  return {localSong:orig?.id||'',localBacking:inst?.id||'',localAmbiguous:compatible.length>1&&compatible.some(t=>t.kind==='song'?!orig:!inst)}
 }
 link(song){
  const eligible=!song.number&&!song.lookup&&!song.trackId&&!/^https?:\/\//i.test(song.title)
  let info=eligible?this.match(song.title):{}
  const choice=this.ids.get(song.localChoice)
  if(eligible&&choice&&this.candidates(song.title).includes(choice)){
   info=this.match(choice.title,choice.artist)
   info[choice.kind==='song'?'localSong':'localBacking']=choice.id
   info.localAmbiguous=false
   song.localEdition=choice.artist||choice.title
  }else{
   delete song.localChoice
   delete song.localEdition
  }
  song.localSong=info.localSong||''
  song.localBacking=info.localBacking||''
  song.localAmbiguous=!!info.localAmbiguous
 }
 select(songId,id){
  const song=this.desk.g.songs.find(x=>x.id===songId)
  if(!song||song.status!=='待唱'||song===this.desk.g.playing||song.number||song.lookup||song.trackId)throw Error(stale)
  const track=this.ids.get(id)
  if(!track||!this.candidates(song.title).includes(track))throw Error(noFile)
  this.index.resolve(id)
  song.localChoice=id
  this.link(song)
  this.desk.touch()
 }
 chooseEntry(data){
  if(!data.localChoice)return data
  const track=this.ids.get(data.localChoice)
  if(!track)throw Error(noFile)
  const title=songLabel(track)
  if(title.length>120)throw Error('文件名过长，请缩短歌名再试')
  return {title,localChoice:track.id}
 }
 url(data){
  const song=this.desk.g.songs.find(x=>x.id===data.songId&&x.status==='待唱')
  if(!song||!['song','backing'].includes(data.kind))throw Error(stale)
  const id=data.kind==='song'?song.localSong:song.localBacking
  if(!id||id!==data.id)throw Error(noFile)
  return pathToFileURL(this.index.resolve(id)).href
 }
 async command(d,dialog,parent,valid){
  const {desk,index}=this
  if(!index||!valid())throw Error(stale)
  if(d.op==='summary')return index.summary()
  if(d.op==='versions'){
   const song=desk.g.songs.find(s=>s.id===d.songId&&s.status==='待唱')
   if(!song)throw Error(stale)
   return this.candidates(song.title)
  }
  if(d.op==='play')return this.url(d)
  if(d.op==='import'){
   if(!index.count)throw Error('请先选存放歌曲的文件夹')
   const result=desk.command('localImport')
   return {...index.summary(),added:result.added,invalid:result.invalid,duplicates:result.duplicates}
  }
  if(!['choose','clear'].includes(d.op))throw Error('请选择本地音乐操作')
  const serial=++this.scanId
  const current=()=>valid()&&serial===this.scanId&&!desk.closed
  if(d.op==='choose'){
   const pick=await dialog.showOpenDialog(parent,{title:'选择歌曲和伴奏所在的文件夹',properties:['openDirectory'],buttonLabel:'扫描这里'})
   if(!current())throw Error(stale)
   if(pick.canceled||!pick.filePaths?.[0])return
   await index.scan(pick.filePaths[0],current)
  }else index.clear()
  if(!current())throw Error(stale)
  this.rebuild()
  this.refreshQueue()
  desk.g.libraryRev++
  desk.engine.pending=new Set()
  desk.engine.signal('game')
  return index.summary()
 }
}
module.exports={LocalPlayback}
