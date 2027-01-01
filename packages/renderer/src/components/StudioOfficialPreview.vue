<template>
 <div ref="slot" class="official-slot" aria-label="AcFun 官方弹幕预览">
   <span>正在加载官方弹幕，预览区域需完整显示</span>
 </div>
</template>
<script setup lang="ts">
import {ref,onMounted,onBeforeUnmount,watch} from 'vue'
import {act} from '../stores/studio'
const props=defineProps<{url:string}>()
const slot=ref<HTMLElement>()
let timer:number,frame=0,last=''
function place(){
 const el=slot.value
 if(!el)return
 const r=el.getBoundingClientRect()
 const visible=r.width>16&&r.height>16&&[[r.left+3,r.top+3],[r.right-3,r.bottom-3],[r.left+r.width/2,r.top+r.height/2]]
   .every(([x,y])=>el.contains(document.elementFromPoint(x,y)))
 const data=visible?{url:props.url,x:r.x,y:r.y,width:r.width,height:r.height}:{hide:true}
 const key=JSON.stringify(data)
 if(last===key)return
 last=key
 void act('officialPreview',data).then(ok=>{if(ok===false&&last===key)last=''})
}
function schedule(){
 if(!frame)frame=requestAnimationFrame(()=>{frame=0;place()})
}
watch(()=>props.url,schedule)
onMounted(()=>{
 window.addEventListener('scroll',schedule,true)
 window.addEventListener('resize',schedule)
 timer=window.setInterval(schedule,350)
 schedule()
})
onBeforeUnmount(()=>{
 window.removeEventListener('scroll',schedule,true)
 window.removeEventListener('resize',schedule)
 clearInterval(timer)
 cancelAnimationFrame(frame)
 void act('officialPreview',{close:true})
})
</script>
<style scoped>
.official-slot{height:clamp(130px,32vh,280px);width:100%;display:grid;place-items:center;color:#d9e1ef;background:#282e3a}
</style>