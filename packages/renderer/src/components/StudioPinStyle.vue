<template>
 <div class="diy-panes">
  <div class="diy-column">
   <div class="st-box">
    <div class="diy-head"><h3>超级聊外观</h3>
     <t-link theme="primary" data-back-rules @click="$router.push({path:'/live/danmu',query:{tab:'sc',source,tier:String(rule.min)}})">设置触发条件</t-link>
    </div>
    <div class="st-row">
     <button type="button" class="diy-choice" data-pin-mode="match" :aria-pressed="follow" :disabled="custom" @click="emit('match',true)">跟随弹幕皮肤</button>
     <button type="button" class="diy-choice" data-pin-mode="custom" :aria-pressed="!follow" @click="emit('match',false)">自定义各档</button>
    </div>
    <small>{{custom?'当前使用一代或自定义布局，选一套基础皮肤即可跟随。':follow?'跟随「'+selected.name+'」。原有卡片样式已保留，切回自定义即可使用。':'自定义卡片供两端共用，只在选择「自定义各档」的画面生效。'}}</small>
    <div class="st-row">
     <button type="button" class="diy-choice" v-for="(v,k) in {peach:'投桃',gift:'礼物'}" :data-pin-source="k" :aria-pressed="source===k" :key="k" @click="chooseSource(k)">{{v}}</button>
    </div>
    <div class="levels">
     <button type="button" v-for="(r,i) in table" class="diy-choice" :key="i" :aria-pressed="rule===r" :data-pin-tier="i" @click="selectRule(Number(i))">
      <i v-if="!follow" :style="{background:r.color}"></i>{{r.min}} {{unit}}
     </button>
    </div>
    <small>当前档位置顶 {{rule.seconds}} 秒。换外观不会改变门槛、时长和留言。</small>
   </div>
   <div class="st-box" v-if="!follow&&rule?.theme" :key="source+'-'+index">
    <h3>调整这张卡片</h3>
    <div class="looks">
     <button v-for="look in looks" :key="look.name" type="button" :data-sc-look="look.name" :style="{background:look.color,color:look.ink}" @click="applyLook(look)">{{look.name}}</button>
    </div>
    <StudioPaint label="卡片底色" v-model="rule.color" gradient transparent/>
    <div class="st-row">
      <button v-for="m in ['颜色','图片','动态']" type="button" :key="m" class="diy-choice" :aria-pressed="backgroundMode===m" @click="mode(m)">{{m}}</button>
    </div>
    <template v-if="backgroundMode==='动态'">
     <label class="st-label">选择动效
      <select v-model="bg.backgroundDynamic" class="diy-select" aria-label="卡片动效">
       <option v-for="(n,k) in assets.effects" :key="k" :value="k">{{n}}</option>
      </select>
     </label>
    </template>
    <template v-if="backgroundMode==='图片'">
     <div class="st-row">
      <t-button variant="outline" @click="pick">{{bg.backgroundImage?'重新选择图片':'选择本地图片'}}</t-button>
      <t-button variant="text" @click="mode('颜色')">清除图片</t-button>
     </div>
     <div class="st-row">
      <label>图片位置 <select class="diy-select" v-model="bg.backgroundPosition"><option v-for="(n,k) in positions" :key="k" :value="k">{{n}}</option></select></label>
     </div>
     <StudioRange label="图片大小" :min="5" :max="500" unit="%" v-model="bg.backgroundSize"/>
     <details class="diy-opts"><summary>使用图片链接</summary><t-input v-model="bg.backgroundImage" placeholder="图片地址"/></details>
    </template>
    <StudioRange label="背景不透明度" :min="0" :max="100" unit="%" v-model="bg.backgroundOpacity"/>
    <div class="st-row">
     <button v-for="(name,key) in {panelStyle:'置顶文字',listStyle:'等候条文字'}" class="diy-choice" :key="key" type="button" :aria-pressed="area===key" @click="area=key">{{name}}</button>
    </div>
    <StudioRange label="文字大小" :min="9" :max="84" v-model="style.fontSize"/>
    <StudioPaint label="文字颜色" v-model="style.color" fallback="#ffffff"/>
    <details class="diy-opts"><summary>字体、粗细和描边</summary>
     <div class="diy-column">
      <select v-model="style.font" aria-label="文字字体" class="diy-select">
       <option value="">系统字体</option><option v-for="f in state.obs.fonts" :key="f" :value="'/fonts/'+f">{{f.replace(/\.[^.]+$/,'')}}</option>
       <option v-if="style.font?.startsWith('/assets/')" :value="style.font">已导入的字体</option>
      </select>
      <select v-model="style.fontWeight" aria-label="文字粗细" class="diy-select">
       <option v-for="(v,k) in weights" :key="k" :value="k">{{v}}</option>
      </select>
      <StudioRange label="描边宽度" :step=".2" :min="0" :max="8" v-model="style.textShadowWidth"/>
      <StudioPaint label="描边颜色" v-model="style.textShadowColor"/>
     </div>
    </details>
    <details class="diy-opts"><summary>保存我的主题或使用旧主题</summary>
     <div class="diy-column">
      <div class="st-row">
       <t-select v-model="chosen" class="grow" placeholder="使用已保存的主题" clearable @change="apply">
        <t-option v-for="x in draft.themes" :key="x.name" :value="x.name" :label="x.name"/>
       </t-select>
       <t-button variant="outline" :disabled="!chosen" @click="remove">删除</t-button>
      </div>
      <div class="st-row">
       <t-input class="grow" v-model="name" :maxlength="70" placeholder="给这套样式起名"/>
       <t-button variant="outline" :disabled="!name.trim()" @click="store">保存为主题</t-button>
      </div>
      <small>编辑主题后点「应用皮肤」生效。保留各档的门槛、时长和留言。</small>
     </div>
    </details>
    <div class="st-row">
     <t-button size="small" variant="outline" @click="resetLooks(false)">还原本组外观</t-button>
     <t-button size="small" variant="outline" @click="resetLooks(true)">本组套用{{selected.name}}配色</t-button>
    </div>
   </div>
  </div>
  <div class="diy-column diy-live">
   <div class="st-box">
    <div class="diy-head"><h3>超级聊预览</h3><small>{{local?'主播桌面':'观众画面'}} · 仅自己可见</small></div>
    <StudioPreview src="superChat" edit :height="height" :unit="unit" :rule="displayRule" :local="local" :appearance="current" :example="example" :restart="replay" :next-level="nextLevel"/>
    <t-input v-model="example" placeholder="试写一条观众留言" maxlength="120" clearable/>
    <small v-if="!local && (!state.config.scWeb||(!isGift&&!state.audiencePeach))">当前只预览外观，这类置顶不会显示在 OBS。</small>
    <small v-else-if="!state.config.enabled||!state.config[isGift?'scGift':'scPeach']">触发开关已关闭，仍可预览样式。</small>
    <div class="diy-footer">
     <t-button variant="outline" :disabled="!dirty||busy" @click="emit('revert')">撤销修改</t-button>
     <t-button :loading="busy" @click="emit('save')">应用皮肤</t-button>
    </div>
   </div>
   <div class="st-box"><StudioLink simple name="仅超级聊" src="superChat"/></div>
  </div>
 </div>
