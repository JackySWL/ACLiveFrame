<template>
 <section class="st-box emote-editor" data-emote-editor @dragover.prevent="drag=true" @dragleave.self="drag=false" @drop.prevent="drop">
  <div class="st-head">
   <div><h3>我的表情包</h3><small aria-live="polite">已保存 {{savedCount}} 个{{dirty?' · 有修改待保存':''}}</small></div>
   <div class="st-row">
    <t-button variant="text" :disabled="working||!dirty" @click="reset">撤销修改</t-button>
    <t-button data-save-emotes :disabled="working||!dirty" @click="saveAll">保存表情包</t-button>
   </div>
  </div>
  <div class="st-row">
   <t-switch v-model="draft.emoOn" :disabled="working" />启用表情
   <label>每条弹幕最多 <input class="number" type="number" v-model.number="draft.emoMax" min="1" max="20" :disabled="working"/> 个</label>
  </div>
  <input hidden ref="file" type="file" accept=".gif,.png,.jpg,.jpeg,.webp" :multiple="!replace" @change="choose"/>
  <button class="drop" :class="{drag}" type="button" data-add-emotes :disabled="working" @click="select()">
   <b>＋ 上传表情图片</b>
   <span>也可以拖到这里 · 支持多选、GIF 动图和透明图片</span>
   <small>文件名自动变成标签，例如「跑快快.gif」→「#跑快快」</small>
  </button>
  <div class="st-row">
   <t-button variant="outline" :disabled="working" @click="addLink">添加图片链接或文字</t-button>
   <t-button variant="outline" :disabled="working" @click="transfer('import')">导入表情包</t-button>
   <t-button variant="text" :disabled="working||dirty||!savedCount" @click="transfer('export')">导出表情包</t-button>
  </div>
  <div v-if="issue" class="problem" role="alert">{{issue}}</div>
  <div class="tester">
   <div class="st-head"><b>试试弹幕效果</b><span :class="{warn:!matches}">{{!draft.emoOn?'表情已关闭':!example?'点下方图片即可预览':matches?'已匹配 '+matches+' 个表情':'没有匹配的标签，请核对 # 和名称'}}</span></div>
   <t-input v-model="example" placeholder="这里只测试，不添加标签。例如 今天好开心 #跑快快" clearable/>
   <StudioPreview src="danmaku" edit :height="previewHeight" :example="example||'今天也要加油！'" :appearance="preview"/>
   <small v-if="!state.rehearsal">预览包含未保存的修改。保存后，模拟直播和 OBS 才会使用这些表情。</small>
   <t-button v-else :disabled="dirty||working||!example.trim()||state.rehearsal.status!=='running'" @click="simulate">发到本机模拟弹幕</t-button>
  </div>
  <div class="st-head"><b>表情列表 · {{items.length}} / 500</b><small>默认 48 像素 · 可以直接用 Emoji 当标签</small></div>
  <p v-if="!items.length">先上传一张图片，改好标签后点「保存表情包」。</p>
  <div class="cards">
   <article v-for="(x,i) in items" :key="rowId(x)" :class="{selected:x.key&&example===tag(x.key)}">
    <button class="thumb" type="button" title="点击预览这张表情" @click="test(x)">
     <img v-if="image(x.value)&&!broken.has(x.value)" loading="lazy" :src="image(x.value)" alt="表情预览" @error="broken.add(x.value)"/>
     <span v-else>{{broken.has(x.value)?'图片失效':x.value||'待添加'}}</span>
    </button>
    <div class="body">
     <label>标签 <input class="tag" data-emote-tag :disabled="working" v-model="x.key" @input="follow(x)" @blur="normalize(x)" placeholder="#跑快快 或 🐏" maxlength="40"/></label>
     <div class="actions">
      <label>大小 <input class="number" data-emote-size type="number" v-model.number="x.scale" :disabled="working" min="8" max="200"/> px</label>
      <button :disabled="working" @click="select(x)">换图</button>
      <button :disabled="working" @click="remove(i)">移除</button>
     </div>
    </div>
    <input v-if="!x.value.startsWith('/assets/')" :disabled="working" class="external" v-model="x.value" placeholder="图片链接、Emoji 或替换文字" maxlength="500"/>
   </article>
  </div>
  <div v-if="items.length" class="st-row"><t-button :disabled="working||!dirty" @click="saveAll">保存表情包</t-button></div>
 </section>
