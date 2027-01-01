<template>
 <template v-if="tab==='feed'||tab==='official'">
  <div class="st-box">
   <div class="st-head"><h3>{{state.room?'房间 '+state.room:'弹幕预览'}} · {{collector==='open'?'弹幕已连接':joining?'弹幕连接中':state.liveId?'直播中 · 弹幕未连接':'弹幕未连接'}}</h3><t-button variant="outline" size="small" @click="act('desktop',{value:'danmaku'})">开启桌面弹幕</t-button></div>
   <div class="st-row" v-if="tab==='feed'">
     <span>观众 {{state.metrics.watchingCount??'—'}}</span><span>点赞 {{state.metrics.likeCount??'—'}}</span><span>香蕉 {{state.metrics.bananaCount??'—'}}</span>
     <span v-if="state.metrics.diamondCount!=null">AC币 {{state.metrics.diamondCount/100}}</span>
     <t-button size="small" variant="outline" @click="act('desktop',{value:state.desktop==='monitor'?'':'monitor'})">{{state.desktop==='monitor'?'关闭迷你监控':'迷你监控'}}</t-button>
     <t-button size="small" variant="text" :disabled="!state.room" @click="act('openRoom')">直播间</t-button>
     <t-button size="small" variant="text" :disabled="!state.liveId||!state.owner" @click="act('clipEditor')">剪辑入口</t-button>
     <t-button size="small" :variant="collector==='open'?'text':'base'" :theme="collector==='open'?'default':'primary'" :loading="joining" :disabled="!state.room||!state.owner||!!state.rehearsal" @click="joinChat">{{collector==='open'?'重连弹幕':'连接弹幕'}}</t-button>
     <t-button size="small" variant="text" @click="act('reconnectWeb',{},'result')">重连网页挂件</t-button>
     <t-button size="small" variant="text" @click="$router.push(state.liveId?'/live/manage/'+state.room:'/live/create')">{{state.liveId?'直播管理':'创建直播'}}</t-button>
   </div>
   <div class="st-row" v-if="tab==='feed'">
     <t-button v-for="(name,k) in audienceTypes" :key="k" size="small" :variant="audienceTab===k?'base':'outline'" :disabled="!state.owner||!state.room" @click="openRoster(k)">{{name}}</t-button>
     <t-button v-if="audienceTab" size="small" variant="text" :loading="rosterBusy" @click="loadRoster">刷新</t-button>
     <small v-if="audienceTab">每 10 秒刷新，再次点击收起</small>
     <small v-else-if="!state.owner">使用二代账号登录后查看房间名单</small>
   </div>
   <div v-if="audienceTab" class="st-list" style="max-height:214px">
    <p v-if="!roster.length">{{rosterBusy?'正在读取…':'暂无数据'}}</p>
    <div v-for="(person,i) in roster" :key="i" class="st-line">
     <t-tag v-if="i<3" theme="primary" variant="light">{{i+1}}</t-tag><small v-else>{{i+1}}</small>
     <t-avatar size="small" :image="person.avatar">{{person.name[0]}}</t-avatar>
     <t-link class="grow" :disabled="!person.uid" @click="act('profile',{uid:person.uid})">{{person.name}}</t-link>
     <t-tag v-if="person.manager">房管</t-tag><small v-if="person.level">粉丝牌 {{person.level}}</small>
     <strong>{{audienceTab==='guard'?person.experience+' 亲密度':person.amount}}</strong>
     <template v-if="person.uid">
      <t-button size="small" variant="text" @click="copy(person.uid)">复制 UID</t-button>
      <t-button size="small" variant="text" @click="toggle('watched',person.uid)">{{cfg.watched.includes(person.uid)?'取消关心':'关心'}}</t-button>
      <t-button size="small" variant="text" @click="toggle('blocked',person.uid)">{{cfg.blocked.includes(person.uid)?'取消屏蔽':'屏蔽'}}</t-button>
      <t-button v-if="state.owner===state.room&&person.uid!==state.owner" size="small" variant="text" @click="uid=person.uid;moderate('kick','踢出直播间')">踢出</t-button>
     </template>
    </div>
   </div>
   <div v-for="x in cards" :key="x.id" class="st-preview" :style="{background:x.rule.color,color:x.rule.theme?.panelStyle?.color}"><div class="st-head"><strong>{{x.name}} · {{x.amount}} {{x.unit||(x.peach?'桃':'AC币')}}</strong>{{remaining(x.end)}} 秒</div>{{x.content||x.rule.title}}</div>
   <div class="st-list" style="min-height:115px">
    <p v-if="!state.lines.length">等待所选房间的弹幕。可以先使用下方的本地排练，检查显示效果。</p>
    <div class="st-line" v-for="x in [...state.lines].reverse()" :key="x.id">
     <t-tag v-for="tag in x.marks" :key="tag" :theme="tag==='房管'?'success':tag==='特别关心'?'warning':'primary'" variant="light">{{tag}}</t-tag>
     <t-tag v-if="x.test" theme="warning">排练</t-tag>
     <t-tag v-if="x.peach" theme="primary" variant="light">投桃</t-tag>
     <img v-if="x.peach&&state.obs.base" data-host-peach :src="hostPeach(x.count)" :alt="x.count+' 桃'"
       width="36" height="36" style="object-fit:contain;flex:none" loading="lazy" decoding="async" @error="fallbackPeach($event,x.count)"/>
     <span v-if="(cfg.local||cfg).avatars" style="position:relative;flex:none">
      <t-avatar size="small" :image="x.avatar">{{x.name[0]}}</t-avatar>
      <ClubMark v-if="memberPlace(x)==='corner'" :icon="x.club.image||x.club.glyph" :label="x.club.name" :petals="x.club.petals" :size="19" style="position:absolute;right:-6px;bottom:-4px" />
     </span>
     <div class="grow">
      <span v-if="memberPlace(x)==='label'" class="pc-chat-pin"><ClubMark :icon="x.club.image||x.club.glyph" :label="x.club.name" :petals="x.club.petals" :size="19"/>{{x.club.name}}</span>
      <b :style="{color:x.marks?.length?'var(--td-warning-color)':'var(--td-brand-color)'}">{{x.name}}</b>
      <ClubMark v-if="memberPlace(x)==='after'" :icon="x.club.image||x.club.glyph" :label="x.club.name" :petals="x.club.petals" :size="20"/>
      <small v-if="(cfg.local||cfg).medals&&x.medal"> {{x.medal}} {{x.level}}</small>
          <span :class="{'pc-chat-member':!!x.club?.color,'pc-chat-colors':x.club?.color==='rainbow'}" :style="x.club?.color?{'--pc-light':x.club.light,'--pc-dark':x.club.dark}:{}"> {{x.message}}</span> <b v-if="x.repeat">×{{x.repeat}}</b>
     </div>
     <template v-if="!x.test&&x.uid"><t-button variant="text" size="small" @click="toggle('watched',x.uid)">{{cfg.watched.includes(x.uid)?'取消关心':'关心'}}</t-button><t-button size="small" variant="text" @click="toggle('blocked',x.uid)">屏蔽</t-button></template>
    </div>
   </div>
   <div class="st-row"><t-input class="grow" v-model="msg" placeholder="输入要发送或排练的内容" :maxlength="120" @enter="send"/><t-button :disabled="!state.liveId||!state.owner||!msg.trim()" @click="send">发弹幕</t-button><t-button variant="outline" @click="act('sample',{n:10,content:msg||'欢迎来到直播间'})">本地排练</t-button></div>
   <details style="margin:10px 0"><summary style="cursor:pointer">排练 {{messageTypes.length}} 类消息</summary>
    <p>按已保存的规则输出至挂件，排练不会发到直播间。可用来检查过滤和各类型样式。</p>
    <div class="st-row"><t-button v-for="[k,n] in messageTypes" :key="k" :data-rehearse-kind="k" size="small" variant="outline" @click="act('rehearse',{kind:k})">{{n}}</t-button>
     <t-button size="small" variant="text" @click="act('clearSample')">清除排练</t-button></div>
   </details>
   <StudioLink name="弹幕流" src="danmaku"/>
  </div>
  <div class="st-box">
   <div class="st-head"><h3>显示的消息</h3><t-button data-save-display @click="save()">保存显示设置</t-button></div>
   <div class="st-row">
    <t-radio-group data-display-switch v-model="destination" variant="default-filled"><t-radio-button value="web">观众端</t-radio-button><t-radio-button value="local">主播端</t-radio-button></t-radio-group>
    <t-button size="small" variant="outline" @click="mirror">复制到另一端</t-button>
    <t-button size="small" variant="text" @click="shareDisplay">{{hostOnly?'共用设置（投桃除外）':'两端共用观众设置'}}</t-button>
   </div>
   <div class="st-row">弹幕高亮<t-checkbox v-model="display.markWatched">特别关心</t-checkbox><t-checkbox v-model="display.markRank">贡献榜前三</t-checkbox><t-checkbox v-model="display.markManager">房管</t-checkbox></div>
   <div class="st-row"><t-checkbox v-model="display.filter">开启过滤</t-checkbox><t-checkbox v-model="display.blockUsers">黑名单</t-checkbox><t-checkbox v-model="display.blockWords">屏蔽词</t-checkbox></div>
   <div class="st-row" role="group" aria-label="消息类别" :data-display-side="destination">
    <t-checkbox v-for="[key,label] in messageTypes" :key="key" :data-message-kind="key"
     :checked="messageShown(key)" :disabled="key==='peach'&&peachLocked||!display.filter&&!['gift','peach'].includes(key)"
     @change="setMessage(key,Boolean($event))">{{label}}</t-checkbox>
   </div>
   <small v-if="hostOnly" data-private-peach>当前模式仅在主播后台显示投桃，OBS 不会显示投桃消息、置顶、目标或贡献榜。普通礼物可单独勾选。</small>
   <small v-else>观众端可显示投桃。取消勾选只隐藏该端的实时消息，不影响统计。超级聊和挂件需单独设置。</small>
   <small v-if="!display.filter">过滤已关闭。礼物和投桃仍按勾选显示，其他类型会全部显示。</small>
   <div class="st-fields"><label>最多显示条数<t-input-number v-model="display.rows" :min="1" :max="120"/></label><label>消失秒数，0 为常驻<t-input-number v-model="display.keepSeconds" :min="0"/></label><label>昵称长度<t-input-number v-model="display.nameLimit" :min="2"/></label></div>
   <div class="st-row"><t-checkbox v-model="display.combine">合并重复弹幕</t-checkbox><t-checkbox v-model="display.avatars">头像</t-checkbox><t-checkbox v-model="display.medals">粉丝牌</t-checkbox><t-checkbox v-model="display.reverse">新消息在上</t-checkbox></div>
   <div class="st-row"><span>合并同一观众的</span><t-checkbox v-model="display.combineGift">礼物和投桃</t-checkbox><t-checkbox v-model="display.combineLike">点赞</t-checkbox><t-checkbox v-model="display.combineEnter">进场</t-checkbox></div>
   <div class="st-row"><t-checkbox v-model="display.clubOnly">仅粉丝牌</t-checkbox>粉丝牌最低等级<t-input-number v-model="display.clubLevel" :min="0" :max="100"/><small>主页投桃和主播本人不受等级限制</small></div>
  </div>
 </template>
 <StudioThemes v-if="tab==='sc'"/>
 <template v-if="tab==='skin'">
  <template v-if="$route.query.edit==='layout'">
    <div class="st-row"><t-button variant="outline" class="back-skins" @click="$router.push('/live/danmu?tab=skin')">返回皮肤选择</t-button>
    <small>给不同消息单独设置样式。只想换整套皮肤时，返回直接选择即可。</small></div>
    <StudioDesigner/>
  </template>
  <template v-else>
    <StudioSkins @pin-page="pinPage=$event"/>
    <div v-if="!pinPage" class="st-box"><div class="diy-head">
     <div><h3>单独调整某类消息</h3><small>保留一代模板，分开调整礼物、进场和普通弹幕。</small></div>
     <t-button class="edit-layout" variant="outline" @click="$router.push('/live/danmu?tab=skin&edit=layout')">编辑分类样式</t-button>
    </div></div>
  </template>
  <details v-if="!pinPage||$route.query.edit==='layout'" class="st-box designer-more"><summary>开发者选项 · 导入一代网页或编辑 HTML</summary>
  <div class="st-box">
   <h3>自定义弹幕网页</h3><p>粘贴本地 HTML，通过 message 事件逐条接收 JSON，与一代消息格式兼容。页面在隔离环境运行，修改后刷新 OBS 来源。</p>
   <div class="st-row"><input type="file" webkitdirectory multiple hidden ref="siteFolder" @change="importSite"/>
    <t-button variant="outline" @click="siteFolder?.click()">导入网页文件夹</t-button>
    <small>支持相对路径的脚本、样式、图片、字体、音频和 JSON。已保存 {{Object.keys(cfg.customFiles).length}} 个关联文件。</small>
   </div>
   <div class="st-row"><t-select class="grow" v-model="custom"><t-option value="index.html" label="index.html"/><t-option v-for="(_,k) in cfg.customPages" :value="k" :key="k" :label="k"/></t-select>
    <input type="file" ref="htmlFile" hidden accept=".html,.htm" @change="readPage"/><t-button variant="outline" @click="htmlFile?.click()">导入 HTML</t-button>
    <t-button variant="outline" :disabled="!state.obs.base" @click="copy(state.obs.base+'/obs/danmakuSelf?file='+encodeURIComponent(custom))">复制指定网页链接</t-button>
    <t-button v-if="custom!=='index.html'" variant="text" @click="deletePage">移除</t-button></div>
   <t-textarea v-model="html" :autosize="{minRows:3,maxRows:10}"/>
   <div class="st-row"><t-button variant="outline" @click="html=example">插入示例</t-button><t-button @click="saveSkin">保存网页</t-button></div>
   <StudioLink name="自定义网页" src="danmakuSelf"/>
  </div>
  </details>
 </template>
 <template v-if="tab==='list'">
  <div class="st-box"><div class="st-head"><h3>过滤与特别关心</h3><t-checkbox v-model="cfg.watchReminder">首次进场时提醒</t-checkbox><t-button @click="save()">保存名单</t-button></div>
    <label v-for="(name,k) in lists" :key="k" class="st-label">{{name}}<t-textarea :value="cfg[k].join('\n')" placeholder="每行一项" @change="(v:string)=>cfg[k]=v.split('\n')" :autosize="{minRows:2,maxRows:6}"/></label>
    <p>屏蔽后不再显示或朗读相关弹幕，也不再参与互动。真实投桃仍会记账。</p>
  </div>
  <div class="st-box">
   <div class="st-head"><h3>房管与踢出</h3><t-button variant="outline" @click="loadManagers">读取房管</t-button></div>
   <div class="st-row"><t-input class="grow" v-model="uid" placeholder="观众 UID"/><t-button v-for="(n,id) in manage" :key="id" variant="outline" :disabled="!uid||!state.owner" @click="moderate(id,n)">{{n}}</t-button></div>
   <div v-for="u in managers" :key="u.userID||u.userId" class="st-row">{{u.nickname||u.userName}} · {{u.userID||u.userId}}<t-button size="small" variant="text" @click="uid=String(u.userID||u.userId)">选择</t-button></div>
  </div>
 </template>
 <template v-if="tab==='voice'">
  <div class="st-box">
   <div class="st-head"><div class="st-row"><t-switch v-model="cfg.tts"/>语音播报</div><t-button @click="save()">保存语音设置</t-button></div>
   <t-checkbox-group v-model="cfg.speakKinds"><t-checkbox v-for="(label,key) in types" :key="key" :value="key">{{label}}</t-checkbox></t-checkbox-group>
   <div class="st-row"><t-checkbox v-model="cfg.ignoreSelf">忽略自己</t-checkbox><span>礼物最低价值</span><t-input-number v-model="cfg.speakMin" :min="0"/></div>
   <div class="st-fields"><label>音量<t-input-number v-model="cfg.volume" :min="0" :max="100"/></label><label>语速<t-input-number v-model="cfg.rate" :step="0.1" :min="0.4" :max="3"/></label>
    <label>引擎<t-select v-model="cfg.voiceMode"><t-option value="system" label="系统语音"/><t-option value="xf" label="讯飞语音"/></t-select></label></div>
   <t-select v-if="cfg.voiceMode==='system'" v-model="cfg.voice" placeholder="系统默认声音" clearable><t-option v-for="v in voices" :key="v.name" :value="v.name" :label="v.name"/></t-select>
   <template v-else>
    <p>播报内容会发送至讯飞。密钥仅本次登录有效，不写入设置备份。</p>
    <div class="st-fields"><label v-for="k in (['appID','apiKey','apiSecret','voiceName'] as const)" :key="k">{{k}}<t-input v-model="xfForm[k]" :type="k.startsWith('api')?'password':'text'"/></label></div>
    <t-button variant="outline" @click="act('voiceKeys',{value:xfForm},'已应用到本次登录')">{{state.xf?'更新':'应用'}}本次凭据</t-button>
   </template>
   <div class="st-row"><t-select style="width:134px" v-model="voiceKind"><t-option value="default" label="默认模板"/><t-option v-for="(name,k) in types" :key="k" :value="k" :label="name"/></t-select><t-input v-if="voiceKind==='default'" class="grow" v-model="cfg.readTemplate"/><t-input v-else v-model="cfg.voiceRules[voiceKind]" placeholder="留空使用默认模板" class="grow"/></div>
   <p>可填写 {昵称}、{内容}、{数量}、{礼物} 和 {UID}</p>
   <div class="st-row"><t-input v-model="speechText" class="grow"/><t-button variant="outline" @click="trySpeech">保存并试听</t-button></div>
  </div>
 </template>
 <StudioVoice v-if="tab==='voice'"/>
 <StudioEmotes v-if="tab==='emote'"/>
 <div v-if="tab==='voice'" class="st-box">
  <div class="st-head"><h3>关键词音效</h3><t-button @click="save()">保存映射</t-button></div>
  <div v-for="(x,i) in cfg.audio" :key="i" class="st-row">
   <t-input style="width:145px" v-model="x.key" placeholder="关键词"/>
   <t-input class="grow" style="min-width:140px" v-model="x.value" placeholder="音频链接"/>
   <t-button variant="outline" @click="pick('audio',x,'value')">选文件</t-button>
   <t-button variant="text" @click="cfg.audio.splice(i,1)">移除</t-button>
  </div>
  <t-button variant="outline" @click="cfg.audio.push({key:'',value:''})">添加关键词</t-button>
 </div>
