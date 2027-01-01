<template>
 <div class="rescue" :class="{compact}" data-rescue>
  <header class="rescue-head">
   <div>
    <h2>{{compact?'故障自救中心':'故障自救'}}</h2>
    <p v-if="!compact">检查只读取本机状态，不会推流、开播或修改设置。</p>
   </div>
   <div class="check-buttons">
    <span v-if="stamp&&!compact" role="status">{{stamp}} 已检查</span>
    <t-button data-recheck :loading="checking" :disabled="!!working" @click="check" variant="outline" :size="compact?'small':'medium'">重新检查</t-button>
   </div>
  </header>
  <template v-if="!compact">
   <div class="topics" aria-label="按现象查看解决方法">
    <button v-for="[id,label] in topics" type="button" :key="id" :data-symptom="id" :aria-pressed="id===selected" @click="choose(id)">
     {{id==='general'?'全部检查':label}}
    </button>
   </div>
   <TopicAnswer v-if="tip&&selected!=='general'" :key="tip.id" class="sheet topic" :entry="tip" small @local="focusRecovery"/>
  </template>
  <div class="rescue-grid">
   <section class="sheet checks">
    <h3 v-if="!compact" class="check-heading" aria-live="polite">
     <span class="mark" :class="attention||status.noData?'attention':'ready'">{{attention||status.noData?'!':'✓'}}</span>
     {{status.noData?'暂时读不到工具箱状态':attention?attention+' 项需要检查':'暂未发现本机异常'}}
    </h3>
    <div v-for="row in rows" :key="row.id" class="line" :data-check="row.id" :data-health="row.status">
     <div class="line-text">
      <div class="item-title"><strong>{{row.name}}</strong><span class="badge" :class="row.status">{{row.label}}</span></div>
      <p>{{row.detail}}</p>
     </div>
     <div class="line-ops">
      <t-button v-if="row.id==='settings'&&state?.error" variant="outline" size="small" @click="act('folder')">打开目录</t-button>
      <t-button v-else-if="row.id==='overlay'" variant="outline" size="small" :disabled="status.noData||!!working" :loading="working==='reconnectWeb'" @click="request('reconnectWeb')">重连挂件</t-button>
      <template v-else-if="row.id==='room'">
       <t-button v-if="status.room&&!status.noData" variant="outline" size="small" :disabled="!!working" @click="request('reconnectRoom')">重连弹幕</t-button>
       <t-button v-else variant="outline" size="small" @click="go('/live/room')">房间管理</t-button>
      </template>
      <template v-else-if="row.id==='obs'">
       <t-button data-probe variant="outline" size="small" :loading="probing" :disabled="!!working||status.noData" @click="probeObs">测试连接</t-button>
       <button class="text" type="button" @click="go('/live/room?tab=obs')">连接设置</button>
      </template>
     </div>
    </div>
    <p v-if="!compact" class="hint">手动推流或只用挂件，可以跳过 OBS 连接测试。</p>
    <div v-if="compact" class="compact-more"><button type="button" class="text" data-full-help @click="go(pilot.topic==='general'?'/system/rescue':'/system/rescue?issue='+pilot.topic)">按问题查看图解与导出日志 →</button></div>
   </section>
   <div class="right">
    <section v-if="!compact" class="sheet export-panel">
     <SupportExport :topic="selected" @pick="choose"/>
    </section>
    <section ref="recovery" tabindex="-1" class="sheet restore" data-recovery>
     <div class="item-title"><h3>恢复上次正常设置</h3><span v-if="pilot.last" class="badge ready">已保存</span></div>
     <p>{{pilot.last?'保存时间 '+fmt(pilot.last):'还没有恢复点。调好后点「记住当前」，方便以后恢复。'}}</p>
     <p v-if="!compact" class="hint">可恢复弹幕样式、规则、语音偏好和助手模式。保留账号、房间、历史、素材和 OBS 设置。</p>
     <p class="warning" v-if="lockReason" role="status">{{lockReason}}</p>
     <div class="recovery-ops">
      <t-button variant="outline" data-mark :disabled="!!working||status.noData||!!state?.error" size="small" @click="request('mark')">记住当前</t-button>
      <t-button data-restore :disabled="!pilot.last||!!lockReason||!!working" size="small" @click="request('restore')">一键恢复上次正常状态</t-button>
      <t-button variant="text" data-undo :disabled="!pilot.undo||!!lockReason||!!working" size="small" @click="request('undo')">撤销恢复</t-button>
     </div>
    </section>
    <section v-if="compact" class="sheet compact-export"><SupportExport :topic="pilot.topic"/></section>
   </div>
  </div>
 </div>
