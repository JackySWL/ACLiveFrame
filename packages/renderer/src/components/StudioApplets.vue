<template>
 <t-card v-if="state&&cfg" size="small">
  <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
   <strong>本地小程序</strong>
   <t-button variant="outline" size="small" @click="files?.click()">导入小程序文件夹</t-button>
   <input ref="files" type="file" webkitdirectory multiple hidden @change="choose"/>
   <small>内置投票、抽奖和点歌等功能已放在上方标签页</small>
  </div>
  <p style="font-size:12px;color:var(--td-text-color-secondary)">只导入可信的 Vue 3 目录。支持相对路径组件、设置和 OBS 联动。发弹幕或复制前会请你确认。小程序不能读取登录凭据或调用旧版私有接口。</p>
  <div v-for="item in state.config.applets" :key="item.id" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px">
    <strong>{{item.name}}</strong>
    <span style="flex:1">{{item.description}}</span>
    <t-button size="small" :disabled="!state.obs.base||(item.liveOnly&&!state.liveId)" @click="start(item)">{{!item.multiple&&active.some(x=>x.id===item.id)?'停止':item.liveOnly&&!state.liveId?'直播中可用':'页面内启动'}}</t-button>
    <t-button size="small" v-if="item.obs" :disabled="!state.obs.base" variant="outline" @click="copy(state.obs.base+'/obs/danmakuSelf?applet='+item.id)">复制 OBS 地址</t-button>
    <t-button size="small" variant="text" @click="remove(item)">移除</t-button>
  </div>
  <div v-for="x in running" :key="x.key">
   <t-button variant="text" size="small" @click="active=active.filter(v=>v.key!==x.key)">关闭「{{x.name}}」</t-button>
   <iframe :data-applet="x.id" :src="x.url" title="本地小程序" referrerpolicy="no-referrer" style="display:block;border:0;background:#202631;width:100%;height:380px;margin-top:8px"/>
  </div>
 </t-card>
</template>
<script setup lang="ts">
import {computed,ref,watch,onMounted,onUnmounted} from 'vue'
import {MessagePlugin,DialogPlugin} from 'tdesign-vue-next'
import {state,cfg,copy,ask,save,act} from '../stores/studio'
import {readStudioFolder} from '../utils/studioFiles'
const files=ref<HTMLInputElement>(),active=ref<{id:string,key:string}[]>([])
watch(()=>[state.value?.version,state.value?.epoch],([v,e],prev)=>{if(v!==prev?.[0]||e!==prev?.[1])active.value=[]})
const running=computed(()=>active.value.flatMap(x=>{
 const s=state.value,app=s?.config?.applets?.find((v:any)=>v.id===x.id)
 if(!s?.obs.base||!app||app.liveOnly&&!s.liveId)return []
 return [{...x,name:app.name,url:s.obs.base+'/obs/danmakuSelf?applet='+app.id+'&panel=1&preview='+s.obs.previewKey}]
}))
function stop(id:string){active.value=active.value.filter(x=>x.id!==id)}
function start(item:any){
 if(!item.multiple&&active.value.some(x=>x.id===item.id))stop(item.id)
 else active.value.push({id:item.id,key:crypto.randomUUID()})
}
async function choose(e:Event){
 const picker=e.target as HTMLInputElement,list=Array.from(picker.files||[]),epoch=state.value.epoch,version=state.value.version
 picker.value=''
 if(!list.length)return
 try{
  const all=await readStudioFolder(list,true)
  const {'config.json':meta,'index.vue':main,'obs.vue':obs='',...extra}=all
  if(!meta||!main)throw Error('请选择含 config.json、index.vue 和可选 obs.vue 的小程序目录')
  const json=JSON.parse(meta.replace(/^\uFEFF/,''))
  if(epoch!==state.value?.epoch||version!==state.value?.version)return
  const name=String(json.name||'本地小程序').slice(0,60)
  const old=cfg.value.applets.find((x:any)=>x.name===name)
  const app={id:old?.id||crypto.randomUUID(),revision:Date.now(),name,description:String(json.description||'').slice(0,140),liveOnly:!!json.configurations?.liveOnly,multiple:!!json.configurations?.multiple,main,obs,files:extra,settings:old?.settings||{},folder:list[0].webkitRelativePath.split('/')[0]}
  ask('导入「'+app.name+'」？启动后可读取当前房间展示的消息。同名条目将被替换，保留设置和 OBS 地址。',async()=>{
   const next=cfg.value.applets.filter((x:any)=>x.name!==app.name)
   if(await save({...cfg.value,applets:[...next,app]}))stop(app.id)
  })
 }catch(err){MessagePlugin.error(err instanceof SyntaxError?'请检查 config.json 格式':String(err))}
}
function remove(item:any){
 ask('从当前账号移除「'+item.name+'」？',async()=>{if(await save({...cfg.value,applets:cfg.value.applets.filter((x:any)=>x.id!==item.id)}))stop(item.id)})
}
let pending=false
async function receive(e:MessageEvent){
 const s=state.value,r=e.data?.studioRequest
 if(!s?.obs.base||s.obs.base!==e.origin||typeof r?.id!=='string')return
 const frame=Array.from(document.querySelectorAll<HTMLIFrameElement>('iframe[data-applet]')).find(f=>f.contentWindow===e.source&&f.dataset.applet===e.data.applet)
 const app=s.config.applets.find((x:any)=>x.id===frame?.dataset.applet)
 if(!app||!frame)return
 const valid=()=>frame.isConnected&&frame.contentWindow===e.source&&state.value?.version===s.version&&state.value.epoch===s.epoch
 const answer=(value?:any,error?:string)=>{if(valid())frame.contentWindow?.postMessage({studioAnswer:{id:r.id,value,error}},e.origin)}
 if(r.type==='settings'){
  const ok=await act('appletSettings',{id:app.id,value:r.value})
  if(!ok||!valid())return answer(null,'设置未保存')
  // The panel may have been imported while a draft on a different tab was open.
  if(!cfg.value.applets.some((x:any)=>x.id===app.id))
    cfg.value.applets=JSON.parse(JSON.stringify(state.value.config.applets))
  const target=cfg.value.applets.find((x:any)=>x.id===app.id)
  if(target)target.settings=r.value
  answer(true)
 }else if(r.type==='gifts'){
  const gifts=s.owner&&s.liveId?await act('gifts',{details:true}):[]
  answer(gifts||[])
 }else if(['chat','copy'].includes(r.type)&&typeof r.value==='string'){
  const chat=r.type==='chat'
  if(pending||!r.value.trim()||r.value.length>(chat?200:4096)||chat&&(!s.owner||!s.liveId))return answer(null,'当前无法处理该请求')
  pending=true
  const dialog=DialogPlugin.confirm({header:app.name+(chat?' 请求发送弹幕到房间 '+s.room:' 请求复制文本'),body:r.value,
   onClose:()=>{pending=false;dialog.destroy();answer(null,'已取消')},
   onConfirm:async()=>{
    dialog.destroy()
    try{
     if(!valid()||s.liveId!==state.value.liveId)return answer(null,'房间已变化')
     if(chat){const sent=await act('send',{value:r.value});if(sent)answer(true);else answer(null,'发送失败')}
     else {await navigator.clipboard.writeText(r.value);answer(true)}
    }catch{answer(null,'操作失败')}finally{pending=false}
   }})
 }else answer(null,'不支持此请求')
}
onMounted(()=>window.addEventListener('message',receive))
onUnmounted(()=>window.removeEventListener('message',receive))
</script>