</template>
<script setup lang="ts">
import StudioEmotes from '../components/StudioEmotes.vue'
import StudioThemes from '../components/StudioThemes.vue'
import ClubMark from '../components/ClubMark.vue'
import {position} from '../../../../native/model/club'
function memberPlace(x:any){
 const v=cfg.value.local||cfg.value
 return x.club?position(x.club.layout,!!(v.medals&&x.medal||x.manager),!!(v.avatars&&x.avatar)):'silent'
}
import StudioVoice from '../components/StudioVoice.vue'
import StudioPreview from '../components/StudioPreview.vue'
import StudioDesigner from '../components/StudioDesigner.vue'
import StudioSkins from '../components/StudioSkins.vue'
import {copy} from '../stores/studio'
import {computed,ref,onMounted,onUnmounted,watch} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {cfg,assets,types,state,now,save,ask,act,copyObj,remaining,speak,xfForm} from '../stores/studio'
import StudioLink from '../components/StudioLink.vue'
import {tierFor,peachArt,classic} from '../utils/peachArt'
const pinPage=ref(false)
function hostPeach(count:number){
 const c=state.value.config
 return state.value.obs.base+peachArt(tierFor(count),c.peachLook,c.local||c)
}
function fallbackPeach(event:Event,count:number){
 const img=event.target as HTMLImageElement
 const fallback=state.value.obs.base+classic(tierFor(count))
 if(img.src!==fallback)img.src=fallback
}
const props=defineProps<{tab:string}>()
const msg=ref(''),uid=ref(''),managers=ref<any[]>([]),speechText=ref('欢迎来到直播间'),voiceKind=ref('default')
const audienceTypes={online:'在线观众',top:'贡献榜',guard:'守护榜'}
const audienceTab=ref(''),roster=ref<any[]>([]),rosterBusy=ref(false)
let rosterTimer:any,rosterVersion=0
function openRoster(k:string){
 audienceTab.value=audienceTab.value===k?'':k
 roster.value=[];rosterVersion++;clearTimeout(rosterTimer);rosterBusy.value=false
 if(audienceTab.value)void loadRoster()
}
async function loadRoster(){
 if(rosterBusy.value||!audienceTab.value)return
 const id=++rosterVersion
 clearTimeout(rosterTimer);rosterBusy.value=true
 const res=await act('audience',{kind:audienceTab.value})
 if(id!==rosterVersion)return
 rosterBusy.value=false
 if(!res)return
 roster.value=res
 rosterTimer=setTimeout(loadRoster,10000)
}
onUnmounted(()=>{rosterVersion++;clearTimeout(rosterTimer)})
const voices=ref<SpeechSynthesisVoice[]>([]),load=()=>voices.value=window.speechSynthesis?.getVoices()||[]
onMounted(()=>{load();window.speechSynthesis?.addEventListener('voiceschanged',load)})
onUnmounted(()=>window.speechSynthesis?.removeEventListener('voiceschanged',load))
const activeCards=computed(()=>state.value.cards.filter((x:any)=>x.end>now.value))
const cards=computed(()=>activeCards.value.slice(0,state.value.config.slots))
const lists={blocked:'黑名单 UID',watched:'特别关心 UID',words:'屏蔽词'}
const manage={add:'添加房管',remove:'撤销房管',kick:'踢出直播间'}
import {readStudioFolder} from '../utils/studioFiles'
const siteFolder=ref<HTMLInputElement>()
async function importSite(event:Event){
 const node=event.target as HTMLInputElement,files=Array.from(node.files||[]),epoch=state.value.epoch
 node.value=''
 try{
  const data=await readStudioFolder(files),pages:Record<string,string>={},resources:Record<string,string>={}
  if(epoch!==state.value?.epoch)return
  for(const [key,val] of Object.entries(data))(/\.html?$/i.test(key)?pages:resources)[key]=val
  const keys=Object.keys(pages)
  if(!keys.length)throw Error('目录中没有 HTML 网页')
  ask('导入 '+keys.length+' 个网页、'+Object.keys(resources).length+' 个资源？同名文件将被替换。仅导入可信目录。',async()=>{
    const next=copyObj(cfg.value)
    if(Object.hasOwn(pages,'index.html')){next.html=pages['index.html'];delete pages['index.html']}
    Object.assign(next.customPages,pages);Object.assign(next.customFiles,resources)
    if(await save(next))custom.value=keys.includes('index.html')?'index.html':keys[0]
  })
 }catch(e:any){MessagePlugin.error(e.message||'读取目录失败')}
}
const custom=ref('index.html'),htmlFile=ref<HTMLInputElement>(),destination=ref('web')
const html=computed({get:()=>custom.value==='index.html'?cfg.value.html:cfg.value.customPages[custom.value],set:s=>{if(custom.value==='index.html')cfg.value.html=s;else cfg.value.customPages[custom.value]=s}})
function deletePage(){delete cfg.value.customPages[custom.value];custom.value='index.html'}
async function readPage(e:any){const f=e.target.files[0];e.target.value='';if(!f)return;if(f.size>1400000){MessagePlugin.error('请导入小于 1.4 MB 的单文件 HTML');return}
 const text=await f.text();const put=()=>{custom.value=f.name;html.value=text}
 if(f.name==='index.html'||Object.hasOwn(cfg.value.customPages,f.name))ask('覆盖同名网页？',put);else put()}
