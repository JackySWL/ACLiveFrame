import {computed,ref,onBeforeUnmount,type ComputedRef} from 'vue'
import {onBeforeRouteLeave,onBeforeRouteUpdate} from 'vue-router'
import {DialogPlugin,MessagePlugin} from 'tdesign-vue-next'
import {act,cfg,copyObj,state} from './studio'

// Editors own a small draft. Applying it must never commit a half-written
// rule, unfinished custom page or unrelated input in another tab.
export function savedFields(keys:string[]){
 return copyObj(Object.fromEntries(keys.map(k=>[k,state.value.config[k]])))
}
export async function saveFields(fields:any){
 const ok=await act('config',{value:fields,partial:true})
 if(ok)for(const k of Object.keys(fields))cfg.value[k]=copyObj(state.value.config[k])
 return !!ok
}
export function guardChanges(dirty:ComputedRef<boolean>,busy:ReturnType<typeof ref<boolean>>){
 let open=false
 function discard(){
   if(busy.value||open)return false
   if(!dirty.value)return true
   return new Promise<boolean>(resolve=>{
     open=true
     let done=false
     const finish=(ok:boolean)=>{
       if(done)return
       done=true;open=false;dialog.destroy();resolve(ok)
     }
     const dialog=DialogPlugin.confirm({header:'还有修改没保存',body:'离开会放弃这次修改，正在使用的样式会保留。',
       confirmBtn:'放弃修改并离开',cancelBtn:'继续编辑',onConfirm:()=>finish(true),onClose:()=>finish(false),onCancel:()=>finish(false)})
   })
 }
 onBeforeRouteLeave(discard)
 onBeforeRouteUpdate((to,from)=>to.path===from.path&&to.query.tab===from.query.tab&&to.query.section===from.query.section&&to.query.edit===from.query.edit?true:discard())
}
export function useStudioDraft(read:()=>any,write:(v:any)=>Promise<boolean>=saveFields){
 const draft=ref<any>(read()),busy=ref(false),previous=ref<any>(null)
 const original=ref(JSON.stringify(draft.value))
 const dirty=computed(()=>JSON.stringify(draft.value)!==original.value)
 let disposed=false
 onBeforeUnmount(()=>{disposed=true})
 guardChanges(dirty,busy)
 function revert(){
   if(busy.value)return
   draft.value=JSON.parse(original.value)
 }
 function undo(){
   if(!busy.value&&previous.value)draft.value=copyObj(previous.value)
 }
 async function commit(message='已保存并应用'){
   if(busy.value)return false
   const sent=JSON.stringify(draft.value),source=state.value
   busy.value=true
   try{
     if(!await write(JSON.parse(sent))||disposed||source.version!==state.value?.version||source.epoch!==state.value?.epoch)return false
     const result=read()
     if(original.value!==JSON.stringify(result))previous.value=JSON.parse(original.value)
     original.value=JSON.stringify(result)
     if(JSON.stringify(draft.value)===sent)draft.value=result
     MessagePlugin.success({content:message,duration:1400})
     return true
   }finally{busy.value=false}
 }
 return {draft,dirty,previous,busy,revert,undo,commit}
}
