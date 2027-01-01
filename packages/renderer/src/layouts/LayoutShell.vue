<template>
  <div class="layout-shell" :class="{ 'window-layout': isWindowLayout, 'club-layout': wideClub }">
    <!-- Topbar 区域 (40px 高度) -->
    <Topbar v-if="!isWindowLayout" class="layout-topbar" />
    <div v-if="!isWindowLayout&&clubToast&&clubToast.until>now" class="club-update" role="status" data-club-update>
      <strong>桃友会 <span v-if="clubToast.count>1">· {{clubToast.count===80?'80+':clubToast.count}} 条新动态</span></strong>
      <div>{{clubToast.body}}</div>
      <small v-if="clubToast.count>1">可在「月度统计」回看</small>
    </div>
    
    <div v-if="!isWindowLayout&&studio?.rehearsal" class="lab-strip" role="status">
      <strong>模拟直播{{studio.rehearsal.status==='paused'?' · 已暂停':studio.rehearsal.status==='offline'?' · 模拟掉线':''}}</strong>
      <span>OBS 挂件已切到彩排，互动不计入正式统计</span>
      <button @click="$router.push('/live/room?tab=simulation')">模拟控制台</button>
      <button @click="endLab">结束模拟</button>
    </div>
    <!-- 主要内容区域 -->
    <div class="layout-main" :class="{ 'no-topbar': isWindowLayout }">
      <!-- Sidebar 导航区域 (208px 宽度) -->
      <Sidebar v-if="!isWindowLayout" v-show="!sidebar.collapsed" class="layout-sidebar" />
      
      <!-- RouterView 内容区域 (816x728px 可用空间) -->
      <div class="layout-content" :class="{ 'full': isWindowLayout || sidebar.collapsed }">
        <RouterView v-slot="{ Component, route: matched }">
          <KeepAlive :key="studio?.version || 0" :max="5" :include="['ApiDocs', 'EventsHistory', 'Stats']">
            <component :is="Component" :key="matched.path==='/system/rescue'?matched.path:matched.path==='/system/develop'&&matched.query.section==='faq'?'help-faq':matched.fullPath" />
          </KeepAlive>
        </RouterView>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RouterView, useRoute } from 'vue-router';
import { computed } from 'vue';
import {state as studio,clubToast,now,act} from '../stores/studio'
import Topbar from '../components/Topbar.vue';
import Sidebar from '../components/Sidebar.vue';

import {useSidebarStore} from '../stores/sidebar'
const sidebar=useSidebarStore()
function endLab(){
 const id=studio.value?.rehearsal?.id
 if(id)void act('simulation',{id,op:'end'},'已恢复正式挂件')
}
const route = useRoute();
const wideClub = computed(()=>route.path==='/live/peach-club'||(
  route.path==='/plugins/management'&&['draw','songs','sing'].includes(String(route.query.tab))))
const isWindowLayout = computed(() => (route.meta as any)?.layout === 'window');

// Cache only static pages. Each live route owns its polling and IPC subscriptions.
</script>

<style scoped>
.lab-strip{display:flex;flex:none;align-items:center;gap:12px;padding:6px 16px;background:#fff1cf;color:#713809;font-size:14px}
.lab-strip span{flex:1}
.lab-strip button{border:1px solid #ad660b;background:white;color:#793a00;padding:4px 12px;border-radius:6px;cursor:pointer}
.lab-strip button:last-child{background:#803e00;color:white}
.layout-shell {
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background-color: rgba(0,0,0,0);
  
  /* 针对1024x768分辨率优化 */
  min-width: 1024px;
  min-height: 768px;
}

.layout-shell.window-layout {
  min-width: 0;
  min-height: 0;
  width: 100%;
  height: 100%;
}

.layout-topbar {
  width: 100%;
  height: 40px;
  flex-shrink: 0;
  z-index: 1000;
}

.layout-main {
  flex: 1;
  display: flex;
  height: calc(100vh - 40px); /* 减去topbar高度 */
  overflow: hidden;
}

.layout-main.no-topbar {
  height: 100vh;
}

.layout-sidebar {
  width: 208px;
  height: 100%;
  flex-shrink: 0;
  border-right: 1px solid var(--td-border-level-1-color);
  background-color: var(--td-bg-color-container);
}

.layout-content {
  flex: 1;
  width: calc(100% - 208px); /* 减去sidebar宽度 */
  height: 100%;
  overflow: auto;
  background-color: rgba(0,0,0,0);
  
  /* 在1024x768下，内容区域为816x728px */
  max-width: 816px;
}

.layout-shell.club-layout { min-height: 0; }
.club-update{position:fixed;left:15px;bottom:14px;z-index:950;max-width:min(360px,45vw);pointer-events:none;overflow-wrap:anywhere;padding:9px 14px;border-radius:11px;background:#212040f7;color:#fffbf6;border:1px solid #ffc5b6aa;box-shadow:0 3px 14px #19132c20;font-size:14px;line-height:1.6}
.club-update strong{color:#ffcfdf;font-size:13px}
.club-update small{color:#dfddff}
.club-update div{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.club-layout .layout-content { max-width:none; min-width:0; }
.layout-content.full {
  width: 100%;
  max-width: none;
}

/* 1024x768分辨率专用样式 */
@media (width: 1024px) and (height: 768px) {
  .layout-shell {
    width: 1024px;
    height: 768px;
  }
  
  .layout-content {
    width: 816px;
    height: 728px;
  }
}

/* 滚动条优化 */
.layout-content::-webkit-scrollbar {
  width: 6px;
}

.layout-content::-webkit-scrollbar-track {
  background: var(--td-bg-color-component);
}

.layout-content::-webkit-scrollbar-thumb {
  background: var(--td-bg-color-component-hover);
  border-radius: 3px;
}

.layout-content::-webkit-scrollbar-thumb:hover {
  background: var(--td-bg-color-component-active);
}
</style>
