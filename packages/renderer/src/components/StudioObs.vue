<template>
 <div class="st-obs" :class="{ 'st-obs-create': stream }">
  <div class="probe-row">
    <t-input v-model="obsPassword" :disabled="disabled||busy||probing||addressChanged" class="probe-password" type="password" aria-label="OBS WebSocket 服务器密码" autocomplete="off" placeholder="服务器密码（请勿填 IP 地址）" />
    <t-button variant="outline" :loading="probing" :disabled="disabled||busy||addressChanged" @click="probeObs">测试连接</t-button>
  </div>
  <span v-if="addressChanged||probing||obsReport" class="obs-result" role="status" :class="{success:!addressChanged&&!probing&&obsReport?.ok}">{{addressChanged?'地址尚未保存，请先保存地址再连接。':probing?'正在测试本机连接…':'上次测试 · '+obsReport?.detail}}</span>
  <template v-if="stream">
   <slot :blocked="busy||probing||addressChanged||disabled" />
   <details v-if="!disabled" class="obs-controls">
    <summary>更多 OBS 操作</summary>
    <div class="probe-row">
    <t-button theme="success" :disabled="busy||probing||addressChanged" @click="run('start')">开始推流</t-button>
    <t-checkbox v-model="sync">推流就绪后自动开播</t-checkbox>
    <t-button variant="outline" theme="danger" :disabled="busy||probing||addressChanged" @click="run('stop')">停止推流</t-button>
    </div>
   </details>
  </template>
  <details v-else class="obs-controls">
   <summary>更多操作 · 打开 OBS、创建直播与本地录制</summary>
   <div class="probe-row">
    <t-button variant="outline" @click="act('launchObs')">选择并打开 OBS</t-button>
    <t-button variant="outline" @click="$router.push('/live/create')">前往创建直播</t-button>
    <t-button variant="outline" theme="danger" :disabled="busy||probing||addressChanged" @click="run('stop')">停止推流</t-button>
    <t-button variant="outline" :disabled="busy||probing||addressChanged" @click="run('record')">开始录制</t-button>
    <t-button variant="outline" :disabled="busy||probing||addressChanged" @click="run('stopRecord')">停止录制</t-button>
   </div>
  </details>
 </div>
</template>
<script setup lang="ts">
import {ref,onUnmounted,onActivated,onDeactivated} from 'vue'
import {act,ask,obsPassword,obsStarted,obsReport,probeObs,probing,state} from '../stores/studio'
const sync=ref(false)
const emit=defineEmits(['synced'])
const props=defineProps<{stream?:any,addressChanged?:boolean,disabled?:boolean}>()
let active=true,revision=0
const busy=ref(false)
onActivated(()=>{active=true})
onDeactivated(()=>{active=false;revision++})
onUnmounted(()=>{active=false;revision++})
function run(cmd:string){
 if(!active||busy.value||probing.value||props.addressChanged||props.disabled)return
 const id=++revision,address=state.value?.config?.obsUrl
 const current=()=>active&&id===revision&&!props.disabled&&!probing.value&&!props.addressChanged&&info.password===obsPassword.value&&address===state.value?.config?.obsUrl
 const info={url:props.stream?.rtmpUrl,key:props.stream?.streamKey,password:obsPassword.value}
 const runSync=sync.value
 const stream=props.stream
 const execute=async(takeover=false)=>{
   if(!current()||busy.value||(cmd==='start'&&stream!==props.stream))return
   busy.value=true
   try{
   if(await act('obs',{cmd,...info,takeover},'result')){
     if(cmd==='start'){obsStarted.value=true;if(current()&&runSync&&stream===props.stream)emit('synced')}
     if(cmd==='stop')obsStarted.value=false
   }
   }finally{busy.value=false}
 }
 const fn=async()=>{
   if(!current()||busy.value)return
   if(cmd==='start'){
     if(stream!==props.stream)return
     busy.value=true
     let status
     try{status=await act('obs',{cmd:'check',password:info.password})}finally{busy.value=false}
     if(!current()||stream!==props.stream)return
     if(status==='OBS 正在推流'){
       ask('本机 OBS 已经在推流。确定停止原推流并切换至本场？',()=>execute(true))
       return
     }
     if(status!=='连接成功，OBS 空闲')return
   }
   await execute()
 }
 const questions:Record<string,string>={start:runSync?'替换 OBS 服务设置并开始推流，平台检测到信号后自动公开开播？':'替换 OBS 服务设置并立即向当前二代直播间推流？',stop:'停止本机 OBS 当前正在进行的推流？',record:'开始录制 OBS 当前画面？',stopRecord:'停止本机 OBS 当前的录制？'}
 ask(questions[cmd],fn)
}
</script>

<style scoped>
.st-obs {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.st-obs.st-obs-create {gap:8px}
.st-obs-create :deep(.t-checkbox) {
  margin: 0;
}
.probe-row {
  display: flex;
  flex: 1 1 100%;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}
.probe-password { flex: 1 1 160px; min-width: 0; }
.obs-controls { flex: 1 1 100%; font-size: 14px; }
.obs-controls summary { cursor: pointer; color: var(--td-text-color-secondary); padding: 6px 0; }
.obs-controls:not([open]) .probe-row { display: none; }
.obs-controls[open] .probe-row { padding-top: 6px; }
.obs-result {
  flex: 1 0 100%;
  grid-column: 1 / -1;
  font-size: 13px;
  line-height: 1.6;
  color: var(--td-warning-color-active);
}
.obs-result.success { color: var(--td-success-color-active); }
</style>
