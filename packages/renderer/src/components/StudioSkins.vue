<template>
 <div class="st-box">
  <div class="diy-head">
   <div class="st-row">
    <button type="button" class="diy-choice" data-style-page="chat" :aria-pressed="!pins" @click="pins=false">弹幕与礼物</button>
    <button type="button" class="diy-choice" data-style-page="pin" :aria-pressed="pins" @click="pins=true">超级聊外观</button>
   </div>
   <div class="st-row">
    <button type="button" v-for="(name,k) in {web:'观众画面',desktop:'主播桌面'}" class="diy-choice" :key="k" :data-surface="k" :aria-pressed="side===k" @click="switchSide(k)">{{name}}</button>
   </div>
   <div class="st-row">
    <span class="diy-flag" :class="{pending:dirty}">{{dirty?'预览中':'已应用'}}</span>
    <t-button size="small" variant="outline" :disabled="busy||!dirty&&!previous" @click="back">{{dirty?'撤销修改':'上次设置'}}</t-button>
    <t-button class="skin-save" :loading="busy" @click="apply">应用皮肤</t-button>
   </div>
  </div>
  <div class="diy-head">
   <small>切换外观页会保留修改。点「应用皮肤」一起保存。</small>
   <label class="check-both"><input type="checkbox" v-model="syncBoth"/>观众和主播用同一套外观</label>
  </div>
  <template v-if="!pins">
  <div class="enc-head"><h4>星糖三重奏</h4><span>主播专属 · 动态套装</span></div>
  <div class="enc-grid">
   <button v-for="s in exclusive" type="button" :key="s.id" :data-skin-choice="s.id"
     :aria-pressed="!custom&&current.skin===s.id" @click="selectSkin(s)">
     <span class="enc-info"><small>{{s.badge}}</small><strong>{{s.name}}</strong><span>{{s.tagline.split(' · ')[1]}}</span></span>
     <span class="enc-cover" aria-hidden="true"></span>
     <span v-if="!custom&&current.skin===s.id" class="enc-check" aria-label="已选">✓</span>
   </button>
  </div>
  <div class="enc-opts" v-if="exclusiveOn">
   <div class="st-row">
    <label class="check-both"><input data-encore-sc type="checkbox" v-model="follow"/>超级聊同款外观</label>
    <label class="check-both"><input data-skin-motion type="checkbox" v-model="current.skinMotion"/>播放动画</label>
    <button class="enc-jump" type="button" @click="scrollDemo">看动态效果 ↓</button>
   </div>
   <small>{{follow?'弹幕、礼物和超级聊一起换装，保留原来的触发条件和时长。':'超级聊使用「超级聊外观」里的自定义卡片。'}}{{!current.skinMotion?' 当前已关闭动画。':''}}</small>
  </div>
  <div class="enc-head"><h4>通用皮肤</h4><small>每套都有四档投桃插画和配套超级聊</small></div>
  <div class="skin-grid">
   <button v-for="s in gallery" type="button" :key="s.id" :data-skin-choice="s.id" :aria-pressed="!custom&&current.skin===s.id" @click="selectSkin(s)">
    <span class="thumb-box" :class="{night:s.id==='star-whale'||s.id==='hanabi-night',snow:s.id==='snowy-cabin',spring:s.id==='lucky-lamb'}">
     <span class="thumb" :class="{'af-bubble':s.illustrated}" :data-skin="s.id" :data-motion="s.motion&&current.skinMotion?'on':'off'" :style="{background:s.previewBg,color:s.previewText,borderColor:s.previewBorder}">
      <span v-if="s.id==='snowy-cabin'||s.id==='lucky-lamb'" class="af-mascot" aria-hidden="true"></span>
      <b :style="{color:s.previewNick}">小桃</b> 晚上好！
     </span>
    </span>
    <span class="thumb-caption"><strong>{{s.name}}</strong><small :class="{motion:s.motion}">{{s.motion?'动态':'静态弹幕'}}</small>
     <svg v-if="!custom&&current.skin===s.id" viewBox="0 0 20 20" width="17" height="17" aria-label="已选">
      <circle cx="10" cy="10" r="10" fill="currentColor"/><path d="m5 10 3 3 7-7" stroke="white" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
     </svg>
    </span>
   </button>
  </div>
  <div v-if="hasOriginal" class="diy-head diy-note">
    <span>{{custom?'正在使用一代或自定义样式。选择新皮肤会暂时停用它。':'已保留原有的分类样式和自定义代码。'}}</span>
    <t-button size="small" variant="outline" :disabled="custom" @click="current.useBasicSkin=false">切回原有样式</t-button>
  </div>
  </template>
 </div>
 <StudioPinStyle v-if="pins" v-model:source="pinSource" v-model:min="pinMin" :book="draft.book" :current="current"
    :selected="selected" :custom="custom" :follow="follow" :local="side==='desktop'" :busy="busy" :dirty="dirty"
    @match="follow=$event" @save="apply" @revert="back"/>
 <template v-else>
 <div class="diy-panes">
  <div class="st-box diy-column">
   <h3>自己调一调</h3>
   <template v-if="!custom">
    <StudioRange label="文字大小" :min="10" :max="80" v-model="current.fontSize"/>
    <StudioRange label="普通弹幕不透明度" :min="0" :max="100" unit="%" v-model="current.opacity"/>
    <StudioPaint label="普通弹幕底色" v-model="current.bg" transparent/>
    <StudioPaint label="普通弹幕昵称" v-model="current.accent"/>
    <StudioPaint label="普通弹幕文字" v-model="current.ink" fallback="#ffffff"/>
    <small>礼物保留 A 站原图。投桃按数量换框，点右侧档位试播。</small>
    <div class="st-row">
     <t-checkbox v-model="current.avatars">头像</t-checkbox><t-checkbox v-model="current.medals">粉丝牌</t-checkbox>
     <label v-if="!exclusiveOn" class="check-both"><input type="checkbox" data-skin-motion v-model="current.skinMotion"/>{{selected?.motion?'播放动画':'礼物和投桃动效'}}</label>
     <label v-if="!exclusiveOn" class="check-both"><input data-match-sc type="checkbox" v-model="follow"/>超级聊同款外观</label>
    </div>
    <label class="st-label">字体
     <select v-model="current.font" aria-label="弹幕字体" class="diy-select">
      <option value="">系统字体</option><option v-for="f in state.obs.fonts" :key="f" :value="'/fonts/'+f">{{f.replace(/\.[^.]+$/,'')}}</option>
      <option v-if="current.font?.startsWith('/assets/')" :value="current.font">已导入字体</option>
     </select>
    </label>
    <div class="st-row">
     <t-button size="small" variant="outline" @click="pick('font')">本地字体</t-button>
     <t-button size="small" variant="outline" @click="pick('image')">{{current.background?'更换背景图':'选择背景图'}}</t-button>
     <t-button v-if="current.background" size="small" variant="text" @click="current.background=''">移除图片</t-button>
    </div>
    <details class="diy-opts"><summary>使用网络图片</summary><t-input v-model="current.background" clearable placeholder="背景图片链接"/></details>
   </template>
   <template v-else>
    <p>一代样式可以分开设置弹幕、礼物和进场提示。在下方「进阶设置」里选择要改的类型，再点颜色或调节大小。</p>
    <t-button variant="outline" @click="selectSkin(selected)">试用基础皮肤</t-button>
   </template>
  </div>
  <div class="diy-column diy-live">
   <div class="st-box">
    <div class="diy-head"><h3>实时预览</h3><small>{{custom?'原有样式':selected?.name}} · {{side==='web'?'观众画面':'主播桌面'}}</small></div>
    <div ref="demoPanel" class="enc-demos">
     <button v-for="(caption,k) in samples" type="button" :key="k" :data-demo="k" :aria-pressed="sample===k" @click="sample=k;replay++">{{caption}}</button>
    </div>
    <div class="enc-demos">
     <b>{{sample==='pin'?'试超级聊':'试投桃'}}</b>
     <button v-for="n in [10,66,233,520]" type="button" :key="n" :data-try-peach="n" :aria-pressed="['all','gifts','peach','pin'].includes(sample)&&tryCount===n" @click="tryCount=n;if(sample!=='gifts'&&sample!=='pin')sample='peach';replay++">{{n}} 桃</button>
     <t-link theme="primary" data-open-look @click="$router.push('/live/danmu?tab=peach&section=look')">换投桃图</t-link>
    </div>
    <small v-if="sample==='gifts'||sample==='gift'">这里用礼盒示意。直播时保留 A 站礼物原图，未收到图片时显示名称和数量。</small>
    <small v-else-if="sample==='peach'||sample==='all'||sample==='pin'">{{custom?'沿用原有礼物布局。':sample==='pin'&&!follow?'正在预览自定义卡片。':peachSource}} {{!state.audiencePeach?'仅后台预览，OBS 不显示投桃。':sample!=='pin'&&!peachVisible?'当前已隐藏投桃，这里只预览外观。':''}}</small>
    <div class="enc-demos" v-if="!custom&&!exclusiveOn">
      <button type="button" data-story-pin :aria-pressed="sample==='pin'&&follow" @click="follow=true;sample='pin';replay++">试用同款超级聊</button>
      <button type="button" v-if="sample==='pin'" @click="sample='peach';replay++">看投桃弹幕</button>
      <small>{{follow?'已选同款，点「应用皮肤」保存。':'保留原来的自定义卡片。'}}</small>
    </div>
    <small v-if="!custom&&sample!=='pin'&&sample!=='chat'&&sample!=='welcome'&&(!current.skinMotion||!state.config.peachLook?.motion)">{{!current.skinMotion?'动画已关闭，可在「自己调一调」打开。':'投桃动效已关，可在「投桃 → 投桃外观」打开。'}}</small>
    <StudioPreview src="danmaku" edit multi :draft="draft.book" :encore-count="tryCount" :appearance="current" :local="side==='desktop'" :height="355" :example="example" :encore-demo="sample" :restart="replay"/>
    <template v-if="sample==='pin'">
      <t-button variant="outline" @click="pins=true">编辑超级聊外观</t-button>
      <label class="enc-write">试写「月亮邮差」的超级聊
        <textarea v-model="example" maxlength="120" rows="2" data-try-pin placeholder="输入留言试试，可以换行，最多 120 字"></textarea>
      </label>
      <small>只在这里预览。实际门槛请到「超级聊」设置。直播时，同一位观众在有效期内再次发言，留言会更新，倒计时继续。</small>
    </template>
    <t-input v-else-if="!['gift','gifts','peach'].includes(sample)" v-model="example" clearable placeholder="输入一句话看看效果" maxlength="120"/>
    <p v-if="selected?.motion&&!custom">动态皮肤只播放最近几条弹幕的动效。电脑较慢时可取消「播放动画」。</p>
    <div class="diy-footer"><t-button variant="outline" :disabled="!dirty" @click="back">撤销修改</t-button><t-button :loading="busy" @click="apply">应用皮肤</t-button></div>
   </div>
  </div>
 </div>
 <div class="st-box"><StudioLink simple name="弹幕挂件" src="danmaku"/></div>
 </template>