</template>
<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {state,assets,act,ask,copyObj} from '../stores/studio'
import StudioRange from './StudioRange.vue'
import StudioPaint from './StudioPaint.vue'
import StudioPreview from './StudioPreview.vue'
import StudioLink from './StudioLink.vue'
const props=defineProps<{book:any,selected:any,follow:boolean,local:boolean,current:any,custom:boolean,dirty:boolean,busy:boolean}>()
const emit=defineEmits<{match:[enabled:boolean],revert:[],save:[]}>()
const source=defineModel<string>('source',{required:true})
const min=defineModel<number>('min',{required:true})
const draft=computed(()=>props.book)
const area=ref('panelStyle'),chosen=ref(''),name=ref(''),photo=ref(false)
const example=ref(''),replay=ref(0)
const isGift=computed(()=>source.value==='gift')
const unit=computed(()=>isGift.value?(state.value.config.scGiftMode==='count'?'件':'AC币'):'桃')
const tableKey=computed(()=>isGift.value?'giftRules':'rules')
const table=computed<any[]>(()=>draft.value[tableKey.value])
const rule=computed(()=>table.value.find(r=>r.min===min.value)||table.value[0])
const index=computed(()=>table.value.indexOf(rule.value))
const nextLevel=computed(()=>{
 if(!state.value.config.showNext)return
 const n=table.value[index.value+1]?.min
 return n&&!isGift.value?Math.ceil(n):n
})
const height=computed(()=>props.follow?258:Math.max(180,Math.min(350,rule.value.theme.panelStyle.fontSize*5+rule.value.theme.listStyle.fontSize*2.4+64)))
const bg=computed(()=>rule.value.theme.background)
const style=computed(()=>rule.value.theme[area.value])
const backgroundMode=computed(()=>bg.value.backgroundType===1?'动态':photo.value||bg.value.backgroundImage?'图片':'颜色')
const hasCaption=computed(()=>assets.value.tiers.peach.some((r:any)=>r.title===rule.value.title))
const displayRule=computed(()=>{
 const r=rule.value
 if(!hasCaption.value)return r
 if(!isGift.value)return {...r,title:r.title.replace(/^送出 \d+ 个桃子/,'送出 '+Math.ceil(r.min)+' 个桃子')}
 return {...r,title:unit.value==='件'?'赠送礼物，共 '+r.min+' 件':'赠送礼物，累计价值 '+r.min+' AC币'}
})
const positions={center:'居中',left:'靠左',right:'靠右',top:'靠上',bottom:'靠下'}
const weights={normal:'常规',bold:'加粗',bolder:'更粗',lighter:'细体'}
const looks=[
 {name:'蜜桃',color:'linear-gradient(135deg, #ff7eb3 0%, #ff758c 100%)',ink:'#42172c'},
 {name:'薄荷',color:'linear-gradient(120deg, #96e8d8, #8bdeb5)',ink:'#0e4941'},
 {name:'星空',color:'linear-gradient(110deg, #2b3762, #6948b7)',ink:'#ffffff'},
 {name:'琥珀',color:'linear-gradient(115deg, #ffd79b, #ffad66)',ink:'#581d09'},
 {name:'湖蓝',color:'linear-gradient(125deg, #15569e, #028392)',ink:'#ffffff'},
 {name:'莓果',color:'linear-gradient(135deg, #8e2956, #bb3c51)',ink:'#ffffff'}
]

