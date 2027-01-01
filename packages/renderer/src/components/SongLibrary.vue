<template>
 <section class="st-box" data-song-library>
  <div class="st-head">
   <h3>主播个人曲库 <small>{{items.length}} / 5000 首</small></h3>
   <label class="st-row"><t-switch data-song-only :value="!!g.libraryOnly" @change="(enabled:boolean)=>game('libraryOnly',{enabled})"/>只接曲库内的歌</label>
  </div>
  <p v-if="lab">彩排副本 · 不影响正式曲库</p>
  <p v-else-if="!state.owner">游客曲库 · 可先导出 TXT，登录后再导入。</p>
  <p v-if="g.libraryOnly">两个模式都会拦下库外点歌，统计仍保留。</p>
  <SongLocal v-if="!lab" @changed="refresh"/>
  <div class="st-head">
   <strong>已有歌名清单？</strong>
   <div class="st-row">
    <input ref="picker" hidden type="file" accept=".txt,text/plain" data-song-file @change="importFile"/>
    <t-button data-song-import :disabled="busy" variant="outline" theme="primary" @click="picker?.click()">一键导入 TXT</t-button>
    <t-button data-song-template variant="outline" @click="templateFile">下载模板</t-button>
    <t-button data-song-backup :disabled="busy||!items.length" variant="text" @click="backup">导出曲库 TXT</t-button>
   </div>
  </div>
  <details><summary>TXT 怎么写？</summary>
   <div class="song-import">
    <b>月亮来信<br/>山海之间 | 小桃同学</b>
    <p>每行一首，歌手可省略。歌名最多 80 字，歌手最多 36 字。<br/>每份最多 5000 行、1 MB，自动跳过空行和重复歌曲。</p>
   </div>
  </details>
  <div class="st-row">
   <strong>手动添加</strong>
   <t-input class="grow" data-song-title v-model="title" placeholder="歌名（必填）" :disabled="busy" @enter="manual"/>
   <t-input class="grow" data-song-artist v-model="artist" placeholder="歌手（选填）" :disabled="busy" @enter="manual"/>
   <t-button data-song-manual :disabled="busy||!title.trim()" @click="manual">添加到曲库</t-button>
  </div>
  <p>近期手动添加的 3 首标为 <b class="new">NEW</b>。</p>
  <div v-if="note" role="status" data-song-result :class="['notice',{warn}]">{{note}}</div>
  <div class="st-head">
   <t-input class="grow" v-model="filter" data-song-search clearable placeholder="搜索歌名或歌手"/>
   <span class="muted" v-if="filter">找到 {{filtered.length}} 首</span>
   <t-button v-if="failed" variant="outline" @click="refresh">重新读取</t-button>
  </div>
  <p v-if="!visible.length">{{failed?'曲库读取失败，请重试。':filter?'没有找到这首歌。':'曲库还是空的。试试添加第一首拿手歌吧。'}}</p>
  <div v-else class="st-list">
   <div class="st-line" v-for="x in visible" :key="x.id" data-song-entry>
    <span class="grow">{{x.title}} <b v-if="x.fresh" class="new" data-song-new>NEW</b> <small>{{x.artist}}</small></span>
    <span class="matches" v-if="!lab">
     <t-tag v-if="x.localSong" data-local-song theme="primary" variant="light">原唱</t-tag>
     <t-tag v-if="x.localBacking" data-local-backing theme="success" variant="light">伴奏</t-tag>
     <small v-if="g.localCount&&!x.localSong&&!x.localBacking">未匹配</small>
    </span>
    <t-button size="small" variant="outline" :disabled="busy" data-song-enqueue @click="enqueue(x)">加入{{g.songMode==='sing'?'待唱':'待播'}}</t-button>
    <t-button size="small" variant="text" :disabled="busy" data-song-remove @click="remove(x)">移除</t-button>
   </div>
  </div>
  <div class="st-row" v-if="pages>1">
   <t-button variant="outline" :disabled="page===1" @click="page--">上一页</t-button>{{page}} / {{pages}}
   <t-button variant="outline" :disabled="page===pages" @click="page++">下一页</t-button>
  </div>
 </section>