</template>
<script setup lang="ts">
import {computed,ref,watch,nextTick} from 'vue'
import {useRoute} from 'vue-router'
import StudioPinStyle from './StudioPinStyle.vue'
import {state,assets,act,copyObj,ask} from '../stores/studio'
import {savedFields,useStudioDraft,saveFields} from '../stores/studioDraft'
import StudioPaint from './StudioPaint.vue'
import StudioRange from './StudioRange.vue'
import StudioLink from './StudioLink.vue'
import StudioPreview from './StudioPreview.vue'
import '../../../../native/skin-art.css'
const fields=['skin','skinMotion','encoreSC','skinSC','useBasicSkin','font','fontSize','bg','ink','accent','opacity','avatars','medals','background']
const route=useRoute()
const pins=ref(route.query.edit==='sc'),pinSource=ref(route.query.source==='gift'?'gift':'peach')
const emit=defineEmits<{pinPage:[on:boolean]}>()
watch(pins,on=>{
 emit('pinPage',on)
 void nextTick(()=>document.querySelector('.studio')?.scrollTo(0,0))
},{immediate:true})
const pinMin=ref(Number(route.query.tier)||0)
const side=ref<'web'|'desktop'>('web'),example=ref('')
const tryCount=ref(520)
const samples={all:'一起看',chat:'普通弹幕',gift:'普通礼物',welcome:'进场与关注',gifts:'礼物与投桃',pin:'超级聊'}
const demoPanel=ref<HTMLElement>(),sample=ref<keyof typeof samples|'peach'>('all'),replay=ref(0)
function scrollDemo(){demoPanel.value?.scrollIntoView({block:'start',behavior:'smooth'})}
const exclusive=computed<any[]>(()=>assets.value.skins.filter((s:any)=>s.encore))
const gallery=computed<any[]>(()=>assets.value.skins.filter((s:any)=>!s.encore).sort((a:any,b:any)=>Number(!!b.illustrated)-Number(!!a.illustrated)))
function read(){
 const web=savedFields(fields),local=state.value.config.local||web
 const desktop=copyObj(Object.fromEntries(fields.map(k=>[k,local[k]??web[k]])))
 const book=savedFields(['rules','giftRules','themes'])
 if(!book.giftRules.length)book.giftRules=copyObj(book.rules)
 return {web,desktop,book}
}
const syncBoth=ref(!state.value.config.local&&!state.value.config.toolWidgets)
const {draft,dirty,busy,revert,previous,undo,commit}=useStudioDraft(read,async v=>{
 const prefs=state.value.config
 const web=syncBoth.value?v[side.value]:v.web
 const desktop=syncBoth.value?v[side.value]:v.desktop
 const stored=read()
 const differs=(a:any,b:any)=>JSON.stringify(a)!==JSON.stringify(b)
 const data:any=differs(stored.web,web)?{...web}:{}
 if(prefs.local?differs(stored.desktop,desktop):differs(web,desktop)){
   const other=prefs.local||savedFields(assets.value.fields)
   data.local={...other,...desktop}
 }
 for(const k of ['rules','giftRules','themes'])if(differs(v.book[k],stored.book[k]))data[k]=v.book[k]
 // An old shared table must not let a change to peach colours recolour gifts.
 if(data.rules&&!prefs.giftRules.length&&!data.giftRules)data.giftRules=v.book.giftRules
 return saveFields(data)
})
const current=computed(()=>draft.value[side.value])
const selected=computed(()=>assets.value.skins.find((s:any)=>s.id===current.value.skin)||gallery.value.at(-1))
const hasOriginal=computed(()=>{
 const c=state.value.config
 return !!((side.value==='desktop'&&(c.toolWidgets||c.local?.css))||c.widgets||c.css)
})
const custom=computed(()=>hasOriginal.value&&!current.value.useBasicSkin)
const exclusiveOn=computed(()=>selected.value?.encore&&!custom.value)
const follow=computed({
 get:()=>!!(current.value.useBasicSkin&&(exclusiveOn.value?current.value.encoreSC:current.value.skinSC)),
 set:on=>{
   if(on)current.value.useBasicSkin=true
   current.value.encoreSC=on
   current.value.skinSC=on
 }
})
const peachVisible=computed(()=>(side.value==='desktop'?state.value.config.local:null)?.showPeach??state.value.config.showPeach)
const peachSource=computed(()=>{
 const look=state.value.config.peachLook
 if(look?.mode==='custom')return look.icons[tryCount.value]?'使用你上传的投桃图。':'本档还没上传，使用经典桃子。'
 return look?.mode==='classic'?'本档使用经典桃子。':exclusiveOn.value?'本档使用套装专属图。':'本档使用「'+selected.value?.name+'」配套插画。'
})
function switchSide(k:'web'|'desktop'){
 if(k===side.value)return
 if(syncBoth.value&&dirty.value)draft.value[k]=copyObj(current.value)
 side.value=k
}
function selectSkin(s:any){
 Object.assign(current.value,{skin:s.id,bg:s.previewBg,ink:s.previewText,accent:s.previewNick,font:s.font,opacity:100,useBasicSkin:true})
 replay.value++
}
async function pick(kind:'font'|'image'){
 const target=current.value
 const url=await act('asset',{kind})
 if(url&&target===current.value)target[kind==='font'?'font':'background']=url
}
function back(){
 if(dirty.value)revert()
 else{syncBoth.value=false;undo()}
}
function apply(){
 const stored=read()
 if(syncBoth.value&&JSON.stringify(stored.web)!==JSON.stringify(stored.desktop))
  ask('两边目前的外观不同。把现在预览的外观应用到观众画面和主播桌面？原有的分类模板会保留。',()=>commit('已应用到两边的弹幕挂件'))
 else void commit('皮肤已应用')
}
</script>
<style scoped>
 .enc-head,.enc-opts,.enc-demos{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
.enc-head h4{font-weight:600;font-size:14px;margin:0}
.enc-head span,.enc-opts small{color:var(--td-text-color-secondary);font-size:12px}
.enc-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.enc-grid button{cursor:pointer;isolation:isolate;position:relative;border:0;min-height:112px;padding:0;overflow:hidden;box-shadow:inset 0 0 0 1px #a292ab65;border-radius:12px;font:inherit;display:flex;align-items:center;text-align:left;color:#fff;container-type:inline-size}
.enc-grid button[aria-pressed=true]{outline:2px solid var(--td-brand-color);outline-offset:2px}
.enc-grid button:focus-visible{outline:3px solid var(--td-brand-color);outline-offset:2px}
.enc-grid button[data-skin-choice=encore-pop]{background:linear-gradient(120deg,#211121,#66234d);--light:#ff8fc9;--hero:url('../../../../native/assets/imgs/skin/en-pop.webp');--deco:url('../../../../native/assets/imgs/skin/en-stage.svg')}
.enc-grid button[data-skin-choice=encore-bit]{background:linear-gradient(120deg,#231946,#50369c);--light:#71ffeb;--hero:url('../../../../native/assets/imgs/skin/en-bit.webp');--deco:url('../../../../native/assets/imgs/skin/en-city.svg')}
.enc-grid button[data-skin-choice=encore-moon]{color:#133f3d;background:linear-gradient(120deg,#fff6e7,#f7d69c);--light:#a93147;--hero:url('../../../../native/assets/imgs/skin/en-moon.webp');--deco:url('../../../../native/assets/imgs/skin/en-mist.svg')}
.enc-grid button:before{content:'';position:absolute;inset:0;z-index:-2;opacity:.62;background:var(--deco) bottom right / auto 100% no-repeat;mask-image:linear-gradient(90deg,transparent 20%,black 85%)}
.enc-info{display:grid;gap:4px;padding:12px 0 12px 15px;justify-items:start}
.enc-info strong{font-size:clamp(15px,7.5cqi,23px);font-weight:700;letter-spacing:.03em}
.enc-info small{font-size:11px;color:var(--light);font-weight:700;border-bottom:1px solid currentColor;line-height:1.4}
.enc-info span{font-size:12px;opacity:.9}
.enc-cover{position:absolute;right:0;bottom:0;width:55%;height:97%;background:var(--hero) center bottom/contain no-repeat;z-index:-1}
.enc-check{position:absolute;top:4px;right:4px;text-align:center;color:#fff;background:var(--td-brand-color);border-radius:50%;border:1px solid #fff;line-height:19px;width:21px;height:21px;font-weight:800}
.enc-opts{gap:7px;flex-direction:column;align-items:flex-start}
.enc-jump{font-size:13px;background:transparent;color:var(--td-brand-color);border:0;cursor:pointer;padding:2px}
.enc-demos{gap:6px}
.enc-demos b,.enc-write{font-size:13px}
.enc-write textarea{display:block;margin-block:6px;padding:7px 10px;width:100%;min-height:50px;resize:vertical;box-sizing:border-box;border:1px solid var(--td-component-border);border-radius:6px;color:inherit;background:var(--td-bg-color-container);font:inherit}
.enc-write textarea:focus{outline:2px solid var(--td-brand-color)}
.enc-demos button{border:0;padding:4px 8px;background:var(--td-bg-color-secondarycontainer);border-radius:6px;cursor:pointer;color:inherit;font:inherit;font-size:12px}
.enc-demos button[aria-pressed=true]{background:var(--td-brand-color);color:white}
@container(max-width:190px){.enc-info{padding-left:9px}.enc-info span{display:none}.enc-cover{width:52%}}
@media(max-width:820px){.enc-grid{gap:7px}.enc-grid button{min-height:98px}}
@media(max-width:665px){.enc-grid{grid-template-columns:1fr}.enc-grid button{min-height:90px}.enc-cover{background-position:85% bottom}}

.skin-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.skin-grid button{padding:0;cursor:pointer;color:inherit;background:var(--td-bg-color-container);overflow:hidden;border:1px solid var(--td-component-border);border-radius:10px;font:inherit;transition:border-color .15s;text-align:left}
.skin-grid button:is(:hover,[aria-pressed=true]){border-color:var(--td-brand-color)}
.skin-grid button[aria-pressed=true]{box-shadow:0 0 0 1px var(--td-brand-color);background:var(--td-brand-color-light)}
.thumb-box{display:flex;align-items:center;justify-content:center;padding:9px;background:linear-gradient(125deg,#dce7ed,#ede8f5);min-height:73px}
.thumb-box.night{background:linear-gradient(125deg,#252c50,#474166)}
.thumb{box-sizing:border-box;flex:1;min-height:46px;border:1px solid;border-radius:10px;display:flex;gap:.4em;align-items:center;font-size:13px;white-space:nowrap;font-weight:500;padding-left:10px}
.thumb.af-bubble{padding:7px 0 7px 11px;font-size:12px}
.thumb.af-bubble[data-skin="star-whale"]::before{width:56px}
.thumb-box.snow{background:linear-gradient(125deg,#6495b7,#c8edff)}
.thumb-box.spring{background:linear-gradient(125deg,#ffe6c3,#ffb6a7)}
.thumb.af-bubble:is([data-skin="lucky-lamb"],[data-skin="snowy-cabin"]){min-height:51px;padding-left:8px;font-size:12px}
.thumb.af-bubble[data-skin="lucky-lamb"]::before{right:31%;width:12%}
.thumb.af-bubble:is([data-skin="lucky-lamb"],[data-skin="snowy-cabin"]) .af-mascot{width:32%;right:1px}
.thumb.af-bubble[data-skin="snowy-cabin"]::after{width:44%}
.thumb-box{container-type:inline-size}
@container (max-width:155px){
 .thumb.af-bubble[data-skin="lucky-lamb"]::before{display:none}
 .thumb.af-bubble[data-skin="snowy-cabin"]::after{width:32%}
 .thumb.af-bubble:is([data-skin="lucky-lamb"],[data-skin="snowy-cabin"]){gap:.15em;padding-left:6px}
}
@container (max-width:127px){
 .thumb.af-bubble:is([data-skin="lucky-lamb"],[data-skin="snowy-cabin"]) b{display:none}
}
.thumb.af-bubble[data-skin="hanabi-night"]::before{width:26px;right:3px}
.thumb.af-bubble[data-skin="hanabi-night"]::after{width:29px;right:25px}
.thumb-caption{display:flex;align-items:center;gap:6px;padding:7px 9px;font-size:13px}
.thumb-caption strong{font-weight:600}
.thumb-caption small{font-size:11px;color:var(--td-text-color-secondary)}
.thumb-caption .motion{color:var(--td-brand-color)}
.thumb-caption svg{margin-left:auto;color:var(--td-brand-color)}
.check-both{cursor:pointer;font-size:13px;display:inline-flex;align-items:center;gap:6px}
.check-both input{margin:0;accent-color:var(--td-brand-color);width:15px;height:15px}
@media(max-width:987px){.skin-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:840px){.skin-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
