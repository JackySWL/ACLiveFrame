<template>
 <div class="timer" :data-timer="mode">
  <div class="dial">
   <span>{{status}}</span>
   <strong data-timer-reading><ToolReading :tool="reading"/></strong>
   <small v-if="down">设定时长　{{durationText(duration)}}</small>
   <small v-else>时　∶　分　∶　秒　.　百分秒</small>
  </div>
  <div v-if="down" class="duration">
   <div class="dur-row">
    <label v-for="(field,i) in units" :key="field.name">
     <input :value="parts[i]" :aria-label="'倒计时'+field.name" :data-part="i"
       type="number" inputmode="numeric" min="0" :max="field.max" step="1" :disabled="running"
       @input="changePart(i,$event)" @keydown.enter="begin"/>
     {{field.name}}
    </label>
   </div>
   <div class="total"><label for="tool-seconds">总秒数</label>
    <input id="tool-seconds" aria-label="倒计时总秒数" data-seconds :value="total" type="number" step="1" min="1" max="86400"
     :disabled="running" @input="changeTotal" @keydown.enter="begin"/>
    <button v-for="m in [1,5,10]" :key="m" type="button" :disabled="running" @click.prevent="setDuration(m*60)">{{m}} 分</button>
   </div>
   <div class="invalid" v-if="!valid" role="alert">请设置 1 秒到 24 小时，分、秒为 0 到 59。</div>
  </div>
  <div class="buttons">
   <t-button data-timer-start :disabled="running||!valid||busy" @click="begin">{{resumable?'继续':'开始'}}</t-button>
   <t-button data-timer-pause variant="outline" :disabled="!running||busy" @click="run('pause')">暂停</t-button>
   <t-button data-timer-reset variant="outline" :disabled="busy" @click="reset">重置</t-button>
  </div>
  <p v-if="running">切换工具会继续计时。{{down?'暂停后可以调整时长。':''}}</p>
  <p v-else-if="changed">已调整时长，点「开始」重新倒计时。</p>
  <p v-else-if="resumable">点「继续」接着计时，点「重置」归零。</p>
  <p v-else-if="down">重置后保留设定时长，点「开始」再来一轮。</p>
  <p v-else>点「开始」计时，暂停后可查看精确用时。</p>
  <button type="button" v-if="timer&&!changed&&!shown" class="again" data-timer-show :disabled="busy" @click="run('show')">将{{down?'倒计时':'秒表'}}显示到挂件</button>
 </div>
</template>
<script setup lang="ts">
import {computed,ref} from 'vue'
import {game} from '../stores/studio'
import ToolReading from './ToolReading.vue'
import {durationText,type ToolTimer} from '../../../../native/model/toolTime'
const props=defineProps<{mode:'up'|'down',timer?:ToolTimer,shown:boolean,duration:number}>()
const emit=defineEmits<{duration:[seconds:number]}>()
const down=computed(()=>props.mode==='down')
const units=[{name:'时',max:24},{name:'分',max:59},{name:'秒',max:59}]
const total=ref(String(props.duration))
const parts=ref(durationText(props.duration).split(':'))
const busy=ref(false)
const running=computed(()=>!!props.timer?.started)
const changed=computed(()=>down.value&&!!props.timer&&props.timer.span!==props.duration*1000)
const valid=computed(()=>!down.value||(
  /^\d+$/.test(total.value)&&Number(total.value)>=1&&Number(total.value)<=86400&&
  parts.value.every((v,i)=>/^\d+$/.test(v)&&Number(v)<=units[i]!.max)
))
const resumable=computed(()=>!running.value&&!changed.value&&!!props.timer?.elapsed&&
 (!down.value||props.timer.elapsed<props.timer.span))
const status=computed(()=>{
 if(running.value)return down.value?'倒计时中':'计时中'
 if(resumable.value)return '已暂停'
 if(!changed.value&&down.value&&props.timer?.elapsed===props.timer?.span&&props.timer)return '时间到'
 return props.timer?.reset&&!changed.value?'已重置':'准备就绪'
})
const reading=computed(()=>props.timer&&!changed.value?{timer:props.timer}:{value:down.value?durationText(props.duration):'00:00:00.00'})
function setDuration(n:number) {
 total.value=String(n)
 parts.value=durationText(n).split(':')
 emit('duration',n)
}
function changePart(i:number,e:Event){
 parts.value[i]=(e.target as HTMLInputElement).value
 const n=parts.value.reduce((acc,v)=>acc*60+Number(v),0)
 total.value=String(n)
 if(valid.value)emit('duration',n)
}
function changeTotal(e:Event) {
 total.value=(e.target as HTMLInputElement).value
 const n=Number(total.value)
 if(/^\d+$/.test(total.value)&&n>=1&&n<=86400)setDuration(n)
}
async function run(op:string){
 if(busy.value)return
 busy.value=true
 try{await game('timer',{op,mode:props.mode,seconds:props.duration})}
 finally{busy.value=false}
}
function begin(){
 if(!running.value&&valid.value)void run(resumable.value?'resume':'start')
}
function reset(){
 setDuration(props.duration)
 void run('reset')
}
</script>
<style scoped>
.timer{display:grid;gap:16px;container-type:inline-size;align-content:start}
.dial{display:grid;justify-items:center;padding:23px 8px;gap:5px;background:linear-gradient(116deg,#132942,#1d4066);border-radius:12px;color:#c4dafe;font-weight:500}
.dial strong{font:600 clamp(24px,10.3cqi,44px)/1.3 'Segoe UI',sans-serif;color:white}
.dial small{color:#c4dafe}
.duration{display:grid;gap:10px}
.dur-row,.buttons{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
label,.total{display:flex;align-items:center;gap:7px;white-space:nowrap;font-size:13px;min-width:0}
input,.total button{min-width:0;width:100%;height:36px;border-radius:7px;border:1px solid var(--td-component-border);background:var(--td-bg-color-container);color:inherit;font:inherit}
input{padding-left:6px;text-align:center;font-size:16px;font-variant-numeric:tabular-nums}
.total button{width:auto;padding:0 9px;cursor:pointer;color:var(--tool-accent);background:var(--key-accent);border-color:transparent}
.total input{flex:1}
input:focus-visible,button:focus-visible{outline:2px solid var(--tool-accent);outline-offset:1px}
button:disabled,input:disabled{opacity:.6;cursor:not-allowed}
.buttons :deep(button){height:40px}
.again{cursor:pointer;color:var(--tool-accent);border:0;background:none;padding:2px;font:inherit}
.invalid{color:var(--tool-danger)}
@container(max-width:310px){.total{flex-wrap:wrap}.total input{min-width:85px}.total button{padding:0 6px}.dur-row{gap:5px}}
</style>
