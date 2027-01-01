<template>
 <footer class="notice-foot" data-notice-footer>
  <p>感谢测试主播：<span>山竹Mez</span>，<span>露纱琳黛Rosalinda</span>，<span>光临Welcome</span>。<wbr>如有任何问题或者建议反馈，请联系<button type="button" title="复制 QQ 号" data-copy-qq @click="copy(feedbackQQ)">qq：{{feedbackQQ}}</button>。</p>
  <div class="rights">
   <span>ACLiveFrame 社区修改版 · 上游 MIT · 一代代码 AGPLv3</span>
   <button type="button" data-license-info @click="show=true">开源声明</button>
  </div>
  <t-dialog v-model:visible="show" header="开源声明" width="585px" placement="center" :footer="false">
   <section v-if="show" class="license-panel">
    <h3>ACLiveFrame · R5.3.0 · 社区修改版</h3>
    <p>基于 ACFUN-FOSS 的 ACLiveFrame 修改。上游项目的作者字段为肥群主，README 标注 MIT。感谢原作者和所有贡献者。</p>
    <p>八款通用皮肤各有四张投桃插画。在「皮肤与挂件」选一套，点「试用同款超级聊」试看，满意后点「应用皮肤」。由社区独立维护，未经 AcFun 官方背书。</p>
    <h3>许可和保留声明</h3>
    <p>MIT 部分可使用、修改和分发。复制或分发软件及其实质部分时，须保留原版权和许可声明。软件按原样提供，在适用法律允许的范围内不作担保。</p>
    <p>一代直播工具箱的兼容代码保留 AGPLv3。各组件遵循各自许可。对应源码在安装目录的「源码与许可」中。完整说明见随附的 NOTICE.md、LICENSE 和 THIRD-PARTY.txt。</p>
    <details v-for="doc in docs" :key="doc.label" @toggle="read($event,doc)">
     <summary>{{doc.label}}</summary>
     <pre>{{texts[doc.label]||'正在加载…'}}</pre>
    </details>
    <div class="links">
     <button type="button" @click="browse('https://github.com/ACFUN-FOSS/ACLiveFrame')">二代原项目 ↗</button>
     <button type="button" @click="browse('https://opensource.org/license/mit')">MIT 标准原文 ↗</button>
     <t-button variant="outline" size="small" @click="show=false">关闭</t-button>
    </div>
   </section>
  </t-dialog>
 </footer>
</template>
<script setup lang="ts">
import {ref,reactive} from 'vue'
import {feedbackQQ} from '../../stores/health'
import {copy} from '../../stores/studio'
const show=ref(false),texts=reactive<Record<string,string>>({})
const docs=[
 {label:'来源和修改说明 · NOTICE.md',load:()=>import('../../../../../NOTICE.md?raw')},
 {label:'一代许可原文 · AGPLv3',load:()=>import('../../../../../LICENSE?raw')},
 {label:'随附组件的 MIT 原文 · AcFunLive HTTP API',load:()=>import('../../../../../vendor/acfunlive-http-api/LICENSE?raw')}
]
async function read(e:Event,doc:typeof docs[number]){
 if(!(e.target as HTMLDetailsElement).open||texts[doc.label])return
 try{texts[doc.label]=(await doc.load()).default}catch{texts[doc.label]='未能加载，请查看程序目录中的许可文件。'}
}
async function browse(url:string){await window.electronApi?.system.openExternal(url).catch(()=>undefined)}
</script>
<style scoped>
.notice-foot{margin-top:auto;border-top:1px solid var(--td-border-level-1-color);padding:10px 5px 0;font-size:12px;line-height:1.75;color:var(--td-text-color-secondary);overflow-wrap:anywhere}
.notice-foot p span{white-space:nowrap}
.rights,.links{display:flex;align-items:center;flex-wrap:wrap;gap:2px 10px}
.rights{margin-top:4px}
.notice-foot button,.links button:not(.t-button),summary{color:var(--td-brand-color);white-space:nowrap;cursor:pointer;font:inherit;border:0;background:none;padding:0}
.notice-foot button:hover,.links button:hover{text-decoration:underline}
.license-panel{max-height:65vh;overflow:auto;line-height:1.65;padding-right:8px;color:var(--td-text-color-secondary);font-size:14px}
.license-panel h3{font-size:15px;margin:6px 0;color:var(--td-text-color-primary)}
.license-panel p{margin:6px 0 12px}
details{border-top:1px solid var(--td-border-level-1-color);padding:8px 0}
pre{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--td-bg-color-page);padding:10px;margin-top:6px;font-size:12px;max-height:180px;overflow:auto}
.links{gap:12px;margin-top:12px}
.links .t-button{margin-left:auto}
</style>