</template>
<script setup lang="ts">
import {computed,ref,reactive} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {state,act} from '../stores/studio'
import {savedFields,useStudioDraft} from '../stores/studioDraft'
import StudioPreview from './StudioPreview.vue'
type Emote={key:string,value:string,scale:number}
const {draft,dirty,busy,commit,revert}=useStudioDraft(()=>savedFields(['emotes','emoMax','emoOn']))
const items=computed<Emote[]>(()=>draft.value.emotes)
const savedCount=computed(()=>state.value.config.emotes.length)
const replace=ref<Emote>(),file=ref<HTMLInputElement>(),drag=ref(false),loading=ref(false)
const working=computed(()=>loading.value||busy.value),broken=reactive(new Set<string>())
const example=ref(items.value[0]?.key||'')
const ids=new WeakMap<Emote,number>()
let next=0
function rowId(x:Emote){if(!ids.has(x))ids.set(x,++next);return ids.get(x)!}
const tag=(s:string)=>s.trim().replace(/^＃/,'#')
const normalized=(s:string)=>{const t=tag(s);return t&&!t.startsWith('#')&&!/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(t)?'#'+t:t}
const changed=new WeakSet<Emote>()
function follow(x:Emote){changed.add(x);example.value=normalized(x.key)}
function normalize(x:Emote){if(changed.has(x))x.key=normalized(x.key)}
function image(v:string){return /^\/(assets|imgs)\//.test(v)?state.value.obs.base+v:/^https?:\/\//i.test(v)?v:''}
const preview=computed(()=>({...draft.value,emotes:items.value.filter(x=>tag(x.key)&&x.value.trim()).map(x=>({...x,key:changed.has(x)?normalized(x.key):tag(x.key)}))}))
const previewHeight=computed(()=>Math.max(100,Math.min(252,Math.max(0,...items.value.map(x=>Number(x.scale)||48))+48)))
const matches=computed(()=>{
 const keys=(preview.value.emotes as Emote[]).map(x=>x.key).sort((a,b)=>b.length-a.length)
 let total=0
 for(let i=0;i<example.value.length&&total<draft.value.emoMax;){
   const key=keys.find(k=>example.value.startsWith(k,i))
   if(key){total++;i+=key.length}else i++
 }
 return total
})
const issue=computed(()=>{
 const seen=new Set<string>()
 if(!Number.isInteger(draft.value.emoMax)||draft.value.emoMax<1||draft.value.emoMax>20)return '每条弹幕可以显示 1 到 20 个表情'
 for(const [i,x] of items.value.entries()){
  const key=tag(x.key)
  if(!key||key==='#'||key.length>40)return '请给第 '+(i+1)+' 个表情填写标签，最多 40 个字符'
  if(!x.value.trim())return key+' 缺少图片或替换内容'
  if(broken.has(x.value)&&x.value.startsWith('/assets/'))return key+' 的图片无法读取，请换图或移除'
  if(!Number.isInteger(x.scale)||x.scale<8||x.scale>200)return key+' 的大小请填 8 至 200 之间的整数'
  if(seen.has(key))return key+' 已经使用过，请换一个标签'
  seen.add(key)
 }
 return ''
})
function reset(){revert();example.value=items.value[0]?.key||''}
function test(x:Emote){example.value=tag(x.key)}
function remove(i:number){items.value.splice(i,1);example.value=items.value[0]?.key||''}
function append(list:Emote[]){
 const used=new Set(items.value.map(x=>tag(x.key)))
 let renamed=0
 for(const x of list){
  const original=x.key
  for(let n=2;used.has(x.key);n++){const suffix='-'+n;x.key=original.slice(0,40-suffix.length)+suffix}
  if(x.key!==original)renamed++
  used.add(x.key)
 }
 items.value.unshift(...list)
 if(list[0])test(list[0])
 if(renamed)MessagePlugin.info({content:'重名标签已自动加编号，原表情保留',duration:1500})
}
function addLink(){if(items.value.length<500)append([{key:'#新表情',scale:48,value:''}]);else MessagePlugin.warning('最多 500 个表情')}
function select(target?:Emote){
 replace.value=target
 if(file.value){file.value.multiple=!target;file.value.value='';file.value.click()}
}
function choose(){void upload(Array.from(file.value?.files||[]),replace.value)}
function drop(e:DragEvent){drag.value=false;void upload(Array.from(e.dataTransfer?.files||[]))}
async function upload(files:File[],target?:Emote){
 if(!files.length||working.value)return
 if(files.length>50||(!target&&files.length+items.value.length>500)){MessagePlugin.warning('每次最多 50 张，总共 500 张');return}
 if(files.some(f=>!f.size||f.size>24*1024*1024||!/(\.(png|gif|webp|jpe?g))$/i.test(f.name))||files.reduce((sum,f)=>sum+f.size,0)>48*1024*1024){MessagePlugin.warning('支持 PNG、JPG、GIF、WebP，单张最多 24 MB，合计 48 MB');return}
 const s=state.value
 loading.value=true
 try{
  const data=[]
  for(const f of files)data.push({ext:f.name.split('.').pop()!.toLowerCase(),bytes:new Uint8Array(await f.arrayBuffer())})
  if(s.version!==state.value?.version||s.epoch!==state.value?.epoch)return
  const urls=await act('emotes',{op:'images',files:data})
  if(!urls)return
  if(target){target.value=urls[0];test(target)}
  else append(files.map((f,i)=>({value:urls[i],key:'#'+(f.name.replace(/\.[^.]+$/,'').replace(/^[#＃]+/,'').trim().slice(0,39)||'表情'),scale:48})))
  draft.value.emoOn=true
  if(!target)document.querySelector('.emote-editor .tester')?.scrollIntoView({block:'start'})
 }catch{MessagePlugin.error('无法读取图片，请重新选择')}
 finally{loading.value=false}
}
async function transfer(op:string){
 loading.value=true
 try{
  const result=await act('emotes',{op,count:items.value.length})
  if(!result)return
  if(op==='import'){append(result);MessagePlugin.info('已加入 '+result.length+' 个表情，检查后请保存')}
  else MessagePlugin.success('已导出表情包')
 }finally{loading.value=false}
}
async function saveAll(){
 if(issue.value){MessagePlugin.warning({content:issue.value,duration:1500});return}
 for(const x of items.value){normalize(x);x.key=tag(x.key);x.value=x.value.trim()}
 if(await commit('已保存 '+items.value.length+' 个表情')&&!matches.value)example.value=items.value[0]?.key||''
}
function simulate(){
 const id=state.value.rehearsal?.id
 if(id)void act('simulation',{id,op:'inject',kind:'danmaku',text:example.value.slice(0,120)})
}
</script>
<style scoped>
.emote-editor{container-type:inline-size}
small,.tester span,.drop span{color:var(--td-text-color-secondary);font-size:13px}
button{cursor:pointer;font:inherit}
button:disabled{cursor:default;opacity:.6}
.drop{display:grid;gap:4px;place-items:center;border:1px dashed var(--td-brand-color);background:var(--td-brand-color-light);color:var(--td-brand-color);border-radius:12px;padding:16px}
.drop:hover,.drop.drag{box-shadow:inset 0 0 0 1px var(--td-brand-color)}
.tester{display:grid;gap:9px;padding:12px;border-radius:12px;background:var(--td-bg-color-secondarycontainer)}
.problem,.tester .warn{color:var(--td-warning-color-active)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(322px,100%),1fr));gap:12px}
article{border-radius:12px;border:1px solid var(--td-component-stroke);padding:12px;display:grid;grid-template-columns:72px 1fr;align-items:center;gap:12px}
article.selected{border-color:var(--td-brand-color)}
.thumb{width:72px;height:72px;overflow:hidden;overflow-wrap:anywhere;border:0;border-radius:12px;background:var(--td-brand-color-light);color:var(--td-brand-color);padding:4px}
.thumb img{width:100%;height:100%;object-fit:contain}
.body{min-width:0;display:grid;gap:8px}
.body label,.actions{display:flex;align-items:center;gap:6px;white-space:nowrap;font-size:14px}
.actions{flex-wrap:wrap}
input{background:var(--td-bg-color-container);color:inherit;padding:5px;border:1px solid var(--td-component-stroke);border-radius:6px;font:inherit;box-sizing:border-box}
input:focus{outline:2px solid var(--td-brand-color)}
.tag{min-width:0;width:100%}
.external{grid-column:1/-1}
.actions button{border:0;background:none;padding:3px;color:var(--td-brand-color)}
input.number{width:76px;text-align:center}
</style>
