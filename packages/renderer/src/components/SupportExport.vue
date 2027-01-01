<template>
 <div class="support-export" data-support>
  <div class="export-head">
   <div>
    <strong>把问题发给开发者</strong>
    <p>只在本机生成 ZIP。检查后，你可以把它和出错时间发给
     <button type="button" class="inline" title="点击复制 QQ 号" @click="copy(feedbackQQ)">QQ {{feedbackQQ}} <t-icon name="file-copy" size="14px" /></button>。
    </p>
   </div>
   <t-button data-export-log theme="primary" :loading="busy" :disabled="busy" @click="download">
    <template #icon><t-icon name="download" /></template>导出故障日志
   </t-button>
  </div>
  <div class="export-options">
   <label>遇到的问题
    <select v-model="issue" :disabled="busy" data-issue @change="emit('pick',issue)">
     <option v-for="[id,title] in topics" :value="id" :key="id">{{title}}</option>
    </select>
   </label>
   <label><input type="checkbox" v-model="previous" :disabled="busy" data-previous>附上上次运行的异常分类</label>
  </div>
  <details class="safe-info"><summary>日志里有什么？</summary>
   <p>版本、电脑内存、功能状态、操作所在页面与近期错误分类。勾选后还会读取上一份本机运行日志的末尾，适合重启后排查闪退。</p>
   <p>不打包原始日志、弹幕、账号、密码、密钥、文件路径或截图。不会自动发送。</p>
  </details>
  <div aria-live="polite">
   <div v-if="file" class="saved">
    <span><strong>日志已导出</strong> · {{file.name}}</span>
    <button type="button" class="inline" data-show-report @click="reveal">打开文件夹</button>
    <p v-if="hold" data-hold>文件已保存在本机。若正在采集桌面，请先切换画面，再打开文件夹。</p>
    <p v-if="file.previous==='unavailable'">没有找到上一份运行日志，已导出本次记录。</p>
    <p v-if="!file.count">没有找到可分类的异常或操作，已附上当前状态。</p>
    <p v-if="showPath" class="fallback">无法定位文件，请在本机资源管理器中查找 {{file.path}}</p>
   </div>
   <p class="error" role="alert" v-if="error">{{error}}</p>
  </div>
 </div>
</template>
<script setup lang="ts">
import {ref,watch,onBeforeUnmount} from 'vue'
import {state,probing,obsReport,obsStarted,copy,stateStale} from '../stores/studio'
import {pilot} from '../stores/pilot'
import {feedbackQQ,topics,health,mayRevealReport,recentActions,type Topic} from '../stores/health'

const emit=defineEmits<{pick:[value:Topic]}>()
const props=defineProps<{topic?:Topic}>()
const busy=ref(false),previous=ref(false),issue=ref<Topic>(props.topic||'general')
const hold=ref(false),error=ref(''),showPath=ref(false)
const file=ref<{path:string;name:string;count:number;previous:string}>()
let generation=0
onBeforeUnmount(()=>{generation++})
function snapshot(){return health(state.value,obsReport.value,probing.value,pilot.flow==='manual',stateStale.value)}
watch(()=>props.topic,v=>{issue.value=v||'general'})
watch(()=>state.value?.version,()=>{
 generation++;previous.value=false;error.value='';file.value=undefined;showPath.value=false;busy.value=false
})
async function reveal(){
 const f=file.value
 if(!f)return
 try{
  const result=await window.electronApi?.system.showItemInFolder(f.path)
  if(f===file.value)showPath.value=!result?.success
 }catch{if(f===file.value)showPath.value=true}
}
async function download(){
 if(busy.value)return
 const rev=generation
 busy.value=true;error.value='';file.value=undefined;showPath.value=false
 try{
  const s=state.value,check=snapshot()
  const canOpen=mayRevealReport(check,obsReport.value,obsStarted.value)
  const result=await window.electronApi?.system.exportSupportLog({
   issue:issue.value,previous:previous.value,flow:pilot.flow,pace:pilot.pace,
   channel:s?.displayChannel||'unknown',
   checks:check.checks,
   actions:recentActions()
  })
  if(rev!==generation)return
  if(!result?.ok){
   error.value=result?.code==='space'?'磁盘已满。请腾出空间后重试。':result?.code==='busy'?'正在生成日志，请稍等再试。':'无法保存日志。请检查磁盘空间和写入权限，再试一次。'
   return
  }
  hold.value=!canOpen||!mayRevealReport(snapshot(),obsReport.value,obsStarted.value)
  file.value=result
  if(!hold.value)await reveal()
 }catch{if(rev===generation)error.value='日志导出失败，请重试。也可以只反馈故障现象和时间。'}
 finally{if(rev===generation)busy.value=false}
}
</script>
<style scoped>
.support-export{font-size:13px;color:var(--td-text-color-secondary);line-height:1.65;text-align:left}
.export-head,.export-options,.saved{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.export-head>div{flex:1;min-width:198px}
.export-head strong{font-size:16px;color:var(--td-text-color-primary)}
.export-head p{margin:4px 0 0}
.export-options{margin:10px 0 6px;justify-content:flex-start;gap:8px 20px}
.export-options label{display:inline-flex;gap:6px;align-items:center;cursor:pointer}
input{accent-color:var(--td-brand-color);width:15px;height:15px}
select{background:var(--td-bg-color-container);color:var(--td-text-color-primary);border:1px solid var(--td-border-level-2-color);font:inherit;padding:4px 6px;border-radius:5px;cursor:pointer}
.inline,summary{color:var(--td-brand-color);font:inherit;cursor:pointer}
.inline{background:none;border:0;padding:0;font-weight:500;white-space:nowrap}
.inline:hover{text-decoration:underline}
.safe-info p{margin:4px 0}
.saved{padding:9px 12px;margin-top:8px;background:var(--td-success-color-1);border-radius:7px;color:var(--td-text-color-primary);gap:5px;overflow-wrap:anywhere}
.saved p{flex-basis:100%}
.error,.fallback{color:var(--td-error-color);margin:6px 0 0}
</style>
