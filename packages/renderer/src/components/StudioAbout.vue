<template>
 <div class="studio-about">
  <t-button size="small" variant="text" @click="show=true">关于与免责声明 · {{version}}</t-button>
  <t-dialog v-model:visible="show" header="关于 ACLiveFrame" width="560px" :confirm-btn="accepted?'已阅读':'我已阅读'" cancel-btn="关闭" @confirm="accept">
    <p>ACLiveFrame · R{{version}} · 社区修改版</p>
    <p>{{state?.audiencePeach?'观众端和主播端可分别设置礼物、投桃。超级聊、投桃目标和贡献榜在各自的挂件中设置。':'当前使用仅主播显示模式。'}}</p>
    <p>当前整合版沿用二代登录和房间管理。按需启用的音乐、语音及第三方插件各自使用外部服务。</p>
    <p>基于 ACFUN-FOSS 的二代框架及一代工具箱修改（2027-01-01），由社区独立维护。安装目录的「源码与许可」提供对应源码和安装工程。各部分保留原许可，详见 NOTICE.md、LICENSE、THIRD-PARTY.txt 和 PRIVACY.md。</p>
    <details><summary>一代直播工具箱原始免责声明</summary>
     <p style="white-space:pre-line">{{original}}</p>
    </details>
    <p>本机仅记录阅读状态，不保存另一套登录信息。</p>
  </t-dialog>
 </div>
</template>
<script setup lang="ts">
import {computed,ref} from 'vue'
import {state} from '../stores/studio'
const show=ref(false),version=computed(()=>state.value?.appVersion||'5.3.0')
const key='studio.notice.v1',accepted=ref(localStorage.getItem(key)==='read')
function accept(){localStorage.setItem(key,'read');accepted.value=true;show.value=false}
const original="为避免不必要的误解与争论，现做如下声明：\n\n    0. 本软件是自由软件，本软件无有任何担保（NO WARRANTY），本软件遵守AGPL3协议发布，您须遵守之以使用/再发行/修改该软件；\n    1. ACFUN开源⑨ 课之开发本直播工具箱及其插件属非商业行为， 不以盈利为目的；\n    2. 本直播工具箱及其插件代码在一定开发阶段后会传播（propagate）并开源；\n    3. 本直播工具箱及其插件均部署在客户端， 其中涉及到A站相关用户隐私数据（ 账号、 密码等） 均从客户端直连A站， 中间不经过任何服务器；\n    4. 最终解释权归属ACFUN开源⑨ 课。 "
</script>
