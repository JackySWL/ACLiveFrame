import {clearActions,noteOperation,remember,type Probe} from './health'
import { ref, shallowRef, computed, watch, onMounted, onUnmounted } from 'vue'
import { MessagePlugin, DialogPlugin } from 'tdesign-vue-next'
const api=(window as any).electronApi
export const state=shallowRef<any>(null), assets=shallowRef<any>(null), cfg=ref<any>(null)
export const goal= computed(()=>state.value?.goal)
export const now=ref(Date.now())
type ClubActivity={kind:string,body:string,at:number}
export const clubNotes=shallowRef<ClubActivity[]>([])
export const clubToast=shallowRef<{count:number,body:string,until:number}>()
let pendingNotes:ClubActivity[]=[],noteTimer:ReturnType<typeof setTimeout>|undefined
function clearClubNotes(){
 clearTimeout(noteTimer);noteTimer=undefined;pendingNotes=[];clubNotes.value=[];clubToast.value=undefined
}
function addClubNote(data:any){
 if(!data?.body||data.version!==state.value?.version||data.epoch!==state.value?.epoch)return
 pendingNotes.push({kind:data.kind,body:data.body,at:Date.now()})
 if(pendingNotes.length>80)pendingNotes.shift()
 if(noteTimer)return
 noteTimer=setTimeout(()=>{
  noteTimer=undefined
  const items=pendingNotes.reverse()
  pendingNotes=[]
  if(!items.length||!state.value?.club?.here||!state.value.config?.club?.local)return
  clubNotes.value=items.concat(clubNotes.value).slice(0,80)
  const time=Date.now(),older=clubToast.value
  clubToast.value={body:items[0]!.body,count:Math.min(80,items.length+(older&&older.until>time?older.count:0)),until:time+3500}
 },220)
}
export const types:Record<string,string>={danmaku:'弹幕',gift:'礼物',like:'点赞',enter:'进入',follow:'关注',richText:'富文本',joinClub:'入团',shareLive:'分享'}
export const copyObj=(v:any)=>JSON.parse(JSON.stringify(v))
export const fmt=(v:number)=>v?new Date(v).toLocaleString('zh-CN',{hour12:false}):'—'
export const remaining=(v:number)=>Math.max(0,Math.ceil((v-now.value)/1000))
export const copy=async(v:string)=>{try{await navigator.clipboard.writeText(v);MessagePlugin.success('已复制')}catch{MessagePlugin.error('复制失败，请手动复制')}}
export function ask(body:string,fn:()=>any){
 const version=state.value?.version,epoch=state.value?.epoch,labId=state.value?.rehearsal?.id
 const dialog=DialogPlugin.confirm({header:'确认操作',body,confirmBtn:'确认',onConfirm:()=>{dialog.destroy();if(state.value?.version===version&&state.value?.epoch===epoch&&state.value?.rehearsal?.id===labId)void fn()},onClose:()=>dialog.destroy()})
}
function fail(e:any){MessagePlugin.error(String(e?.message||e).split('Error: ').pop()||'操作失败')}
export const stateStale=ref(false)
let rev=0,requested=false,needFull=false,needReset=false
let pendingRefresh:Promise<void>|null=null
// A recovery, an applet or another window may change the saved settings.
// Rebase untouched fields only. Leave edits in the current form in place.
function syncCleanFields(draft:any,prior:any,saved:any,depth=0){
 for(const key of Object.keys(saved)){
  if(['__proto__','prototype','constructor'].includes(key))continue
  const old=prior[key],next=saved[key]
  if(old===next)continue
  const previous=JSON.stringify(old)
  if(JSON.stringify(next)===previous)continue
  const local=draft[key]
  if(JSON.stringify(local)===previous)draft[key]=copyObj(next)
  else if(depth<2&&[local,old,next].every(x=>x&&typeof x==='object'&&!Array.isArray(x)))syncCleanFields(local,old,next,depth+1)
 }
}
export function refresh(full=true,reset=false):Promise<void>{
 requested=true
 needFull ||= full||reset||!state.value
 needReset ||= reset
 if(pendingRefresh)return pendingRefresh
 pendingRefresh=Promise.resolve().then(async()=>{
  try{
   while(requested){
    const id=rev,full=needFull,reset=needReset
    requested=needFull=needReset=false
    try{
     const result=await api.studio('state',{full})
     if(id!==rev)continue
     const changed=result.version!==state.value?.version||result.epoch!==state.value?.epoch
     if((changed||reset)&&!result.config){
      if(full)throw Error('加载账号设置失败')
      requested=needFull=needReset=true
      continue
     }
     stateStale.value=false
     if(changed&&state.value){
      if(result.version!==state.value.version)clearActions()
      clear()
     }
     if(changed||reset||!cfg.value)cfg.value=copyObj(result.config)
     else if(result.config&&state.value?.config&&result.configSerial!==state.value.configSerial){
      syncCleanFields(cfg.value,state.value.config,result.config)
     }
     if(!changed&&result.goal&&!result.goal.dailyHistory)result.goal={...state.value.goal,...result.goal}
     state.value=changed?result:{...state.value,...result}
   if((clubNotes.value.length||pendingNotes.length)&&(!state.value.club?.here||!state.value.config?.club?.local))clearClubNotes()
     if(track&&(result.rehearsal||result.games?.playing?.id!==track))stopTrack()
    }catch(e){if(id===rev){
     if(!stateStale.value){remember('app','fail','error');fail(e)}
     stateStale.value=true
    }}
   }
  }finally{pendingRefresh=null}
 })
 return pendingRefresh
}
export async function act(name:string,data:any={},success='',report?:(reason:string)=>void){
 const s=state.value
 try{
  if(!s)throw Error('请等待账号状态加载完成')
  if(name==='obs'){
   if(data.cmd!=='check'||data.report===true)resetProbe()
   data={...data,address:s.config?.obsUrl}
  }
  const payload={...data,version:s.version,epoch:s.epoch}
  const r=await api.studio(name,name==='emotes'?payload:copyObj(payload))
  if(!state.value||s.version!==state.value.version||s.epoch!==state.value.epoch)return
  noteOperation(name,data,r)
  const readOnlyZip=name==='zip'&&(data.write||r==='已取消')
  if(!readOnlyZip&&!['songDesk','localMusic','musicClient','club','emotes','migrationFind','migrationAuto','migrationPreview','migrationDrop','officialPreview','synth','music','audience','backup','managers','replay','send','clip','obs','setPace','cancelQuick','recovery'].includes(name))await refresh(name!=='game',name==='config'?!data.partial:['restore','zip','resetPrefs','migrationApply','migrationUndo'].includes(name))
  if(success&&r!=='已取消')MessagePlugin.success(success==='result'?String(r):success)
  return r
 }catch(e){
  if(s?.version===state.value?.version&&s?.epoch===state.value?.epoch){noteOperation(name,data,null,e);if(report)report(String((e as any)?.message||e).split('Error: ').pop()||'操作失败');else fail(e)}
 }
}
export const save=(value=cfg.value)=>act('config',{value},'设置已保存')
export const game=(name:string,value:any={})=>{
 if(name==='songMode'||name==='newSongSession'||name==='clearSongs')intent++
 return act('game',{name,value,labId:state.value?.rehearsal?.id})
}
export async function songDesk(op:string,data:any={}){
 const labId=state.value?.rehearsal?.id
 const result=await act('songDesk',{...data,op,labId})
 if(!['stats','library'].includes(op)&&result)await refresh(false)
 if(state.value?.rehearsal?.id===labId)return result
}
const queue:any[]=[]
let activeVoice:any=null
let busy=false,generation=0,current:HTMLAudioElement|null=null
export const obsStarted=ref(false)
const player=new Audio()
let localPlaying=false
export const musicVolume=ref(100)
watch(musicVolume,v=>{if(Number.isFinite(v))player.volume=Math.max(0,Math.min(100,v))/100})
let lines:[number,string][]=[],track='',previous=''
export const playback=ref({title:'',active:false,src:'',time:0,duration:0})
export const xfForm=ref({appID:'',apiKey:'',apiSecret:'',voiceName:'xiaoyan'})
export const obsPassword=ref('')
export const obsReport=ref<Probe|null>(null)
export const probing=ref(false)
let probeRevision=0
function resetProbe(){
 probeRevision++
 obsReport.value=null
 probing.value=false
}
// The UI polls the entire studio snapshot. Only changes to the connection
// or its owner may invalidate a check or send us back to the password prompt.
watch([()=>state.value?.version,()=>state.value?.epoch,()=>state.value?.config?.obsUrl,obsPassword],resetProbe,{flush:'sync'})
watch(()=>state.value?.config?.obsUrl,(value,old)=>{
 if(!old||!value)return
 obsPassword.value=''
 obsStarted.value=false
 if(cfg.value)cfg.value.obsUrl=value
},{flush:'sync'})
export async function probeObs(){
 if(probing.value||!state.value)return
 const revision=++probeRevision
 probing.value=true
 try{
   const result=await act('obs',{cmd:'check',password:obsPassword.value,detail:true})
   if(revision!==probeRevision)return
   if(result?.ok===true&&typeof result.active==='boolean')obsStarted.value=result.active
   obsReport.value=typeof result?.detail==='string'?{ok:result.ok===true,detail:result.detail,active:result.active,recording:result.recording,at:Date.now()}:
     {ok:false,detail:'未能连接 OBS，请稍后重新测试。',at:Date.now()}
 }finally{
   if(revision===probeRevision)probing.value=false
 }
}
let endVoice:(()=>void)|undefined,intent=0
function stopVoice(){
 queue.length=0;activeVoice=null;busy=false;generation++
 current?.pause();current=null;endVoice?.();window.speechSynthesis?.cancel()
}
function stopTrack(){
 localPlaying=false;player.onerror=null
 track='';lines=[];previous=''
 player.pause();player.removeAttribute?.('src');player.load?.()
 playback.value={title:'',active:false,src:'',time:0,duration:0}
}
function clear(){
 clearClubNotes()
 intent++;stopVoice();stopTrack();resetProbe()
 obsStarted.value=false;obsPassword.value='';xfForm.value={appID:'',apiKey:'',apiSecret:'',voiceName:'xiaoyan'}
}
export function speak(item:any){
 if(!item)return
 while(queue.length>=(state.value?.config?.voiceQueue||10))queue.shift()
 queue.push(item)
 if(!busy)void next()
}
async function next(){
 let item=queue.shift()
 const c=state.value?.config,id=generation
 if(!item||!c){busy=false;activeVoice=null;current=null;return}
 if(item.short&&activeVoice?.kind==='danmaku'&&activeVoice.uid===item.uid)item={...item,parts:[{text:item.short}]}
 busy=true;activeVoice=item
 try{
  for(const part of (item.parts||[item])){
   if(id!==generation)break
   let src=part.audio
   if(src?.startsWith('/assets/'))src=state.value.obs.base+src
   if(!src&&c.voiceMode==='xf'){src=await act('synth',{text:part.text});if(!src)continue}
   if(id!==generation)return
   await new Promise<void>((resolve,reject)=>{
     const timer=setTimeout(()=>{if(id===generation){current?.pause();window.speechSynthesis?.cancel()}resolve()},30000)
     const done=()=>{clearTimeout(timer);if(endVoice===done)endVoice=undefined;resolve()}
     endVoice=done
     if(src&&/^(https?:\/\/|data:audio\/)/.test(src)){
       current=new Audio(src);current.volume=c.volume/100;current.onended=done;current.onerror=done;current.play().catch(()=>{clearTimeout(timer);reject()})
     }else{
       const u=new SpeechSynthesisUtterance(part.text)
       u.lang='zh-CN';u.volume=c.volume/100;u.rate=c.rate
       u.voice=speechSynthesis.getVoices().find(v=>v.name===c.voice)||null
       u.onend=done;u.onerror=done;speechSynthesis.speak(u)
     }
   })
  }
 }catch{if(id===generation)MessagePlugin.error('语音播放失败，请检查系统语音和音频地址')}
 finally{if(id===generation){endVoice=undefined;void next()}}
}
export async function localMusic(op:'choose'|'clear'|'summary'|'import'){
 const s=state.value
 if(!s||s.rehearsal)return
 const result=await act('localMusic',{op})
 if(!result||state.value?.rehearsal)return
 if(op!=='summary'){
  if((op==='clear'||op==='choose')&&localPlaying){
   const playing=track
   stopTrack()
   if(playing&&state.value?.games.playing?.id===playing)await game('song',{op:'待唱',id:playing,onlyPlaying:true})
  }
  await refresh(false)
 }
 if(s.version===state.value?.version&&s.epoch===state.value?.epoch&&!state.value?.rehearsal)return result
}
export async function playLocal(song:any,kind:'song'|'backing'){
 const s=state.value
 if(!s||s.rehearsal)return
 const ticket=++intent,field=kind==='song'?'localSong':'localBacking'
 const selected=song[field]
 if(!selected){MessagePlugin.warning('这首歌还没有匹配的文件');return}
 const valid=()=>ticket===intent&&state.value?.epoch===s.epoch&&state.value?.version===s.version&&
  !state.value.rehearsal&&state.value.games.songMode===s.games.songMode&&
  state.value.games.songs.some((x:any)=>x.id===song.id&&x.status==='待唱'&&x[field]===selected)
 const url=await act('localMusic',{op:'play',kind,id:selected,songId:song.id})
 if(!valid()||typeof url!=='string'||!url.startsWith('file:///'))return
 if(!await game('song',{id:song.id,op:'播放',localId:selected,kind})||!valid()||state.value.games.playing?.id!==song.id)return
 stopTrack()
 track=song.id;localPlaying=true
 const failed=()=>{
  if(!localPlaying||track!==song.id||player.src!==url)return
  stopTrack()
  MessagePlugin.error('这份音频无法播放，请检查文件，或换成普通 MP3、WAV 再试。')
  if(state.value?.games.playing?.id===song.id&&!state.value.rehearsal)void game('song',{op:'待唱',id:song.id,onlyPlaying:true})
 }
 player.onerror=()=>{if(player.error)failed()}
 player.src=url
 playback.value={title:song.title,src:track,active:false,time:0,duration:0}
 try{await player.play()}catch(e){if((e as Error)?.name!=='AbortError')failed()}
}
export async function playSong(song:any,id?:string){
 const s=state.value,ticket=++intent
 if(s.rehearsal||s.games.songMode==='sing'){await game('song',{id:song.id,op:'播放'});return}
 const valid=()=>ticket===intent&&!state.value?.rehearsal&&state.value?.games.songMode!=='sing'&&s.epoch===state.value?.epoch&&s.version===state.value?.version
 if(song.localSong&&!song.trackId)return playLocal(song,'song')
 const direct=!song.viewer&&/^https?:\/\//.test(song.title)
 if(!s.config.songApi&&!direct){MessagePlugin.info('没有匹配的原唱。请点击歌名复制，到音乐软件搜索，或选本地音乐文件夹。');return}
 let source:any={url:song.title,lyrics:''}
 if(!direct){
  if(song.number)id=song.title
  if(!id)id=(await act('music',{cmd:'search',value:song.title}))?.[0]?.id
  if(!valid())return
  if(!id){MessagePlugin.warning('未找到歌曲');return}
  source=await act('music',{cmd:'play',value:id});if(!source)return
 }
 if(!valid()||!state.value.games.songs.some((e:any)=>e.id===song.id&&e.status==='待唱'))return
 if(!await game('song',{id:song.id,op:'播放'})||!valid()||state.value.games.playing?.id!==song.id)return
 stopTrack()
 for(const row of String(s.config.translation&&source.translation||source.lyrics||'').split(/\r?\n/)){
  const lyric=row.replace(/\[\d+:\d+(?:\.\d+)?\]/g,'').trim()
  for(const m of row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g))lines.push([Number(m[1])*60+Number(m[2]),lyric])
 }
 lines.sort((a,b)=>a[0]-b[0])
 track=song.id;player.src=source.url
 playback.value={title:song.title,src:track,active:true,time:0,duration:0}
 player.play().catch(()=>{if(valid()){playback.value.active=false;MessagePlugin.error('播放失败，请检查媒体地址')}})
}
export function toggleSong(){if(!track)return;if(player.paused)void player.play().catch(()=>MessagePlugin.error('恢复播放失败'));else player.pause()}
export function seek(v:number){if(track&&Number.isFinite(v))player.currentTime=Math.max(0,Math.min(v,Number.isFinite(player.duration)?player.duration:v))}
player.onpause=()=>playback.value.active=false
player.onplay=()=>playback.value.active=true
player.ontimeupdate=()=>{
 playback.value.time=player.currentTime;playback.value.duration=Number.isFinite(player.duration)?player.duration:0
 if(!track||!lines.length)return
 let lo=0,hi=lines.length
 while(lo<hi){const mid=(lo+hi)>>>1;if(lines[mid][0]<=player.currentTime)lo=mid+1;else hi=mid}
 const line=lines[lo-1]?.[1]||''
 if(previous!==line){previous=line;void game('lyrics',{id:track,value:line})}
}
export async function finishSong(id:string,nextId?:string,skipped=false){
 if(state.value?.rehearsal||state.value?.games.songMode==='sing')return
 if(state.value?.games.playing?.id!==id||ending===id)return
 const ticket=++intent
 ending=id
 stopTrack()
 try{if(!await game('song',{id,op:skipped?'跳过':'已唱'})||ticket!==intent)return}finally{if(ending===id)ending=''}
 const s=state.value
 if(!s||s.rehearsal||s.games.songMode==='sing')return
 const n=s.games.songs.find((x:any)=>nextId?x.id===nextId:x.status==='待唱'&&!x.lookup&&canPlay(x,s))
 if(n&&(s.config.autoNext||nextId))void playSong(n,n.trackId)
 else if(!n&&s.config.randomIdle&&s.config.autoNext)void randomTrack()
}
export async function randomTrack(){
 const s=state.value,a=s.config.playlist,ticket=++intent
 if(s.rehearsal||s.games.songMode==='sing')return
 if(!a.length||!s.config.songApi){MessagePlugin.warning('请先保存音乐服务与备用歌单');return}
 const song=a[Math.floor(Math.random()*a.length)]
 const title=song.title+' · '+(song.artist||'歌单')
 if(!await game('addSong',{id:song.id,title,name:'备用歌单'})||ticket!==intent||state.value?.epoch!==s.epoch)return
 const entry=state.value.games.songs.find((x:any)=>x.title===title&&x.status==='待唱')
 if(entry)await playSong(entry,song.id)
}
player.onended=()=>{
 if(!track||!player.ended)return
 if(state.value?.games.songMode==='sing'){stopTrack();return}
 void finishSong(track)
}
const canPlay=(song:any,s:any)=>(!!s.config.songApi&&!song.localAmbiguous)||!!song.localSong||(!song.viewer&&/^https?:\/\//i.test(song.title))
let loading=false,ending=''
export function useStudio(){
 let off:any,tick:any,refreshTimer:any,disposed=false
 onMounted(async()=>{
   if(!api?.studio||location.search.includes('windowId='))return
   try{
    off=api.onStudio((type:string,data:any)=>{
      if(type==='owner'){rev++;clearActions();clear();state.value=null;cfg.value=null;void refresh(true,true);return}
      if(type==='clear'){rev++;clear();void refresh(true,true);return}
      if(type==='stopVoice'){stopVoice();return}
      if(type==='arrival')MessagePlugin.info('特别关心的 '+data+' 进入了直播间')
    if(type==='clubHost'){addClubNote(data);return}
      if(type==='speak'){if(data.version===state.value?.version&&data.epoch===state.value?.epoch)speak(data);return}
      if(type==='skip'&&data.epoch===state.value?.epoch&&data.id===state.value?.games.playing?.id)void finishSong(data.id,data.nextId,true)
      if(type==='autoplay'&&data.epoch===state.value?.epoch&&!loading){
        loading=true
        void refresh(false).then(async()=>{const song=state.value?.games.songs.find((x:any)=>x.status==='待唱'&&!x.lookup&&canPlay(x,state.value));if(song&&!state.value?.rehearsal&&state.value?.games.songMode!=='sing'&&data.epoch===state.value.epoch&&!state.value.games.playing)await playSong(song,song.trackId)}).finally(()=>{loading=false})
      }
      if(type==='error'){remember('app','fail','error');fail(data)}
      if(type==='refresh')void refresh(data)
    })
    assets.value=await api.studio('assets')
    if(disposed)return
    await refresh()
    if(disposed)return
    tick=setInterval(()=>{now.value=Date.now()},500)
    refreshTimer=setInterval(()=>refresh(false),3500)
   }catch(e){fail(e)}
 })
 onUnmounted(()=>{disposed=true;off?.();clearInterval(tick);clearInterval(refreshTimer);clearClubNotes()})
}

export function download(name:string,data:any){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
