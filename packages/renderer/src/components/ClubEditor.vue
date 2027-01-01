<template>
 <div class="pc-page" data-club>
  <header class="pc-header">
   <div class="pc-actions">
    <div class="pc-flex"><h2>桃友会</h2><t-tag :theme="live?'success':'default'" variant="light">{{!state.owner?'游客排练':live?'已启用':'未启用'}}</t-tag>
     <span class="pc-subtitle">每月累计 · 达标享 30 天</span>
     <button ref="guideLink" type="button" class="pc-guide-open" data-guide-open aria-haspopup="dialog" @click="guide=true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14M5 9l4 .5M5 12l4 .5M15 9.5l4-.5M15 12.5l4-.5"/></svg>新手图解
     </button>
    </div>
        <div class="pc-flex">
          <t-button v-if="state.club.curtainEnd>now" data-stop-thanks theme="danger" variant="outline" @click="stopThanks">停止谢幕（{{remaining(state.club.curtainEnd)}} 秒）</t-button>
     <t-button v-if="dirty||previous" variant="outline" :disabled="busy" @click="revertForm">{{dirty?'撤销修改':'还原上次设置'}}</t-button>
     <t-button v-if="live" variant="text" theme="danger" :disabled="busy" @click="pause">暂停会员</t-button>
     <t-button v-if="!live" data-club-save variant="outline" :disabled="!!error||!dirty||busy||picking" @click="saveRules(false)">{{state.owner?'先保存规则':'保存游客设置'}}</t-button>
     <t-button v-if="state.owner" data-club-enable :loading="busy" :disabled="!!error||picking||(live&&!dirty)" @click="saveRules(true)">{{live?'保存并应用':'启用桃友会'}}</t-button>
     <t-button v-else theme="primary" @click="router.push('/home?qrLogin=1')">登录后启用</t-button>
    </div>
   </div>
   <t-tabs :value="tab" @change="changeTab">
    <t-tab-panel value="rules" label="入会规则"/>
    <t-tab-panel value="perks" label="会员福利"/>
    <t-tab-panel value="stats" label="月度统计"/>
   </t-tabs>
  </header>
  <div ref="scroll" class="studio pc-studio">
   <div v-if="state.club.error" class="pc-problem" role="alert">{{state.club.error}}</div>
   <t-alert v-if="state.owner&&state.owner!==state.room" theme="warning" message="当前正在查看其他房间。会员归属你的账号，切回自己的房间才能展示福利或抽会员。"/>
   <div v-if="state.club.pending" class="pc-callout pending">已为下月保存新门槛。本月按原规则继续累计，已获得的身份保留到期。
    <button type="button" class="pc-link" @click="inspectRules">看本月规则</button><div v-if="currentText">{{currentText}}</div>
   </div>
   <div v-if="tierError&&tab!=='rules'" class="pc-problem" role="alert">{{tierError}}　<button type="button" class="pc-link" @click="changeTab('rules')">回到入会规则</button></div>
   <div v-if="welcomeError" class="pc-problem" role="alert" data-welcome-error>{{welcomeError}}　<button type="button" class="pc-link" data-edit-welcome-error @click="openWelcome">修改欢迎语</button></div>
   <div v-if="tab!=='stats'" class="pc-columns">
    <div class="pc-stack">
     <section class="st-box pc-rules" v-if="tab==='rules'">
      <div class="st-head"><h3>怎么算达标</h3><small>每月 1 日重新累计</small></div>
      <div class="pc-modes" role="group" aria-label="达标方式">
            <button v-for="(name,key) in modes" type="button" :key="key" :data-mode="key" :aria-pressed="c.mode===key" @click="changeMode(key)">{{name}}</button>
      </div>
      <p class="pc-hint">{{tierError?'修正下方门槛后就能继续试算。':exampleLabel(c.mode,c.tiers[0]!)}}</p>
      <div class="st-head diy-opts"><h3>等级和图标</h3>
       <button type="button" class="pc-link pc-add" data-club-add :disabled="c.tiers.length>=maxLevels||!!error" @click="addTier">＋ 增加等级</button>
      </div>
      <div class="pc-levels" :class="{solo:c.mode==='peach'||c.mode==='gift'}">
       <div class="pc-level pc-labels"><span>图标</span><span>称号</span><span v-if="c.mode!=='gift'">投桃数</span><i v-if="dual"/><span v-if="c.mode!=='peach'">礼物 / AC币</span><span/></div>
       <template v-for="(t,i) in c.tiers" :key="t.id">
        <div class="pc-level" :data-tier="t.id">
         <div class="pc-badge-buttons"><button class="pc-visual" type="button" :aria-label="'更换第'+(i+1)+'档图标'" :aria-expanded="editing===t.id" @click="openIcon(t.id)">
          <ClubMark :icon="t.icon" :size="41" :label="t.name"/>
         </button>
         <button class="pc-link" type="button" data-upload-tier :aria-label="'上传'+t.name+'图标'" :disabled="picking||busy" @click="upload(t)">上传</button></div>
         <input type="text" v-model="t.name" :aria-label="'第'+(i+1)+'档称号'" maxlength="8" autocomplete="off"/>
         <input v-if="c.mode!=='gift'" v-model.number="t.p" type="number" min="1" max="999999" step="1" :aria-label="'第'+(i+1)+'档桃数'"/>
         <b v-if="dual" class="pc-op">{{c.mode==='either'?'或':'＋'}}</b>
         <input v-if="c.mode!=='peach'" v-model.number="t.g" type="number" min=".001" max="999999.999" step=".001" :aria-label="'第'+(i+1)+'档礼物价值'"/>
         <button type="button" class="pc-del" :disabled="c.tiers.length===1" :aria-label="'删除第'+(i+1)+'档'" @click="removeTier(i)">×</button>
        </div>
        <div v-if="editing===t.id" class="pc-palette">
         <div class="st-head"><strong>更换「{{t.name}}」图标</strong><button type="button" class="pc-link" @click="openIcon('')">完成</button></div>
         <div class="pc-icons">
          <button v-for="icon in icons" type="button" :key="icon.id" :aria-pressed="t.icon===icon.id" :aria-label="icon.label" @click="setIcon(t,icon.id)">
           <ClubMark :icon="icon.id" :size="34"/><small>{{icon.label}}</small>
          </button>
         </div>
         <div class="st-row"><input type="text" v-model="custom" aria-label="自定一字或表情" placeholder="一个字或表情" maxlength="18" @keyup.enter="customIcon(t)"/><t-button variant="outline" @click="customIcon(t)">使用</t-button>
          <t-button variant="outline" :loading="picking" @click="upload(t)">上传自定义图标</t-button></div>
         <small>PNG、JPG、WebP，2 MB 以内。建议用正方形图片。</small>
        </div>
       </template>
      </div>
      <div class="st-head"><small>点图标选内置徽章，点「上传」换成自己的图片。支持 2 MB 内的 PNG、JPG、WebP。</small><button v-if="removed" type="button" class="pc-link" data-undo-tier @click="undoTier">撤销删除</button></div>
      <div v-if="tierError" role="alert" class="pc-problem">{{tierError}}</div>
      <div class="pc-callout">
       <strong>达标给 30 天，升级重新计时</strong>
       <div>跨月再达同档，重新给 30 天。同月同档只算一次。月初只重置进度，原等级到期前继续有效。</div>
      </div>
      <p v-if="!state.owner">先用示例试一试。正式启用请登录二代账号，游客设置与主播设置分开保存。</p>
      <p v-else-if="!live">启用后自动统计本账号应援。月中加入可到「月度统计」预览并补记本机已有记录。</p>
      <p v-else>应援按北京时间记录。这个月已有记录时，调整门槛、增删档位下月生效，改名、换图和福利立即生效。</p>
     </section>
     <section class="st-box" v-else>
      <h3>弹幕身份</h3>
      <label class="pc-field"><span>徽章位置</span><select v-model="c.badge" data-club-badge>
       <option value="smart">自动避开粉丝牌</option><option value="corner">头像右下角</option><option value="after">昵称后小图标</option><option value="silent">隐藏会员徽章</option>
      </select></label>
      <div class="pc-checks"><label><input type="checkbox" v-model="c.tint"/>按等级着色</label><label><input type="checkbox" v-model="c.petals"/>连续达标添花瓣</label></div>
      <div v-if="c.tint" class="pc-colors">
       <label v-for="t in c.tiers" :key="t.id" class="pc-field">
        <span><ClubMark :icon="t.icon" :size="28"/>{{t.name}}</span>
        <select v-model="t.color" :aria-label="t.name+'弹幕颜色'" @change="sample(t)"><option v-for="(entry,k) in inks" :value="k" :key="k">{{entry[0]}}</option></select>
       </label>
      </div>
      <h3 class="diy-opts">欢迎和纪念</h3>
      <label class="pc-field"><span>进场欢迎</span><select v-model="c.welcome" data-frequency @change="scene='visit'"><option value="each">每次进场</option><option value="few">每 5 分钟一次</option><option value="once">每场只欢迎一次</option><option value="off">关闭</option></select></label>
      <ClubWelcome ref="welcomeEditor" :prefs="c" @preview="previewWelcome"/>
      <div class="pc-checks">
       <label><input type="checkbox" v-model="c.cheer" @change="scene='cheer'"/>入会和升级庆祝</label>
       <label><input type="checkbox" v-model="c.first" @change="scene='first'"/>本场首句提醒</label>
       <label><input type="checkbox" v-model="c.cards"/>桃花纪念签</label>
       <label><input type="checkbox" data-encore-option v-model="c.encore"/>会员返场点歌</label>
      </div>
      <p v-if="c.cards">连续达标 3、6、12 个月及每个周年，在月度统计里领取纪念签。</p>
      <p v-if="c.encore">开启点歌后，会员发「返场@歌名」，每人每场一次。主播选一首加入队尾。</p>
      <h3 class="diy-opts">在哪里显示</h3>
      <div class="pc-checks"><label><input type="checkbox" v-model="c.local"/>主播端和桌面</label><label><input type="checkbox" v-model="c.web"/>OBS 弹幕画面</label></div>
      <p>首句提醒只在主播端显示。欢迎和庆祝不发公屏消息。使用一代高级模板时保留原排版。</p>
      <div class="pc-flex"><t-button variant="outline" data-go-draw @click="go('draw')">去会员抽奖</t-button><t-button variant="outline" @click="go('songs')">去点歌台</t-button><t-button variant="text" theme="primary" @click="changeTab('stats')">看月末谢幕</t-button></div>
     </section>
    </div>
    <ClubTrial :prefs="c" :error="tierError" :selection="selection" :scene="scene" @select="sample" @scene="v=>scene=v"/>
   </div>
   <ClubReport v-else :prefs="error?state.config.club:c" :dirty="dirty"/>
  </div>
  <ClubGuide v-if="guide" @dismiss="closeGuide"/>
 </div>
