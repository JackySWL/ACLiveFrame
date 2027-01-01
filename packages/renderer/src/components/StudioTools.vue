<template>
 <section class="toolbox" data-toolbox>
  <nav class="tools-switch" aria-label="切换工具">
   <button v-for="item in tabs" :key="item.id" type="button" :data-tool="item.id" :aria-pressed="sheet.tool===item.id" @click="sheet.tool=item.id">
    <t-icon :name="item.icon" size="19px"/>{{item.title}}
    <i v-if="games.timers?.[item.id]?.started" aria-label="计时中"></i>
   </button>
  </nav>
  <div class="tools-layout">
   <div class="st-box active-tool">
    <template v-if="locked">
     <p class="pending">{{lab.status==='paused'?'排练已暂停，请先继续模拟。':'模拟已掉线，请先模拟重连。'}}</p>
    </template>
    <div :inert="locked">
     <ToolCalculator v-if="sheet.tool==='calc'" :sheet="sheet" @publish="publish"/>
     <ToolTimer v-else-if="sheet.tool==='up'||sheet.tool==='down'" :key="sheet.tool" :mode="sheet.tool"
       :timer="games.timers?.[sheet.tool]" :shown="output?.timer?.mode===sheet.tool"
       :duration="sheet.duration" @duration="sheet.duration=$event"/>
     <div v-else-if="sheet.tool==='random'" class="generator">
      <div class="number-box"><span>抽取结果</span><strong data-draw-value>{{sheet.random||'—'}}</strong></div>
      <form class="range" @submit.prevent="draw">
       <label>最小值<input v-model="sheet.low" aria-label="最小值" data-low type="text" inputmode="numeric" maxlength="17" @input="issue=''"/></label>
       <span>至</span>
       <label>最大值<input v-model="sheet.high" aria-label="最大值" data-high type="text" inputmode="numeric" maxlength="17" @input="issue=''"/></label>
       <button type="submit" data-roll>生成随机数</button>
      </form>
      <span v-if="issue" role="alert" class="issue">{{issue}}</span>
      <p v-else>随机抽取一个整数，包含最小值和最大值。</p>
      <button type="button" class="text-link" v-if="sheet.random" @click="publish('随机数',sheet.random)">再次显示上次结果</button>
     </div>
     <div v-else class="generator">
      <div class="number-box"><span>当地时间</span><strong><ToolReading :tool="clock"/></strong></div>
      <t-button data-clock-show @click="publish('当地时间','clock')">显示到挂件</t-button>
      <p>显示电脑当前时间，自动按 24 小时制更新。</p>
     </div>
    </div>
   </div>
   <div class="st-box output-card">
    <div class="st-head">
     <h3>OBS 工具挂件</h3>
     <button class="text-link" type="button" data-clear-tool :disabled="locked||!output" @click="clearOutput">清空挂件</button>
    </div>
    <div class="monitor" data-tool-output>
     <div class="monitor-frame" v-if="output">
      <span>{{output.label}}</span>
      <strong><ToolReading :tool="output"/></strong>
     </div>
     <div v-else class="idle"><t-icon name="desktop" size="32px"/><span>还没有显示内容</span></div>
    </div>
    <p class="hint">{{hint}}切换工具会保留当前画面。</p>
    <div class="links"><StudioLink src="tools" name="直播小工具"/></div>
    <details>
     <summary>怎么放进 OBS？</summary>
     <p>复制上面的链接，在 OBS 的「来源」点 ＋，选择「浏览器」并粘贴。保持工具箱打开，无需输入 OBS 密码。</p>
    </details>
   </div>
  </div>
 </section>
</template>
<script setup lang="ts">
import {computed,ref} from 'vue'
import {state,game} from '../stores/studio'
import {useToolSession} from '../stores/toolSession'
import {drawInteger} from '../../../../native/model/calculator'
import ToolReading from './ToolReading.vue'
import ToolCalculator from './ToolCalculator.vue'
import ToolTimer from './ToolTimer.vue'
import StudioLink from './StudioLink.vue'

