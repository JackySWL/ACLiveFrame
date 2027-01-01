<template>
 <div class="pilot-entry">
  <button id="pilot-open" type="button" @click="openPilot()" title="开播准备、直播方式、性能和故障自救">
   <t-icon name="video" size="16px"/> {{pilot.seen?'开播助手':'新手开播'}}
  </button>
  <button v-if="pilot.simple" type="button" @click="pilot.simple=false">退出简洁</button>
  <t-dialog v-model:visible="pilot.open" :footer="false" width="700px" header="开播助手" placement="center" :close-on-overlay-click="false">
   <div class="pilot">
    <nav aria-label="开播助手功能">
     <button v-for="t in tabs" :key="t.id" type="button" :data-step="t.id" :aria-pressed="pilot.tab===t.id" @click="pilot.tab=t.id">{{t.text}}</button>
    </nav>
    <div ref="scroll" class="pilot-content">
     <section v-if="pilot.tab==='guide'">
      <header class="progress-head">
       <div>
        <h3>准备好再开播 <span data-guide-progress>{{complete}} / {{guide.length}}</span></h3>
        <p>{{nextTip}}</p>
       </div>
       <button type="button" class="change-mode" @click="pilot.tab='mode'">{{modeName}} · 切换方式</button>
      </header>
      <div class="progress" aria-hidden="true"><i v-for="g in guide" :key="g.id" :class="{done:g.done}"/></div>
      <div class="shortcuts">
       <button type="button" data-guide-sim @click="go('/live/room?tab=simulation')"><t-icon name="play-circle" size="23px"/><span><strong>先模拟一场</strong><small>本机练习，无需登录</small></span></button>
       <button type="button" data-guide-migrate @click="go('/system/settings?tab=migrate')"><t-icon name="folder-open" size="23px"/><span><strong>从一代搬过来</strong><small>自动查找，确认后导入</small></span></button>
      </div>
      <div class="guide-line" v-for="(g,i) in guide" :key="g.id" :data-guide-row="g.id" :data-done="g.done">
       <b :class="{done:g.done}">{{g.done?'✓':i+1}}</b>
       <div><strong>{{g.title}}</strong><p>{{g.info}}</p></div>
       <t-button size="small" variant="outline" :theme="!g.done&&next===g.id?'primary':'default'" :disabled="g.disabled" @click="g.run">{{g.action}}</t-button>
      </div>
      <label class="media-check"><input type="checkbox" data-media-ready v-model="mediaReady"/>我已确认画面、麦克风正常，桌面没有隐私窗口。</label>
      <div class="bottom">
       <t-checkbox v-model="pilot.seen">我已熟悉流程</t-checkbox>
       <div class="actions">
        <button type="button" class="link" @click="go('/system/develop?section=start')">看图解</button>
        <t-button data-live-next :disabled="!state||stateStale" @click="goLive">{{!state?.owner?'先扫码登录':ownLive?'管理本场直播':'去创建直播'}}</t-button>
       </div>
      </div>
     </section>
     <section v-else-if="pilot.tab==='mode'" class="mode">
      <h3>你怎么直播？</h3>
      <div class="options">
       <button v-for="c in choices" :key="c.id" type="button" :data-flow="c.id" :aria-pressed="pilot.flow===c.id" @click="pilot.flow=c.id">
        <svg viewBox="0 0 38 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
         <g v-if="c.id==='obs'"><rect x="2" y="4" width="34" height="21" rx="3"/><path d="M19 25v4M11 29h16"/></g>
         <g v-else-if="c.id==='portrait'"><rect x="10" y="1" width="18" height="30" rx="3"/><path d="M17 27h4"/></g>
         <path v-else d="M5 8h28M5 16h28M5 24h28M12 5v6m13 2v6M16 21v6"/>
        </svg>
        <strong>{{c.title}}</strong><small>{{c.desc}}</small>
       </button>
      </div>
      <p>只切换创建直播页的方式，不改 OBS 画布，不会推流。手动推流无需 WebSocket。</p>
      <h3>直播电脑性能</h3>
      <div class="options">
       <button v-for="c in paces" :key="c.id" type="button" :data-pace="c.id" :aria-pressed="pilot.pace===c.id" @click="pilot.pace=c.id">
        <strong>{{c.title}}</strong><small>{{c.id==='eco'?'老电脑或边玩边播':c.id==='balanced'?'日常直播推荐':'弹幕更新更快'}}</small>
       </button>
      </div>
      <p>{{paces.find(x=>x.id===pilot.pace)?.desc}}。仅影响工具箱界面，保留采集、计数和 OBS 输出。</p>
      <div class="simple"><div><strong>简洁模式</strong><p>收起插件和开发工具，保留直播、设置和自救。</p></div>
       <t-switch aria-label="简洁模式" id="pilot-simple" v-model="pilot.simple"/></div>
      <div class="bottom"><p>偏好按当前账号保存在本机</p><t-button @click="pilot.open=false">完成</t-button></div>
     </section>
     <RescueCenter v-else-if="pilot.open" compact/>
    </div>
   </div>
  </t-dialog>
 </div>
