<template>
 <div class="st-box">
  <div class="st-head"><h3>分类样式</h3>
   <div class="st-row"><span class="diy-flag" :class="{pending:dirty}">{{dirty?'有修改待保存':'已保存'}}</span>
   <t-button variant="outline" :disabled="busy||!dirty&&!previous" @click="reset">{{dirty?'撤销修改':'上次设置'}}</t-button>
   <t-button class="layout-save" :loading="busy" @click="applyLayout">保存并应用</t-button></div>
  </div>
  <div class="st-row">
   <t-radio-group v-model="side" variant="default-filled" @change="index=0"><t-radio-button value="widgets">观众端 · OBS</t-radio-button><t-radio-button value="toolWidgets">主播端 · 桌面</t-radio-button></t-radio-group>
   <t-select style="width:136px" v-model="kind" @change="index=0"><t-option v-for="(k,id) in names" :key="id" :value="String(id)" :label="k"/></t-select>
   <t-button size="small" variant="outline" @click="confirmSync" :disabled="!cfg[side]">同步到另一端</t-button>
   <t-button size="small" variant="text" @click="clearSide">停用这一端的样式</t-button>
  </div>
  <div class="st-row"><t-button v-for="(n,k) in sources" :disabled="k==='other'&&!cfg[other]" :data-layout-preset="k" :key="k" size="small" variant="outline" @click="confirmLoad(k)">{{n}}</t-button>
   <t-button size="small" variant="outline" @click="file?.click()">导入样式文件</t-button><input ref="file" type="file" hidden accept=".json" @change="importJson"/>
   <t-button size="small" variant="text" @click="download(side+'.json',{...(cfg[side]||(side==='widgets'?assets.styles:assets.localStyles)),peachLeaderboard:cfg.board})">导出当前样式</t-button>
  </div>
 </div>
 <div class="diy-panes">
  <div class="diy-column">
   <div class="st-box">
    <h3>想改哪个部分？</h3>
    <p v-if="!group">先点上面的「观众预设」或「主播预设」，也可以导入一代样式文件。保存后才会改变挂件。</p>
    <div class="diy-note" v-else-if="group.advHtml">
     这类消息正在使用自定义网页。切换到分项编辑后，才能在这里更改外观。
     <t-button size="small" variant="outline" @click="detach">切换到分项编辑</t-button>
    </div>
    <template v-if="!group?.advHtml">
     <div class="st-row part-list" v-if="widgets.length">
      <button v-for="(x,i) in widgets" :key="i" type="button" class="diy-choice" :data-layout-part="x.labelEn" :aria-pressed="index===Number(i)" @click="index=Number(i)">
       {{partName(x,Number(i))}}<small v-if="x.value.config?.show===false"> 已隐藏</small>
      </button>
     </div>
     <template v-if="selected">
      <div class="diy-head">
       <strong>{{partName(selected,index)}}</strong>
       <label class="part-check"><input type="checkbox" data-layout-show :checked="part.show!==false" @change="part.show=($event.target as HTMLInputElement).checked">显示这一项</label>
      </div>
      <div v-if="part.show===false" class="diy-note">这一项已隐藏，重新勾选就能恢复。</div>
      <template v-else>
       <label v-if="selected.labelEn==='normalBlock'" class="st-label">显示的文字<t-input v-model="part.text" placeholder="例如「欢迎」" maxlength="320"/></label>
       <label v-if="selected.labelEn==='giftBlock'" class="st-label">礼物内容<t-select v-model="part.type"><t-option v-for="(n,k) in giftOptions" :key="k" :value="k" :label="n"/></t-select></label>
       <template v-if="selected.labelEn==='role'">
        <div class="st-fields">
         <label>主播称呼<t-input v-model="part.ownerTitle" placeholder="主播"/></label>
         <label>房管称呼<t-input v-model="part.managerTitle" placeholder="房管"/></label>
        </div>
       </template>
       <template v-if="String(selected.labelEn).startsWith('medal')">
        <div class="st-row">
         <label class="part-check"><input type="checkbox" :checked="part.name!==false" @change="part.name=($event.target as HTMLInputElement).checked">粉丝牌名称</label>
         <label class="part-check"><input type="checkbox" :checked="part.degree!==false" @change="part.degree=($event.target as HTMLInputElement).checked">等级</label>
         <label class="part-check"><input type="checkbox" v-model="part.owner">只显示本房间的牌子</label>
        </div>
        <details class="diy-opts" v-if="Array.isArray(part.color)&&part.color.length">
         <summary>根据粉丝牌等级配色</summary>
         <div class="diy-column"><StudioPaint v-for="(tone,i) in part.color" :key="i" :label="tone.level+' 级起'" v-model="tone.color" transparent/></div>
        </details>
       </template>
       <div v-if="!['mainBlock','normalBlock','avatar','sharePic'].includes(selected.labelEn)" class="st-fields">
        <label>前面加上<t-input :model-value="part.preffix??part.prefix" @update:model-value="(v:string)=>{part.preffix=v;delete part.prefix}" placeholder="例如「欢迎」" clearable/></label>
        <label>后面加上<t-input v-model="part.affix" placeholder="例如「来啦」" clearable/></label>
       </div>
       <StudioWidgetFields :key="side+kind+index" :kind="selected.labelEn" :value="style" :tiered="String(selected.labelEn).startsWith('medal')&&!!part.color?.length"/>
      </template>
      <div class="st-row">
       <t-button v-for="(n,op) in ops" :key="op" size="small" :disabled="(op==='up'&&!index)||(op==='down'&&index+1===widgets.length)" variant="outline" @click="change(op)">{{n}}</t-button>
      </div>
     </template>
     <div class="st-row"><t-select class="grow" v-model="addKey"><t-option v-for="(name,k) in labels" :key="k" :label="name" :value="k"/></t-select><t-button variant="outline" @click="add">添加组件</t-button></div>
    </template>
   </div>
   <details class="st-box designer-more">
    <summary>开发者选项 · 编辑高级模板和代码</summary>
    <div class="diy-column">
     <t-radio-group v-model="mode" variant="default-filled"><t-radio-button value="advanced">高级模板</t-radio-button><t-radio-button value="code">编辑代码</t-radio-button></t-radio-group>
  <template v-if="mode==='advanced'">
   <p>模板在隔离挂件中执行。可用 getNickName(danmaku)、getContent(danmaku)、getGiftName(danmaku)、getMedalLevel(danmaku) 等函数。只导入可信模板。</p>
   <t-button variant="outline" @click="createTemplate">插入示例</t-button>
   <t-textarea :value="group?.advHtml||''" @change="(v:string)=>ensure().advHtml=v" placeholder="Vue 模板 HTML，留空恢复组件模式" :autosize="{minRows:4,maxRows:12}"/>
   <t-textarea :value="group?.advCss||''" @change="(v:string)=>ensure().advCss=v" placeholder="独立 CSS" :autosize="{minRows:3,maxRows:9}"/>
  </template>
  <template v-if="mode==='code'"><t-button variant="outline" @click="raw=JSON.stringify(cfg[side]||assets.styles,null,2)">读取当前配置</t-button>
   <t-textarea v-model="raw" :autosize="{minRows:6,maxRows:13}"/><t-button @click="parse(raw)">载入代码预览</t-button></template>
  <t-textarea v-if="mode!=='normal'" v-model="cfg.css" placeholder="全局挂件 CSS" :autosize="{minRows:2,maxRows:6}"/>
    </div>
   </details>
  </div>
  <div class="diy-column diy-live">
   <div class="st-box">
    <div class="diy-head"><h3>实时预览</h3><small>{{side==='widgets'?'观众画面':'主播桌面'}} · {{names[kind]}}</small></div>
    <StudioPreview src="danmaku" edit :kind="kind" :side="side" :library="cfg" :example="example" :height="198"/>
    <div class="st-row"><t-input class="grow" v-model="example" placeholder="输入一句话看看效果" clearable/><t-button variant="outline" @click="example=examples[++counter%examples.length]">换条弹幕</t-button></div>
    <small>修改先在这里预览。保存后，这一端会启用分类样式。你可以随时回到皮肤列表换回基础皮肤。</small>
    <div class="diy-footer"><t-button variant="outline" :disabled="!dirty||busy" @click="reset">撤销修改</t-button><t-button :loading="busy" @click="applyLayout">保存并应用</t-button></div>
   </div>
  </div>
 </div>
