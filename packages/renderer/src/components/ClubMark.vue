<template>
 <span class="pc-mark" :style="{width:size+'px',height:size+'px',fontSize:Math.round(size*.78)+'px'}" :aria-label="label" role="img">
  <img v-if="src&&!broken" :src="src" alt="" @error="broken=true"/>
  <span v-else>{{fallback}}</span>
  <i v-for="i in petals" :key="i" class="pc-lobe" :style="{transform:'rotate('+((i-1)*72)+'deg)'}"></i>
 </span>
</template>
<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {state} from '../stores/studio'
import {markSource} from '../utils/clubArt'
import {oneGlyph} from '../../../../native/model/club'
const props=withDefaults(defineProps<{icon:string,size?:number,petals?:number,label?:string}>(),{size:24,petals:0,label:'等级图标'})
const broken=ref(false)
const src=computed(()=>markSource(props.icon,state.value?.obs?.base))
const fallback=computed(()=>oneGlyph(props.icon)?props.icon:'桃')
watch(src,()=>{broken.value=false})
</script>
<style scoped>
.pc-mark{flex:none;position:relative;display:inline-flex;justify-content:center;align-items:center;vertical-align:middle;line-height:1}
.pc-mark img{object-fit:contain;width:100%;height:100%;display:block}
.pc-lobe{position:absolute;left:0;top:-10%;height:24%;width:20%;background:#ff9cb8;box-shadow:0 0 0 1px #702f5b;transform-origin:50% 110%;border-radius:60% 60% 25% 25%}
</style>
