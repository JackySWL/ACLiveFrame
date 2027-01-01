<template>
  <div class="workspace" :class="{chatWorkspace:group==='chat'}">
    <t-tabs :value="tab" @change="go">
      <t-tab-panel v-for="(label,id) in tabs" :key="id" :value="id" :label="label" />
    </t-tabs>
    <div v-if="tab==='main'" class="native-page"><component :is="pages[group]" /></div>
    <SimulationRoom v-else-if="group==='room'&&tab==='simulation'"/>
    <div ref="studioRoot" v-else-if="state&&cfg&&assets" :key="state.version+'-'+state.epoch+'-'+tab+(group==='plugins'?state.rehearsal?.id||'':'')" class="studio">
      <div class="st-head">
        <div class="st-row"><h2>{{tabs[tab]}}</h2><t-tag :theme="state.owner?'success':'default'" variant="light">{{state.owner?'UID '+state.owner:'未登录 · 本地排练'}}</t-tag></div>
        <t-tag v-if="state.rehearsal&&group==='plugins'&&['vote','draw','songs','sing','tools'].includes(tab)" theme="warning">弹幕来源 · 模拟观众</t-tag>
        <t-button v-else-if="group==='plugins'&&['vote','draw','tools','songs','sing'].includes(tab)&&!state.rehearsal" variant="outline" data-plugin-rehearsal @click="previewPlugin">用模拟观众试试</t-button>
        <div v-if="roomTabs.includes(tab)&&!(state.rehearsal&&group==='plugins'&&['vote','draw','songs','sing'].includes(tab))" class="st-row"><span class="muted">弹幕来源</span>
         <t-select style="width:182px" :value="state.config.room" placeholder="选择采集房间" @change="switchRoom">
           <t-option value="" :label="state.owner?'我的直播间':'未选择房间'"/>
           <t-option v-for="room in state.rooms" :key="room.roomId" :value="String(room.roomId)" :label="(room.label||room.roomId)+' · '+(room.status==='open'?'在线':'离线')"/>
         </t-select>
         <t-button variant="text" theme="primary" @click="$router.push('/live/room')">房间管理</t-button>
        </div>
      </div>
      <t-alert v-if="state.error" theme="error" :message="state.error"/>
      <t-alert v-if="state.obs.error" theme="warning" :message="state.obs.error"/>
      <StudioRoom v-if="group==='room'" :tab="tab"/>
      <StudioPeach v-if="group==='chat'&&tab==='peach'"/>
      <StudioChat v-else-if="group==='chat'" :tab="tab"/>
      <StudioGames v-if="group==='plugins'" :tab="tab"/>
      <StudioMigration v-if="group==='settings'&&tab==='migrate'" />
      <StudioSettings v-else-if="group==='settings'" />
    </div>
    <t-alert v-else theme="info" message="正在读取二代账号和房间配置" />
  </div>
</template>
<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute,useRouter } from 'vue-router'
const LiveRoomPage=defineAsyncComponent(()=>import('./LiveRoomPage.vue'))
const LiveDanmuPage=defineAsyncComponent(()=>import('./LiveDanmuPage.vue'))
const PluginManagementPage=defineAsyncComponent(()=>import('./PluginManagementPage.vue'))
const Settings=defineAsyncComponent(()=>import('./Settings.vue'))
const SimulationRoom=defineAsyncComponent(()=>import('./SimulationRoom.vue'))
const StudioRoom=defineAsyncComponent(()=>import('./StudioRoom.vue'))
const StudioPeach=defineAsyncComponent(()=>import('./StudioPeach.vue'))
const StudioChat=defineAsyncComponent(()=>import('./StudioChat.vue'))
const StudioGames=defineAsyncComponent(()=>import('./StudioGames.vue'))
const StudioMigration=defineAsyncComponent(()=>import('../components/StudioMigration.vue'))
const StudioSettings=defineAsyncComponent(()=>import('./StudioSettings.vue'))
import {state,assets,cfg,ask,save,act} from '../stores/studio'
import './studio.css'
const route=useRoute(),router=useRouter()
const studioRoot=ref<HTMLElement>()
watch(()=>[route.query.section,route.query.edit],()=>studioRoot.value?.scrollTo(0,0),{flush:'post'})
const group=computed(()=>route.path.startsWith('/live/room')?'room':route.path.startsWith('/live/danmu')?'chat':route.path.startsWith('/plugins/')?'plugins':'settings')
const pages={room:LiveRoomPage,chat:LiveDanmuPage,plugins:PluginManagementPage,settings:Settings}
const lists={
 room:{main:'房间列表',simulation:'模拟直播',obs:'OBS 与推流',replay:'录像与复盘'},
 chat:{main:'弹幕管理',feed:'实时弹幕',sc:'超级聊',peach:'投桃',skin:'皮肤与挂件',emote:'表情包',list:'小本本',voice:'语音机器人'},
 plugins:{main:'插件管理',official:'官方弹幕姬',songs:'点歌与歌回',vote:'弹幕投票',draw:'限时抽奖',notice:'公告',tools:'工具'},
 settings:{main:'系统设置',migrate:'一代迁移',data:'直播偏好与备份'}
}
const roomTabs=['feed','sc','list','voice','official','songs','sing','vote','draw','notice']
const tabs=computed<Record<string,string>>(()=>lists[group.value])
const tab=computed(()=>group.value==='plugins'&&route.query.tab==='sing'?'songs':Object.hasOwn(tabs.value,String(route.query.tab))?String(route.query.tab):'main')
function go(key:string|number){router.push({path:route.path,query:{...route.query,section:undefined,edit:undefined,migrate:undefined,tab:key==='main'?undefined:String(key)}})}
function previewPlugin(){
 ask('请先确认 OBS 没有推流和录制。彩排会使用现有 OBS 挂件，切换场景前请保存表单。开始模拟？',()=>{
  if(!state.value?.rehearsal)void act('simulation',{op:'start',preset:'manual',demo:false})
 })
}
function switchRoom(room:string){
 if(room===state.value.config.room)return
 const run=()=>save({...cfg.value,room})
 if(state.value.lines.length||state.value.games.notice||state.value.games.vote||state.value.games.draw||state.value.games.songs.length)ask('切换房间会清空当前弹幕、互动和歌单，并保存弹幕设置。',run)
 else void run()
}
</script>
