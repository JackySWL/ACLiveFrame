<template><span class="reading">{{value}}</span></template>
<script setup lang="ts">
import {computed, ref, watch} from 'vue'
import {toolText,refreshMs,type ToolOutput} from '../../../../native/model/toolTime'
const props=defineProps<{tool:ToolOutput}>()
const time=ref(Date.now())
const value=computed(()=>toolText(props.tool,time.value))
// Only this text is reactive at stopwatch speed. A paused or static readout has no timer.
watch(()=>refreshMs(props.tool),(ms,_,cleanup)=>{
  time.value=Date.now()
  if(!ms)return
  const handle=window.setInterval(()=>{time.value=Date.now()},ms)
  cleanup(()=>window.clearInterval(handle))
},{immediate:true})
</script>
<style scoped>
.reading{font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
</style>