</template>
<script setup lang="ts">
import {computed,ref,shallowRef,watch,onBeforeUnmount} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {game,songDesk,ask,state} from '../stores/studio'
import {downloadSongFile,readSongFile,songPages} from './songFiles'
import SongLocal from './SongLocal.vue'
type Track={id:string,title:string,artist:string,fresh:boolean,localSong?:string,localBacking?:string}
const lab=computed(()=>state.value.rehearsal)
const g=computed(()=>lab.value?.games||state.value.games)
const items=shallowRef<Track[]>([])
const title=ref(''),artist=ref(''),filter=ref(''),note=ref('')
const busy=ref(false),warn=ref(false),failed=ref(false)
const picker=ref<HTMLInputElement>()
const filtered=computed(()=>{
 const key=filter.value.trim().toLowerCase()
 return items.value.filter(x=>!key||(x.title+' '+x.artist).toLowerCase().includes(key))
  .sort((a,b)=>Number(b.fresh)-Number(a.fresh))
})
const {page,pages,visible}=songPages(filtered)
watch(filter,()=>page.value=1)
let sequence=0,disposed=false
onBeforeUnmount(()=>{disposed=true;sequence++})
async function refresh(){
 const n=++sequence
 const result=await songDesk('library')
 if(n!==sequence||disposed)return
 failed.value=!result
 if(result)items.value=result.items
}
watch(()=>g.value.libraryRev,()=>{if(!busy.value)void refresh()},{immediate:true})
function backup(){
 const encoder=new TextEncoder()
 let part=1,body='',bytes=3
 const savePart=()=>downloadSongFile((lab.value?'模拟':'')+'个人曲库'+(part>1?'-'+part:'')+'.txt',body)
 for(const song of items.value.slice().reverse()){
  const line=song.title+(song.artist?' | '+song.artist:'')+'\r\n',size=encoder.encode(line).length
  if(bytes+size>1048576){savePart();part++;body='';bytes=3}
  body+=line;bytes+=size
 }
 if(body)savePart()
}
function templateFile(){
 downloadSongFile('个人曲库模板.txt','山海之间 | 小桃同学\r\n月亮来信\r\n')
}
function report(s:string,problem=false){note.value=s;warn.value=problem}
async function update(operation:'manual'|'import'|'remove',data:any){
 const result=await songDesk(operation,data)
 if(disposed||!result)return
 sequence++
 items.value=result.items
 failed.value=false
 if(operation==='import'){
  const lines=result.invalidLines?.length?'。请检查第 '+result.invalidLines.slice(0,10).join('、')+(result.invalidLines.length>10?' 等':'')+' 行':''
  report('新增 '+result.added+' 首，跳过重复 '+result.duplicates+' 首，格式错误 '+result.invalid+' 行'+lines,!!result.invalid)
 }else if(operation==='manual'){
  if(result.added){report('已添加「'+data.title+'」。');title.value='';artist.value=''}
  else report(result.duplicates?'曲库里已经有这首歌了。':'没有添加成功，请检查歌名和歌手。',true)
 }else report(result.removed?'已从曲库移除。':'这首歌已不在曲库中。')
 if(result.added){page.value=1;filter.value=''}
}
async function run(task:()=>Promise<void>){
 if(busy.value||disposed)return
 busy.value=true;note.value=''
 try{await task()}
 catch(e){report(e instanceof Error?e.message:'未能读取文件，请换一个 TXT 文件再试。',true)}
 finally{busy.value=false}
}
function manual(){
 const t=title.value.trim(),a=artist.value.trim()
 if(!t)return
 if([...t].length>80||[...a].length>36||/[|｜\r\n]/.test(t+a))return report('歌名最多 80 字，歌手最多 36 字。请分别填写，不用加分隔符。',true)
 void run(()=>update('manual',{title:t,artist:a}))
}
function remove(x:Track){
 ask('从个人曲库移除「'+x.title+'」？已记录的点歌统计不会改变。',()=>run(()=>update('remove',{id:x.id})))
}
function importFile(event:Event){
 const input=event.target as HTMLInputElement
 const file=input.files?.[0]
 input.value=''
 if(!file)return
 const scope=[state.value.version,state.value.epoch,lab.value?.id]
 void run(async()=>{
  const text=await readSongFile(file)
  if(disposed||scope.some((v,i)=>v!==[state.value.version,state.value.epoch,lab.value?.id][i]))return
  await update('import',{text})
 })
}
async function enqueue(x:Track){
 if(await game('addSong',{title:x.title+(x.artist?' · '+x.artist:'')}))MessagePlugin.success('已加入点歌台')
}
</script>
<style scoped>
.song-import,.notice{border-radius:8px;background:var(--td-brand-color-light);padding:14px}
.song-import{display:flex;align-items:center;gap:14px;flex-wrap:wrap;line-height:1.75}
.song-import b{font-weight:500;background:var(--td-bg-color-container);padding:6px 12px;border-radius:6px}
summary{color:var(--td-brand-color);font-size:13px;cursor:pointer}
.matches{display:flex;gap:5px;flex-wrap:wrap}
.st-line{flex-wrap:wrap}
.st-line .grow{min-width:min(145px,100%)}
.st-row :deep(.t-input__wrap.grow){min-width:145px}
.notice.warn{background:var(--td-warning-color-light);color:var(--td-warning-color-active)}
.st-line .grow{overflow-wrap:anywhere}
.new{font:bold 11px/1.6 Arial;color:#fff;background:#c43869;border-radius:4px;padding:1px 5px;vertical-align:middle}
</style>
