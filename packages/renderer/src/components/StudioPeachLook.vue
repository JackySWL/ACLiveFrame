<template>
 <div class="st-box pl">
  <div class="st-head">
   <h3>投桃外观</h3>
   <div class="st-row">
    <small role="status">{{dirty?'仅预览，尚未保存':'已应用'}}</small>
    <t-button variant="outline" :disabled="working||(!dirty&&!previous)" @click="dirty?revert():undo()">{{dirty?'撤销修改':'上次设置'}}</t-button>
    <t-button data-look-save :loading="busy" :disabled="uploading||!dirty" @click="commit('已应用投桃外观')">应用外观</t-button>
   </div>
  </div>
  <div class="pl-step"><b>1</b><strong>选一种投桃图</strong><small>只换投桃，普通礼物保留 A 站原图。</small></div>
  <div class="pl-modes">
   <button type="button" v-for="m in modes" :key="m.id" :data-peach-mode="m.id" :aria-pressed="look.mode===m.id"
     :disabled="working" @click="look.mode=m.id;restart++">
    <span><strong>{{m.name}}</strong><span v-if="look.mode===m.id"> ✓</span></span>
    <small>{{m.tip}}</small>
   </button>
  </div>
  <div class="pl-step">
   <b>2</b><strong>点一档看效果</strong>
   <small>{{look.mode==='custom'?'没选图的档位会使用经典桃子。':'按一条投桃消息的数量选图，连击合并后按合计数量显示。'}}</small>
  </div>
  <div class="pl-tiers">
   <div v-for="tier in tiers" :key="tier.n" class="pl-tier">
    <button type="button" :data-look-tier="tier.n" :aria-pressed="amount===tier.n" :style="{'--tone':tier.color}"
      :disabled="working" @click="amount=tier.n;restart++">
     <span class="pl-thumb">
      <img v-if="state.obs.base" :key="picture(tier)" :src="state.obs.base+picture(tier)" alt="" @error="failed(tier,$event)"/>
      <span v-if="amount===tier.n" class="pl-check" aria-label="已选">✓</span>
     </span>
     <strong>{{tier.n}} 桃</strong>
     <small>{{picture(tier)===classic(tier)?tier.label+' · ':''}}{{tier.range}}</small>
     <small v-if="look.mode==='custom'">{{!look.icons[tier.n]?'经典图':lost[look.icons[tier.n]]?'图片失效，请重选':'已选自定义图'}}</small>
    </button>
    <div v-if="look.mode==='custom'" class="pl-actions">
     <button type="button" :data-look-upload="tier.n" :disabled="working" @click="pick(tier.n)">{{look.icons[tier.n]?'换图':'上传图片'}}</button>
     <button v-if="look.icons[tier.n]" type="button" :data-look-reset="tier.n" :disabled="working" @click="reset(tier.n)">还原</button>
    </div>
   </div>
  </div>
  <input ref="file" type="file" hidden data-look-file accept=".png,.jpg,.jpeg,.webp,.gif" @change="upload"/>
  <small v-if="look.mode==='custom'">可选 PNG、JPG、WebP 或 GIF，单张最多 8 MB，边长不超过 2048 像素。推荐透明背景的正方形小图，只保存在这台电脑。</small>
  <div class="pl-step">
   <b>3</b><strong>预览后点「应用外观」</strong>
   <small>只用示例消息，不会发送弹幕，也不会计入统计。</small>
  </div>
  <div class="st-row">
   <template v-if="state.audiencePeach">
    <button type="button" v-for="(title,k) in {web:'观众画面',desktop:'主播桌面'}" :key="k" :data-look-side="k"
      class="diy-choice" :aria-pressed="side===k" @click="side=k;restart++">{{title}}</button>
   </template>
   <span>{{legacy?'一代或自定义布局':skin?.name}} · {{amount}} 桃</span>
   <label class="pl-motion"><input type="checkbox" data-look-motion :disabled="working" v-model="look.motion"/>播放投桃动效</label>
   <t-link theme="primary" data-look-replay @click="restart++">再看一次</t-link>
  </div>
  <small v-if="legacy">沿用原有布局。自定义图只替换已有的礼物图片组件。要看完整动效，请在「皮肤与挂件」选一款内置皮肤。</small>
  <small v-else-if="look.motion&&surface.skinMotion===false">这个画面已关闭动画，可到「皮肤与挂件」打开。</small>
  <StudioPreview src="danmaku" edit :local="side==='desktop'" encore-demo="peach" :encore-count="amount"
    :appearance="{peachLook:look}" :restart="restart" :height="legacy?220:155"/>
  <div class="pl-note">
   <span>{{state.audiencePeach?'两边共用这组投桃图，是否显示仍由各自的「投桃」开关决定。':'当前模式只在主播后台查看投桃。'}}{{state.audiencePeach&&!surface.showPeach?' 这个画面已隐藏投桃。':''}}</span>
   <div class="st-row">
    <t-link theme="primary" @click="$router.push('/live/danmu?tab=skin')">皮肤与挂件</t-link>
    <t-link theme="primary" @click="$router.push('/live/danmu?tab=feed')">实时弹幕</t-link>
   </div>
  </div>
  <details>
   <summary>投桃图和超级聊怎么区分？</summary>
   <div class="pl-help">
    <div><img v-if="state.obs.base" :src="state.obs.base+'/imgs/common/peach-tier2.png'" alt="66 桃经典图"/><span><strong>投桃消息</strong><br/>小青柠送出 66 桃，弹幕上就显示对应档位的桃子。</span></div>
    <div><b class="pl-pin">66 桃<br/>想听下一首！</b><span><strong>超级聊</strong><br/>达到你设的门槛才置顶。换投桃图不会改动触发条件和时长。</span></div>
   </div>
   <small>例如收到 100 桃会用 66 桃档的图，数量仍显示 100。第一个档位也用于不足 10 桃的消息。关闭动效会停止工具箱的动画，动图文件仍会自行播放。</small>
  </details>
 </div>
