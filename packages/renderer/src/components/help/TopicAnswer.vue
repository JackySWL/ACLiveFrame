<template>
 <section class="answer" :class="{tight:small}" aria-live="polite" :data-answer="entry.id">
  <HelpPicture :kind="entry.picture" />
  <div>
   <h3>{{entry.title}}</h3>
   <ol>
    <li v-for="line in entry.tips" :key="line">{{line}}</li>
    <li v-if="entry.id==='chat'&&!state?.audiencePeach">当前模式投桃只在主播后台显示。</li>
    <li v-if="entry.id==='skin'&&state?.audiencePeach">投桃榜可勾选「跟随弹幕配色」。</li>
   </ol>
   <t-button data-answer-go variant="outline" theme="primary" @click="jump">{{entry.label}}</t-button>
  </div>
 </section>
</template>
<script setup lang="ts">
import {useRouter} from 'vue-router'
import {state} from '../../stores/studio'
import {openPilot} from '../../stores/pilot'
import HelpPicture from './HelpPicture.vue'
import type {HelpTopic} from './guideData'
const props=defineProps<{entry:HelpTopic;small?:boolean}>()
const emit=defineEmits(['local'])
const router=useRouter()
function jump(){
 const path=props.entry.path
 if(path==='pilot:mode')openPilot('mode')
 else if(props.small&&path.startsWith('/system/rescue'))emit('local')
 else void router.push(path)
}
</script>
<style scoped>
.answer{display:grid;gap:16px;align-items:start;line-height:1.6}
.answer.tight{grid-template-columns:minmax(155px,28%) 1fr;align-items:center;gap:20px}
.answer:not(.tight) .picture{max-width:355px;justify-self:center}
h3{font-size:17px;line-height:1.45;color:var(--td-text-color-primary)}
ol{display:grid;list-style:none;gap:9px;margin:12px 0 16px}
li{display:flex;gap:9px;font-size:14px;color:var(--td-text-color-secondary);counter-increment:steps}
li::before{content:counter(steps);color:var(--td-brand-color);background:var(--td-brand-color-light);border-radius:50%;font-size:12px;font-weight:600;line-height:20px;flex:0 0 20px;height:20px;text-align:center}
.tight ol{margin:7px 0 10px;gap:4px}
.tight li{font-size:13px}
</style>
