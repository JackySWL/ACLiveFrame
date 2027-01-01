<template>
 <div class="diy-panes">
  <div class="st-box">
   <h3>今天想收到多少桃？</h3>
   <label class="st-label">{{state.audiencePeach?'挂件标题':'目标标题'}}<t-input v-model="draft.title" :maxlength="60" placeholder="请输入目标标题"/></label>
   <div class="st-row">
    <t-input-number style="width:100%" aria-label="每日投桃目标" v-model="draft.target" :min="1" :max="100000000" :decimal-places="0" suffix="桃"/>
    <button v-for="n in [66,233,520,1314]" class="diy-choice" type="button" :data-target="n" :aria-pressed="draft.target===n" :key="n" @click="draft.target=n">{{n}}</button>
   </div>
   <template v-if="state.audiencePeach">
   <div class="st-row">
    <t-checkbox v-model="draft.showIcon">显示桃子</t-checkbox>
    <t-checkbox v-model="draft.showPercent">显示百分比</t-checkbox>
   </div>
   <h3>挑一套配色</h3>
   <div class="goal-schemes">
    <button type="button" v-for="s in schemes" :key="s.name" :data-goal-look="s.name" :aria-pressed="draft.bgColor===s.bg&&draft.barColor===s.bar&&draft.textColor===s.text" :style="{background:s.bg==='transparent'?'#36435c':s.bg,color:s.text}" @click="apply(s)">
     {{s.name}}<i :style="{background:s.bar}"></i>
    </button>
   </div>
   <StudioPaint v-model="draft.barColor" label="进度条" gradient/>
   <StudioPaint v-model="draft.bgColor" label="背景颜色" gradient transparent/>
   <StudioPaint v-model="draft.textColor" label="文字颜色" fallback="#ffffff"/>
   </template>
  </div>
  <div class="diy-column diy-live">
   <div class="st-box">
    <template v-if="state.audiencePeach">
    <div class="diy-head"><h3>实时预览</h3><small>仅自己可见</small></div>
    <div class="st-row">
     <button type="button" class="diy-choice" v-for="(size,k) in sizes" :aria-pressed="layout===k" :key="k" @click="layout=String(k)">{{k}}</button>
    </div>
    <StudioPreview src="peachGoal" :draft="draft" :width="sizes[layout][0]" :height="sizes[layout][1]" :goal-example="example" edit/>
    <t-checkbox v-model="example">用示例进度试颜色，不改变统计</t-checkbox>
    <div class="diy-note">想在 OBS 用这个形状，请把浏览器源的宽度设为 {{sizes[layout][0]}}，高度设为 {{sizes[layout][1]}}。挂件会随窗口大小自动排版。</div>
    </template>
    <div v-else data-private-target>
     <div class="diy-head"><h3>{{draft.title||'每日目标'}}</h3><small>后台预览</small></div>
     <p>今天收到 {{goal.todayTotal}} 桃，目标 {{draft.target||0}} 桃</p>
     <t-progress :percentage="Math.min(100,Math.round(goal.todayTotal*100/Math.max(1,draft.target||1)))" :color="draft.barColor"/>
    </div>
    <div class="diy-footer">
     <span class="diy-flag" :class="{pending:dirty}">{{dirty?'有修改待保存':'已保存'}}</span>
     <t-button variant="outline" :disabled="busy||!dirty&&!previous" @click="dirty?revert():undo()">{{dirty?'撤销修改':'上次设置'}}</t-button>
     <t-button class="goal-save" :loading="busy" @click="update">保存目标</t-button>
    </div>
   </div>
   <div v-if="state.audiencePeach" class="st-box"><StudioLink simple name="投桃进度" src="peachGoal"/></div>
  </div>
 </div>
</template>
<script setup lang="ts">
import {ref} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {goal,act,state} from '../stores/studio'
import {useStudioDraft} from '../stores/studioDraft'
import StudioPreview from './StudioPreview.vue'
import StudioPaint from './StudioPaint.vue'
import StudioLink from './StudioLink.vue'
const sizes:Record<string,number[]>={'单行':[460,56],'标准':[460,96],'竖卡':[240,160]}
const layout=ref('标准'),example=ref(goal.value.todayTotal===0)
const fields=['title','target','barColor','textColor','bgColor','showIcon','showPercent']
const {draft,busy,dirty,previous,revert,undo,commit}=useStudioDraft(
 ()=>Object.fromEntries(fields.map(k=>[k,goal.value.config[k]])),
 value=>act('goal',{value}))
const schemes=[
 {name:'蜜桃',bar:'#ff6c86',bg:'rgba(29, 25, 40, 0.88)',text:'#fff5f4'},
 {name:'青瓷',bar:'#207b69',bg:'#e3f4e9',text:'#154b41'},
 {name:'日落',bar:'linear-gradient(90deg, #fd7f5e, #f3ad23)',bg:'#fff0dc',text:'#6a330e'},
 {name:'星海',bar:'linear-gradient(90deg, #9f9cff, #5de9f4)',bg:'#19244e',text:'#f5f6ff'},
 {name:'奶糖',bar:'#b65cd5',bg:'#ffe9f4',text:'#69365c'},
 {name:'透明',bar:'#ffd56b',bg:'transparent',text:'#ffffff'}
]
function apply(s:typeof schemes[number]){
 Object.assign(draft.value,{barColor:s.bar,bgColor:s.bg,textColor:s.text})
}
function update(){
 if(!draft.value.title?.trim()){MessagePlugin.warning('请填写目标标题');return}
 if(!Number.isInteger(draft.value.target)||draft.value.target<1||draft.value.target>1e8){MessagePlugin.warning('每日目标请填写 1 到 1 亿之间的整数');return}
 return commit('目标已保存，投桃进度已更新')
}
</script>
<style scoped>
.goal-schemes{display:grid;gap:8px;grid-template-columns:repeat(3,minmax(0,1fr))}
.goal-schemes button{border:1px solid #7773;border-radius:8px;cursor:pointer;font:inherit;font-weight:600;padding:7px 10px;display:grid;gap:4px}
.goal-schemes button:hover,.goal-schemes button[aria-pressed=true]{outline:2px solid var(--td-brand-color);outline-offset:1px}
.goal-schemes i{border-radius:6px;height:5px}
</style>