</template>
<script setup lang="ts">
import {computed,ref,watch,defineAsyncComponent} from 'vue'
import {useRouter} from 'vue-router'
import {state,obsReport,probing,stateStale,now} from '../stores/studio'
import {pilot,choices,paces,installPilot,openPilot} from '../stores/pilot'
import {health} from '../stores/health'
const RescueCenter=defineAsyncComponent(()=>import('./RescueCenter.vue'))
installPilot()
const emit=defineEmits(['login'])
const router=useRouter()
const scroll=ref<HTMLElement>()
const tabs=[{id:'guide',text:'新手引导'},{id:'mode',text:'方式与性能'},{id:'help',text:'故障自救'}]
const clock=computed(()=>pilot.open&&obsReport.value?.at?Math.floor(now.value/5000)*5000:0)
const status=computed(()=>health(state.value,obsReport.value,probing.value,pilot.flow==='manual',stateStale.value,clock.value))
const ownLive=computed(()=>status.value.live)
function go(path:string){pilot.open=false;void router.push(path)}
function login(){pilot.open=false;emit('login')}
function goLive(){
 if(!state.value||stateStale.value)return
 if(!state.value.owner)login()
 else go(ownLive.value?'/live/manage/'+(state.value.goal?.activeSession?.liveId||state.value.liveId||state.value.owner):'/live/create')
}
const mediaReady=ref(false)
watch([()=>pilot.tab,()=>pilot.open],()=>scroll.value?.scrollTo(0,0),{flush:'post'})
watch([()=>pilot.flow,()=>state.value?.version,()=>state.value?.epoch,()=>state.value?.config?.obsUrl,ownLive],()=>{mediaReady.value=false})
const modeName=computed(()=>choices.find(x=>x.id===pilot.flow)?.title||'横屏 OBS')
const guide=computed(()=>{
 const s=state.value,h=status.value, manual=pilot.flow==='manual'
 const recent=!h.noData&&!h.old&&!probing.value&&obsReport.value?.ok===true
 const list=[
  {id:'account',done:!!s?.owner&&!h.noData,title:'确认主播账号',info:h.noData?'暂时读不到账号状态，请打开故障自救。':s.owner?'已登录，请核对右上角昵称。':'用自己的 A 站账号扫码，设置按账号保存。',action:h.noData?'去检查':s.owner?'看首页':'扫码登录',disabled:false,run:()=>h.noData?pilot.tab='help':s.owner?go('/home'):login()},
  ...manual?[]:[{id:'obs',done:recent,title:'检查 OBS 连接',info:probing.value?'正在检查…':h.old?'上次检查已超过两分钟，建议重测。':obsReport.value?.detail||'自动配置需要本机连接。只加挂件可以跳过。',action:recent?'已测试':'连接设置',disabled:probing.value,run:()=>go('/live/room?tab=obs')}],
  {id:'chat',done:!!s?.lines?.some((x:any)=>x.test),title:'检查弹幕与挂件（可选）',info:h.streaming||ownLive.value?'可能正在推流，请勿把测试消息投到直播画面。':'本地排练可能出现在 OBS 画面，请先确认未推流。',action:h.streaming||ownLive.value?'看设置':'去排练',disabled:false,run:()=>go('/live/danmu?tab=feed')},
  {id:'media',done:mediaReady.value,title:'核对画面与声音',info:manual?'在推流软件中核对预览和音量条。手动推流不需要 OBS 密码。':'确认预览不是黑屏，说话时麦克风音量条会动。',action:'看说明',disabled:false,run:()=>go('/system/develop?section=start')}
 ]
 return list
})
const complete=computed(()=>guide.value.filter(g=>g.done).length)
const next=computed(()=>guide.value.find(g=>!g.done&&g.id!=='chat')?.id)
const nextTip=computed(()=>ownLive.value?'本场正在直播，请直接管理，避免重复开播。':
 status.value.streaming?'OBS 上次检测正在推流，先确认是否仍在传送画面。':
 pilot.flow==='manual'?'选择了手动推流。进入创建页不会自动开播。':'进入创建页不会推流。「一键开播」经确认会申请公开直播。')
