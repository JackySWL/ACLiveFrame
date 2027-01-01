<template>
 <label class="pc-field">
  <span>欢迎语</span>
  <select ref="stylePicker" data-welcome-kind v-model="kind" :disabled="prefs.welcome==='off'">
   <option value="back">亲切 · 欢迎回来</option>
   <option value="grand">隆重 · 尊贵的会员</option>
   <option value="fun">轻松 · 来串门啦</option>
   <option value="custom">自定义 · 自己写一句</option>
  </select>
 </label>
 <div v-if="prefs.customWelcome&&prefs.welcome!=='off'" class="pc-write" data-welcome-editor>
  <div class="write-head">
   <label for="pc-who">欢迎谁</label>
   <select id="pc-who" v-model="which" data-welcome-target @change="preview">
    <option value="">所有等级共用</option>
    <option v-for="t in prefs.tiers" :key="t.id" :value="t.id">单独给{{t.name||'未命名'}}{{override(t.id)?' · 已设置':''}}</option>
   </select>
  </div>
  <div v-if="which&&!own" class="write-tip">暂时用通用欢迎语。改写后只对这个等级生效。</div>
  <div v-else-if="!which&&overrideCount===prefs.tiers.length" class="write-tip">每档都有单独的欢迎语。要用通用句子，先选一个等级，再点「跟随通用」。</div>
  <div v-else-if="!which&&overrideCount" class="write-tip">{{overrideCount}} 个等级有单独的欢迎语，修改通用句子不会覆盖它们。</div>
  <div class="write-box">
   <textarea aria-label="自定义欢迎语" data-welcome-text ref="field" v-model="line" rows="2"
    :aria-invalid="!!issue" aria-describedby="pc-write-tip" :maxlength="welcomeLimit*2"
    placeholder="写一句想对会员说的话" @focus="preview" @keydown.enter="onReturn" />
   <span :class="{invalid:issue}" data-welcome-count>{{length}} / {{welcomeLimit}}</span>
  </div>
  <div class="insert-row" id="pc-write-tip">
   <span>点一下插入</span>
   <button v-for="token in welcomeTokens" :key="token" type="button" :data-welcome-insert="token" :aria-label="'插入'+token"
    @mousedown.prevent @click="add(token)">＋{{token}}</button>
  </div>
  <p class="invalid" role="alert" v-if="issue">{{issue}}</p>
  <div v-if="!issue" class="write-demo" data-welcome-preview><strong>举例</strong><span>{{example}}</span></div>
  <div class="write-head write-tip">
   <span>{{which?'只在'+target.name+'入场时用':'没有单独设置的等级都会用这句'}}</span>
   <button type="button" v-if="which" class="pc-link" data-welcome-inherit :disabled="!own" @click="inherit">跟随通用</button>
   <button type="button" v-else class="pc-link" data-welcome-reset :disabled="line===welcomeSample" @click="reset">恢复示例</button>
  </div>
 </div>
