<template>
 <div class="faq-guide">
  <div class="head">
   <h2>常见问题</h2>
   <t-button data-faq-rescue variant="outline" theme="primary" @click="router.push('/system/rescue?issue='+(isTopic(active)?active:'general'))">故障自救 <t-icon name="chevron-right" /></t-button>
  </div>
  <div class="faq-body">
   <div class="list" aria-label="选择遇到的问题">
    <button v-for="item in reasons" :key="item.id" :data-faq="item.id" type="button" :aria-pressed="active===item.id"
     @click="select(item.id)">{{item.title}}<t-icon name="chevron-right"/></button>
   </div>
   <TopicAnswer :entry="chosen" :key="chosen.id"/>
  </div>
 </div>
</template>
<script setup lang="ts">
import {useRouter,useRoute} from 'vue-router'
import {computed} from 'vue'
import {isTopic} from '../../stores/health'
import {reasons} from './guideData'
import TopicAnswer from './TopicAnswer.vue'
const router=useRouter(),route=useRoute()
const chosen=computed(()=>reasons.find(x=>x.id===route.query.issue)||reasons[0]!)
const active=computed(()=>chosen.value.id)
function select(id:string){
 void router.replace({path:'/system/develop',query:{section:'faq',issue:id}})
}
</script>
<style scoped>
.head,.list button{display:flex;align-items:center;justify-content:space-between;gap:8px}
h2{font-size:19px;line-height:1.4}
.faq-body{display:grid;grid-template-columns:minmax(218px,35%) minmax(0,1fr);gap:clamp(18px,3vw,38px);align-items:start;margin-top:14px}
.list{display:grid;gap:4px;max-height:min(490px,calc(100vh - 300px));overflow:auto;padding:2px 9px 3px 2px}
.list button{font:inherit;font-size:14px;color:var(--td-text-color-primary);text-align:left;line-height:1.55;cursor:pointer;border:none;background:transparent;border-radius:7px;padding:9px 11px}
.list button[aria-pressed=true]{color:var(--td-brand-color);background:var(--td-brand-color-light);font-weight:600}
.list button:hover{background:var(--td-bg-color-container-hover)}
.list button:focus-visible{outline:2px solid var(--td-brand-color)}
</style>