</template>
<script setup lang="ts">
import {computed,onMounted,ref,watch} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {MessagePlugin} from 'tdesign-vue-next'
import {state,act,refresh,ask,fmt,obsReport,obsStarted,probing,probeObs,stateStale,now} from '../stores/studio'
import {pilot,marks,recover} from '../stores/pilot'
import {health,topics,isTopic,type Topic} from '../stores/health'
import {reasons} from './help/guideData'
import TopicAnswer from './help/TopicAnswer.vue'
import SupportExport from './SupportExport.vue'
const props=defineProps<{compact?:boolean}>()
const route=useRoute(),router=useRouter()
const stamp=ref(''),checking=ref(false),working=ref(''),recovery=ref<HTMLElement>()
const selected=computed<Topic>(()=>isTopic(route.query.issue)?route.query.issue:'general')
const tip=computed(()=>reasons.find(x=>x.id===selected.value))
function choose(id:Topic){void router.replace({path:'/system/rescue',query:id==='general'?{}:{issue:id}})}
function focusRecovery(){recovery.value?.focus({preventScroll:true});recovery.value?.scrollIntoView({block:'nearest'})}
function go(path:string){pilot.open=false;void router.push(path)}
const clock=computed(()=>obsReport.value?.at?Math.floor(now.value/5000)*5000:0)
const status=computed(()=>health(state.value,obsReport.value,probing.value,pilot.flow==='manual',stateStale.value,clock.value))
const attention=computed(()=>Object.values(status.value.checks).filter(x=>x==='attention').length)
const lockReason=computed(()=>{
 if(status.value.noData)return '读不到状态，请先重新检查。'
 if(state.value?.error)return '请先解决设置保存问题。'
 if(status.value.live)return '请在本场直播结束后恢复。'
 if(probing.value)return '正在检查 OBS，请稍等。'
 if(status.value.streaming||obsStarted.value)return 'OBS 可能还在推流。停止后点「测试连接」再恢复。'
 return ''
})
const rows=computed(()=>{
 const s=state.value, report=obsReport.value, h=status.value, c=h.checks
 const missing='未读取到最新状态，点「重新检查」再试。'
 return [
  {id:'settings',name:'本机设置',status:c.settings,label:h.noData?'未确认':s.error?'保存异常':'正常',
   detail:h.noData?missing:s.error?'检查磁盘是否已满，确认设置目录可以写入。不要删除原文件。':'未发现设置保存错误。'},
  {id:'overlay',name:'网页挂件',status:c.overlay,label:h.noData?'未确认':h.connected?'正常':'需检查',
   detail:h.noData?missing:h.connected?'两个本机服务已就绪。画面空白请核对浏览器来源。':'请先重连挂件，再确认 OBS 里的链接是否一致。'},
  {id:'room',name:'房间弹幕',status:c.room,label:h.noData?'未确认':c.room==='idle'?s.room?'未检出':'未选房间':c.room==='ready'?'已连接':c.room==='attention'?'需检查':'待确认',
   detail:h.noData?missing:c.room==='attention'?'弹幕连接异常。请核对房间号，开播后再重连。':!s.liveId?'尚未检出直播场次，未开播时属正常。':c.room==='ready'?'已连接当前场次。没有消息时请检查显示设置。':'已检测到场次，请去房间管理核实连接。'},
  {id:'obs',name:'OBS 控制',status:c.obs,label:h.noData?'未确认':h.old?'需重测':probing.value?'检查中':!report?pilot.flow==='manual'?'可跳过':'未测试':!report.ok?'需检查':h.streaming?'推流中':'已连接',
   detail:h.noData?missing:probing.value?'正在读取 OBS 状态…':h.old?'上次结果已超过两分钟，请重新测试。':report?'上次测试 · '+report.detail:'按需测试本机连接。只查询状态，不会开始推流。'}
 ]
})
async function check(){
 if(checking.value)return
 checking.value=true
 try{
  await refresh()
  if(state.value&&!stateStale.value){
   await marks()
   stamp.value=new Date().toLocaleTimeString('zh-CN',{hour12:false})
  }else stamp.value=''
 }finally{checking.value=false}
}
onMounted(check)
watch(()=>state.value?.version,()=>{stamp.value='';if(state.value)void check()})
function request(action:'mark'|'restore'|'undo'|'reconnectWeb'|'reconnectRoom'){
 if(working.value||status.value.noData)return
 const owner=state.value?.version,room=state.value?.room,point=pilot.last,undo=pilot.undo
 const texts={
  mark:'用当前已保存的设置更新这个账号的恢复点？之前记住的设置将被替换。',
  restore:'恢复到 '+fmt(pilot.last)+' 的设置？将关闭桌面挂件，未保存的编辑会丢失。之后可以撤销。',
  undo:'回到 '+fmt(pilot.undo)+' 的设置？将关闭桌面挂件，未保存的编辑会丢失。',
  reconnectWeb:'重新连接本机挂件？OBS 里的挂件可能会短暂消失，不会停止推流。',
  reconnectRoom:'重新连接当前房间的弹幕？连接期间可能漏掉少量消息。'
 }
 ask(texts[action],async()=>{
  if(working.value||status.value.noData)return
  if(state.value?.version!==owner||(action==='reconnectRoom'&&state.value?.room!==room)||
     (action==='restore'&&pilot.last!==point)||(action==='undo'&&pilot.undo!==undo)){
    MessagePlugin.warning('账号、房间或恢复点已变化，请重新检查后再试。')
    return
  }
  if((action==='restore'||action==='undo')&&lockReason.value){MessagePlugin.warning(lockReason.value);return}
  working.value=action
  try{
   if(action==='reconnectWeb'||action==='reconnectRoom'){
    await act(action,{},'result')
    await check()
   }else await recover(action)
  }finally{working.value=''}
 })
}
</script>
<style scoped>
.rescue{color:var(--td-text-color-primary);font-size:14px;line-height:1.55}
.rescue-head,.check-buttons,.topics,.item-title,.line,.recovery-ops,.check-heading{display:flex;align-items:center;gap:9px}
.rescue-head,.line{justify-content:space-between}
.rescue-head h2{font-size:23px;line-height:1.4}
h3{font-size:16px;font-weight:600}
p,.check-buttons{color:var(--td-text-color-secondary);font-size:13px}
p{margin:4px 0 0}
.topics,.recovery-ops,.item-title{flex-wrap:wrap}
.topics{margin:15px 0;gap:7px}
.topics button,.text{font:inherit;cursor:pointer}
.topics button{color:var(--td-text-color-secondary);background:var(--td-bg-color-container);border:1px solid var(--td-border-level-1-color);border-radius:20px;font-size:13px;padding:6px 12px}
.topics button[aria-pressed=true],.topics button:hover{color:var(--td-brand-color);border-color:var(--td-brand-color-focus);background:var(--td-brand-color-light)}
.text{background:none;color:var(--td-brand-color);border:0;font-size:13px}
.text:hover{text-decoration:underline}
.rescue-grid{display:grid;grid-template-columns:minmax(0,1.07fr) minmax(0,1fr);align-items:start;gap:14px}
.right{display:grid;gap:14px;min-width:0}
.sheet{padding:17px 18px;background:var(--td-bg-color-container);border:1px solid var(--td-border-level-1-color);border-radius:12px;min-width:0}
.topic{margin-bottom:14px}
.check-heading{padding-bottom:8px;line-height:1.5}
.mark,.badge{font-size:12px;color:var(--td-text-color-secondary);background:var(--td-bg-color-secondarycontainer);line-height:20px;border-radius:10px;padding:0 8px;font-weight:500}
.mark{display:grid;place-items:center;padding:0;width:24px;height:24px;border-radius:50%;font-size:15px;font-weight:600}
.ready{color:var(--td-success-color-7);background:var(--td-success-color-1)}
.attention{color:var(--td-warning-color-7);background:var(--td-warning-color-1)}
.running,.checking{color:var(--td-brand-color);background:var(--td-brand-color-light)}
.line{padding:13px 0;border-top:1px solid var(--td-border-level-1-color)}
.line-text{min-width:0;overflow-wrap:anywhere}
.line-ops{display:flex;flex-direction:column;gap:7px;flex-shrink:0}
.line-ops:empty{display:none}
.hint{background:var(--td-bg-color-page);padding:8px 10px;border-radius:7px;margin-top:8px}
.recovery-ops{margin-top:12px;gap:6px}
.restore:focus{outline:2px solid var(--td-brand-color-focus)}
.warning{color:var(--td-warning-color-7)}
.compact .rescue-grid{display:block}
.compact .right{gap:0}
.compact .rescue-head h2{font-size:16px}
.compact .rescue-head{margin-bottom:6px}
.compact .sheet{border:0;padding:0}
.compact .line{padding:8px 0}
.compact .line-ops{flex-direction:row;align-items:center}
.compact .compact-more{text-align:right}
.compact .restore,.compact .compact-export{border-top:1px solid var(--td-border-level-1-color);border-radius:0;margin-top:12px;padding-top:12px}
@container(max-width:725px){.rescue-grid{grid-template-columns:1fr}.sheet{padding:14px}}
</style>
