<template>
 <div class="st-box sc-master">
  <div class="diy-head">
   <div class="st-row"><t-switch aria-label="开启超级聊" v-model="draft.enabled"/><h3>{{draft.enabled?'已开启超级聊':'超级聊已关闭'}}</h3>
     <t-checkbox v-model="draft.scWeb">{{state.audiencePeach?'在 OBS 显示':'在 OBS 显示礼物置顶'}}</t-checkbox>
   </div>
   <div class="st-row">
    <span class="diy-flag" :class="{pending:dirty}">{{dirty?'有修改待保存':'已保存'}}</span>
    <t-button size="small" variant="outline" @click="resetEdit" :disabled="busy||!dirty&&!previous">{{dirty?'撤销修改':'上次设置'}}</t-button>
    <t-button class="sc-apply" :loading="busy" @click="saveRules">保存设置</t-button>
   </div>
  </div>
  <div v-if="!state.audiencePeach" class="diy-note" data-private-sc>投桃触发的超级聊只在主播后台置顶。普通礼物仍能按你设置的规则显示在 OBS。</div>
  <div class="sc-sources" aria-label="超级聊触发来源">
   <button v-for="s in sources" :key="s.id" type="button" :data-sc-source="s.id" :aria-pressed="source===s.id" @click="chooseSource(s.id)">
    <span class="source-icon">
     <svg v-if="s.id==='peach'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M11 7C3 3 0 13 6 18c2 2 5 3 6 3s4-1 6-3c6-6 2-14-5-11-2 1-3 3-3 5"/><path d="M12 7c0-3 3-5 7-5-1 4-3 5-7 5Z"/></svg>
     <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M2 8h20v4H2zM4 12v9h16v-9M12 8v13M12 8c-1-6-7-7-7-3 0 3 4 3 7 3Zm0 0c1-6 7-7 7-3 0 3-4 3-7 3Z"/></svg>
    </span>
    <span><strong>{{s.text}}</strong><small>{{sourceSummary(s.id)}}</small></span>
    <span class="sc-status">{{draft[s.enabled]?'已开启':'已关闭'}}</span>
   </button>
  </div>
  <div v-if="!draft.enabled" class="diy-note">开启总开关并保存后，投桃和礼物才会按下方条件置顶。</div>
 </div>
 <div class="diy-panes sc-editor">
  <div class="diy-column">
   <div class="st-box">
    <div class="diy-head"><h3>什么情况会置顶？</h3>
     <t-checkbox :key="source" v-model="draft[isGift?'scGift':'scPeach']">{{isGift?'礼物触发':'投桃触发'}}</t-checkbox>
    </div>
    <template v-if="isGift">
     <div class="st-row">
      <button type="button" class="diy-choice" data-sc-mode="value" :aria-pressed="draft.scGiftMode==='value'" @click="draft.scGiftMode='value'">按价值</button>
      <button type="button" class="diy-choice" data-sc-mode="count" :aria-pressed="draft.scGiftMode==='count'" @click="draft.scGiftMode='count'">按件数</button>
      <small>{{unit==='件'?'免费礼物也计入':'只算有 AC 币价值的礼物'}}</small>
     </div>
     <div class="st-row">
      <label>哪些礼物
       <select class="diy-select" aria-label="哪些礼物" v-model="draft.specify">
        <option :value="false">全部礼物</option><option :value="true">指定礼物</option>
       </select>
      </label>
      <t-button v-if="draft.specify&&state.liveId" size="small" variant="outline" @click="fetchGifts">读取本场礼物</t-button>
     </div>
     <div v-if="draft.specify" class="diy-column" data-gift-filter>
      <div class="st-row">
       <input class="grow gift-text" v-model="giftInput" list="sc-gifts" maxlength="55" placeholder="输入礼物全名" aria-label="礼物全名" @keydown.enter.prevent="addGift">
       <datalist id="sc-gifts"><option v-for="n in giftOptions" :key="n" :value="n"/></datalist>
       <t-button size="small" variant="outline" :disabled="!giftInput.trim()" @click="addGift">添加</t-button>
      </div>
      <div v-if="draft.scGiftNames.length" class="st-row">
       <button class="diy-choice" v-for="(n,i) in draft.scGiftNames" type="button" :key="n" :aria-label="'移除'+n" @click="draft.scGiftNames.splice(i,1)">{{n}}　×</button>
      </div>
      <div class="st-row" v-if="suggestions.length">
       <button class="diy-choice" type="button" v-for="n in suggestions" :key="n" @click="giftInput=n;addGift()">＋ {{n}}</button>
      </div>
      <small>可选多种礼物，按完整名称匹配。同一观众赠送的这些礼物一起算。</small>
     </div>
    </template>
    <label class="st-label">怎样计算
     <select class="diy-select" aria-label="累计方式" :value="windowMode" @change="switchWindow(($event.target as HTMLSelectElement).value)">
      <option value="single">每次单独计算</option>
      <option value="pinned">置顶期间继续累加</option>
      <option value="timed">一段时间内凑满也能置顶</option>
     </select>
    </label>
    <div v-if="windowMode==='timed'" class="st-row">同一观众在 <t-input-number data-sc-window v-model="draft[windowKey]" :decimal-places="0" :min="1" :max="3600" suffix="秒"/> 内累计</div>
    <small>{{windowMode==='timed'?'从第一笔开始计时，达到门槛后在置顶期间继续累加。':windowMode==='single'?'这一笔要达到门槛。再次达到时，用新的一笔重新计时。':'第一笔需要达到门槛，置顶期间同一观众可以继续升级。'}}</small>
   </div>
   <div class="st-box" v-if="rule">
    <div class="diy-head"><h3>达到多少，置顶多久？</h3><t-button size="small" variant="outline" data-sc-add :disabled="table.length>=30" @click="addRule">＋ 添加档位</t-button></div>
    <div class="levels" aria-label="选择要编辑的档位">
     <button v-for="(r,i) in table" class="diy-choice" type="button" :aria-pressed="r===rule" :key="i" :data-tier="i" @click="selectRule(Number(i))">
      <i :style="{background:r.color}"></i>{{r.min}} {{unit}}
     </button>
    </div>
    <div class="st-fields">
     <label class="st-label">{{unit==='AC币'?'最低价值':isGift?'最低件数':'最低投桃数'}}
      <t-input-number v-model="rule.min" :min="unit==='AC币'?0.001:1" :max="10000000" :decimal-places="unit==='AC币'?undefined:0" :suffix="unit" data-sc-min />
     </label>
     <label class="st-label">置顶时间<t-input-number v-model="rule.seconds" :min="1" :max="86400" suffix="秒" data-sc-duration/></label>
    </div>
    <small role="status" v-if="table.some(x=>x!==rule&&Number(x.min)===Number(rule.min))" class="tier-conflict">这和另一档的门槛相同。请修改当前数值，或点「撤销修改」。</small>
    <div class="st-row quick-min" v-if="isGift">
      <small>常用门槛</small>
      <button type="button" v-for="n in (unit==='件'?[1,3,5,10]:[1,5,10,30])" :key="n" class="diy-choice" :data-sc-quick="n" :aria-pressed="rule.min===n" :disabled="table.some(x=>x!==rule&&Number(x.min)===n)" @click="rule.min=n">{{n}} {{unit}}</button>
    </div>
    <label class="st-label">观众还没发弹幕时显示
      <t-input :model-value="hasCaption?'':rule.title" maxlength="250" :placeholder="hasCaption?displayRule.title:'谢谢你的支持！'" clearable @update:model-value="(v:string)=>rule.title=v" data-sc-title/>
    </label>
    <div class="diy-head">
      <small>同一档位不能重复，自动选满足条件的最高一档。</small>
      <t-button size="small" theme="danger" variant="text" :disabled="table.length<2" @click="removeRule">删除此档</t-button>
    </div>
   </div>
   <div class="st-row">
    <t-button size="small" variant="outline" @click="resetTable">恢复本组默认门槛和时长</t-button>
   </div>
  </div>
  <div class="diy-column diy-live">
   <div class="st-box">
    <div class="diy-head"><h3>实时预览</h3><small>仅自己可见</small></div>
    <t-button data-edit-pin variant="outline" @click="openStyle">到「皮肤与挂件」换超级聊外观</t-button>
    <StudioPreview src="superChat" edit :height="Math.max(222,Math.min(330,rule.theme.panelStyle.fontSize*4+(draft.capsules?rule.theme.listStyle.fontSize*2.4:0)+(nextLevel?70:48)))" :next-level="nextLevel" :unit="unit" :rule="displayRule" :appearance="{capsules:draft.capsules}" :restart="source+'-'+index"/>
    <div class="diy-note" role="status">{{summary}}</div>
    <div class="diy-footer"><t-button :loading="busy" @click="saveRules">保存设置</t-button></div>
   </div>
   <div class="st-box">
    <h3>直播时怎么显示？</h3>
    <StudioRange label="同时置顶" v-model="draft.slots" :min="1" :max="5" unit=" 条"/>
    <t-checkbox v-model="draft.capsules">排队时显示等候条</t-checkbox>
    <t-checkbox data-sc-next v-model="draft.showNext">提示距离下一档还差多少</t-checkbox>
    <small>观众发弹幕后，置顶内容会换成这条弹幕。投桃和礼物分开计算。</small>
   </div>
  </div>
 </div>
 <div class="st-box">
  <div class="diy-head"><h3>置顶队列与挂件排练</h3><t-button size="small" variant="text" @click="act('clearSample')">清除排练</t-button></div>
  <p>这里会把已保存的档位送到本机挂件。若 OBS 正在采集，观众也会看到排练内容。排练不计入真实统计。</p>
  <div class="st-row">
   <t-button v-for="(r,i) in savedTable" :key="i" size="small" variant="outline" :data-sc-sample="i" :disabled="dirty||busy||!enabled||!draft.enabled" @click="sample(Number(i))">{{r.min}} {{unit}}</t-button>
  </div>
  <div v-for="(x,i) in activeCards" :key="x.id" class="st-preview" :style="{background:x.rule.color,color:x.rule.theme?.panelStyle?.color}">
   <div class="st-head"><strong>{{i<state.config.slots?'展示中':'候补'}}</strong><div class="st-row">
    <t-button v-if="i" size="small" theme="default" @click="act('card',{id:x.id,cmd:'show'})">移到首位</t-button>
    <t-button size="small" theme="default" @click="act('card',{id:x.id,cmd:'hide'})">移除</t-button>
   </div></div>{{x.test?'排练 · ':''}}{{x.name}} · {{x.amount}} {{x.unit}} · {{remaining(x.end)}} 秒<br/>{{x.content||x.rule.title}}
  </div>
  <StudioLink simple name="仅超级聊" src="superChat"/>
 </div>
