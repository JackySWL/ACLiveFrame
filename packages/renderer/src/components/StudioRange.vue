<template>
 <div class="studio-range">
  <div><span>{{label}}</span><output>{{text??(modelValue+unit)}}</output></div>
  <div>
   <button type="button" :aria-label="'减小'+label" :disabled="modelValue<=min" @click="change(modelValue-step)">−</button>
   <input type="range" :aria-label="label" :min="min" :max="max" :step="step" :value="modelValue" @input="change(Number(($event.target as HTMLInputElement).value))">
   <button type="button" :aria-label="'增大'+label" :disabled="modelValue>=max" @click="change(modelValue+step)">＋</button>
  </div>
 </div>
</template>
<script setup lang="ts">
const props=withDefaults(defineProps<{label:string;modelValue:number;min:number;max:number;step?:number;unit?:string;text?:string}>(),{unit:'',step:1})
const emit=defineEmits<{(event:'update:modelValue',value:number):void}>()
function change(value:number){emit('update:modelValue',+Math.max(props.min,Math.min(props.max,value)).toFixed(3))}
</script>
<style scoped>
.studio-range{display:grid;gap:4px;min-width:0;width:100%}
.studio-range>div{display:flex;align-items:center;justify-content:space-between;gap:9px}
output{font-variant-numeric:tabular-nums;color:var(--td-brand-color);font-size:13px}
input{flex:1;min-width:40px;height:20px;margin:0;accent-color:var(--td-brand-color);cursor:pointer}
button{border-radius:6px;width:26px;height:26px;background:var(--td-bg-color-secondarycontainer);border:1px solid var(--td-component-border);font-size:16px;font-weight:500;line-height:1;color:inherit;cursor:pointer}
button:hover:not(:disabled){background:var(--td-brand-color-light);color:var(--td-brand-color)}
button:disabled{opacity:.42;cursor:default}
</style>
