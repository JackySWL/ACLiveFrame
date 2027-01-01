<template>
 <div class="diy-column widget-options">
  <div v-if="!image" class="diy-column">
   <div v-if="text" class="st-row">
    <StudioRange label="文字大小" :min="9" :max="84" :model-value="Number(v.fontSize)||19" @update:model-value="v.fontSize=$event"/>
    <label>文字粗细
     <select class="diy-select" :value="v.fontWeight||''" @change="v.fontWeight=($event.target as HTMLSelectElement).value">
      <option value="">跟随皮肤</option><option value="lighter">细体</option><option value="normal">正常</option><option value="bold">加粗</option><option value="bolder">更粗</option>
     </select>
    </label>
   </div>
   <StudioPaint v-if="text" v-model="v.color" label="文字颜色" fallback="#ffffff"/>
   <StudioPaint v-if="!tiered" v-model="v.backgroundColor" label="背景颜色" gradient transparent/>
   <StudioRange label="圆角" :min="0" :max="100" :model-value="Number(v.borderRadius)||0" @update:model-value="v.borderRadius=$event"/>
  </div>
  <details v-if="text" class="diy-opts">
   <summary>字体</summary>
   <select aria-label="组件字体" class="diy-select" :value="v.font||''" @change="v.font=($event.target as HTMLSelectElement).value">
    <option value="">系统字体</option><option v-for="f in state.obs.fonts" :key="f" :value="'/fonts/'+f">{{f.replace(/\.[^.]+$/,'')}}</option>
    <option v-if="v.font?.startsWith('/assets/')" :value="v.font">已导入字体</option>
   </select>
   <t-button size="small" variant="outline" @click="chooseFont">选择本地字体</t-button>
  </details>
  <details class="diy-opts">
   <summary>位置和尺寸</summary>
   <div class="diy-column">
    <label class="st-label">排版方式
     <select class="diy-select" :value="v.position||''" @change="v.position=($event.target as HTMLSelectElement).value">
      <option value="">跟随默认排版</option>
      <option value="relative">跟在上一项后面</option><option value="relativeBlock">另起一行</option>
      <option value="absolute">固定在气泡内</option><option value="static">按原顺序排列</option>
     </select>
    </label>
    <div v-for="(name,key) in distances" class="st-row" :key="key">
     <span class="measure-name">{{name}}</span>
     <select class="diy-select" :aria-label="name+'的单位'" :value="scale(key)" @change="scaleChange(key,($event.target as HTMLSelectElement).value)">
      <option value="auto">自动</option><option value="pixel">像素</option><option value="percent">百分比</option>
     </select>
     <t-input-number v-if="scale(key)!=='auto'" :min="scale(key)==='percent'?1:0" :max="scale(key)==='percent'?500:5000" :model-value="Math.abs(Number(v[key]))" :suffix="scale(key)==='percent'?'%':''" @update:model-value="(n:any)=>measure(key,n)"/>
    </div>
    <StudioRange label="旋转角度" :min="-180" :max="180" :model-value="Number(v.rotateZ)||0" unit="°" @update:model-value="v.rotateZ=$event"/>
    <label>叠放顺序 <t-input-number v-model="v.zIndex" :min="-100" :max="9999"/></label>
   </div>
  </details>
  <details class="diy-opts">
   <summary>边框、留白和文字描边</summary>
   <div class="diy-column">
    <StudioPaint v-model="v.borderColor" label="边框颜色" transparent/>
    <StudioRange label="边框粗细" :min="0" :max="18" :model-value="Number(v.borderWidth)||0" @update:model-value="v.borderWidth=$event"/>
    <template v-if="text">
     <StudioPaint v-model="v.textShadowColor" label="描边颜色"/>
     <StudioRange label="描边宽度" :step=".2" :min="0" :max="10" :model-value="Number(v.textShadowWidth)||0" @update:model-value="v.textShadowWidth=$event"/>
    </template>
    <label>对齐
     <select class="diy-select" :value="v.verticalAlign||''" @change="v.verticalAlign=($event.target as HTMLSelectElement).value">
      <option value="">默认</option><option value="top">靠上</option><option value="middle">居中</option><option value="bottom">靠下</option><option value="baseline">与文字对齐</option>
     </select>
    </label>
    <div class="st-fields">
     <label v-for="(name,k) in spaces" :key="k">{{name}}<t-input-number v-model="v[k]" :min="k.startsWith('margin')?-300:0" :max="600" placeholder="默认"/></label>
    </div>
   </div>
  </details>
 </div>
</template>
<script setup lang="ts">
import {computed} from 'vue'
import {state,act} from '../stores/studio'
import StudioRange from './StudioRange.vue'
import StudioPaint from './StudioPaint.vue'
const props=defineProps<{value:any;kind:string;tiered?:boolean}>()
async function chooseFont(){
 const target=v.value
 const file=await act('asset',{kind:'font'})
 if(file&&v.value===target)target.font=file
}
const v=computed(()=>props.value)
const image=computed(()=>['avatar','sharePic'].includes(props.kind))
const text=computed(()=>!image.value&&props.kind!=='mainBlock')
const distances={width:'宽度',height:'高度',left:'距左',top:'距顶',right:'距右',bottom:'距底'}
const spaces={paddingTop:'上方留白',paddingRight:'右侧留白',paddingBottom:'下方留白',paddingLeft:'左侧留白',marginTop:'上方间隔',marginRight:'右侧间隔',marginBottom:'下方间隔',marginLeft:'左侧间隔'}
function scale(key:string){
 const x=v.value[key]
 return x===null||x===undefined||x===''||(['width','height'].includes(key)&&Number(x)===0)?'auto':Number(x)<0?'percent':'pixel'
}
function scaleChange(key:string,unit:string){
 if(unit==='auto'){delete v.value[key];return}
 const prev=Math.abs(Number(v.value[key])||0)
 v.value[key]=unit==='percent'?-Math.min(500,prev||50):prev||(['width','height'].includes(key)?40:0)
}
function measure(key:string,n:any){
 if(typeof n!=='number'||!Number.isFinite(n))return
 v.value[key]=scale(key)==='percent'?-Math.max(1,n):n
}
</script>
<style scoped>.measure-name{min-width:35px}.widget-options .st-row{gap:7px}</style>
