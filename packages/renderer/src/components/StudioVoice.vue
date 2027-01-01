<template>
 <div class="st-box">
  <div class="st-head"><h3>分段播报</h3><t-button @click="save()">保存播报规则</t-button></div>
  <div class="st-row"><t-select style="width:126px" v-model="kind"><t-option v-for="(n,k) in types" :key="k" :label="n" :value="k"/></t-select>
   <t-checkbox v-model="cfg.combineVoice">同一人评论连读</t-checkbox>等待上限<t-input-number v-model="cfg.voiceQueue" :min="1" :max="50"/></div>
  <p>文字和变量连续朗读，遇到音频时先播放文件再继续。没有分段时使用上方模板。纯表情和标点会跳过。</p>
  <div v-for="(x,i) in parts" :key="kind+i" class="st-row">
   <span class="muted">{{Number(i)+1}} · {{labels[x.type]}}</span>
   <t-select v-if="x.type==='variable'" class="grow" v-model="x.value"><t-option v-for="(n,k) in vars" :key="k" :value="k" :label="n"/></t-select>
   <template v-else><t-input class="grow" v-model="x.value" :placeholder="x.type==='voice'?'音频文件或网址':'文字'"/><t-button v-if="x.type==='voice'" variant="outline" @click="select(x)">本地音频</t-button></template>
   <t-button size="small" variant="outline" :disabled="!i" @click="up(Number(i))">上移</t-button><t-button variant="text" @click="parts.splice(i,1)">移除</t-button>
  </div>
  <div class="st-row"><t-button variant="outline" v-for="(n,k) in labels" :key="k" @click="add(k)">添加{{n}}</t-button></div>
  <t-input :value="cfg.wordMute.join('，')" @change="(v:string)=>cfg.wordMute=v.split(/[，,]/)" placeholder="播报时移除的词，用逗号分隔"/>
  <div class="st-row"><t-input class="grow" v-model="line"/><t-button @click="preview">保存并试听分段</t-button></div>
 </div>
</template>
<script setup lang="ts">
import {computed,ref} from 'vue'
import {cfg,types,speak,act,save} from '../stores/studio'
const kind=ref('danmaku'),line=ref('今天也要加油！')
const parts=computed(()=>cfg.value.chains[kind.value]||[])
const labels:Record<string,string>={text:'文字',variable:'变量',voice:'音频'}
const vars={getNickName:'用户名',getUID:'用户 ID',getContent:'评论',getTime:'时间',getMedalLevel:'牌子等级',getMedalName:'牌子名',getGiftName:'礼物名字',getGiftNumber:'礼物数量',getGiftValue:'礼物价值',getGiftCombo:'连击数',getRichText:'系统通知'}
function add(type:string){(cfg.value.chains[kind.value]||=[]).push({type,value:type==='variable'?'getNickName':''})}
async function select(x:any){const v=await act('asset',{kind:'audio'});if(v)x.value=v}
function up(i:number){const a=parts.value;a.splice(i-1,0,a.splice(i,1)[0])}
async function preview(){if(await save())speak(await act('voicePreview',{kind:kind.value,text:line.value}))}
</script>
