<template>
 <dialog ref="dialog" aria-modal="true" aria-labelledby="pc-guide-title" aria-describedby="pc-guide-note"
  data-club-guide class="pg" @cancel.prevent="finish()" @keydown="keys">
  <header class="pg-top">
   <span class="pg-brand"><ClubMark icon="spring" :size="28"/>桃友会 · 新手图解</span>
   <button type="button" class="pg-close" @click="finish()" data-guide-close aria-label="关闭新手图解">
    <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
   </button>
  </header>
  <nav aria-label="教程步骤" class="pg-steps">
   <button type="button" v-for="(part,i) in parts" :key="part.tab" :aria-current="step===i?'step':undefined" :data-guide-step="i" @click="change(i)">
    <b>{{i+1}}</b><span>{{part.tab}}</span>
   </button>
  </nav>
  <section class="pg-body" ref="body">
   <div aria-live="polite" aria-atomic="true">
    <h2 id="pc-guide-title">{{current.title}}</h2>
    <p id="pc-guide-note">{{current.note}}</p>
   </div>
   <template v-if="step===0">
    <div class="pg-art pg-earn">
     <div class="pg-person"><PeachHost/><b>观众小满</b></div>
     <div class="pg-sum" :class="{mix}">
      <span class="pg-peaches"><svg viewBox="0 0 36 36" aria-hidden="true"><path d="M16 14Q23 1 33 4Q29 17 16 14M17 14Q14 3 3 3Q7 15 17 14" fill="#69ca81" stroke="#286c50" stroke-width="1.8"/><path d="M17 32C1 33-2 15 10 12Q16 10 18 6Q20 10 26 12C38 15 34 33 17 32Z" fill="#ff99a0" stroke="#923a59" stroke-width="2"/><path d="M10 16q-4 2-3 5" stroke="white" stroke-width="3" fill="none" stroke-linecap="round"/></svg>{{mix?260:520}} 桃</span>
      <b class="pg-or">{{mix?'＋':'或'}}</b>
      <span class="pg-gifts"><svg viewBox="0 0 36 36" aria-hidden="true"><path d="M5 14h26v17H5z" fill="#ffa660" stroke="#8d4740" stroke-width="2"/><path d="M16 10C2 8 9-2 14 4l4 6 4-6c7-6 10 6-4 6" fill="#ffe395" stroke="#9a4939" stroke-width="2"/><rect x="3" y="10" width="30" height="7" rx="2" fill="#f46382" stroke="#8d3947" stroke-width="2"/><path d="M15 10h6v21h-6z" fill="#ffde74" stroke="#9a4939" stroke-width="1.4"/></svg>{{mix?260:520}} AC币礼物</span>
     </div>
     <svg class="pg-arrow" viewBox="0 0 56 26" aria-hidden="true"><path d="M4 13h44m-12-9 13 9-13 9" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>
     <div class="pg-prize"><ClubMark icon="spring" :size="102"/><b>成为桃友</b></div>
    </div>
    <div class="pg-row" role="group" aria-label="切换示例算法">
     <button type="button" data-guide-either :aria-pressed="!mix" @click="mix=false">任一达标</button>
     <button type="button" data-guide-mix :aria-pressed="mix" @click="mix=true">合并达标</button>
    </div>
    <p class="pg-caption" aria-live="polite">{{mix?'各完成一半，加起来就达标。试算不会更改设置。':'默认满足一项就够。桃数和礼物门槛都由你定。'}}</p>
   </template>
   <template v-else-if="step===1">
    <div class="pg-art pg-dates">
     <div class="pg-month" v-for="(e,i) in days" :key="e.date">
      <div class="pg-date"><span>{{e.date}}</span><ClubMark :icon="e.icon" :size="52"/></div>
      <strong>{{e.what}}</strong>
      <small>{{e.result}}</small>
      <i v-if="i<2" aria-hidden="true">→</i>
     </div>
    </div>
    <div class="pg-row" role="group" aria-label="查看不同达标情形">
     <button type="button" data-guide-same :aria-pressed="!upgrade" @click="upgrade=false">同档续期</button>
     <button type="button" data-guide-upgrade :aria-pressed="upgrade" @click="upgrade=true">中途升级</button>
    </div>
    <p class="pg-caption" aria-live="polite">{{upgrade?'升级从当天重新计 30 天。月初不会收回已获得的身份。':'同月同档只算一次。跨月重新达标，再给完整 30 天。'}}</p>
   </template>
   <template v-else-if="step===2">
    <div class="pg-art pg-stage" :style="{backgroundImage:'url(&quot;'+moon+'&quot;)'}">
     <div class="pg-chat">
      <div><span class="pg-face">满<ClubMark :icon="selected.icon" :size="22"/></span><span class="pg-fan">桃花坞 8</span><strong>小满</strong></div>
      <b :style="{color:inks[selected.color][1]}">今天也来陪你啦！</b>
     </div>
     <div class="pg-banner"><ClubMark :icon="selected.icon" :size="28"/>欢迎{{selected.name}} 小满回来！</div>
    </div>
    <div class="pg-row pg-levels" role="group" aria-label="试试不同徽章">
     <button type="button" v-for="(t,i) in tiers" :key="t.id" :data-guide-tier="i" :aria-pressed="i===tier" @click="tier=i">
      <ClubMark :icon="t.icon" :size="23"/>{{t.name}}
     </button>
    </div>
    <p class="pg-caption">在「会员福利」里选「自定义」，点一下就能插入昵称和等级。</p>
   </template>
   <template v-else>
    <div class="pg-art pg-start">
     <div class="pg-ticket">
      <div class="pg-tix-title"><b>示例抽奖</b><span>仅限有效会员</span></div>
      <div class="pg-friends">
       <div v-for="(who,i) in people" :key="who" :class="{guest:!marks[i]}">
        <ClubMark v-if="marks[i]" :icon="marks[i]!" :size="32"/>
        <svg v-else viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#ecebf4"/><circle cx="16" cy="12" r="5.5" fill="#8a88a0"/><path d="M6 25q2-8 10-8t10 8q-10 9-20 0" fill="#8a88a0"/></svg>
        {{who}}
       </div>
      </div>
      <div class="pg-admit">7 位观众中，<b>5 位</b>可以参加</div>
     </div>
     <div class="pg-ribbon" aria-hidden="true">示例</div>
    </div>
    <div class="pg-row">
     <button type="button" @click="finish('draw')" data-guide-draw>去会员抽奖</button>
     <button type="button" @click="finish('perks')" data-guide-perks>去写欢迎语</button>
    </div>
    <p class="pg-caption">想正式记账？登录后点「启用桃友会」。看完教程不会自动开启。</p>
   </template>
  </section>
  <footer class="pg-footer">
   <button type="button" class="pg-skip" data-guide-skip @click="finish()">跳过教程</button>
   <span>{{step+1}} / {{parts.length}}</span>
   <div>
    <button type="button" class="pg-back" data-guide-back @click="change(step-1)" :disabled="!step">上一步</button>
    <button type="button" class="pg-next" autofocus data-guide-next @click="next">{{step===parts.length-1?'我知道了':'下一步'}}</button>
   </div>
  </footer>
 </dialog>