</template>
<script setup lang="ts">
import {ref,computed,watchEffect} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {state,assets,copyObj,ask,download} from '../stores/studio'
import {savedFields,useStudioDraft,saveFields} from '../stores/studioDraft'
import StudioPaint from './StudioPaint.vue'
import StudioWidgetFields from './StudioWidgetFields.vue'
import StudioPreview from './StudioPreview.vue'
const names:Record<string,string>={'1000':'弹幕','1001':'点赞','1002':'进入','1003':'关注','1005':'礼物','1006':'富文本','1007':'入团','1008':'分享'}
const side=ref('widgets'),kind=ref('1000'),index=ref(0),example=ref(''),mode=ref('advanced'),addKey=ref('normalBlock'),counter=ref(0),raw=ref(''),file=ref<HTMLInputElement>()
const examples=['星星点灯','欢迎来到直播间','今天也要努力呀！']
const sources={web:'观众预设',local:'主播预设',other:'读取另一端'}
const labels:Record<string,string>={avatar:'头像',mainBlock:'主背景',content:'弹幕文字',role:'身份',nickName:'昵称',medal:'牌子',medalDegree:'牌子等级',timestamp:'时间',normalBlock:'固定文字',giftBlock:'礼物',richText:'富文本',sharePic:'分享图片',shareText:'分享文字'}
const ops={up:'上移',down:'下移',duplicate:'复制',remove:'删除'}
const giftOptions:Record<string,string>={price:'价值与单位',picture:'图片',name:'名称',number:'数量',value:'价值',combo:'连击'}
function partName(x:any,i:number){
 const id=x.labelEn,c=x.value.config||{}
 if(id==='giftBlock')return '礼物'+(giftOptions[c.type]||'内容')
 if(id==='normalBlock'&&c.text)return '文字 · '+String(c.text).slice(0,6)
 return labels[id]||x.label||('组件 '+(i+1))
}
function detach(){
 ask('移除这一类消息的高级网页模板，改用可视化编辑？保存前可以撤销。',()=>{
  const g=ensure()
  delete g.advHtml
  if(!g.widgets.length)g.widgets=copyObj(assets.value.styles[kind.value]?.widgets||[])
  index.value=0
 })
}
function readLayout(){
 const data=savedFields(['widgets','toolWidgets','css','board'])
 for(const groups of [data.widgets,data.toolWidgets])for(const group of Object.values(groups||{}) as any[]){
  for(const item of group.widgets||[]){item.value.style||={};item.value.config||={}}
 }
 return data
}
const {draft:cfg,busy,dirty,revert,previous,undo,commit}=useStudioDraft(readLayout,async v=>{
 const saved=state.value.config
 const update:any={...v}
 const both=sync.value
 if(side.value==='widgets'||both||JSON.stringify(saved.widgets)!==JSON.stringify(v.widgets))update.useBasicSkin=false
 if(side.value==='toolWidgets'||both||JSON.stringify(saved.toolWidgets)!==JSON.stringify(v.toolWidgets)){
  const local=saved.local||savedFields(assets.value.fields)
  update.local={...local,useBasicSkin:false}
 }
 return saveFields(update)
})
const sync=ref(false)
function reset(){
 if(dirty.value)revert()
 else undo()
 sync.value=false;index.value=0
}
async function applyLayout(){
 if(await commit('已应用分类样式'))sync.value=false
}
function confirmLoad(k:string){
 if(cfg.value[side.value])ask('替换这一端的分类样式预览？应用前可以撤销。',()=>load(k))
 else load(k)
}
function clearSide(){
 ask('移除这一端的分类样式？保存前可以撤销。',()=>{cfg.value[side.value]=null;index.value=0})
}
function confirmSync(){ask('将当前分类样式复制到另一端并立即保存？',toOther)}
const other=computed(()=>side.value==='widgets'?'toolWidgets':'widgets')
const group=computed(()=>cfg.value[side.value]?.[kind.value])
const widgets=computed(()=>group.value?.widgets||[])
const selected=computed(()=>widgets.value[index.value])
const part=computed(()=>selected.value?.value?.config||{})
const style=computed(()=>selected.value?.value.style)
watchEffect(()=>{const v=selected.value?.value;if(v){if(!v.config||typeof v.config!=='object'||Array.isArray(v.config))v.config={};if(!v.style||typeof v.style!=='object'||Array.isArray(v.style))v.style={}}})
function ensure(){const c=cfg.value;c[side.value]||={};c[side.value][kind.value]||={widgets:[]};c[side.value][kind.value].widgets||=[];return c[side.value][kind.value]}
function load(k:string){cfg.value[side.value]=copyObj(k==='local'?assets.value.localStyles:k==='other'?cfg.value[other.value]:assets.value.styles);index.value=0}
function toOther(){cfg.value[other.value]=copyObj(cfg.value[side.value]);sync.value=true;void applyLayout()}
function add(){const list=ensure().widgets;list.push({id:crypto.randomUUID(),labelEn:addKey.value,label:labels[addKey.value],value:{style:{},config:{text:addKey.value==='normalBlock'?'示例':'',type:'name'}}});index.value=list.length-1}
function change(op:string){
 const a=widgets.value,i=index.value
 if(op==='remove'){a.splice(i,1);index.value=Math.max(0,i-1);return}
 if(op==='duplicate'){a.splice(i+1,0,{...copyObj(a[i]),id:crypto.randomUUID()});index.value++;return}
 const to=i+(op==='up'?-1:1)
 if(to>=0&&to<a.length){a.splice(to,0,a.splice(i,1)[0]);index.value=to}
}
function createTemplate(){Object.assign(ensure(),{advHtml:'<div class="line"><b>{{getNickName(danmaku)}}</b>　{{getContent(danmaku)}}</div>',advCss:'.line { padding: 10px; color: white; background: #203352; border-radius: 10px } b { color: #ffadc9 }'})}
function parse(s:string){
 try{const j=JSON.parse(s.replace(/^\uFEFF/,'')),{peachLeaderboard,...v}=j.settingOfType||j[side.value==='widgets'?'web':'toolBox']?.settingOfType||j
 const obj=(x:any)=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!Object.keys(v).length||Object.entries(v).some(([k,b]:any)=>!Object.hasOwn(names,k)||!obj(b)||(typeof b.advHtml!=='string'&&!Array.isArray(b.widgets))||
   (b.widgets!==undefined&&(!Array.isArray(b.widgets)||b.widgets.length>=150||b.widgets.some((w:any)=>!obj(w?.value)||typeof w.labelEn!=='string')))))throw Error()
 for(const g of Object.values(v) as any[])for(const x of g.widgets||[]){
   if(!obj(x.value.style))x.value.style={}
   if(!obj(x.value.config))x.value.config={}
 }
 if(peachLeaderboard&&typeof peachLeaderboard==='object')cfg.value.board=peachLeaderboard
 cfg.value[side.value]=v;index.value=0}catch{MessagePlugin.error('未识别到分类样式，请检查文件和组件结构')}
}
async function importJson(e:any){const f=e.target.files[0];e.target.value='';if(!f)return
 if(f.size>5e6){MessagePlugin.warning('样式文件过大，请选择 5 MB 以内的设置文件');return}
 try{parse(await f.text())}catch{MessagePlugin.error('无法读取样式文件，请重新选择')}}
</script>
<style scoped>
.part-list{gap:7px}.part-list button{min-width:52px;font-size:13px;overflow-wrap:anywhere}
.part-check{display:inline-flex;align-items:center;gap:6px;cursor:pointer}
.part-check input{margin:0;accent-color:var(--td-brand-color)}
</style>
