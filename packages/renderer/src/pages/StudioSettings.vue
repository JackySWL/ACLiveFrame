<template>
 <div class="st-box st-head">
  <div><h3>从一代迁移</h3><p>自动识别一代配置、备份和小程序。可先看变化再决定是否导入。</p></div>
  <t-button variant="outline" @click="$router.push('/system/settings?tab=migrate')">去查找一代数据</t-button>
 </div>
 <div class="st-box">
  <div class="st-head"><h3>桌面弹幕</h3><t-button @click="save()">保存偏好</t-button></div>
  <div class="st-row"><t-checkbox v-model="cfg.alwaysTop">窗口置顶</t-checkbox><t-checkbox v-model="cfg.hotkeys">启用挂件快捷键</t-checkbox></div>
  <div class="st-row">宽度<t-input-number v-model="cfg.desktopWidth" :min="220" :max="2100"/>高度<t-input-number v-model="cfg.desktopHeight" :min="160" :max="1800"/></div>
  <p>重新打开桌面挂件后生效。按 Ctrl + F1 显示或隐藏，Ctrl + F2 切换鼠标穿透，Ctrl + F3 关闭。按住顶部可以拖动。</p>
  <StudioLink name="桌面弹幕流" src="danmaku"/>
 </div>
 <div class="st-box">
  <h3>推流工具</h3>
  <p>这台电脑上的二代账号共用此设置，备份不会带入启动路径。更换程序后需重新开启同步启动。</p>
  <div class="st-row"><t-button variant="outline" @click="act('streamTool',{cmd:'choose'})">选择本机程序</t-button>
   <template v-if="state.streamTool.file"><t-button variant="outline" @click="act('streamTool',{cmd:'open'})">立即打开</t-button>
    <t-checkbox :checked="state.streamTool.enabled" @change="toggleSync">随工具箱启动</t-checkbox>
    <t-button variant="text" @click="act('streamTool',{cmd:'clear'})">取消关联</t-button></template>
  </div>
  <p style="overflow-wrap:anywhere">{{state.streamTool.file||'尚未选择 OBS 或直播助手'}}</p>
 </div>
 <div class="st-box">
  <h3>挂件服务</h3>
  <p>只在本机运行，所有账号共享端口。更换端口后需要修改 OBS 浏览器来源链接。</p>
  <div class="st-row">网页端口<t-input-number v-model="port" :min="1024" :max="65535"/><t-button variant="outline" :disabled="port===state.port" @click="act('port',{value:port})">更换端口</t-button>{{state.obs.base}}</div>
 </div>
 <div class="st-box">
  <div class="st-row">Socket.IO 信令端口<t-input-number v-model="signalPort" :min="1024" :max="65535"/><t-button variant="outline" :disabled="signalPort===state.signal.port&&state.signal.ready" @click="act('signalPort',{value:signalPort})">应用信令端口</t-button>
   <t-tag :theme="state.signal.ready?'success':'warning'">{{state.signal.ready?'在线 · '+state.signal.clients+' 个连接':state.signal.error||'启动中'}}</t-tag>
  </div>
  <p>一代默认端口为 4396。支持本机网页订阅弹幕和房间状态，不会通过信令发送账号密钥。</p>
 </div>
 <div class="st-box">
  <div class="st-head"><h3>设置与本地素材</h3><t-button variant="text" theme="primary" @click="act('folder')">打开配置目录</t-button></div>
  <p>每个二代 UID 独立保存投桃、弹幕和互动偏好。未登录使用独立排练配置。备份包含当前已保存的设置，不包含登录凭据、OBS 密码、讯飞密钥或直播记录。</p>
  <div class="st-row">
    <t-button @click="act('zip',{write:true},'result')">备份设置与素材</t-button>
    <t-button variant="outline" @click="ask('恢复这份 ZIP 中的设置、网页和小程序？会先备份当前偏好。请只使用自己信任的文件。',()=>act('zip',{write:false},'result'))">导入 ZIP</t-button>
    <t-button variant="outline" @click="backup">导出 JSON</t-button>
    <t-button variant="outline" @click="file?.click()">导入 JSON</t-button>
    <input ref="file" type="file" accept=".json" hidden @change="restore"/>
  </div>
  <p>从一代换过来？请优先使用上方「一代迁移」，可以预览和合并历史。换电脑请用 ZIP，JSON 不包含本地素材。</p>
 </div>
 <div class="st-box">
  <h3>投桃历史与直播场次</h3>
  <p>支持一代的 backup.zip、peach-goal.json、peach-history.json、recordList.json 和本版统计备份。导入前自动在配置目录保留原统计。冲突日期保留本机总数，未结束的场次不会恢复为直播中。</p>
  <div class="st-row"><t-button variant="outline" @click="exportStats">导出当前账号统计</t-button>
   <t-button @click="ask('将所选历史合并到当前账号？一代文件可能没有 UID，请先确认归属。',()=>act('importArchive',{},'result'))">合并统计与录像</t-button></div>
 </div>
 <div class="st-box">
  <StudioAbout/>
  <div class="st-head"><h3>缓存管理</h3><t-button variant="outline" @click="inspectCache">检查素材</t-button></div>
  <p>检查当前账号的未引用素材，保留已保存的设置、当前草稿和历史备份引用的文件。清理后可从 unused-assets 目录恢复。</p>
  <div v-if="cache" class="st-row"><strong>{{cache.count}} 个可清理 · {{(cache.bytes/1024/1024).toFixed(2)}} MB</strong>
   <t-button :disabled="!cache.count" variant="outline" @click="ask('把未使用素材移出当前配置？稍后可以恢复。',()=>maintain('collect'))">清理配置缓存</t-button>
   <t-button variant="text" :disabled="!cache.stored" @click="maintain('restore')">恢复已清理素材（{{cache.stored}}）</t-button>
  </div>
  <div class="st-row"><t-button variant="outline" @click="ask('退出当前二代账号并清除本机登录缓存？投桃数据、直播偏好和其他应用设置会保留。',forgetAccount)">清理账号缓存</t-button>
    <t-button variant="text" @click="act('folder')">打开配置目录</t-button>
    <t-button variant="text" @click="$router.push('/system/console')">控制台</t-button>
  </div>
 </div>
 <div class="st-box"><h3>当前工作区</h3>
  <div class="st-row">
   <t-button variant="outline" @click="act('clearSample',{},'已清除排练')">清除排练</t-button>
   <t-button variant="outline" @click="ask('清空歌单、投票及抽奖，停止本次公告？',()=>game('clear'))">清空本场互动</t-button>
   <t-button variant="outline" @click="ask('恢复当前账号的直播偏好、弹幕与互动设置？会先自动备份，投桃统计和二代登录不变。',()=>act('resetPrefs',{},'已恢复默认偏好'))">恢复默认偏好</t-button>
   <t-button variant="outline" @click="ask('重启工具箱会中断当前挂件和互动。继续重启？',()=>act('restart'))">快速重启</t-button>
  </div>
 </div>
