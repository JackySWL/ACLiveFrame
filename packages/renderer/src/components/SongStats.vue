<template>
 <section class="st-box" data-song-stats>
  <div class="st-head">
   <h3>本场点歌统计</h3>
   <div class="st-row">
    <t-button data-song-export :disabled="!rows.length||failed" @click="exportRows">导出全部明细</t-button>
    <t-button v-if="filter==='outside'" data-song-learn :disabled="!filtered.length||failed" variant="outline" @click="exportList(true)">导出筛选的库外歌单</t-button>
    <t-button data-song-list :disabled="!rows.length||failed" variant="outline" @click="exportList()">导出全部去重歌单</t-button>
   </div>
  </div>
  <p>两种模式合计，每次点歌各记一条。库外按点歌时的曲库判定，后来补入曲库不会改动旧记录。</p>
  <div class="cards">
   <button v-for="item in counts" :key="item.key" type="button" :data-song-filter="item.key"
    :aria-pressed="filter===item.key" @click="filter=item.key">
    {{item.label}} <strong>{{item.count}}</strong>
   </button>
  </div>
  <div class="st-row">
   <t-input v-model="query" class="grow" data-song-stat-search clearable placeholder="搜歌名、点歌人、状态或原因"/>
   <span class="muted">筛选出 {{filtered.length}} 条</span>
   <t-button variant="outline" @click="refresh">刷新统计</t-button>
  </div>
  <p v-if="omitted" role="alert">较早的 {{omitted}} 条记录已超出保存上限。仅汇总和导出当前保留的记录。</p>
  <p v-if="failed" role="alert">暂时无法读取最新记录，请点「刷新统计」。</p>
  <p v-else-if="!visible.length">{{rows.length?'没有符合筛选条件的点歌。':'本场还没有点歌。可以去点歌台开启接收，或先试试模拟点歌。'}}</p>
  <div v-else class="st-list">
   <div v-for="x in visible" :key="x.id" data-song-stat class="st-line">
    <span class="stamp"><small>{{time(x.at)}}<br/>{{modeName(x)}}</small></span>
    <span class="grow">
     <strong>{{x.title}}</strong> <t-tag v-if="x.outside" data-song-outside theme="warning" variant="light">库外</t-tag>
     <br/><small>{{x.name||'未署名'}}</small>
    </span>
    <span class="outcome"><b>{{x.status}}</b><small v-if="x.reason&&x.reason!==x.status"><br/>{{x.reason}}</small></span>
   </div>
  </div>
  <div class="st-row" v-if="pages>1">
   <t-button variant="outline" :disabled="page===1" @click="page--">上一页</t-button>{{page}} / {{pages}}
   <t-button variant="outline" :disabled="page===pages" @click="page++">下一页</t-button>
  </div>
  <p>明细包含点歌人和处理结果。点「曲库外」可单独导出想学的歌，只含歌名。每场最多保留最近 10000 条点歌。</p>
  <div class="st-head">
   <small>{{lab?'模拟场次':'本场'}}{{since?' · '+fmt(since)+' 起':''}}</small>
   <t-button v-if="lab||!state.liveId" variant="text" data-song-session @click="newSession">开始新一场</t-button>
  </div>
 </section>
</template>
<script setup lang="ts">
import {computed,ref,shallowRef,watch,onBeforeUnmount} from 'vue'
import {game,songDesk,ask,state,fmt} from '../stores/studio'
import {downloadSongFile,csvRow,songPages} from './songFiles'
type RequestRow={id:string,at:number,title:string,name:string,mode:string,outside:boolean,status:string,reason:string}
const lab=computed(()=>state.value.rehearsal)
const g=computed(()=>lab.value?.games||state.value.games)
const rows=shallowRef<RequestRow[]>([])
const since=ref(0),omitted=ref(0),failed=ref(false),query=ref(''),filter=ref('all')
const checks:Record<string,(x:RequestRow)=>boolean>={
 all:()=>true,
 outside:x=>x.outside,
 done:x=>['已唱','已播放'].includes(x.status),
 skipped:x=>['不会唱','不想唱','跳过','已跳过'].includes(x.status),
 declined:x=>['未入队','已移除'].includes(x.status)
}
const counts=computed(()=>Object.entries({all:'全部点歌',outside:'曲库外',done:'已唱 / 已播',skipped:'跳过 / 不唱',declined:'未入队 / 移除'})
 .map(([key,label])=>({key,label,count:rows.value.filter(checks[key]).length})))
const filtered=computed(()=>{
 const key=query.value.toLowerCase().trim()
 return rows.value.filter(x=>checks[filter.value](x)&&(!key||[x.title,x.name,x.status,x.reason,modeName(x)].join(' ').toLowerCase().includes(key)))
})
const {visible,page,pages}=songPages(filtered)
watch([query,filter],()=>page.value=1)
const time=(t:number)=>new Date(t).toTimeString().slice(0,8)
const modeName=(x:RequestRow)=>x.mode==='sing'?'主播歌回':'音乐播放'
let timer:ReturnType<typeof setTimeout>|undefined
let disposed=false,pending=false,dirty=false
onBeforeUnmount(()=>{disposed=true;clearTimeout(timer)})
async function refresh(){
 if(disposed)return
 if(pending){dirty=true;return}
 pending=true
 try{
  const result=await songDesk('stats')
  if(disposed)return
  failed.value=!result
  if(!result)return
  rows.value=result.rows
  since.value=result.since
  omitted.value=result.omitted
 }finally{
  pending=false
  if(dirty){dirty=false;schedule()}
 }
}
function schedule(){
 if(!disposed&&!timer)timer=setTimeout(()=>{timer=undefined;void refresh()},350)
}
watch(()=>g.value.statsRev,schedule)
void refresh()
function exportRows(){
 const header=csvRow(['时间','模式','歌名','点歌人','点歌时曲库','处理状态','说明'])
 const details=rows.value.map(x=>csvRow([fmt(x.at),modeName(x),x.title,x.name,x.outside?'库外':'库内',x.status,x.reason]))
 downloadSongFile((lab.value?'模拟':'')+'本场点歌明细.csv',[header,...details].join('\r\n'))
}
function exportList(outside=false){
 const seen=new Set<string>(),titles:string[]=[]
 for(const row of [...(outside?filtered.value:rows.value)].reverse()){
  const title=row.title.replace(/[\r\n]+/g,' ').trim(),key=title.toLowerCase()
  if(title&&!seen.has(key)){titles.push(title);seen.add(key)}
 }
 downloadSongFile((lab.value?'模拟':'')+(outside?'库外待学歌单.txt':'本场点歌歌单.txt'),titles.join('\r\n'))
}
function newSession(){
 ask('开始新一场将清空本场统计和两种模式的队列。请先导出要保留的记录。个人曲库会保留，确认继续？',async()=>{
  if(await game('newSongSession')){query.value='';filter.value='all';await refresh()}
 })
}
</script>
<style scoped>
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
.cards button{display:grid;gap:5px;border:1px solid var(--td-component-border);background:var(--td-bg-color-container);color:var(--td-text-color-secondary);text-align:left;padding:10px 14px;font:inherit;cursor:pointer;border-radius:8px}
.cards strong{font-size:22px;color:var(--td-text-color-primary)}
.cards button:is(:hover,[aria-pressed=true]){color:var(--td-brand-color);border-color:currentColor;background:var(--td-brand-color-light)}
.cards button[aria-pressed=true] strong{color:inherit}
.st-line{overflow-wrap:anywhere}
.stamp{width:75px}
.outcome{max-width:40%;text-align:right}
</style>
