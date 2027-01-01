import type { Topic } from './health'
import { reactive, watch } from 'vue'
import { state, act, refresh } from './studio'
import { MessagePlugin } from 'tdesign-vue-next'
export const choices=[
  {id:'obs',title:'横屏 OBS',desc:'游戏、歌回等横屏直播'},
  {id:'portrait',title:'竖屏 OBS',desc:'竖屏聊天或才艺直播'},
  {id:'manual',title:'手动推流',desc:'自己在 OBS 推流，无需连接控制服务'}
]
export const paces=[
  {id:'eco',title:'省资源',desc:'减少界面刷新和动画，适合边玩边播'},
  {id:'balanced',title:'均衡',desc:'沿用常规刷新速度'},
  {id:'fast',title:'优先响应',desc:'更快显示弹幕，可能增加占用'}
]
export const pilot=reactive({flow:'manual',simple:false,pace:'balanced',seen:false,open:false,tab:'guide',topic:'general' as Topic,last:0,undo:0})
const key=()=>'studio-v6:'+String(state.value?.owner||'guest')
export const preferences=()=>({simple:pilot.simple,flow:pilot.flow,pace:pilot.pace})
function load(data:any){
  pilot.flow=choices.some(x=>x.id===data?.flow)?data.flow:'manual'
  pilot.pace=paces.some(x=>x.id===data?.pace)?data.pace:'balanced'
  pilot.simple=data?.simple===true
}
export function openPilot(tab='guide',topic:Topic='general'){pilot.topic=topic;pilot.tab=tab;pilot.open=true}
let lookup=0
export async function marks(){
 const ticket=++lookup,s=state.value
 if(!s)return
 const result=await act('recovery',{op:'list'})
 if(ticket!==lookup||state.value?.version!==s.version||state.value?.epoch!==s.epoch)return
 pilot.last=result?.saved||0;pilot.undo=result?.undo||0
}
export async function recover(op:string){
 const snapshot=state.value
 if(!snapshot)return
 const result=await act('recovery',{op,ui:preferences()})
 if(!result||state.value?.version!==snapshot.version)return
 if(result.ui){load(result.ui);await refresh(true,true)}
 if(state.value?.version!==snapshot.version)return
 await marks()
 if(state.value?.version!==snapshot.version)return
 if(result.undoLocked)MessagePlugin.warning('已撤销，但旧记录被占用。重启后请勿再次撤销同一次恢复。')
 else MessagePlugin.success(op==='mark'?'已记住当前保存的设置':op==='undo'?'已撤销恢复':'已恢复上次正常设置')
 return true
}
export function installPilot(){
 watch(()=>state.value?.version,(version)=>{
   lookup++;pilot.open=false;pilot.last=pilot.undo=0
   if(version==null)return
   let data:any={}
   try{data=JSON.parse(localStorage.getItem(key())||'{}')}catch{}
   pilot.seen=data?.seen===true;load(data)
   void act('setPace',{pace:pilot.pace})
 },{immediate:true})
 watch(()=>[pilot.flow,pilot.simple,pilot.pace,pilot.seen],(_,old)=>{
   if(state.value?.version==null)return
   try{localStorage.setItem(key(),JSON.stringify({...preferences(),seen:pilot.seen}))}catch{MessagePlugin.warning('本次偏好仅在当前窗口生效')}
   if(old[2]!==pilot.pace)void act('setPace',{pace:pilot.pace})
 })
}