</template>
<script setup lang="ts">
import {ref} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {state,cfg,save,act,ask,game,download} from '../stores/studio'
import StudioAbout from '../components/StudioAbout.vue'
import StudioLink from '../components/StudioLink.vue'
import {useAccountStore} from '../stores/account'
const account=useAccountStore(),cache=ref<any>(null),signalPort=ref(state.value.signal.port)
async function inspectCache(){cache.value=await act('maintenance',{cmd:'scan',draft:cfg.value})}
async function maintain(cmd:string){await act('maintenance',{cmd,draft:cfg.value},'result');await inspectCache()}
async function forgetAccount(){
 await account.logout()
 const info=await (window as any).electronApi.studio('state')
 if(info.owner)MessagePlugin.error('账号仍在线，请检查退出登录状态')
 else MessagePlugin.success('已清除本机登录缓存，保留直播配置和统计')
}
const port=ref(state.value.port),file=ref<HTMLInputElement>()
function toggleSync(enabled:boolean){
 const file=state.value.streamTool.file
 const apply=()=>{if(file===state.value.streamTool.file)return act('streamTool',{cmd:'sync',enabled})}
 if(enabled)ask('每次启动工具箱时，自动打开 '+file+' ？请确认这是你信任的本机程序。',apply)
 else void apply()
}
async function exportStats(){const r=await act('archive');if(r)download('aclive-stats.json',r)}
async function backup(){const result=await act('backup');if(result)download('ACLiveFrame-settings.json',result)}
async function restore(e:any){
 const f=e.target.files[0];e.target.value='';if(!f)return
 try{
  if(f.size>24000000)throw Error()
  const {version,epoch}=state.value
  const value=JSON.parse((await f.text()).replace(/^\uFEFF/,''))
  if(state.value?.version!==version||state.value?.epoch!==epoch)return
  ask('恢复这份 JSON 中的设置和网页？现有偏好会先备份，请只使用可信文件。',()=>act('restore',{value},'result'))
 }catch{MessagePlugin.error('请选择有效的设置 JSON（小于 24 MB）')}
}
</script>
