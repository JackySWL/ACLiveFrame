<template>
  <div class="pc-card-editor">
    <div>
      <h3>桃花纪念签</h3>
      <p>连续达标 {{row.streak}} 个月，已点亮 {{row.card}} 月纪念。仅保存到本机，不含金额和 UID。</p>
      <label class="pc-card-phrase">频道寄语<input type="text" maxlength="36" v-model="message" placeholder="写一句感谢的话" /></label>
      <t-button variant="outline" :disabled="!ready" data-save-card @click="save">保存为图片</t-button>
      <p v-if="failed" role="alert">纪念签暂时无法绘制，请重新打开明细。</p>
    </div>
    <canvas ref="canvas" data-card width="1200" height="630" aria-label="纪念签预览"/>
  </div>
</template>
<script setup lang="ts">
import {ref,watch,onBeforeUnmount} from 'vue'
import {act} from '../stores/studio'
import {moon,markSource} from '../utils/clubArt'
import {isAsset,oneGlyph,chinaDate,type Tier} from '../../../../native/model/club'
import {MessagePlugin} from 'tdesign-vue-next'
const props=defineProps<{row:{name:string,earned:Tier,streak:number,card:number},first:number,demo:boolean,month:string}>()
const message=ref('谢谢你陪我看过这么多次花开。'),canvas=ref<HTMLCanvasElement>(),ready=ref(false),failed=ref(false)
const load=(src:string)=>new Promise<HTMLImageElement>((resolve,reject)=>{
 const img=new Image()
 img.onload=()=>resolve(img)
 img.onerror=reject
 img.src=src
})
let sky:HTMLImageElement|undefined,mark:HTMLImageElement|undefined,seq=0
function draw(){
 const ctx=canvas.value?.getContext('2d')
 if(!ctx||!sky)return
 const {name,earned,streak}=props.row
 ctx.drawImage(sky,0,0,1200,630)
 ctx.save()
 ctx.beginPath();ctx.roundRect(26,26,1148,578,34)
 ctx.lineWidth=2;ctx.strokeStyle='#ffe4bd88';ctx.stroke()
 const line=(s:string,x:number,y:number,size:number,color:string,bold=false,max=780)=>{
  ctx.fillStyle=color
  ctx.font=(bold?'700 ':'500 ')+size+'px "Microsoft YaHei UI","Microsoft YaHei",sans-serif'
  ctx.fillText(s,x,y,max)
 }
 line('桃  友  会     /     桃 花 纪 念 签'+(props.demo?'    ·    示例':''),82,99,27,'#ffe2c6',true)
 line(name,80,232,72,'#fffaf2',true,715)
 line('连续 '+streak+' 个月达标',83,307,42,'#ffd5de',true)
 if(mark){
   const sc=129/Math.max(1,mark.width,mark.height)
   ctx.drawImage(mark,142-sc*mark.width/2,409-sc*mark.height/2,sc*mark.width,sc*mark.height)
 }else line(oneGlyph(earned.icon)?earned.icon:'桃',91,441,90,'#ffd5de',true,108)
 line(earned.name,225,392,36,'#fff3df',true)
 line('首次记录达标于 '+chinaDate(props.first,false),225,444,27,'#ffe4df')
 line(message.value.trim()||'有你相伴，花开正好。',82,553,30,'#fff6e9',true,1025)
 ctx.restore();ready.value=true
}
watch(()=>[canvas.value,props.row.earned.icon,props.row.name,props.first,props.month,props.row.streak],async()=>{
 const ticket=++seq
 if(!canvas.value)return
 ready.value=false;failed.value=false
 try{
  const icon=props.row.earned.icon
  const data=isAsset(icon)?await act('club',{op:'iconData',asset:icon}):markSource(icon)
  const [a,b]=await Promise.all([load(moon),data?load(data).catch(()=>undefined):undefined])
  if(ticket!==seq)return
  sky=a;mark=b;draw()
 }catch{if(ticket===seq)failed.value=true}
},{immediate:true,flush:'post'})
watch(message,()=>{if(ready.value)draw()})
onBeforeUnmount(()=>{seq++})
function save(){
 const ticket=seq
 canvas.value?.toBlob(blob=>{
  if(seq!==ticket)return
  if(!blob){MessagePlugin.error('图片生成失败');return}
  const a=document.createElement('a'),url=URL.createObjectURL(blob)
  const who=props.row.name.replace(/[^\p{L}\p{N}_-]/gu,'').slice(0,16)
  a.href=url;a.download=(props.demo?'示例-':'')+'桃花纪念签-'+who+'-'+props.month+'.png'
  a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
 },'image/png')
}
</script>