</script>

<style scoped>
.pilot-entry{display:flex;align-items:center;gap:8px;margin:0 12px;-webkit-app-region:no-drag}
button{font:inherit;color:var(--td-text-color-primary);border:1px solid var(--td-border-level-1-color);background:var(--td-bg-color-container);border-radius:7px;cursor:pointer}
.pilot-entry>button{display:flex;align-items:center;gap:5px;font-size:12px;white-space:nowrap;padding:4px 10px}
button:focus-visible{outline:2px solid var(--td-brand-color);outline-offset:2px}
#pilot-open,button:hover,button[aria-pressed=true]{color:var(--td-brand-color);border-color:var(--td-brand-color-focus);background:var(--td-brand-color-light)}
.pilot{color:var(--td-text-color-primary);font-size:14px;line-height:1.45}
.pilot-content{max-height:min(547px,68vh);padding:2px 8px 5px 2px;overflow:auto}
nav,.progress-head,.simple,.guide-line,.shortcuts button,.bottom,.actions,.media-check{display:flex;align-items:center;gap:10px}
nav{margin-bottom:14px;gap:6px;background:var(--td-bg-color-page);border-radius:9px;padding:4px}
nav button{background:none;flex:1;border:1px solid transparent;line-height:30px}
nav button[aria-pressed=true]{font-weight:600;background:var(--td-bg-color-container);box-shadow:0 1px 4px #20458012}
h3{font-size:16px;margin:0;font-weight:600}
.progress-head,.bottom,.simple{justify-content:space-between}
.progress-head h3 span{color:var(--td-brand-color);font-size:14px;margin-left:8px}
.progress,.shortcuts,.options{display:grid;gap:10px}
.progress{display:flex;gap:5px;margin:10px 0 14px}
.progress i{height:4px;border-radius:2px;flex:1;background:var(--td-bg-color-component)}
.progress .done{background:var(--td-success-color)}
.change-mode{white-space:nowrap;padding:6px 10px;font-size:13px}
.shortcuts{grid-template-columns:1fr 1fr;margin-bottom:4px}
.shortcuts button{text-align:left;padding:10px 14px;background:var(--td-brand-color-light);border-color:transparent;color:var(--td-brand-color)}
.shortcuts button:hover{border-color:var(--td-brand-color)}
.shortcuts small,.options small,p{display:block;font-size:13px;color:var(--td-text-color-secondary);line-height:1.55;margin-top:2px}
.guide-line{padding:9px 0;border-bottom:1px solid var(--td-border-level-1-color)}
.guide-line b{width:23px;text-align:center;line-height:23px;background:var(--td-brand-color-light);border-radius:50%;color:var(--td-brand-color);font-size:12px}
.guide-line b.done{background:var(--td-success-color-1);color:var(--td-success-color-7)}
.guide-line>div{flex:1;min-width:0}
.media-check{font-size:13px;gap:7px;padding:12px 0;cursor:pointer}
.media-check input{width:15px;height:15px;accent-color:var(--td-brand-color)}
.bottom{margin-top:5px}
.link{border:0;color:var(--td-brand-color);padding:5px 10px}
.options{grid-template-columns:repeat(3,1fr);margin:9px 0}
.options button{padding:13px 6px}
.options svg{display:block;width:35px;height:30px;margin:0 auto 8px}
.mode p+h3,.simple{margin-top:19px}
.simple{border-top:1px solid var(--td-border-level-1-color);padding:15px 0}
#pilot-simple{flex:none}
</style>
