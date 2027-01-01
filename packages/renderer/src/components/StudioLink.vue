<template>
 <div class="st-row">
  <strong style="min-width:108px">{{name}}</strong>
  <span v-if="!simple" class="grow st-code">{{url||'输出未启动'}}</span>
  <t-button variant="text" size="small" theme="primary" :disabled="!url" @click="act('preview',{src})">{{simple?'查看已保存效果':'预览'}}</t-button>
  <t-button variant="outline" size="small" :disabled="!url" @click="copy(url)">{{simple?'复制 OBS 地址':'复制链接'}}</t-button>
  <t-button v-if="src!=='danmakuSelf'" size="small" variant="text" :disabled="!url" theme="primary" @click="act('desktop',{value:src})">桌面显示</t-button>
 </div>
 <details v-if="simple"><summary style="cursor:pointer">怎么放进 OBS？</summary>
  <p>先保存设置，再点「复制 OBS 地址」。在 OBS 的「来源」下点加号，选「浏览器」，把地址粘贴到「URL」并确定。下次只要在这里保存修改即可。</p>
  <small class="st-code">{{url||'请先检查挂件服务'}}</small>
 </details>
 <div v-if="state.desktop===src" class="st-row">
  <t-button size="small" variant="outline" @click="act('lock')">{{state.locked?'允许拖动':'鼠标穿透'}}</t-button>
  <t-button size="small" variant="text" @click="act('desktop',{value:''})">关闭桌面挂件</t-button>
  <small>{{state.keys.join(' · ')}}</small>
 </div>
</template>
<script setup lang="ts">
import {computed} from 'vue'
import {state,act,copy} from '../stores/studio'
const props=defineProps<{name:string,src:string,simple?:boolean}>()
const url=computed(()=>state.value.obs.base?state.value.obs.base+'/obs/'+props.src:'')
</script>
