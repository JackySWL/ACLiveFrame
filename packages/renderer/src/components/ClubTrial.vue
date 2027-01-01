<template>
<aside class="st-box pc-trial" data-club-trial>
  <div class="st-head"><h3>试一试</h3><small>点等级看效果 · 不会记账</small></div>
  <div class="pc-crest-row" role="group" aria-label="试算等级">
    <button v-for="item in prefs.tiers" :key="item.id" type="button" :data-sample="item.id" :aria-pressed="selected.id===item.id" @click="emit('select',item)">
      <ClubMark :icon="item.icon" :size="60" :label="item.name"/>
      <strong>{{item.name||'待命名'}}</strong>
      <small>{{idiom(item)}}</small>
    </button>
  </div>
  <div class="pc-chat-demo" :class="{day:light}" :style="{'--pc-sky':'url(&quot;'+moon+'&quot;)'}">
    <div class="pc-view-bubble">
      <div class="pc-demo-speaker">
        <span v-if="avatar" class="pc-face">满<ClubMark v-if="where==='corner'" :icon="selected.icon" :size="23" :petals="style.petals"/></span>
        <span v-if="fan" class="pc-demo-fan">桃花坞 8</span>
        <span v-if="where==='label'" class="pc-demo-title"><ClubMark :icon="selected.icon" :size="24" :petals="style.petals"/>{{selected.name}}</span>
        <strong>小满</strong>
        <ClubMark v-if="where==='after'" :icon="selected.icon" :size="23" :petals="style.petals" :label="selected.name"/>
      </div>
      <div class="pc-demo-line" :style="{color:light?style.light:style.dark}" :class="{'pc-rainbow':style.color==='rainbow'}">今天也来陪你啦！</div>
    </div>
    <div class="pc-demo-alert" data-demo-text>
      <ClubMark v-if="!muted&&prefs.badge!=='silent'" :icon="selected.icon" :size="25"/>
      <span>{{previewText}}</span>
    </div>
  </div>
  <div class="pc-demo-tabs">
    <button v-for="(label,key) in scenes" :key="key" type="button" class="diy-choice" :aria-pressed="scene===key" @click="emit('scene',key)">{{label}}</button>
  </div>
  <div class="pc-checks pc-small">
    <label><input v-model="fan" data-demo-fan type="checkbox"/>有粉丝牌</label>
    <label><input v-model="avatar" type="checkbox"/>有头像</label>
    <label><input v-model="light" type="checkbox"/>浅底</label>
    <label><input v-model="streak" type="checkbox"/>连续 3 个月</label>
  </div>
  <div class="pc-actions diy-opts"><strong>算算本月能到哪一档</strong><button type="button" class="pc-link" @click="reset">重填</button></div>
  <div class="pc-calculator">
    <label v-if="prefs.mode!=='gift'">本月投桃<input v-model.number="p" data-try-p type="number" min="0" max="999999" step="1" /></label>
    <label v-if="prefs.mode!=='peach'">礼物价值 / AC币<input v-model.number="g" data-try-g type="number" min="0" max="999999.999" step=".001"/></label>
  </div>
  <div v-if="!result" class="pc-problem">{{error?'请先修正等级设置':'桃数要填非负整数，礼物金额最多三位小数'}}</div>
  <div v-else data-try-result class="pc-result">
    <div class="pc-actions"><b>{{result.name}}</b><span>{{result.gap}}</span></div>
    <progress :value="result.percent" max="100" aria-label="到下一档的进度"/>
    <small v-if="result.rank">现在入会，将在 {{until}} 到期（北京时间）。</small>
    <small v-else>跨月后重新累计。上月获得的福利保留到期。</small>
  </div>
  <details class="designer-more"><summary>跨月和升级怎么算？</summary>
    <p>1 月 1 日 20 点首次达标，到 1 月 31 日 20 点。1 月 15 日升档，改到 2 月 14 日 20 点。同月重复达同档不会延期。</p>
    <p>2 月 2 日 20 点再次达到升档后的等级，从这次达标起重新计 30 天。旧档和新档同时有效时，先享受较高档。</p>
  </details>
</aside>
</template>
<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {appearance,position,memberWelcome,icons,getRank,progress,validNumber,chinaDate,TERM,type ClubPrefs,type Tier} from '../../../../native/model/club'
import {moon} from '../utils/clubArt'
import {now} from '../stores/studio'
import ClubMark from './ClubMark.vue'
const props=defineProps<{prefs:ClubPrefs,selection:{id:string,rev:number},error:string,scene:string}>()
const emit=defineEmits<{select:[t:Tier],scene:[v:string]}>()
const scenes={visit:'进场欢迎',cheer:'升级庆祝',first:'本场首句'}
const light=ref(false),avatar=ref(true),fan=ref(true),streak=ref(true),p=ref(0),g=ref(0)
const requested=computed(()=>props.prefs.tiers.find(t=>t.id===props.selection.id)||props.prefs.tiers[0]!)
const selected=computed<Tier>(()=>result.value?.rank?props.prefs.tiers[result.value.rank-1]!:requested.value)
const style=computed(()=>appearance(props.prefs,selected.value,streak.value?3:1))
const where=computed(()=>position(props.prefs.badge,fan.value,avatar.value))
function idiom(t:Tier){
  return icons.slice(0,3).find(v=>v.id===t.icon)?.label||(props.prefs.mode==='gift'?t.g+' AC币':t.p+' 桃')
}
const muted=computed(()=>{
  const c=props.prefs
  if(props.scene==='first')return !c.first||!c.local
  return (!c.web&&!c.local)||(props.scene==='visit'?c.welcome==='off':!c.cheer)
})
const previewText=computed(()=>{
  const c=props.prefs,n=selected.value.name
  if(muted.value)return props.scene==='first'?'首句提醒或主播端显示已关闭':'这个效果已关闭'
  if(props.scene==='first')return '仅主播可见 · '+n+' 小满本场第一次发言'
  if(props.scene==='cheer')return '恭喜小满'+(selected.value.id===c.tiers[0]!.id?'成为':'升级为')+n+'！'
  return memberWelcome(c,selected.value,'小满',streak.value?3:1)
})
function reset(){
  p.value=props.prefs.mode==='gift'?0:requested.value.p
  g.value=props.prefs.mode==='gift'?requested.value.g:0
}
watch(()=>[props.selection.rev,requested.value.id,requested.value.p,requested.value.g,props.prefs.mode],reset,{immediate:true})
const until=computed(()=>chinaDate(now.value+TERM))
const result=computed(()=>{
  if(props.error||!validNumber(p.value,false,true)||!validNumber(g.value,true,true))return
  const milli=Math.round(g.value*1000),c=props.prefs,rank=getRank(c,p.value,milli),next=c.tiers[rank]
  const to=next?progress(c.mode,next,p.value,milli):null
  return {rank,name:rank?'达到'+c.tiers[rank-1]!.name:'还未达标',percent:to?.percent??100,
    gap:next&&to?'距'+next.name+'还差 '+to.gap:'已达到最高档'}
})
</script>