function selectRule(i:number){min.value=table.value[i].min;replay.value++}
function chooseSource(k:string){source.value=k;min.value=draft.value[k==='gift'?'giftRules':'rules'][0].min}
watch(rule,()=>{
 area.value='panelStyle';photo.value=false;chosen.value=rule.value.themeName||'';name.value=chosen.value
 replay.value++
},{immediate:true})
function setTheme(r:any,t:any,key:string){
 r.themeName=key;r.theme=copyObj(t);r.color=t.background.backgroundColor
 r.theme.config.text=r.title
}
function resetLooks(skin:boolean){
 const tableNow=table.value
 const list=assets.value.tiers[skin?props.selected.id:'peach']
 ask('仅替换当前'+(isGift.value?'礼物':'投桃')+'各档的卡片外观，保留每档原有门槛、时间和留言。',()=>{
   tableNow.forEach((r,i)=>setTheme(r,list[Math.min(i,list.length-1)].theme,''))
   chosen.value='';name.value='';photo.value=false
 })
}
function mode(type:string){
 const b=bg.value
 photo.value=type==='图片'
 b.backgroundType=type==='动态'?1:0
 if(b.backgroundType===1&&(!b.backgroundDynamic||b.backgroundDynamic==='default'))b.backgroundDynamic='stars'
 if(!photo.value)b.backgroundImage=''
}
function applyLook(look:typeof looks[number]){
 mode('颜色')
 rule.value.color=look.color;bg.value.backgroundOpacity=100
 for(const key of ['panelStyle','listStyle']){
   Object.assign(rule.value.theme[key],{color:look.ink,textShadowWidth:0})
 }
}
async function pick(){
 const target=bg.value
 const u=await act('asset',{kind:'image'})
 if(u&&target===bg.value)target.backgroundImage=u
}
function apply(v:string){
 const hit=draft.value.themes.find((x:any)=>x.name===v)
 if(!hit)return
 setTheme(rule.value,hit.theme,v);name.value=v;photo.value=false
}
function linked(){return [...draft.value.rules,...draft.value.giftRules]}
function remove(){
 const n=chosen.value
 ask('删除主题「'+n+'」？已套用的档位会保留目前的外观。',()=>{
   draft.value.themes=draft.value.themes.filter((x:any)=>x.name!==n)
   for(const r of linked())if(r.themeName===n)r.themeName=''
   chosen.value='';name.value=''
 })
}
function store(){
 const n=name.value.trim(),t=copyObj(rule.value.theme)
 if(!n)return
 t.background.backgroundColor=rule.value.color;t.config.text=rule.value.title
 const put=()=>{
   draft.value.themes=draft.value.themes.filter((x:any)=>x.name!==n)
   if(draft.value.themes.length>=100){MessagePlugin.warning('主题已满，请先删除不需要的主题');return}
   draft.value.themes.push({name:n,theme:t});rule.value.themeName=n
   for(const r of linked())if(r.themeName===n){setTheme(r,t,n)}
   chosen.value=n
 }
 if(draft.value.themes.some((x:any)=>x.name===n))ask('同步更新关联的投桃或礼物档位以及主题「'+n+'」？',put)
 else void put()
}
</script>
<style scoped>
.levels,.looks{display:grid;grid-template-columns:repeat(auto-fit,minmax(82px,1fr));gap:7px}
.levels button{display:flex;align-items:center;justify-content:center;gap:5px;font-size:13px;font-variant-numeric:tabular-nums;padding:6px;overflow-wrap:anywhere}
.levels i{flex:none;display:inline-block;width:10px;height:10px;border-radius:50%;box-shadow:inset 0 0 0 1px #0001}
.looks{grid-template-columns:repeat(3,1fr)}
.looks button{border:0;border-radius:7px;height:38px;cursor:pointer;font:inherit;font-weight:600}
.looks button:hover{outline:2px solid var(--td-brand-color);outline-offset:1px}

button:disabled{opacity:.56;cursor:default}
</style>
