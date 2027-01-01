<template>
 <div class="quick-guide" data-quick-guide>
  <div class="head">
   <h2>快速上手</h2>
   <button type="button" class="migrate" data-quick-migrate @click="go('/system/settings?tab=migrate')">用过一代？登录后迁移设置 <t-icon name="chevron-right"/></button>
  </div>
  <div class="steps">
   <button v-for="(item,i) in quick" :key="item.path" type="button" class="step" :data-quick="item.picture" @click="go(item.path)">
    <HelpPicture :kind="item.picture"/>
    <strong><b>{{i+1}}</b>{{item.title}}</strong>
    <span>{{item.body}}</span>
    <em>{{item.label}} <t-icon name="arrow-right" /></em>
   </button>
  </div>
  <div class="extra">
   <details data-more="chat">
    <summary>想测试真实挂件？</summary>
    <p>先确认没有推流。到「实时弹幕」输入测试文字，点「本地排练」。排练会出现在挂件，不会发进直播间。</p>
    <p>展开「排练 9 类消息」试不同效果。试完点「关闭桌面挂件」和「清除排练」。</p>
    <button type="button" @click="go('/live/danmu?tab=feed')">去实时弹幕 →</button>
   </details>
   <details data-more="mode">
    <summary>自动配置和手动推流怎么选？</summary>
    <p>自动配置只核对或写入 OBS 设置，不会推流。「一键开播」经确认会推流并申请公开直播。</p>
    <p>手动推流不用 WebSocket。在 OBS 推流设置选「自定义」，分别粘贴服务器、串流密钥。推流后，等 A 站收到信号，再回创建页确认开播。</p>
    <button type="button" @click="openPilot('mode')">选择直播方式 →</button>
   </details>
   <details data-more="gifts">
    <summary>礼物和投桃怎么分开设置？</summary>
    <p>在「显示的消息」中分端勾选礼物、投桃，再点「保存显示设置」。超级聊的礼物和投桃门槛可单独设置。</p>
    <p v-if="state?.audiencePeach">投桃页可改每日目标、贡献榜人数和挂件大小。切换弹幕来源不改变投桃归属。</p>
    <p v-else>当前模式投桃只在主播后台显示，不会进入 OBS 挂件。请勿直接采集后台窗口。</p>
    <div><button v-for="([tab,title]) in other" :key="tab" type="button" @click="go('/live/danmu?tab='+tab)">{{title}} →</button></div>
   </details>
  </div>
 </div>
</template>
<script setup lang="ts">
import {useRouter} from 'vue-router'
import {state} from '../../stores/studio'
import {openPilot} from '../../stores/pilot'
import {quick} from './guideData'
import HelpPicture from './HelpPicture.vue'
const router=useRouter()
const other=[['feed','实时弹幕'],['sc','超级聊'],['peach','投桃']] as const
function go(path:string){
 if(path==='pilot:guide')openPilot('guide')
 else void router.push(path)
}
</script>
<style scoped>
.quick-guide{container-type:inline-size}
.head,.step strong,.migrate,.step em{display:flex;align-items:center;gap:8px}
.head{justify-content:space-between;margin-bottom:13px;flex-wrap:wrap}
h2{font-size:19px;margin:0;line-height:1.4}
button,summary{font:inherit;cursor:pointer}
button{color:var(--td-brand-color);border:none;background:none;font-weight:500}
button:focus-visible,summary:focus-visible{outline:2px solid var(--td-brand-color);outline-offset:2px}
button.migrate{font-size:13px;gap:2px}
.steps{display:grid;gap:12px;grid-template-columns:repeat(4,minmax(0,1fr))}
.step{display:flex;flex-direction:column;align-items:stretch;padding:10px;text-align:left;border-radius:12px;border:1px solid var(--td-border-level-1-color);line-height:1.55}
.step:hover{border-color:var(--td-brand-color);background:var(--td-bg-color-container-hover)}
.step strong{font-size:15px;color:var(--td-text-color-primary);margin:11px 2px 4px}
.step strong b{border-radius:50%;background:var(--td-brand-color-light);flex:0 0 21px;font-size:12px;line-height:21px;text-align:center;color:var(--td-brand-color)}
.step span{font-size:13px;font-weight:400;margin:0 2px 10px;color:var(--td-text-color-secondary)}
.step em{font-size:13px;font-weight:600;font-style:normal;margin:auto 2px 1px;gap:5px}
.extra{margin-top:18px}
details{border-top:1px solid var(--td-border-level-1-color);padding:9px 2px}
summary{color:var(--td-text-color-primary);font-size:14px;font-weight:500}
details>p{font-size:13px;margin:7px 0;color:var(--td-text-color-secondary)}
details button{font-size:13px;margin-right:16px}
@container(max-width:880px){
 .steps{grid-template-columns:repeat(2,minmax(0,1fr))}
 .step{display:grid;grid-template-columns:38% 1fr;column-gap:12px;align-content:start}
 .step .picture{grid-row:1/4;align-self:center}
 .step strong{margin-top:0;font-size:14px}
 .step span{margin-bottom:4px}
}
@container(max-width:620px){.steps{grid-template-columns:1fr}.step{grid-template-columns:30% 1fr}}
</style>
