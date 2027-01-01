<template>
 <div class="s-preview" ref="box" :style="{background:'rgb('+shade+','+shade+','+shade+')'}">
  <iframe ref="frame" v-if="url" :src="url" title="本机挂件预览" @load="sync" :style="{width:(width||'100%')+(width?'px':''),height:(height||165)+'px',zoom:fit*zoom/100}"/>
  <span v-else>请先在系统设置中检查本机挂件端口</span>
 </div>
 <details v-if="edit" class="preview-options">
  <summary>调整预览背景与大小</summary>
  <div class="st-row"><label>亮度 <input type="range" min="10" max="245" v-model.number="shade"/></label>
   <label>大小 <input type="range" min="50" max="150" v-model.number="zoom"/> {{zoom}}%</label></div>
  <small>只影响这里的预览，不改变观众画面。</small>
 </details>
</template>
<script setup lang="ts">
import {ref,computed,watch,onMounted,onBeforeUnmount} from 'vue'
import {cfg,state,assets,copyObj,goal} from '../stores/studio'
import {tierFor,classic} from '../utils/peachArt'
const props=defineProps<{src:string,edit?:boolean,kind?:string,side?:string,width?:number,height?:number,rule?:any,example?:string,draft?:any,local?:boolean,appearance?:any,unit?:string,nextLevel?:number,board?:any,library?:any,rankExample?:boolean,goalExample?:boolean,multi?:boolean,hero?:boolean,encoreDemo?:string,encoreCount?:number,restart?:number|string}>()
const frame=ref<HTMLIFrameElement>(),shade=ref(48),zoom=ref(100)
const box=ref<HTMLElement>(),available=ref(0)
const fit=computed(()=>props.width&&available.value?Math.min(1,(available.value-2)/props.width):1)
let measure=0
const observer=new ResizeObserver(rows=>{
 const width=rows[0]?.contentRect.width
 if(!width||width===available.value)return
 cancelAnimationFrame(measure)
 measure=requestAnimationFrame(()=>{available.value=width;measure=0})
})
onMounted(()=>{if(box.value&&props.width){available.value=box.value.clientWidth;observer.observe(box.value)}})
onBeforeUnmount(()=>{observer.disconnect();cancelAnimationFrame(measure)})
const url=computed(()=>state.value?.obs.base?state.value.obs.base+'/obs/'+props.src+'?preview='+state.value.obs.previewKey+(props.edit?'&draft=1':'')+(props.local?'&desktop=1':''):'')
const map:Record<string,string>={1000:'danmaku',1001:'like',1002:'enter',1003:'follow',1005:'gift',1006:'richText',1007:'joinClub',1008:'shareLive'}
const previewStart=computed(()=>{void props.restart;return Date.now()})
const fixture=computed(()=>{
 if(!props.edit||!cfg.value||!assets.value)return
 const c=cfg.value,visual={...Object.fromEntries([...assets.value.fields,'board','showNext','emotes','emoOn','emoMax','peachLook'].map((k:string)=>[k,c[k]])),...(props.side==='toolWidgets'||props.local?c.local:null),...props.appearance}
 if(props.board)visual.board=props.board
 const type=props.kind||'1000',kind=map[type],s=assets.value.skins.find((x:any)=>x.id===visual.skin)||assets.value.skins[0]
 const line={name:'小桃同学',message:props.example||({gift:'送出 主页桃子 × 66',like:'点赞',enter:'进入直播间',follow:'关注了主播',richText:'欢迎新观众',joinClub:'加入守护团',shareLive:'分享了直播间'} as any)[kind]||'今天也要加油！',uid:'55',time:Date.now(),id:'demo',medal:'桃桃',medalOwner:'1',level:9,manager:true,count:66,pay:66,combo:2,avatar:'/imgs/common/peach.svg',giftIcon:'/imgs/common/peach-tier2.png',giftName:'主页桃子',kind}
 const rule=props.rule
 const unit=props.unit||'桃'
 const card=rule?{...line,name:'小桃同学',peach:unit==='桃',unit,amount:unit==='桃'?Math.ceil(rule.min):rule.min,next:props.nextLevel,end:previewStart.value+(rule.seconds||60)*1000,rule,content:props.example||rule.title||'谢谢你的支持！'}:null
 if(visual.useBasicSkin){
   if(s.encore&&visual.encoreSC!==false)visual.encore=s.id
   else if(!s.encore&&visual.skinSC===true)visual.pinSkin=s
 }
 const lines=props.multi?[
   {...line,name:'星光汽水',giftIcon:'',message:props.example||'晚上好，今天也来啦！'},
   {...line,name:'小桃同学',kind:'gift',message:'送出 甜甜圈 × 3',count:3,giftName:'甜甜圈',id:'gift',giftIcon:'/imgs/skin/present.svg'},
   {...line,name:'阿橙',giftIcon:'',id:'last',message:'这个颜色真好看！',level:0,manager:false}
 ]:[{...line,giftIcon:kind==='gift'?line.giftIcon:''}]
 let g:any
 if(props.src.startsWith('peach')){
   const s=goal.value
   const config=props.draft||s.config,target=Math.max(1,Number(config.target)||s.target)
   g={config,target,todayTotal:s.todayTotal,todayTop:s.todayTop,sessionTop:s.sessionTop,activeSession:s.activeSession}
   if(props.goalExample)g.todayTotal=Math.max(1,Math.round(target*.68))
   if(props.rankExample){
     const names=['小桃同学','星光汽水','蜜柑','一只云朵','夜航船','薄荷糖','柠檬茶','巧克力','小北','蓝鲸','早安夏天','白浪','青团','橘猫','晚风','灿灿','小棠','飞鸟','溪流','脆桃']
     const rows=names.map((nickname,i)=>({nickname,peachCount:[520,233,168,99,66,58,47,43,39,36,33,29,25,23,21,18,17,12,9,5][i],avatar:'/imgs/common/peach.svg'}))
     g.todayTop=rows;g.sessionTop=[...rows].map((x,i)=>({...x,nickname:names[(i+2)%names.length],peachCount:Math.ceil(x.peachCount*.72)}))
     g.todayTotal=rows.reduce((a,x)=>a+x.peachCount,0)
     g.activeSession={peachCount:g.sessionTop.reduce((a:number,x:any)=>a+x.peachCount,0)}
   }
 }
 if(visual.useBasicSkin&&!props.side)visual.css=''
 if(props.library)visual.css=props.library.css
 const source=props.library||c
 const widgets=visual.useBasicSkin&&!props.side?null:(props.side==='toolWidgets'||props.local?source.toolWidgets||source.widgets:source.widgets)
 if(props.encoreDemo){
   const subject=props.encoreDemo
   const bubble=(name:string,message:string,extra:any={})=>({...line,avatar:'',giftIcon:'',level:0,manager:false,combo:1,name,message,id:name+props.restart,...extra})
   const sample=bubble('晚风',s.encore?'这一首好好听！':'晚上好，今天也来啦！')
   const chat={...sample,message:props.example||sample.message}
   const gift=bubble('星星糖','送出 星愿瓶 × 5',{kind:'gift',giftName:'星愿瓶',giftIcon:'/imgs/skin/present.svg',count:5,combo:3})
   const n=props.encoreCount||520
   const gift2=bubble('小青柠','送出 主页桃子 × '+n,{kind:'gift',giftName:'主页桃子',giftIcon:classic(tierFor(n)),count:n,pay:n,peach:true})
   const rows=subject==='welcome'?[bubble('阿梨','进入直播间',{kind:'enter'}),bubble('星野','关注了主播',{kind:'follow'}),bubble('小夜曲','加入守护团',{kind:'joinClub'}),chat]:
      subject==='chat'?[chat]:subject==='gift'?[gift]:subject==='peach'?[gift2]:
      subject==='gifts'?[gift2,gift]:
      subject==='pin'?[]:s.encore?[chat,gift2]:[chat,gift,gift2]
   const demoPin=(peach:boolean)=>{
    const choices=props.draft||c
    const table=!peach&&choices.giftRules?.length?choices.giftRules:choices.rules||[]
    const amount=peach?n:Math.max(66,table[0]?.min||0)
    const rule=table.filter((item:any)=>item.min<=amount).at(-1)||{min:10,title:'谢谢你的支持',seconds:60,color:'#7b2659'}
    return {name:peach?'月亮邮差':'橘子汽水',peach,rule,unit:peach?'桃':c.scGiftMode==='count'?'件':'AC币',amount,end:previewStart.value+(rule.seconds||60)*1000,
     content:peach?(props.example||'想把今晚的星光都送给你！'):'这首歌很好听！',id:'pin'+peach+props.restart}
   }
   const pins=subject==='pin'?[demoPin(true),demoPin(false)]:subject==='all'&&s.encore?[demoPin(true)]:[]
   return {room:'1',visual,skin:s,lines:rows,widgets,types:{danmaku:1000,gift:1005,enter:1002,follow:1003,joinClub:1007},cards:pins,capsules:[]}
 }
 if(props.src==='superChat')return {room:'1',visual:{...visual,showNext:!!props.nextLevel},cards:card?[card]:[],capsules:card&&(props.appearance?.capsules??c.capsules)?[{...card,name:'星光汽水'}]:[]}
 return {room:'1',visual,goal:g,skin:s,lines,types:{[kind]:type,gift:'1005'},widgets,cards:[],capsules:[]}
})
function sync(){if(fixture.value&&frame.value?.contentWindow)frame.value.contentWindow.postMessage({fixture:copyObj(fixture.value)},state.value.obs.base)}
let scheduled=0
watch(fixture,()=>{
 if(!scheduled)scheduled=requestAnimationFrame(()=>{scheduled=0;sync()})
},{deep:true})
onBeforeUnmount(()=>cancelAnimationFrame(scheduled))
</script>
<style scoped>.preview-options{font-size:12px;color:var(--td-text-color-secondary)}.preview-options summary{cursor:pointer}.s-preview{border-radius:10px;overflow:auto;max-height:360px;display:flex;justify-content:safe center}.s-preview iframe{border:none;flex:none;display:block}</style>
