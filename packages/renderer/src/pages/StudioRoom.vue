<template>
 <template v-if="tab==='obs'">
  <div class="st-box">
    <strong>手动推流和挂件都不需要连接 OBS</strong>
    <p>手动开播请去「创建直播」。需要显示弹幕、投票或工具时，直接复制下方链接。</p>
    <details><summary style="cursor:pointer">高级功能 · OBS 连接测试（选填）</summary>
    <p>测试只读取推流和录制状态，不会开播。只用挂件时，直接复制下方的浏览器来源链接即可。</p>
    <p>在 OBS 打开「工具 → WebSocket 服务器设置」，启用服务器并保留身份认证。点「显示连接信息」，复制服务器密码到下方。</p>
    <StudioEndpoint v-slot="{changed}"><StudioObs :address-changed="changed"/></StudioEndpoint></details>
  </div>
  <div class="st-box">
   <h3>OBS 浏览器来源</h3>
   <p>在 OBS 的来源中添加「浏览器」，粘贴对应链接。使用期间保持工具箱运行，无需开启 WebSocket 服务器。</p>
   <div v-if="state.room" class="st-row"><strong class="grow">AcFun 官方弹幕</strong><t-button size="small" variant="outline" @click="$router.push('/plugins/management?tab=official')">设置官方来源</t-button></div>
   <StudioLink v-for="(name,src) in links" :key="src" :name="name" :src="src"/>
  </div>
 </template>
 <template v-else>
  <div class="st-box">
    <div class="st-head"><h3>直播录像</h3><t-button variant="outline" @click="importer?.click()">导入旧场次</t-button></div>
    <p>二代开播后自动记录场次。平台生成回放后，可通过直播 ID 获取录像地址。可导入一代 recordList.json，仅追加缺少的场次。</p>
    <input ref="importer" type="file" accept=".json" hidden @change="loadRows"/>
    <div class="st-row"><t-input class="grow" v-model="replayId" placeholder="输入直播 ID"/><t-button :disabled="!replayId" @click="replay(replayId)">复制下载链接</t-button></div>
    <div class="st-list"><div v-for="x in state.records" :key="x.liveId" class="st-line"><span class="grow">{{x.title||x.liveId}} · {{fmt(x.started)}}</span><t-button size="small" variant="text" @click="getSummary(x.liveId)">平台统计</t-button><t-button size="small" variant="outline" @click="replay(x.liveId)">复制下载链接</t-button></div></div>
  </div>
  <div class="st-box">
   <div class="st-head"><h3>直播剪辑权限</h3><t-button variant="outline" :disabled="!state.owner||!state.liveId" @click="act('clipEditor')">打开当前直播剪辑</t-button></div>
   <div class="st-row"><t-button variant="outline" @click="queryClip()">读取权限</t-button><t-button variant="outline" @click="setClip(true)">允许剪辑</t-button><t-button variant="outline" @click="setClip(false)">关闭剪辑</t-button>{{clip}}</div>
  </div>
  <div class="st-box">
   <div class="st-head"><h3>完播复盘</h3><t-button variant="outline" :disabled="!state.owner" @click="act('recap')">打开外部复盘</t-button><t-button variant="outline" :disabled="!state.owner" @click="copy('http://ac.sizzwoo.cc/rank/u/'+state.owner)">复制外部复盘地址</t-button></div>
   <div v-if="summary" class="st-box"><h4>平台统计 · {{summary.id}}</h4><div class="st-row">
     <span v-for="(label,k) in statLabels" :key="k">{{label}} {{summary[k]??'—'}}</span>
     <span v-if="summary.liveDurationMs!=null">{{Math.round(summary.liveDurationMs/60000)}} 分钟</span>
     <t-button size="small" variant="text" @click="summary=null">收起</t-button>
   </div></div>
   <p v-if="!goal.streamHistory.length">直播结束后在这里查看每场的投桃与时长。</p>
   <div v-for="x in goal.streamHistory" :key="x.id" class="st-line"><span class="grow">{{fmt(x.startedAt)}} · {{x.liveId}}</span>{{Math.round((x.endedAt-x.startedAt)/60000)}} 分钟 · {{x.peachCount}} 桃 · {{x.giftEvents}} 笔</div>
  </div>
 </template>
</template>
<script setup lang="ts">
import {ref,computed} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {state,goal,act,ask,fmt,copy} from '../stores/studio'
const summary=ref<any>(null),statLabels={watchCount:'观看',likeCount:'点赞',giftCount:'礼物',bananaCount:'香蕉',diamondCount:'钻石'}
async function getSummary(id:string){const data=await act('summary',{id});if(data)summary.value={...data,id}}
import StudioObs from '../components/StudioObs.vue'
import StudioLink from '../components/StudioLink.vue'
defineProps<{tab:string}>()
import StudioEndpoint from '../components/StudioEndpoint.vue'
const replayId=ref(''),clip=ref(''),importer=ref<HTMLInputElement>()
const links=computed<Record<string,string>>(()=>({danmaku:'弹幕流',superChat:'超级聊',...(state.value?.audiencePeach?{peachGoal:'投桃目标',peachLeaderboard:'投桃榜'}:{}),interaction:'投票与抽奖',applets:'点歌与歌词',tools:'直播小工具',danmakuSelf:'自定义网页'} as Record<string,string>))
function urlOf(x:any):string{
 if(typeof x==='string')return /^https?:\/\//.test(x)?x:''
 if(!x||typeof x!=='object')return ''
 for(const k of ['url','replayUrl','playUrl','m3u8Url','videoUrl',...Object.keys(x)]){if(k in x){const v=urlOf(x[k]);if(v)return v}}
 return ''
}
async function replay(id:string){
 const r=await act('replay',{id})
 if(!r)return
 const url=urlOf(r)
 if(url)await copy(url);else MessagePlugin.warning('暂无可下载的回放')
}
async function queryClip(){const x=await act('clip');if(x!==undefined)clip.value=(x.canCut??x.canClip??x)===true?'已允许':'已关闭'}
function setClip(value:boolean){ask(value?'允许观众剪辑直播？':'关闭直播剪辑？',async()=>{if(await act('clip',{value}))await queryClip()})}
async function loadRows(e:any){
 const f=e.target.files[0];e.target.value='';if(!f)return
 const {version,epoch,owner}=state.value
 try{
  if(f.size>15e6){MessagePlugin.error('场次文件超过 15 MB，请拆分后再试');return}
  const value=JSON.parse((await f.text()).replace(/^\uFEFF/,''))
  if(state.value?.version!==version||state.value?.epoch!==epoch)return
  if(!Array.isArray(value)||!value.some(r=>r?.liveID||r?.liveId))throw Error()
  ask('确认这些场次属于你，并合并到'+(owner?'账号 '+owner:'游客排练')+'？会先备份，重复场次只保留一份。',()=>act('records',{value},'result'))
 }catch{MessagePlugin.error('请选择一代 recordList.json')}
}
</script>
