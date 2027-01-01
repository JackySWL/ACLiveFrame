<template>
 <details class="st-box clients" data-music-clients>
  <summary>用网易云音乐或 QQ 音乐放歌</summary>
  <div class="steps">
   <span><strong>1</strong> 点歌台复制歌名</span><i>→</i>
   <span><strong>2</strong> 去音乐软件粘贴搜索</span><i>→</i>
   <span><strong>3</strong> 选对版本后播放</span>
  </div>
  <div class="st-row">
   <t-button data-music-detect variant="outline" :loading="busy" @click="run('detect')">检测播放器</t-button>
   <small role="status">{{notice}}</small>
  </div>
  <div v-for="(caps,client) in players" :key="client" class="st-row">
   <b>{{client==='qq'?'QQ 音乐':'网易云音乐'}}</b>
   <t-button v-for="(label,op) in controls" :key="op" size="small" variant="outline"
     :disabled="busy||!caps[op]||((op==='play'||op==='next'||op==='previous')&&playback.active)"
     @click="run(op,String(client))">{{label}}</t-button>
  </div>
  <small v-if="Object.keys(players).length">按钮只控制音乐软件的播放列表。切歌后，请在上方手动更新点歌队列。{{playback.active?'请先暂停工具箱里的音乐。':''}}</small>
 </details>
</template>
<script setup lang="ts">
import {ref,onBeforeUnmount} from 'vue'
import {act,playback} from '../stores/studio'
const controls={previous:'上一首',play:'继续播放',pause:'暂停',next:'下一首'}
const players=ref<Record<string,Record<string,boolean>>>({})
const busy=ref(false)
const notice=ref('已在客户端播放？试试用 Windows 控制暂停和切歌。')
let disposed=false
onBeforeUnmount(()=>{disposed=true})
async function run(op:string,client=''){
 if(busy.value||disposed)return
 busy.value=true
 try{
  const r=await act('musicClient',{op,client})
  if(disposed)return
  players.value=r?.players||{}
  if(!r)notice.value='请直接在播放器里操作。'
  else if(!Object.keys(players.value).length)notice.value='没检测到可控播放器。请先在音乐软件播放一首，再检测。'
  else if(op!=='detect')notice.value=r.accepted?'已发送给播放器':'播放器未执行，请在音乐软件里操作。'
  else notice.value='已找到支持 Windows 媒体控制的播放器。'
 }finally{busy.value=false}
}
</script>
<style scoped>
.clients{display:block;line-height:1.65}
summary{cursor:pointer;font-weight:600}
.steps{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:14px 0}
.steps span{display:flex;align-items:center;gap:7px}
strong{font-size:12px;line-height:22px;text-align:center;color:var(--td-brand-color);background:var(--td-brand-color-light);border-radius:50%;width:22px}
i,small{color:var(--td-text-color-secondary)}
.clients .st-row{margin:10px 0;flex-wrap:wrap}
</style>
