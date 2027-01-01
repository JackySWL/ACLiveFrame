<template>
  <article class="api-docs">
    <header><h1>{{forHost?'主播帮助':'开发文档'}}</h1><span>{{active==='start'?'点图就能前往对应页面':active==='faq'?'先选左边的问题':'本机帮助'}}</span></header>
    <nav aria-label="文档章节">
      <button v-for="(title,id) in sections" :key="id" type="button" :data-doc="id"
        :aria-current="active===id?'page':undefined" @click="router.replace({path:'/system/develop',query:{section:id}})">
        {{ title }}
      </button>
    </nav>
    <section :key="active" :id="active" class="card">
      <h2 v-if="!forHost">{{ sections[active] }}</h2>
      <QuickGuide v-if="active==='start'"/>
      <FaqGuide v-else-if="active==='faq'"/>
      <template v-else-if="active==='overview'">
        <p>先用「快速上手」检查弹幕和直播挂件。遇到连接问题可查看「常见问题」。</p>
        <h3>本机服务</h3>
        <dl>
          <dt>工具箱接口</dt><dd>{{ apiBase }}</dd>
          <dt>网页挂件</dt><dd>{{ base || '服务未就绪，请查看故障自救' }}</dd>
        </dl>
        <p>两项服务使用不同的端口。开发插件时请核对接口所属服务。添加 OBS 浏览器源时，请从对应挂件复制完整链接。</p>
        <p>本文档只展示说明与示例。复制示例不会执行请求。</p>
      </template>
      <template v-else-if="active==='architecture'">
        <h3>主进程</h3><p>管理账号、房间、插件和持久化。主界面通过受限的预加载接口调用主进程。</p>
        <h3>插件界面</h3><p>页面型插件在工具箱中打开，窗口型插件独立显示。使用插件提供的接口读取所需状态。</p>
        <h3>直播挂件</h3><p>OBS 浏览器源和桌面挂件从本机获取显示数据。主播端与观众端可以使用不同的消息过滤规则。修改链接或端口后请检查 OBS 来源。</p>
      </template>
      <template v-else-if="active==='interfaces'">
        <h3>工具箱 API · {{ apiBase }}</h3><p>主播历史、统计、导出和投桃监听接口仅限工具箱主窗口。OBS 来源请从房间管理复制。</p>
        <p>下列 GET 接口供本机受信任的客户端使用。部分请求需要参数或登录权限。</p>
        <table><thead><tr><th>路径</th><th>用途</th></tr></thead>
          <tbody><tr v-for="[path,use] in api" :key="path"><td><code>{{ path }}</code></td><td>{{ use }}</td></tr></tbody>
        </table>
        <h3>挂件服务 · {{ base || '尚未启动' }}</h3>
        <table><thead><tr><th>路径</th><th>用途</th></tr></thead>
          <tbody><tr v-for="[path,use] in widgets" :key="path"><td><code>{{ path }}</code></td><td>{{ use }}</td></tr></tbody>
        </table>
      </template>
      <template v-else-if="active==='events'">
        <p>工具箱只读状态订阅使用 SSE。参数 keys 指定所需字段，多个字段用逗号分隔。页面卸载时请关闭订阅。</p>
        <dl><dt>readonly-store-init</dt><dd>订阅时已有的状态快照</dd>
          <dt>readonly-store-update</dt><dd>后续状态变化</dd>
          <dt>heartbeat</dt><dd>连接心跳</dd></dl>
        <pre><code>{{ subscription }}</code></pre>
        <t-button size="small" variant="outline" @click="copy(subscription)">复制订阅示例</t-button>
      </template>
      <template v-else-if="active==='messaging'">
        <h3>弹幕流</h3>
        <p>内置挂件通过本机 <code>/events?source=danmaku</code> 读取显示数据。处理每次更新时，按消息 ID 识别已渲染的条目。</p>
        <h3>排练消息</h3>
        <p>内置弹幕行用 <code>test</code> 标记排练消息。兼容消息使用 <code>isTest</code>。处理统计和自动回复前请排除这些消息。</p>
        <h3>自定义网页</h3>
        <p>从「弹幕管理 → 皮肤与挂件」进入自定义弹幕网页。兼容页通过 message 事件接收消息。只使用可信的本地文件，解析后再按消息类型处理内容。</p>
      </template>
      <template v-else>
        <h3>只读弹幕流示例</h3>
        <p>在本机挂件页面按消息 ID 更新显示。断开连接时调用 <code>stream.close()</code>。</p>
        <pre><code>{{ sample }}</code></pre>
        <t-button size="small" variant="outline" @click="copy(sample)">复制示例</t-button>
      </template>
    </section>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import QuickGuide from '../components/help/QuickGuide.vue'
