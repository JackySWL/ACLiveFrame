<template>
 <div v-if="!state.audiencePeach" class="st-box" data-peach-private-note>投桃仅你可见。这里照常记录进度、贡献榜和桃友会达标情况，OBS 不展示这些投桃数据。请避免把主播后台一起采集进直播。</div>
 <div class="peach-nav" aria-label="投桃管理">
  <button type="button" v-for="(name,id) in sections" :data-peach-page="id" :key="id" :aria-pressed="section===id" @click="choose(id)">{{name}}</button>
  <small>按当前账号统计，切换弹幕来源不会改变投桃归属</small>
 </div>
  <div v-if="section!=='look'" class="st-box">
   <div class="st-head">
    <div><span class="muted">{{goal.date}} · {{goal.config.title}}</span>
      <div><span class="st-large">{{goal.todayTotal.toLocaleString()}}</span> / {{goal.target}} 桃</div>
    </div>
    <div><span class="muted">真实投桃</span><div class="st-large">{{goal.todayRealCount}}</div></div>
    <div><span class="muted">本场收到</span><div class="st-large">{{goal.activeSession?.peachCount??'—'}}</div></div>
    <t-button variant="outline" :disabled="!state.owner" @click="act('poll',{},'result')">立即检测</t-button>
   </div>
   <t-progress :percentage="Math.min(100,Math.round(goal.todayTotal*100/goal.target))" :color="goal.config.barColor"/>
   <div class="st-head"><small>{{!state.owner?'登录二代后开始监听主页投桃':state.monitor.enabled?'每 '+state.monitor.pollIntervalSec+' 秒检测 · 上次 '+fmt(state.monitor.lastPollAt):'主页投桃监听已关闭'}}</small>
    <t-link theme="primary" @click="$router.push('/system/settings')">监听设置</t-link>
   </div>
  </div>
 <template v-if="section==='goal'">
  <StudioGoalEditor/>
  <details class="st-box designer-more">
   <summary>手动校正 · 仅修改今日进度</summary>
   <div class="st-head"><h3>手动校正</h3><small>已校正 {{goal.todayManualOffset}} 桃，真实投桃和贡献榜保持不变</small></div>
   <div class="st-row"><t-input-number v-model="manual" :min="0" :max="100000000"/>
    <t-button variant="outline" @click="ask('将今日显示总数设为 '+manual+' 桃？',()=>act('total',{value:manual},'已校正'))">设为今日总数</t-button>
    <t-button variant="text" @click="act('total',{value:goal.todayRealCount},'已恢复实收')">恢复实收</t-button>
    <t-button variant="text" theme="danger" @click="ask('将今日显示进度归零？',()=>act('reset'))">进度归零</t-button>
   </div>
  </details>
 </template>
 <StudioBoardEditor v-else-if="section==='ranks'"/>
 <StudioPeachLook v-else-if="section==='look'"/>
 <template v-else>
  <div class="st-box">
    <div class="st-head"><h3>投桃历史</h3><t-radio-group v-model="history" variant="default-filled"><t-radio-button value="history">逐笔</t-radio-button><t-radio-button value="dailyHistory">每日</t-radio-button><t-radio-button value="streamHistory">每场</t-radio-button></t-radio-group></div>
    <div class="st-list">
     <p v-if="!rows.length">暂无记录</p>
     <div v-for="(x,i) in rows" :key="i" class="st-line"><span>{{x.time?fmt(x.time):x.startedAt?fmt(x.startedAt):x.date}}</span><span class="grow">{{x.name||x.liveId||'实收 '+x.realCount+' · 校正 '+x.manualOffset}}</span><small v-if="x.target">目标 {{x.target}} · {{x.total>=x.target?'已达标':'未达标'}} · {{x.giftEvents}} 笔</small><small v-if="x.startedAt">开播目标 {{x.targetAtStart}} · {{x.giftEvents}} 笔 · {{x.endedAt?'已结束':'直播中'}}</small><strong>{{x.count??x.peachCount??x.total}} 桃</strong></div>
    </div>
  </div>
 </template>
</template>
<script setup lang="ts">
import {computed,ref} from 'vue'
import {useRouter,useRoute} from 'vue-router'
import {state,goal,act,ask,fmt} from '../stores/studio'
import StudioGoalEditor from '../components/StudioGoalEditor.vue'
import StudioBoardEditor from '../components/StudioBoardEditor.vue'
import StudioPeachLook from '../components/StudioPeachLook.vue'
const sections=computed(()=>({goal:state.value.audiencePeach?'目标与挂件':'每日目标',ranks:'贡献榜',look:'投桃外观',history:'投桃记录'}))
const route=useRoute(),router=useRouter()
const section=computed(()=>['ranks','history','look'].includes(String(route.query.section))?String(route.query.section):'goal')
function choose(id:string){
 if(section.value!==id)void router.push({path:route.path,query:{...route.query,tab:'peach',section:id}})
}
const manual=ref(goal.value.todayTotal),history=ref('history')
const rows=computed(()=>history.value==='history'?state.value.history:goal.value[history.value])
</script>
<style scoped>
.peach-nav{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.peach-nav button{cursor:pointer;font:inherit;color:var(--td-text-color-primary);background:var(--td-bg-color-container);border:1px solid var(--td-border-level-1-color);padding:6px 14px;border-radius:6px}
.peach-nav button[aria-pressed=true],.peach-nav button:hover{background:var(--td-brand-color-light);border-color:var(--td-brand-color-focus);color:var(--td-brand-color)}
.peach-nav small{margin-left:auto;color:var(--td-text-color-secondary)}
.swatch{display:block;width:16px;height:16px;border-radius:4px;border:1px solid #8884}
</style>
