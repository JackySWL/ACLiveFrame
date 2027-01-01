<template>
 <div class="obs-endpoint">
  <div class="endpoint-title">
   <strong>OBS 本机连接 · 选填</strong>
   <button v-if="compact" type="button" :disabled="locked" :aria-expanded="edit" @click="edit=!edit">{{edit?'收起端口':('端口 '+port+' · 修改')}}</button>
  </div>
  <div v-if="!compact||edit||changed" class="endpoint-options">
   <div class="address-fields">
    <t-input v-model="draft" aria-label="OBS 本机端口或地址" placeholder="ws://127.0.0.1:4455" :disabled="locked"/>
    <t-button variant="outline" :loading="saving" :disabled="locked||!changed||!draft.trim()" @click="saveAddress">保存地址</t-button>
    <button type="button" :disabled="locked" @click="draft=standard">用默认端口</button>
   </div>
   <small>可只填数字，例如 4455。更换地址后请重新填写密码。</small>
  </div>
  <p v-if="compact">在 OBS「工具 → WebSocket 服务器设置」启用服务，保留身份认证，在「显示连接信息」中只复制服务器密码。请勿填写 IP 地址或串流密钥。</p>
  <slot :changed="changed||saving" />
 </div>
</template>
<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {state,act,probing} from '../stores/studio'
const props=defineProps<{compact?:boolean,disabled?:boolean}>()
const standard='ws://127.0.0.1:4455'
const draft=ref(''),saving=ref(false),edit=ref(false)
const saved=computed(()=>state.value?.config?.obsUrl||'')
const locked=computed(()=>!!props.disabled||saving.value||probing.value)
const changed=computed(()=>draft.value.trim()!==saved.value)
const port=computed(()=>!saved.value?'4455':saved.value.match(/:(\d+)\/?$/)?.[1]||(saved.value.startsWith('wss:')?'443':'80'))
watch(saved,value=>{draft.value=value},{immediate:true})
async function saveAddress(){
 if(locked.value||!changed.value)return
 saving.value=true
 try{
  if(await act('obsAddress',{obsUrl:draft.value.trim()},'OBS 地址已保存')){
   draft.value=saved.value;edit.value=false
  }
 }finally{saving.value=false}
}
</script>
<style scoped>
.obs-endpoint{display:flex;gap:9px;flex-direction:column;min-width:0}
.endpoint-title,.address-fields{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.endpoint-title{justify-content:space-between;font-size:14px}
.address-fields :deep(.t-input__wrap){flex:1 1 150px}
button:not(.t-button){font:inherit;color:var(--td-brand-color);border:none;background:none;padding:3px 0;cursor:pointer;font-size:13px}
button:disabled{opacity:.55}
small,p{color:var(--td-text-color-secondary);font-size:12px;line-height:1.6;margin:0}
</style>