</template>
<script setup lang="ts">
import {computed,ref,nextTick} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {state,assets,act,ask,copyObj,now,remaining} from '../stores/studio'
import {savedFields,useStudioDraft,saveFields} from '../stores/studioDraft'
import StudioRange from './StudioRange.vue'
import {useRoute,useRouter} from 'vue-router'
import StudioPreview from './StudioPreview.vue'
import StudioLink from './StudioLink.vue'

const sources=[{id:'peach',text:'投桃',enabled:'scPeach'},{id:'gift',text:'礼物',enabled:'scGift'}]
const keys=['enabled','slots','showNext','capsules','scWeb','scPeach','scGift','scGiftMode','scGiftNames','scPeachWindow','scGiftWindow','rules','giftRules']
function readRules(){
 const data=savedFields(keys)
 if(!data.giftRules.length)data.giftRules=copyObj(data.rules)
 data.specify=!!data.scGiftNames.length
 data.pendingGift=''
 return data
}
const {draft,dirty,busy,previous,commit,revert,undo}=useStudioDraft(readRules,({specify,pendingGift,...value})=>{
 if(!specify)value.scGiftNames=[]
 if(!state.value.config.giftRules.length&&JSON.stringify(value.giftRules)===JSON.stringify(value.rules))delete value.giftRules
 return saveFields(value)
})
const router=useRouter(),route=useRoute()
const source=ref(route.query.source==='gift'?'gift':'peach'),index=ref(0)
const giftNames=ref<string[]>([])
const giftInput=computed({get:()=>String(draft.value.pendingGift||''),set:(n:string)=>{draft.value.pendingGift=n}})
const isGift=computed(()=>source.value==='gift')
const enabled=computed(()=>isGift.value?draft.value.scGift:draft.value.scPeach)
const giftUnit=computed(()=>draft.value.scGiftMode==='count'?'件':'AC币')
const unit=computed(()=>isGift.value?giftUnit.value:'桃')
const tableKey=computed(()=>isGift.value?'giftRules':'rules')
const table=computed<any[]>(()=>draft.value[tableKey.value])
const rule=computed(()=>table.value[index.value]||table.value[0])
const nextLevel=computed(()=>{
 if(!draft.value.showNext)return
 const amount=(n:number)=>isGift.value?Number(n):Math.ceil(n)
 const current=amount(rule.value.min)
 const next=Math.min(...table.value.map(r=>amount(r.min)).filter(n=>n>current))
 return Number.isFinite(next)?next:undefined
})
const savedTable=computed(()=>isGift.value&&state.value.config.giftRules.length?state.value.config.giftRules:state.value.config.rules)
const windowKey=computed(()=>isGift.value?'scGiftWindow':'scPeachWindow')
const windowMode=computed(()=>draft.value[windowKey.value]===-1?'single':draft.value[windowKey.value]>0?'timed':'pinned')
const activeCards=computed(()=>state.value.cards.filter((x:any)=>x.end>now.value))
const giftOptions=computed(()=>[...new Set<string>([...giftNames.value,...state.value.lines.filter((x:any)=>x.kind==='gift'&&!x.peach&&!x.test).map((x:any)=>x.giftName)])].filter(Boolean))
const suggestions=computed(()=>giftOptions.value.filter(n=>!draft.value.scGiftNames.includes(n)).slice(0,8))
const hasCaption=computed(()=>assets.value.tiers.peach.some((r:any)=>r.title===rule.value.title))
const displayRule=computed(()=>{
 const r=rule.value
 if(!hasCaption.value)return r
 if(!isGift.value)return {...r,title:r.title.replace(/^送出 \d+ 个桃子/,'送出 '+Math.ceil(r.min)+' 个桃子')}
 return {...r,title:unit.value==='件'?'赠送礼物，共 '+r.min+' 件':'赠送礼物，累计价值 '+r.min+' AC币'}
})
const summary=computed(()=>{
 const r=rule.value
 if(!draft.value.enabled||!enabled.value)return '当前触发方式已关闭。仍可在这里预览卡片。'
 const what=!isGift.value?'投桃':draft.value.specify?(draft.value.scGiftNames.join('、')||'指定礼物'):'礼物'
 const how=windowMode.value==='timed'?draft.value[windowKey.value]+' 秒内累计':windowMode.value==='single'?'单次':'首次'
 return '这一档 · '+what+' '+how+'达到 '+r.min+' '+unit.value+'，置顶 '+r.seconds+' 秒。'
})
function sourceSummary(id:string){
 const gift=id==='gift'
 const first=Math.min(...(gift?draft.value.giftRules:draft.value.rules).map((r:any)=>Number(r.min)))
 return Number.isFinite(first)&&first>0?first+' '+(gift?giftUnit.value:'桃')+' 起':'设置门槛'
}
function selectRule(i:number){index.value=i}
selectRule(Math.max(0,table.value.findIndex(r=>r.min===Number(route.query.tier))))
function openStyle(){
 const go=()=>router.push({path:'/live/danmu',query:{tab:'skin',edit:'sc',source:source.value,tier:String(rule.value.min)}})
 if(!dirty.value)void go()
 else ask('先保存当前触发设置，再去调整这档超级聊的外观？',async()=>{
   await saveRules()
   if(!dirty.value)await go()
 })
}
function chooseSource(id:string){source.value=id;selectRule(0)}
function switchWindow(mode:string){draft.value[windowKey.value]=mode==='single'?-1:mode==='timed'?30:0}
function resetEdit(){
 if(dirty.value)revert()
 else undo()
 giftInput.value='';selectRule(0)
}
function addGift(){
 const n=giftInput.value.trim()
 if(!n)return
 if(!draft.value.scGiftNames.includes(n)){
   if(draft.value.scGiftNames.length>=100){MessagePlugin.warning('最多选择 100 种礼物');return}
   draft.value.scGiftNames.push(n)
 }
 giftInput.value=''
}
async function fetchGifts(){
 const items=await act('gifts')
 if(items)giftNames.value=items
}
function addRule(){
 const last=table.value.at(-1)
 if(!last||table.value.length>=30)return
 const min=Math.ceil(Math.max(...table.value.map(r=>Number(r.min)||0)))+(unit.value==='件'?1:10)
 if(min>1e7){MessagePlugin.warning('门槛最高为 1000 万，请先调低已有档位');return}
 table.value.push({...copyObj(last),themeName:'',min,seconds:60,title:'感谢支持！'})
 selectRule(table.value.length-1)
}
function removeRule(){
 if(table.value.length<=1)return
 const selected=rule.value
 ask('删除 '+selected.min+' '+unit.value+' 这一档？保存后才会生效。',()=>{
  const i=table.value.indexOf(selected)
  if(i>=0&&table.value.length>1){table.value.splice(i,1);selectRule(Math.max(0,i-1))}
 })
}
function resetTable(){
 const key=tableKey.value
 ask('将本组恢复到默认四档门槛和时长？额外档位会移除，现有档位按顺序保留外观和留言。',()=>{
  const old=draft.value[key]
  draft.value[key]=assets.value.tiers.peach.map((preset:any,i:number)=>({
    ...copyObj(old[i]||preset),min:preset.min,seconds:preset.seconds
  }))
  selectRule(0)
 })
}
async function saveRules(){
 if(busy.value)return
 const d=draft.value
 if(d.specify&&giftInput.value.trim())addGift()
 if(d.scGift&&d.specify&&!d.scGiftNames.length){chooseSource('gift');MessagePlugin.warning('请添加礼物名称，或改选全部礼物');return}
 for(const key of ['rules','giftRules']){
   const seen=new Set<number>()
   for(const [i,r] of d[key].entries()){
    const amount=Number(r.min),currency=key==='giftRules'&&giftUnit.value==='AC币'
    const inherited=key==='rules'&&state.value.config.rules.some((v:any)=>v.min===amount)
    const invalid=!Number.isFinite(amount)||amount>1e7||(!inherited&&(currency?amount<.001||Math.round(amount*1000)/1000!==amount:amount<1||!Number.isInteger(amount)))
    if(invalid||seen.has(amount)||!(Number(r.seconds)>=1&&Number(r.seconds)<=86400)){
     const selected=tableKey.value===key&&Number(rule.value.min)===amount&&seen.has(amount)?index.value:i
     if(tableKey.value!==key)chooseSource(key==='giftRules'?'gift':'peach')
     if(index.value!==selected)selectRule(selected)
     void nextTick(()=>{
       const input=document.querySelector<HTMLInputElement>(invalid||seen.has(amount)?'[data-sc-min] input,input[data-sc-min]':'[data-sc-duration] input,input[data-sc-duration]')
       input?.focus({preventScroll:true});input?.select();input?.scrollIntoView({block:'center'})
     })
     MessagePlugin.warning(invalid?(currency?'礼物价值请填 0.001 到 1000 万之间的数，最多 3 位小数':'桃和件数请填 1 到 1000 万之间的整数'):seen.has(amount)?'两档的门槛相同，请调整其中一档':'请填写 1 至 86400 秒的置顶时间')
     return
    }
    seen.add(amount)
   }
 }
 const min=rule.value.min
 if(await commit('超级聊设置已保存'))selectRule(Math.max(0,table.value.findIndex(r=>r.min===min)))
}
function sample(i:number){
 const data={index:i,source:source.value}
 const send=()=>act('sample',data)
 if(state.value.liveId||state.value.goal.activeSession)ask('排练会出现在本机挂件上，直播观众也可能看到。继续？',send)
 else void send()
}
</script>
<style scoped>
.tier-conflict{color:var(--td-error-color)}
.quick-min .diy-choice{font-size:12px;padding:4px 9px}
.quick-min button:disabled{opacity:.48;cursor:default}
.sc-sources{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.sc-sources button{display:flex;align-items:center;gap:12px;text-align:left;cursor:pointer;background:var(--td-bg-color-container);border:1px solid var(--td-component-border);color:inherit;font:inherit;border-radius:10px;padding:11px 14px}
.sc-sources button:hover,.sc-sources button[aria-pressed=true]{background:var(--td-brand-color-light);border-color:var(--td-brand-color)}
.sc-sources strong{display:block;font-size:15px}
.sc-sources small{display:block}
.source-icon{border-radius:12px;display:grid;place-items:center;width:40px;height:40px;background:#ffe5ec;color:#cd4371}
.source-icon svg{width:24px;height:24px}
button[data-sc-source=gift] .source-icon{background:#f1e7ff;color:#7649c0}
.sc-status{font-size:12px;margin-left:auto;color:var(--td-text-color-secondary)}
.levels{display:grid;grid-template-columns:repeat(auto-fit,minmax(82px,1fr));gap:7px}
.levels button{display:flex;align-items:center;justify-content:center;gap:5px;font-size:13px;font-variant-numeric:tabular-nums;padding:6px;overflow-wrap:anywhere}
.levels i{flex:none;display:inline-block;width:10px;height:10px;border-radius:50%;box-shadow:inset 0 0 0 1px #0001}
.gift-text{padding:7px 10px;background:var(--td-bg-color-container);font:inherit;color:inherit;border:1px solid var(--td-component-border);border-radius:5px}
.sc-editor .st-row{gap:8px}
</style>