</template>
<script setup lang="ts">
import {computed,ref,nextTick} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {MessagePlugin} from 'tdesign-vue-next'
import {state,act,copyObj,ask,now,remaining,refresh} from '../stores/studio'
import {useStudioDraft,saveFields} from '../stores/studioDraft'
import {checkTiers,checkWelcome,oneGlyph,icons,inks,modes,maxLevels,exampleLabel,validNumber,chinaDate,type ClubPrefs,type Tier,type Mode} from '../../../../native/model/club'
import ClubGuide from './ClubGuide.vue'
import ClubWelcome from './ClubWelcome.vue'
import {needClubGuide,markClubGuideSeen} from '../utils/clubGuide'
import ClubMark from './ClubMark.vue'
import ClubTrial from './ClubTrial.vue'
import ClubReport from './ClubReport.vue'
const router=useRouter(),route=useRoute(),scroll=ref<HTMLElement>()
const tab=ref(['perks','stats'].includes(String(route.query.tab))?String(route.query.tab):'rules')
const {draft,dirty,busy,previous,commit,revert,undo}=useStudioDraft(()=>copyObj(state.value.config.club),v=>saveFields({club:v}))
const c=computed<ClubPrefs>(()=>draft.value),tierError=computed(()=>checkTiers(c.value))
const welcomeError=computed(()=>checkWelcome(c.value)),error=computed(()=>tierError.value||welcomeError.value)
const guide=ref(needClubGuide()),guideLink=ref<HTMLButtonElement>()
const welcomeEditor=ref<InstanceType<typeof ClubWelcome>>()
function openWelcome(){
 changeTab('perks')
 void nextTick(()=>welcomeEditor.value?.focusWelcome())
}
function closeGuide(target?:'rules'|'perks'|'draw'){
 markClubGuideSeen()
 guide.value=false
 void nextTick(()=>{
  if(target==='draw'){go('draw');return}
  if(target==='perks'){openWelcome();return}
  if(target)changeTab(target)
  guideLink.value?.focus({preventScroll:true})
 })
}
const live=computed(()=>!!state.value.club.enabled)
const dual=computed(()=>['either','mix'].includes(c.value.mode))
const custom=ref(''),editing=ref(''),picking=ref(false),currentText=ref('')
const selection=ref({id:c.value.tiers[0]!.id,rev:0}),scene=ref('visit')
const removed=ref<{i:number,item:Tier,welcome?:{id:string,text:string}}|null>(null)
async function stopThanks(){
 if(await act('club',{op:'stop'}))await refresh(false)
}
function changeTab(v:string|number){
 tab.value=String(v);editing.value=''
 nextTick(()=>scroll.value?.scrollTo(0,0))
}
function sample(t:Tier){selection.value={id:t.id,rev:selection.value.rev+1}}
function previewWelcome(t:Tier){
 scene.value='visit'
 if(selection.value.id!==t.id)sample(t)
}
function changeMode(mode:Mode){
 // Switching to one source must not leave an invisible invalid field blocking Save.
 for(const item of c.value.tiers){
  const prior=state.value.config.club.tiers.find((v:Tier)=>v.id===item.id)
  if(mode==='gift'&&!validNumber(item.p))item.p=prior?.p||Math.max(1,Math.ceil(Number(item.g)||1))
  if(mode==='peach'&&!validNumber(item.g,true))item.g=prior?.g||Math.max(1,Number(item.p)||1)
 }
 c.value.mode=mode
}
function openIcon(id:string){custom.value='';editing.value=editing.value===id?'':id}
function setIcon(t:Tier,value:string){t.icon=value;editing.value='';sample(t)}
function customIcon(t:Tier){
 const value=custom.value.trim()
 if(!oneGlyph(value)){MessagePlugin.warning('请只填一个字或一个表情');return}
 setIcon(t,value)
}
async function upload(t:Tier){
 if(picking.value||busy.value)return
 editing.value=t.id
 picking.value=true
 const account=state.value
 const current=()=>account.version===state.value?.version&&account.epoch===state.value?.epoch&&editing.value===t.id&&c.value.tiers.includes(t)
 let bitmap:ImageBitmap|undefined
 try{
  const bytes=await act('club',{op:'icon'})
  if(!bytes||!current())return
  bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes)]))
  const {width,height}=bitmap
  if(!width||!height||Math.max(width,height)>4096){MessagePlugin.warning('图片尺寸过大，请选择长宽都在 4096 像素以内的图片');return}
  if(!current())return
  const k=128/Math.max(width,height)
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(width*k))
  canvas.height=Math.max(1,Math.round(height*k))
  const ctx=canvas.getContext('2d')!
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
  const v=await act('club',{op:'saveIcon',png:canvas.toDataURL('image/png')})
  if(v&&current()){setIcon(t,v);MessagePlugin.success(t.name+'图标已换好，请保存规则')}
 }catch{if(current())MessagePlugin.error('图片无法打开，请选择有效的 PNG、JPG 或 WebP')}
 finally{bitmap?.close();picking.value=false}
}
function addTier(){
 const tiers=c.value.tiers,t=tiers.at(-1)!
 if(tiers.length>=maxLevels||error.value)return
 if(c.value.mode!=='gift'&&t.p>=999999||c.value.mode!=='peach'&&t.g>=999999.999){MessagePlugin.warning('请先调低最高档门槛');return}
 let n=tiers.length+1
 while(tiers.some(v=>v.name==='第'+n+'档'))n++
 const item:Tier={id:crypto.randomUUID(),name:'第'+n+'档',icon:'🌸',p:Math.min(999999,Math.ceil(t.p*1.5)),g:Math.min(999999.999,Math.ceil(t.g*1.5)),color:'rose'}
 tiers.push(item);editing.value='';sample(item)
 nextTick(()=>{scroll.value?.querySelector<HTMLInputElement>('[data-tier="'+item.id+'"] input')?.select()})
}
async function removeTier(i:number){
 if(c.value.tiers.length<=1)return
 const t=c.value.tiers[i]!
 const perform=()=>{
  const index=c.value.tiers.indexOf(t)
  if(index<0||c.value.tiers.length<=1)return
  const w=c.value.welcomeOverrides.findIndex(v=>v.id===t.id)
  const welcome=w<0?undefined:c.value.welcomeOverrides.splice(w,1)[0]
  removed.value={i:index,item:c.value.tiers.splice(index,1)[0]!,welcome};editing.value='';sample(c.value.tiers[0]!)
 }
 if(live.value&&state.value.config.club.tiers.some((a:Tier)=>a.id===t.id)){
  const summary=await act('club',{op:'impact',id:t.id})
  if(!summary||!c.value.tiers.includes(t))return
  const detail=summary.affected?summary.affected+' 人仍有这档权益，最晚到 '+chinaDate(summary.last)+'（北京时间）。':'目前没有仍在有效期内的这档会员。'
  ask('移除「'+t.name+'」？'+detail+'已发的权益保留到期。本月已有应援时，保存后下月停止发放这一档。',perform)
 }
 else perform()
}
function undoTier(){
 if(!removed.value||c.value.tiers.length>=maxLevels)return
 const {i,item,welcome}=removed.value
 if(welcome)c.value.welcomeOverrides.push(welcome)
 c.value.tiers.splice(i,0,item);removed.value=null;sample(item)
}
function revertForm(){
 const active=live.value
 if(dirty.value)revert();else undo()
 c.value.enabled=active;removed.value=null;editing.value='';sample(c.value.tiers[0]!)
}
async function saveRules(enable:boolean){
 if(error.value||busy.value)return false
 const prior=c.value.enabled
 c.value.enabled=enable
 const ok=await commit(enable?'已应用桃友会设置':'已保存设置')
 if(!ok)c.value.enabled=prior
 else {editing.value='';removed.value=null;currentText.value=''}
 return ok
}
function pause(){
 if(error.value){MessagePlugin.warning('请先撤销未完成的修改');return}
 ask('暂停后将停止记账和会员效果。有效期照常计算，已有记录保留。'+(dirty.value?'这次也会保存当前修改。':''),()=>saveRules(false))
}
async function inspectRules(){
 if(currentText.value){currentText.value='';return}
 const r=await act('club',{op:'rules'})
 if(r)currentText.value=(modes as any)[r.mode]+'　'+r.tiers.map((t:Tier)=>t.name+' '+(r.mode==='gift'?'':t.p+' 桃')+(r.mode==='peach'?'':(r.mode==='gift'?'':r.mode==='mix'?' ＋ ':' 或 ')+t.g+' AC币')).join('　')
}
function go(target:string){
 const open=()=>router.push({path:'/plugins/management',query:{tab:target,members:target==='draw'?'1':undefined}})
 if(!dirty.value){void open();return}
 if(error.value){MessagePlugin.warning(error.value);return}
 ask('保存桃友会的修改后前往插件？',async()=>{if(await saveRules(live.value))await open()})
}
</script>
<style src="./club.css"></style>