import FaqGuide from '../components/help/FaqGuide.vue'
import { useRoute, useRouter } from 'vue-router'
import { getApiBase } from '../utils/hosting'
import { copy, state } from '../stores/studio'

const route=useRoute()
const router=useRouter()
const sections={start:'快速上手',faq:'常见问题',overview:'概览',architecture:'架构',interfaces:'API 文档',events:'事件',messaging:'消息传输',samples:'样例'}
const active=computed<keyof typeof sections>(()=>{
  const id=route.query.section
  return typeof id==='string'&&Object.hasOwn(sections,id)?id as keyof typeof sections:'overview'
})
const forHost=computed(()=>active.value==='start'||active.value==='faq')
const apiBase=getApiBase()
const base=computed(()=>state.value?.obs?.base)
const api=[
  ['/api/events','事件查询'],['/api/stats/events','事件统计'],['/api/export','导出 CSV'],
  ['/api/plugins','插件列表'],['/sse/renderer/readonly-store/subscribe?keys=ui','订阅界面状态']
]
const widgets=computed(()=>[
  ['/obs/danmaku','弹幕流'],['/obs/superChat','超级聊'],['/obs/peachGoal','投桃目标'],
  ['/obs/peachLeaderboard','投桃榜'],['/obs/danmakuSelf','自定义弹幕网页'],
  ['/obs/applets','点歌台'],['/obs/interaction','投票和抽奖'],['/obs/tools','工具挂件']
].filter(([path])=>state.value?.audiencePeach||!path.startsWith('/obs/peach')))
const subscription=`const es = new EventSource('${new URL('/sse/renderer/readonly-store/subscribe?keys=ui',apiBase)}')
for (const event of ['readonly-store-init','readonly-store-update']) {
  es.addEventListener(event, e => console.log(JSON.parse(e.data)))
}
window.addEventListener('pagehide', () => es.close(), {once:true})`
const sample=`const stream = new EventSource('/events?source=danmaku')
stream.onmessage = event => {
  const {lines = []} = JSON.parse(event.data)
  const visible = lines.filter(row => !row.test)
  console.log(visible.map(row => [row.id, row.message]))
}
window.addEventListener('pagehide', () => stream.close(), {once:true})`
</script>

<style scoped>
.api-docs { display:flex; flex-direction:column; height:100%; padding:20px; gap:14px; background:var(--td-bg-color-page); color:var(--td-text-color-primary); }
header, nav { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
header span { margin-left:auto; color:var(--td-text-color-secondary); }
h1 { font-size:22px; }
h2 { font-size:18px; margin-bottom:14px; }
h3 { font-size:15px; margin-top:16px; }
button[data-doc] { cursor:pointer; border:none; color:inherit; font:inherit; padding:7px 11px; background:var(--td-bg-color-container); border-radius:6px; }
button[data-doc]:hover,button[aria-current] { color:var(--td-brand-color); background:var(--td-brand-color-light); }
.card { flex:1; background:var(--td-bg-color-container); border:1px solid var(--td-border-level-1-color); border-radius:9px; padding:18px 20px; line-height:1.8; min-height:0; overflow:auto; overflow-wrap:anywhere; }
p, li { margin:6px 0 14px; }
ol { padding-left:24px; }
table { margin-top:8px; border-collapse:collapse; width:100%; }
th,td { text-align:left; border:1px solid var(--td-border-level-1-color); padding:5px 10px; }
dl { display:grid; grid-template-columns:max-content 1fr; gap:10px 24px; margin:14px 0; }
dt,th { font-weight:600; }
pre { background:var(--td-bg-color-page); padding:16px; border-radius:6px; margin:12px 0; white-space:pre-wrap; }
</style>