const display=computed(()=>destination.value==='local'&&cfg.value.local||cfg.value)
function cloneDisplay(){return copyObj(Object.fromEntries(assets.value.fields.map((k:string)=>[k,cfg.value[k]])))}
watch(destination,v=>{if(v==='local'&&!cfg.value.local)cfg.value.local=cloneDisplay()},{flush:'sync'})
const messageTypes=Object.entries(types).flatMap(([key,label])=>key==='gift'?[[key,label],['peach','投桃']]:[[key,label]]) as [string,string][]
const hostOnly=computed(()=>state.value?.audiencePeach!==true)
const collector=computed(()=>state.value?.rooms?.find((r:any)=>String(r.roomId)===String(state.value?.room))?.status)
const joiningNow=ref(false)
const joining=computed(()=>joiningNow.value||['connecting','reconnecting'].includes(collector.value))
async function joinChat(){
 if(joining.value)return
 joiningNow.value=true
 try{await act('reconnectRoom',{},'result')}finally{joiningNow.value=false}
}
const peachLocked=computed(()=>hostOnly.value&&destination.value==='web')
function messageShown(key:string){
 if(key==='peach')return !peachLocked.value&&display.value.showPeach===true
 return !display.value.filter&&key!=='gift'||display.value.visible.includes(key)
}
function setMessage(key:string,enabled:boolean){
 if(key==='peach'&&peachLocked.value)return
 // Preserve the previous host selection on the first edit from the audience tab.
 if(!cfg.value.local&&(key==='gift'||key==='peach'))cfg.value.local=cloneDisplay()
 if(key==='peach'){display.value.showPeach=enabled;return}
 const kinds=new Set<string>(display.value.visible)
 if(enabled)kinds.add(key)
 else kinds.delete(key)
 display.value.visible=[...kinds]
}
function cloneForHost(){
 const next=cloneDisplay()
 if(hostOnly.value)next.showPeach=(cfg.value.local||cfg.value).showPeach
 return next
}
function shareDisplay(){
 cfg.value.local=hostOnly.value&&cfg.value.local&&cfg.value.local.showPeach!==cfg.value.showPeach?cloneForHost():null
 destination.value='web'
}
function mirror(){
 if(destination.value==='web')cfg.value.local=cloneForHost()
 else{
  const next=copyObj(cfg.value.local)
  if(hostOnly.value)delete next.showPeach
  Object.assign(cfg.value,next)
 }
 void save()
}
const example='<body style="color:white;font-size:24px"><script>onmessage=e=>{for(const m of [JSON.parse(e.data)]){const p=document.createElement("p");p.textContent=m.data.userInfo.nickname+" · "+m.data.content;document.body.prepend(p)}}<\/script>'
async function trySpeech(){if(await save())speak({text:speechText.value})}
async function pick(kind:string,o:any,key:string){const url=await act('asset',{kind});if(url)o[key]=url}
async function send(){if(msg.value.trim()&&state.value.liveId&&await act('send',{value:msg.value},'result'))msg.value=''}
function toggle(k:string,u:string){const a=cfg.value[k];cfg.value[k]=a.includes(u)?a.filter((x:string)=>x!==u):[...a,u];void save()}
async function saveSkin(){await save()}
async function loadManagers(){const r=await act('managers');if(!r)return;managers.value=Array.isArray(r)?r:r.managerList||r.managers||r.list||[];if(!managers.value.length)MessagePlugin.info('无房管记录')}
function moderate(id:string,n:string){const target=uid.value;ask('对 UID '+target+' 执行「'+n+'」？',async()=>{if(await act(id,{uid:target},'result')&&id!=='kick')await loadManagers()})}
</script>