const tabs=[
 {id:'calc',title:'计算器',icon:'calculator'},
 {id:'up',title:'秒表',icon:'watch'},
 {id:'down',title:'倒计时',icon:'hourglass'},
 {id:'random',title:'随机数',icon:'swap'},
 {id:'clock',title:'时钟',icon:'time'}
] as const
const sheet=useToolSession()
const lab=computed(()=>state.value.rehearsal)
const games=computed(()=>lab.value?.games||state.value.games)
const locked=computed(()=>!!lab.value&&lab.value.status!=='running')
const output=computed(()=>games.value.tool)
const issue=ref('')
const clock={value:'clock'}
const hint=computed(()=>{
 if(sheet.tool==='calc')return '按「=」时同步算式和结果。'
 if(sheet.tool==='random')return '生成后自动显示抽到的数字。'
 if(sheet.tool==='clock')return '点「显示到挂件」切换到时钟。'
 return '点「开始」或「继续」同步计时。'
})
function publish(label:string,value:string){
 if(!locked.value)void game('tool',{label,value})
}
function clearOutput(){if(!locked.value)void game('tool',{clear:true})}
function draw(){
 try{
  sheet.random=String(drawInteger(sheet.low,sheet.high))
  issue.value=''
  publish('随机数',sheet.random)
 }catch(e){issue.value=(e as Error).message}
}
</script>
<style scoped>
.toolbox{--tool-accent:#1353bd;--key-accent:#e9f1ff;--key-hover:#d9e7fd;--tool-danger:#c32c36;min-width:0;container-type:inline-size}
:is(.theme-dark,html[data-theme=dark],html[theme-mode=dark]) .toolbox{--tool-accent:#aacaff;--key-accent:#243c61;--key-hover:#344e72;--tool-danger:#ffafb5}
.tools-switch{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));padding:5px;gap:5px;margin-bottom:12px;border-radius:11px;background:var(--td-bg-color-container);border:1px solid var(--td-component-border)}
.tools-switch button,.text-link{cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-width:0;color:inherit;background:none;border:none;font:inherit}
.tools-switch button{padding:6px;min-height:38px;border-radius:8px;font-weight:500;position:relative}
.tools-switch button:hover{background:var(--td-bg-color-secondarycontainer)}
.tools-switch button[aria-pressed=true]{background:var(--key-accent);color:var(--tool-accent);font-weight:600}
.tools-switch i{width:7px;height:7px;background:#00ac7a;border-radius:50%;position:absolute;right:7px;top:7px}
.tools-layout{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:start;gap:14px}
.active-tool>div{min-width:0}
.studio .pending{color:var(--tool-danger)}
.text-link{color:var(--tool-accent);font-size:13px;padding:0}
.text-link:disabled{opacity:.5;cursor:default}
.generator{display:grid;gap:16px;container-type:inline-size}
.number-box{display:grid;justify-items:center;align-content:center;gap:4px;min-height:140px;border-radius:12px;background:linear-gradient(120deg,#142b44,#21446e);color:#c9dcff}
.number-box strong{font:600 clamp(24px,12cqi,50px)/1.2 'Segoe UI',sans-serif;font-variant-numeric:tabular-nums;text-align:center;color:#fff;overflow-wrap:anywhere;max-width:100%}
.range{display:grid;align-items:end;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:12px}
.range label{display:grid;gap:4px;font-size:13px}
.range span{line-height:38px}
.range input{min-width:0;height:38px;border-radius:6px;border:1px solid var(--td-component-border);font-size:17px;text-align:center;background:var(--td-bg-color-container);color:inherit}
.range button{grid-column:1/-1;border:none;color:white;background:#1256cf;cursor:pointer;font-size:15px;height:41px;border-radius:7px}
.range button:hover{background:#104ab5}
.range input:focus-visible,button:focus-visible{outline:2px solid var(--tool-accent);outline-offset:2px}
.issue{color:var(--tool-danger)}
.monitor{border-radius:10px;min-height:132px;display:grid;align-items:center;padding:14px;background-color:#1e2b40;background-image:radial-gradient(#405068 .8px,transparent .9px);background-size:11px 11px;container-type:inline-size}
.monitor-frame{border-radius:11px;background:#1a1a26e6;color:white;padding:14px 16px;overflow-wrap:anywhere;line-height:1.4}
.monitor-frame>span{font-size:15px}
.monitor-frame strong{display:block;margin-top:5px;font-size:clamp(19px,8cqi,29px)}
.idle{color:#dee8fe;display:grid;gap:9px;justify-items:center}
.links{border-top:1px solid var(--td-component-border);padding-top:11px}
.links :deep(.st-code){flex-basis:100%;font-size:12px;white-space:normal;word-break:break-all}
.links :deep(.st-row){column-gap:6px;row-gap:6px}
summary{color:var(--tool-accent);cursor:pointer;font-size:13px}
details p{margin-top:5px}
@container(max-width:639px){.tools-layout{grid-template-columns:1fr}.tools-switch button{flex-direction:column;font-size:13px;gap:3px;padding:5px 0}}
</style>
