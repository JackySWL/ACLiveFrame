<template>
 <section class="local" data-local-panel>
  <div class="st-row">
   <SongPicture kind="folder"/>
   <div class="grow">
    <strong>{{folder||'本地音乐与伴奏'}}</strong>
    <p>{{busy?'正在读取，请稍等…':folder?'找到了 '+count+' 个音频，已按歌名自动匹配': '选一次文件夹，自动找原唱和伴奏'}}</p>
   </div>
   <t-button data-local-choose :disabled="busy" :variant="folder?'outline':'base'" @click="run('choose')">{{folder?'重选文件夹':'选音乐文件夹'}}</t-button>
   <t-button v-if="count" data-local-import :disabled="busy" @click="run('import')">把歌名加入曲库</t-button>
  </div>
  <p v-if="notice" data-local-result role="status">{{notice}}</p>
  <details v-if="folder">
   <summary data-local-files>查看本地音乐，手动选版本 · {{count}}</summary>
   <div class="st-row">
    <t-input class="grow" v-model="query" clearable placeholder="搜歌名或歌手"/>
    <t-button data-local-clear :disabled="busy" variant="text" @click="clear">解除关联</t-button>
   </div>
   <div class="st-list">
    <div v-for="(t,i) in visible" :key="t.id" class="st-line" data-local-track>
     <t-tag variant="light" :theme="t.kind==='backing'?'success':'primary'">{{t.kind==='backing'?'伴奏':'原唱'}}</t-tag>
     <span class="grow"><small>{{(page-1)*30+i+1}} · </small>{{t.title}} <small>{{t.artist}}</small><small v-if="t.hint" data-local-hint> · {{t.hint}}</small></span>
     <t-button size="small" data-local-add variant="outline" @click="enqueue(t)">加入队列</t-button>
    </div>
    <p v-if="!visible.length">没有找到符合条件的文件。</p>
   </div>
   <div class="st-row" v-if="pages>1">
    <t-button size="small" variant="outline" :disabled="page===1" @click="page--">上一页</t-button>{{page}} / {{pages}}
    <t-button size="small" variant="outline" :disabled="page===pages" @click="page++">下一页</t-button>
   </div>
  </details>
  <details>
   <summary>怎么让工具箱认出伴奏？</summary>
   <div class="names">
    <span><b>原唱</b> 小桃 - 月亮来信.mp3</span>
    <span><b>伴奏</b> 小桃 - 月亮来信 (伴奏).mp3</span>
   </div>
   <p>同名多版本请手动选歌。文件改名或新增后，请重选文件夹。</p>
  </details>
 </section>
</template>
<script setup lang="ts">
import {computed,onBeforeUnmount,ref,shallowRef,watch} from 'vue'
import {ask,localMusic,game} from '../stores/studio'
import {MessagePlugin} from 'tdesign-vue-next'
import {songPages} from './songFiles'
import SongPicture from './SongPicture.vue'

type LocalFile={id:string,title:string,artist:string,kind:'song'|'backing',hint?:string}
const emit=defineEmits<{changed:[]}>()
const folder=ref(''),count=ref(0),busy=ref(false),query=ref(''),notice=ref('')
const tracks=shallowRef<LocalFile[]>([])
const filtered=computed(()=>{
 const text=query.value.trim().toLowerCase()
 return text?tracks.value.filter(t=>(t.title+' '+t.artist).toLowerCase().includes(text)):tracks.value
})
const {visible,page,pages}=songPages(filtered)
watch(query,()=>page.value=1)
let disposed=false
onBeforeUnmount(()=>{disposed=true})
async function run(op:'summary'|'choose'|'import'|'clear'){
 if(busy.value||disposed)return
 busy.value=true
 notice.value=''
 try{
  const result=await localMusic(op)
  if(!result||disposed)return
  folder.value=result.folder||''
  tracks.value=result.tracks||[]
  count.value=result.count||0
  if(op==='import'){
   notice.value='新增 '+(result.added||0)+' 首'
   if(result.duplicates)notice.value+='，跳过重复 '+result.duplicates+' 首'
   if(result.invalid)notice.value+='，另有 '+result.invalid+' 条无法导入，请检查歌名或歌手。'
  }
  if(op==='choose'&&!count.value)notice.value='未找到可用音频，请检查文件夹。'
  if(op==='clear')notice.value='已解除关联，电脑里的文件和个人曲库都保留。'
  if(op!=='summary'){query.value='';page.value=1;emit('changed')}
 }finally{busy.value=false}
}
async function enqueue(t:LocalFile){
 if(await game('addSong',{title:t.title+(t.artist?' · '+t.artist:''),localChoice:t.id}))MessagePlugin.success('已加入点歌台')
}
function clear(){
 ask('解除本地音乐文件夹关联？会保留电脑里的音频和个人曲库。',()=>run('clear'))
}
void run('summary')
</script>
<style scoped>
.local{display:grid;min-width:0;gap:9px;padding:12px 16px;background:var(--td-bg-color-secondarycontainer);border-radius:10px}
.local .grow{min-width:min(185px,100%);overflow-wrap:anywhere}
.local strong{font-size:16px}
.local svg{width:58px}
summary{cursor:pointer;color:var(--td-brand-color);font-size:13px}
details[open]>*+*{margin-top:9px}
.names{display:flex;flex-wrap:wrap;gap:8px}
.names span{background:var(--td-bg-color-container);padding:8px;border-radius:6px}
.names b{color:var(--td-brand-color);margin-right:6px}
</style>