</template>
<script setup lang="ts">
import {computed,onBeforeUnmount,ref} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {act,assets,state} from '../stores/studio'
import {useStudioDraft,savedFields} from '../stores/studioDraft'
import StudioPreview from './StudioPreview.vue'
import {peachTiers as tiers,classic,peachArt,type Tier} from '../utils/peachArt'

const modes=[
 {id:'skin',name:'跟随皮肤',tip:'每套皮肤都有四档配图，换皮肤时一起换。'},
 {id:'classic',name:'始终用经典桃子',tip:'换到专属套装也保留一代的四张桃子。'},
 {id:'custom',name:'用自己的图片',tip:'每档都能单独换图，随时可以还原。'}
]
const {draft,dirty,busy,commit,revert,previous,undo}=useStudioDraft(()=>savedFields(['peachLook']))
const look=computed(()=>draft.value.peachLook)
const amount=ref(520),restart=ref(0),side=ref<'web'|'desktop'>(state.value.audiencePeach?'web':'desktop')
const surface=computed(()=>side.value==='desktop'&&state.value.config.local||state.value.config)
const skin=computed(()=>assets.value.skins.find((x:any)=>x.id===surface.value.skin))
const legacy=computed(()=>!surface.value.useBasicSkin&&!!(surface.value.css||state.value.config.widgets||side.value==='desktop'&&state.value.config.toolWidgets))
const lost=ref<Record<string,boolean>>({})
function picture(tier:Tier){
 return peachArt(tier,look.value,surface.value)
}
function failed(tier:Tier,e:Event){
 const img=e.target as HTMLImageElement,base=state.value.obs.base+classic(tier)
 if(img.src===base)return
 lost.value[picture(tier)]=true
 img.src=base
}
const file=ref<HTMLInputElement>(),uploading=ref(false),working=computed(()=>busy.value||uploading.value)
let disposed=false
onBeforeUnmount(()=>{disposed=true})
function reset(n:number){
 delete look.value.icons[n]
 amount.value=n;restart.value++
}
function pick(n:number){
 amount.value=n
 if(file.value){file.value.value='';file.value.click()}
}
async function upload(){
 const image=file.value?.files?.[0],n=amount.value,user=state.value
 if(!image||working.value)return
 const ext=/\.(png|jpe?g|webp|gif)$/i.exec(image.name)?.[1].toLowerCase()
 if(!ext||!image.size||image.size>8*1024*1024){MessagePlugin.warning('请选 8 MB 以内的 PNG、JPG、WebP 或 GIF 图片');return}
 const current=()=>!disposed&&user.version===state.value?.version&&user.epoch===state.value?.epoch
 uploading.value=true
 try{
  const bitmap=await createImageBitmap(image)
  const max=Math.max(bitmap.width,bitmap.height)
  bitmap.close()
  if(!current())return
  if(max>2048){MessagePlugin.warning('图片太大，请选宽高都不超过 2048 像素的图片');return}
  const bytes=new Uint8Array(await image.arrayBuffer())
  if(!current())return
  // The same worker as the emote editor verifies the file signature and stores
  // a UUID under /assets/. It never adds a keyword or updates emote settings.
  const paths=await act('emotes',{op:'images',files:[{ext,bytes}]})
  if(!current()||!paths?.[0])return
  look.value.icons[n]=paths[0]
  restart.value++
  MessagePlugin.success('已选 '+n+' 桃的图片，预览后请点「应用外观」')
 }catch{if(current())MessagePlugin.error('图片打不开，请换一张试试')}
 finally{uploading.value=false}
}
</script>
<style scoped>
.pl{container-type:inline-size;display:flex;flex-direction:column;gap:12px}
.pl small,.pl-note{font-size:12px;color:var(--td-text-color-secondary);line-height:1.6}
.pl-step,.pl-actions,.pl-note,.pl-motion,.pl-help>div{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pl-step>b{display:grid;place-items:center;width:22px;height:22px;background:var(--td-brand-color);color:white;border-radius:50%;font-size:13px}
.pl-modes,.pl-tiers,.pl-help{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.pl-tiers{grid-template-columns:repeat(4,minmax(0,1fr))}
.pl-modes button,.pl-tier>button{font:inherit;text-align:left;padding:10px 12px;display:flex;flex-direction:column;gap:4px;border:1px solid var(--td-border-level-1-color);border-radius:10px;background:var(--td-bg-color-container);color:inherit;cursor:pointer}
.pl button[aria-pressed="true"],.pl button:hover{background:var(--td-brand-color-light);border-color:var(--td-brand-color)}
.pl-tier>button{width:100%;align-items:center;padding:8px;text-align:center;gap:2px}
.pl-thumb{position:relative;width:100%;height:86px;border-radius:8px;background:radial-gradient(ellipse at bottom,color-mix(in srgb,var(--tone) 27%,transparent),transparent 77%),#252339;box-shadow:inset 0 -3px var(--tone);margin-bottom:5px}
.pl-thumb img{width:100%;height:100%;object-fit:contain;padding:4px 0 7px;box-sizing:border-box}
.pl-check{position:absolute;right:5px;top:5px;background:var(--td-brand-color);color:white;width:20px;height:20px;line-height:20px;border-radius:50%}
.pl-actions{justify-content:center;gap:5px;margin-top:5px}
.pl-actions button{font:inherit;font-size:13px;cursor:pointer;color:var(--td-brand-color);border:1px solid var(--td-border-level-1-color);background:var(--td-bg-color-container);border-radius:6px;padding:4px 9px}
.pl-note{justify-content:space-between}
.pl summary,.pl-motion{cursor:pointer;font-size:13px}
.pl-help{grid-template-columns:1fr 1fr;margin:10px 0}
.pl-help>div{padding:10px;border-radius:8px;background:var(--td-bg-color-secondarycontainer);font-size:13px}
.pl-help img{width:62px;height:62px;object-fit:contain}
.pl-help span{flex:1;min-width:130px}
.pl-pin{font-size:12px;background:linear-gradient(120deg,#9f3b0c,#ba5200);color:white;border-radius:8px;padding:6px}
@container (max-width:680px){.pl-modes,.pl-help{grid-template-columns:1fr}.pl-modes button{flex-direction:row;flex-wrap:wrap;align-items:baseline;gap:8px}.pl-tiers{grid-template-columns:1fr 1fr}}
</style>
