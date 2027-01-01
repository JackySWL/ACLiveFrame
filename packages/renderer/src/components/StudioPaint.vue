<template>
 <details class="paint-field" :data-paint="label">
  <summary>
   <span class="sample"><i :style="{background:modelValue||fallback}"></i></span>
   <span class="label">{{label}}</span><span class="hint">{{paintName(modelValue||'')}}</span>
   <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
  </summary>
  <div class="pick">
   <p v-if="!paint&&modelValue">保留了原来的样式。选新颜色后才会替换。</p>
   <div class="types" v-if="gradient">
    <button type="button" :aria-pressed="paint?.stops.length===1" @click="setType(false)">纯色</button>
    <button type="button" :aria-pressed="!!paint&&paint.stops.length>1" @click="setType(true)">渐变</button>
    <button v-if="multiple" type="button" @click="flip">交换颜色</button>
   </div>
   <div v-if="multiple" class="types stops">
    <button type="button" v-for="(s,i) in value.stops" :key="i" :aria-pressed="spot===i" @click="spot=i">
     <i :style="{background:asColor(s)}"></i>第 {{i+1}} 色
    </button>
   </div>
   <div class="swatches">
    <button type="button" v-for="[name,color] in palette" :key="color" :title="name" :aria-label="label+'选'+name" :aria-pressed="current.hex===color&&current.alpha>0" :style="{background:color}" @click="change({hex:color,alpha:current.alpha||100})"></button>
    <label class="custom">更多颜色<input type="color" :aria-label="label+'调色盘'" :value="current.hex" @input="change({hex:($event.target as HTMLInputElement).value,alpha:current.alpha||100})"></label>
   </div>
   <StudioRange :label="multiple?'当前颜色浓度':'颜色浓度'" :min="0" :max="100" unit="%" :model-value="current.alpha" @update:model-value="change({alpha:$event})"/>
   <div v-if="multiple" class="types">
    <span>方向</span><button type="button" v-for="[name,angle] in axes" :key="angle" :aria-pressed="value.angle===angle" @click="apply({...value,angle})">{{name}}</button>
   </div>
   <div class="paint-footer">
    <button type="button" v-if="transparent" @click="emit('update:modelValue','transparent')">设为全透明</button>
    <details><summary>高级色值</summary>
     <t-input :model-value="modelValue" placeholder="保留自定义颜色" @update:model-value="(v:string)=>emit('update:modelValue',v)"/>
    </details>
   </div>
  </div>
 </details>
</template>
<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {decodePaint,encodePaint,paintName,shade,asColor,type Shade,type Paint} from '../utils/studioPaint'
import StudioRange from './StudioRange.vue'
const props=withDefaults(defineProps<{label:string;modelValue?:string;gradient?:boolean;transparent?:boolean;fallback?:string}>(),{fallback:'#6381f2'})
const emit=defineEmits<{(event:'update:modelValue',value:string):void}>()
const axes:[string,number][]=[['向右',90],['向下',180],['右下',135],['右上',45]]
const palette=[['白色','#ffffff'],['墨色','#192338'],['雾灰','#a6b0c3'],['奶油','#fff0c7'],['橘子','#ff934c'],['蜂蜜','#ffcd52'],['珊瑚','#ff685e'],['蜜桃','#ff82aa'],['玫红','#cf285c'],['薰衣草','#b193fc'],['葡萄','#7953c7'],['夜蓝','#354080'],['晴空','#508cff'],['湖水','#38cee0'],['薄荷','#57d6a7'],['松绿','#157868']]
const spot=ref(0)
const paint=computed(()=>decodePaint(props.modelValue||''))
const value=computed<Paint>(()=>paint.value||decodePaint(props.fallback)||{angle:135,stops:[shade('#6381f2')!]})
const multiple=computed(()=>props.gradient&&value.value.stops.length>1)
const current=computed(()=>value.value.stops[spot.value]||value.value.stops[0])
watch(()=>value.value.stops.length,()=>{spot.value=0},{flush:'sync'})
function apply(p:Paint){emit('update:modelValue',encodePaint(p))}
function change(delta:Partial<Shade>){
 const c={...current.value,...delta}
 apply({...value.value,stops:multiple.value?value.value.stops.map((v,i)=>i===spot.value?c:v):[c]})
}
function setType(gradient:boolean){
 if(gradient&&multiple.value)return
 const first={...current.value,at:'',alpha:current.value.alpha||100}
 apply({angle:135,stops:gradient?[first,shade(first.hex==='#7986ff'?'#59e6d1':'#7986ff')!]:[first]})
}
function flip(){
 const prev=value.value.stops
 apply({...value.value,stops:prev.map((s,i)=>({...prev[prev.length-1-i],at:s.at}))})
}
</script>
<style scoped>
.paint-field{border:1px solid var(--td-component-border);border-radius:8px;overflow:hidden;background:var(--td-bg-color-container);min-width:0}
.paint-field[open]{border-color:var(--td-brand-color-focus)}
summary{cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}
.paint-field>summary{display:flex;align-items:center;gap:9px;min-height:40px;padding:7px 10px}
.paint-field>summary:hover{background:var(--td-bg-color-container-hover)}
.paint-field[open]>summary svg{transform:rotate(180deg)}
.label{flex:1}
.hint{color:var(--td-text-color-secondary);font-size:12px}
.sample{width:46px;height:23px;border-radius:5px;background:repeating-conic-gradient(#d6d9df 0 25%,white 0 50%) 50% / 10px 10px;overflow:hidden}
.sample i{display:block;width:100%;height:100%;box-shadow:inset 0 0 0 1px #0002;border-radius:inherit}
.pick{display:grid;gap:11px;padding:4px 12px 12px}
button,.custom{font:inherit;cursor:pointer;border:none;border-radius:5px;position:relative;color:inherit;background:var(--td-bg-color-secondarycontainer);padding:3px 8px}
button:hover,.custom:hover,button[aria-pressed=true]{color:var(--td-brand-color);background:var(--td-brand-color-light)}
.types,.swatches,.paint-footer{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13px}
.stops button{display:flex;align-items:center;gap:6px}
.stops i{width:15px;height:15px;box-shadow:inset 0 0 0 1px #0002;border-radius:50%}
.swatches{gap:8px}
.swatches button{height:24px;width:24px;padding:0;box-shadow:inset 0 0 0 1px #0002;border-radius:50%}
.swatches button:is(:hover,[aria-pressed=true]){outline:2px solid var(--td-brand-color);outline-offset:2px}
.custom{position:relative;overflow:hidden;color:var(--td-brand-color)}
.custom input{position:absolute;cursor:pointer;inset:0;opacity:0;height:100%;width:100%}
.custom:focus-within{outline:2px solid var(--td-brand-color)}
.paint-footer{justify-content:space-between}
.paint-footer summary{color:var(--td-text-color-secondary)}
.paint-footer details[open]{width:100%}
</style>