</template>

<script setup lang="ts">
import {computed,nextTick,onBeforeUnmount,onMounted,ref} from 'vue'
import {inks,tierDefaults} from '../../../../native/model/club'
import {moon} from '../utils/clubArt'
import ClubMark from './ClubMark.vue'
import PeachHost from './PeachHost.vue'
const emit=defineEmits<{dismiss:[target?:'rules'|'perks'|'draw']}>()
const dialog=ref<HTMLDialogElement>()
const body=ref<HTMLElement>()
const step=ref(0),mix=ref(false),upgrade=ref(false),tier=ref(0)
const parts=[
 {tab:'怎么入会',title:'应援达标，自动成为直播间会员',note:'你设门槛，工具箱按月累计每位观众的投桃和礼物。用默认的桃友档试试。'},
 {tab:'有效多久',title:'月初进度清零，会员仍然有效',note:'首次达标、升级或跨月重新达标，都会重新计算 30 天。图中日期为 2027 年北京时间。'},
 {tab:'会员福利',title:'给熟悉的观众一句专属欢迎',note:'徽章会避开原来的粉丝牌。欢迎语显示在工具箱和开启的 OBS 弹幕挂件，不发到公屏。'},
 {tab:'先试一试',title:'不用开播，也能体验会员抽奖',note:'进入「会员抽奖」，点「用 7 位示例观众试抽」。不花钱，不发消息，也不加入正式奖池。'}
]
const current=computed(()=>parts[step.value]!)
const tiers=tierDefaults(),selected=computed(()=>tiers[tier.value]!)
const people=['小满','月白','青团','南风','阿卷','小桔','小雪']
const marks=['spring','valor','cloud','spring','','cloud','']
const days=computed(()=>[
 {date:'1 月 15 日',icon:'spring',what:'首次达桃友',result:'到 2 月 14 日'},
 upgrade.value?{date:'1 月 25 日',icon:'valor',what:'升级到桃侠',result:'改到 2 月 24 日'}:{date:'1 月 25 日',icon:'spring',what:'仍是桃友',result:'到期日不变'},
 upgrade.value?{date:'2 月 1 日',icon:'valor',what:'本月还没投',result:'继续享受桃侠'}:{date:'2 月 2 日',icon:'spring',what:'重新达桃友',result:'改到 3 月 4 日'}
])
let closed=false
function finish(target?:'rules'|'perks'|'draw'){
 if(closed)return
 closed=true
 dialog.value?.close()
 emit('dismiss',target)
}
function change(to:number){
 if(to<0||to>=parts.length)return
 step.value=to
 void nextTick(()=>body.value?.scrollTo(0,0))
}
function next(){
 if(step.value===parts.length-1)finish()
 else change(step.value+1)
}
function keys(e:KeyboardEvent){
 if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
  e.preventDefault();e.stopPropagation()
  change(step.value+(e.key==='ArrowRight'?1:-1))
 }
}
onMounted(()=>dialog.value?.showModal())
onBeforeUnmount(()=>dialog.value?.close())
</script>
<style scoped src="./club-guide.css"></style>