</template>
<script setup lang="ts">
import {computed,nextTick,ref,watch} from 'vue'
import {memberWelcome,welcomeLineProblem,welcomeTokens,welcomeSample,welcomeLimit,type ClubPrefs,type Tier} from '../../../../native/model/club'
const props=defineProps<{prefs:ClubPrefs}>()
const emit=defineEmits<{preview:[tier:Tier]}>()
const field=ref<HTMLTextAreaElement>(),stylePicker=ref<HTMLSelectElement>()
const which=ref('')
const target=computed(()=>props.prefs.tiers.find(t=>t.id===which.value)||props.prefs.tiers.find(t=>!override(t.id))||props.prefs.tiers[0]!)
const override=(id:string)=>props.prefs.welcomeOverrides.find(line=>line.id===id)
const overrideCount=computed(()=>props.prefs.tiers.filter(t=>override(t.id)).length)
const own=computed(()=>which.value?override(which.value):undefined)
const preview=()=>emit('preview',target.value)
const kind=computed({
 get:()=>props.prefs.customWelcome?'custom' as const:props.prefs.phrase,
 set:(v:ClubPrefs['phrase']|'custom')=>{
  props.prefs.customWelcome=v==='custom'
  if(v!=='custom')props.prefs.phrase=v
  which.value='';preview()
  if(v==='custom')nextTick(()=>field.value?.select())
 }
})
const line=computed({
 get:()=>own.value?.text??props.prefs.welcomeMessage,
 set:(text:string)=>{
  if(!which.value)props.prefs.welcomeMessage=text
  else if(own.value)own.value.text=text
  else props.prefs.welcomeOverrides.push({id:which.value,text})
  preview()
 }
})
const length=computed(()=>Array.from(line.value).length)
const issue=computed(()=>welcomeLineProblem(line.value))
const example=computed(()=>memberWelcome(props.prefs,{id:which.value,name:target.value.name},'小满',3))
function add(token:string){
 const box=field.value
 if(!box)return
 const start=box.selectionStart,end=box.selectionEnd
 const tag='【'+token+'】'
 const next=line.value.slice(0,start)+tag+line.value.slice(end)
 if(next.length>welcomeLimit*2){box.focus();return}
 line.value=next
 void nextTick(()=>{box.focus();box.setSelectionRange(start+tag.length,start+tag.length)})
}
function inherit(){
 props.prefs.welcomeOverrides=props.prefs.welcomeOverrides.filter(v=>v.id!==which.value)
 preview()
}
function reset(){line.value=welcomeSample}
function onReturn(e:KeyboardEvent){if(!e.isComposing)e.preventDefault()}
async function focusWelcome(){
 const p=props.prefs
 if(p.customWelcome){
  const firstProblem=p.welcomeOverrides.find(v=>p.tiers.some(t=>t.id===v.id)&&welcomeLineProblem(v.text))
  if(welcomeLineProblem(p.welcomeMessage))which.value=''
  else if(firstProblem)which.value=firstProblem.id
 }
 await nextTick()
 const control=field.value||stylePicker.value
 const focus=control?.disabled?document.querySelector<HTMLElement>('[data-frequency]'):control
 focus?.scrollIntoView({block:'center',behavior:'instant'})
 focus?.focus({preventScroll:true})
}
defineExpose({focusWelcome})
watch(()=>props.prefs,()=>{which.value=''})
</script>
<style scoped>
.pc-write{border-radius:10px;border:1px solid var(--td-component-border);padding:12px;display:grid;grid-template-columns:minmax(0,1fr);gap:9px;min-width:0}
.write-head,.insert-row,.write-demo{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.write-head{justify-content:space-between}
.write-head select{max-width:74%}
.write-head label{font-weight:600}
.write-box{display:flex;align-items:flex-end;gap:4px;flex-direction:column;color:var(--td-text-color-secondary);font-size:12px;border:1px solid var(--td-component-border);border-radius:6px;padding:8px 10px 5px;box-sizing:border-box}
.write-box:focus-within{border-color:var(--td-brand-color);box-shadow:0 0 0 2px var(--td-brand-color-1)}
.write-box textarea{box-sizing:border-box;width:100%;min-height:46px;max-height:128px;padding:0;resize:vertical;background:none;outline:0;border:none;color:var(--td-text-color-primary);font:14px/1.65 'Microsoft YaHei',sans-serif;overflow-wrap:anywhere}
.insert-row button{border:none;border-radius:5px;background:var(--pc-action-bg,var(--td-brand-color-1));color:var(--pc-action-text,#064da8);font:inherit;padding:4px 6px;cursor:pointer}
.insert-row button:hover{background:var(--pc-action-hover,var(--td-brand-color-2))}
.insert-row,.write-tip{color:var(--td-text-color-secondary);font-size:13px;line-height:1.55}
.write-demo{background:var(--td-bg-color-secondarycontainer);padding:8px 10px;border-radius:7px;overflow-wrap:anywhere;font-size:14px;align-items:flex-start}
.write-demo span{flex:1;min-width:100px}
.write-demo strong{font-size:12px;line-height:22px;color:var(--td-text-color-secondary)}
.pc-write .invalid{color:var(--td-error-color);margin:0}
</style>
