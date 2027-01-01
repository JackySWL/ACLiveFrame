<template>
 <svg class="picture" :class="kind" viewBox="0 0 300 144" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <circle cx="39" cy="137" r="85" fill="currentColor" opacity=".055"/>
  <circle cx="273" cy="-4" r="67" fill="currentColor" opacity=".06"/>
  <path d="M14 38h12m-6-6v12M275 100h11m-5.5-5.5v11" stroke="currentColor" opacity=".48" stroke-width="2"/>
  <circle cx="260" cy="27" r="3" fill="currentColor" opacity=".36"/>
  <ellipse cx="151" cy="126" rx="105" ry="7" fill="#203779" opacity=".08"/>
  <!-- The diagrams intentionally use no live screenshots, login codes or machine details. -->
  <g v-if="kind==='obs'||kind==='display'">
   <rect x="27" y="26" width="103" height="87" rx="9" fill="white"/>
   <text x="38" y="45" class="title">{{kind==='obs'?'工具箱':'弹幕流'}}</text>
   <rect x="38" y="55" width="80" height="15" rx="5" fill="#eef3ff"/>
   <path d="M44 63h28m6 0h9m5 0h9" stroke="#9bafe0" stroke-width="4"/>
   <rect x="38" y="78" width="80" height="24" rx="5" fill="currentColor"/>
   <text x="78" y="95" class="on">{{kind==='obs'?'测试连接':'复制链接'}}</text>
   <path d="M136 70h25l-8-8m8 8-8 8" stroke="currentColor" stroke-width="4"/>
   <rect x="170" y="19" width="102" height="96" rx="9" fill="#273551"/>
   <text x="221" y="39" class="on">OBS</text>
   <rect x="179" y="48" width="84" height="54" rx="5" fill="#435372"/>
   <template v-if="kind==='display'">
    <path d="M189 62h9m-4.5-4.5v9" stroke="white" stroke-width="2.4"/>
    <text x="229" y="67" class="on">浏览器</text>
    <path d="M189 84h58" stroke="#abc3f5" stroke-width="6"/>
   </template>
   <template v-else>
    <text x="221" y="66" class="on">WebSocket</text>
    <rect x="205" y="75" width="32" height="17" rx="9" fill="#2dc798"/><circle cx="228" cy="83.5" r="6" fill="white"/>
   </template>
   <g transform="translate(103 95)"><path class="arrow" d="M0 0 4 25l6-7 5 9 5-3-5-9 9-1Z"/></g>
  </g>
  <g v-else-if="kind==='migrate'||kind==='log'">
   <path d="M50 114V42q0-9 9-9h38l11 12h56q8 0 8 9v60Z" fill="#f8ac49"/>
   <rect x="66" y="28" width="91" height="73" rx="7" fill="white" stroke="#d5dff3"/>
   <path d="M80 45h43m-43 11h62" stroke="#bbcbea" stroke-width="5"/>
   <path d="M45 66q-1-7 8-7h122q7 0 5 8l-8 46q-1 6-8 6H61q-8 0-9-7Z" fill="#ffcd68"/>
   <text x="113" y="95" class="mid">{{kind==='log'?'故障日志':'一代备份'}}</text>
   <rect x="177" y="29" width="74" height="83" rx="8" fill="white"/>
   <path d="M211 32v26m7-26v26" stroke="currentColor" stroke-width="5" stroke-dasharray="3 6"/>
   <rect x="208" y="57" width="13" height="12" rx="3" stroke="currentColor" stroke-width="3"/>
   <rect x="190" y="77" width="48" height="23" rx="6" fill="currentColor"/>
   <text x="214" y="93" class="on">ZIP</text>
   <circle cx="248" cy="103" r="15" fill="#14ad83" stroke="white" stroke-width="3"/>
   <path d="m241 103 5 5 9-10" stroke="white" stroke-width="3"/>
  </g>
  <g v-else-if="kind==='repair'||kind==='performance'">
   <rect x="49" y="22" width="199" height="96" rx="11" fill="#fff"/>
   <circle cx="63" cy="34" r="3" fill="#ffa87e"/><circle cx="74" cy="34" r="3" fill="#ffcf78"/><circle cx="85" cy="34" r="3" fill="#46d0b6"/>
   <rect x="65" y="47" width="92" height="57" rx="9" fill="currentColor" opacity=".09"/>
   <path v-if="kind==='performance'" d="m73 83 15-4 10-18 11 30 15-23 8 9h17" stroke="currentColor" stroke-width="4"/>
   <g v-else stroke="currentColor" stroke-width="4">
    <path d="M96 63a19 19 0 1 1-3 17M95 54v13h13"/><path d="M111 65v12l8 4"/>
   </g>
   <text x="199" y="62" class="mid">{{kind==='repair'?'恢复点':'性能模式'}}</text>
   <rect x="166" y="73" width="66" height="23" rx="5" fill="currentColor"/>
   <text x="199" y="89" class="on">{{kind==='repair'?'恢复':'省资源'}}</text>
   <path transform="translate(213 88)" class="arrow" d="M0 0 4 25l6-7 5 9 5-3-5-9 9-1Z"/>
  </g>
  <g v-else-if="kind==='skin'||kind==='gift'">
   <g transform="rotate(-9 140 70)">
    <rect x="51" y="26" width="184" height="85" rx="12" fill="#8580db"/>
    <path d="M65 51h100" stroke="#d8d2ff" stroke-width="5"/>
   </g>
   <rect x="59" y="32" width="186" height="86" rx="12" fill="white"/>
   <rect x="70" y="44" width="164" height="36" rx="9" fill="#fff0f5"/>
   <circle cx="88" cy="62" r="11" fill="#ff92aa"/>
   <path d="M81 59q6-9 8 0 5-8 7 0 1 5-7 10-8-5-8-10" fill="white"/>
   <text x="108" y="67" class="title">{{kind==='skin'?'今天也很可爱！':'礼物触发超级聊'}}</text>
   <circle cx="81" cy="98" r="8" fill="#ff8cae"/><circle cx="103" cy="98" r="8" fill="#7d81eb"/><circle cx="125" cy="98" r="8" fill="#35c5ab"/>
   <path d="m77 98 3 3 5-6" stroke="white" stroke-width="2"/>
   <rect x="149" y="86" width="85" height="24" rx="5" fill="currentColor"/>
   <text x="191.5" y="103" class="on">{{kind==='skin'?'应用皮肤':'按件数'}}</text>
   <path class="arrow" transform="translate(222 98)" d="M0 0 4 25l6-7 5 9 5-3-5-9 9-1Z"/>
  </g>
  <g v-else>
   <rect x="47" y="16" width="205" height="110" rx="12" fill="white"/>
   <rect x="57" y="26" width="185" height="60" rx="7" fill="#b4dbff"/>
   <circle cx="200" cy="44" r="11" fill="#ffedaf"/>
   <path d="M57 68q23-23 43-7l23 7 50-19q12-5 23 3l46 22v10H57" fill="#6e98df"/>
   <path d="M57 63q33-12 68 6t76-5q25-11 41-2v18q0 6-7 6H64q-7 0-7-6" fill="currentColor" opacity=".67"/>
   <g v-if="kind!=='live'">
    <rect x="76" y="37" width="81" height="20" rx="10" fill="#36486a" opacity=".92"/>
    <circle cx="87" cy="47" r="5" fill="#f8b5cb"/><path d="M98 47h46" stroke="white" stroke-width="4"/>
    <rect x="124" y="61" width="93" height="18" rx="9" fill="white"/><circle cx="135" cy="70" r="5" fill="#59cdae"/><path d="M146 70h57" stroke="#8b9cbb" stroke-width="4"/>
   </g>
   <g v-else>
    <circle cx="150" cy="56" r="23" fill="#203761" opacity=".83"/>
    <rect x="145" y="42" width="10" height="17" rx="5" fill="white"/>
    <path d="M140 54a10 10 0 0 0 20 0m-10 11v6m-6 0h12" stroke="white" stroke-width="2.5"/>
   </g>
   <path d="M65 103h73" stroke="#e2e8f5" stroke-width="8"/>
   <path d="M65 103h60" stroke="#38be94" stroke-width="8" stroke-dasharray="3 10"/>
   <rect x="153" y="92" width="89" height="24" rx="5" fill="currentColor"/>
   <text x="197" y="109" class="on">{{kind==='trial'?'开始模拟':kind==='live'?'开播助手':kind==='move'?'允许拖动':'本地排练'}}</text>
   <path class="arrow" transform="translate(222 103)" d="M0 0 4 25l6-7 5 9 5-3-5-9 9-1Z"/>
  </g>
 </svg>
</template>
<script setup lang="ts">
import type {Picture} from './guideData'
defineProps<{kind:Picture}>()
</script>
<style scoped>
.picture{display:block;width:100%;height:auto;border-radius:10px;overflow:hidden;background:linear-gradient(122deg,#edf7ff,#e1eaff);color:#3767db}
.skin,.gift{background:linear-gradient(125deg,#fff3f6,#fce5f2);color:#c04178}
.repair,.live,.performance{background:linear-gradient(125deg,#e6faf6,#c9f3ec);color:#128570}
.migrate,.log{background:linear-gradient(125deg,#fff7df,#ffeed4);color:#c86a27}
.display,.obs{background:linear-gradient(125deg,#f2f2ff,#e4e0ff);color:#6054c9}
text{font:600 13px 'Microsoft YaHei UI','Microsoft YaHei',sans-serif;fill:#334267;letter-spacing:.1px}
.mid,.on{text-anchor:middle}
.obs .on{font-size:12px}
.on{fill:#fff}
.arrow{fill:#283657;stroke:white;stroke-width:1.8}
</style>
