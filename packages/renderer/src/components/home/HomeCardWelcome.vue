<template>
 <div class="grid-cell">
  <t-card title="公告栏" hover-shadow>
   <template #actions><t-button size="small" variant="text" theme="primary" data-home-guide @click="openPilot('guide')">新手开播</t-button></template>
   <div class="welcome">
    <div class="intro">
     <strong>{{state?.owner?'开播前，先核对画面和声音':'第一次用？可以先模拟一场'}}</strong>
     <p>{{state?.owner?'自动配置 OBS 只核对并写入设置。选择一键开播并确认后，才会自动推流和公开直播。':'无需登录或安装插件。试试弹幕、投桃和抽奖，模拟数据不会计入正式榜单。'}}</p>
    </div>
    <button v-for="item in links" type="button" :key="item.path" :data-home-link="item.id" @click="$router.push(item.path)">
     <b>{{item.title}}</b><span>{{item.text}}</span><span aria-hidden="true">›</span>
    </button>
   </div>
   <NoticeFooter/>
  </t-card>
 </div>
</template>
<script setup lang="ts">
import NoticeFooter from './NoticeFooter.vue'
import {state} from '../../stores/studio'
import {openPilot} from '../../stores/pilot'
const links=[
 {id:'migrate',title:'从一代迁移',text:'自动查找，预览后再导入',path:'/system/settings?tab=migrate'},
 {id:'simulation',title:'模拟直播',text:'试试互动和八路挂件',path:'/live/room?tab=simulation'},
 {id:'skin',title:'换弹幕皮肤',text:'4 款新皮肤，先预览再应用',path:'/live/danmu?tab=skin'},
 {id:'sc',title:'设置超级聊',text:'投桃和礼物可以分开设置',path:'/live/danmu?tab=sc'},
 {id:'peach',title:'投桃管理',text:'设置每日目标和贡献榜人数',path:'/live/danmu?tab=peach'}
]
</script>
<style scoped>
.welcome{display:grid;gap:2px;margin-bottom:9px}
.intro{padding:9px 11px;border-radius:7px;background:var(--td-brand-color-light);color:var(--td-brand-color-active);margin-bottom:4px}
p{color:var(--td-text-color-secondary);line-height:1.55;margin:4px 0 0;font-size:13px}
.welcome button{display:grid;grid-template-columns:6em 1fr auto;text-align:left;font:inherit;align-items:center;background:none;border:0;border-radius:6px;gap:8px;padding:6px 8px;cursor:pointer;color:var(--td-text-color-primary)}
.welcome button span{color:var(--td-text-color-secondary);font-size:12px;line-height:1.4}
.welcome button span:last-child{font-size:18px;line-height:1;color:var(--td-brand-color)}
.welcome button:hover,.welcome button:focus-visible{background:var(--td-bg-color-container-hover)}
</style>
