<template>
 <div class="st-box transfer">
  <div class="st-head">
   <div class="transfer-steps" aria-label="迁移进度">
    <span v-for="(title,i) in ['自动查找','核对内容','完成迁移']" :key="title" :class="{current:step===i,finished:step>i}"><b>{{step>i||complete?'✓':i+1}}</b>{{title}}</span>
   </div>
   <t-button variant="text" v-if="state.migrationTime" :disabled="!!busy || blocked" class="transfer-revert" :title="date(state.migrationTime)" @click="revert">恢复迁移前的设置</t-button>
  </div>
  <div v-if="!state.owner" class="guest st-row">
   <strong>当前是游客，导入只在游客排练中生效。</strong>
   <t-button theme="primary" class="transfer-login" @click="$router.push('/home?qrLogin=1&next=migrate')">登录主播账号再迁移</t-button>
  </div>
  <p v-else class="hint">当前账号 {{state.owner}} · 一代原文件不变，登录信息和推流密钥不会导入。</p>
  <p v-if="stateStale" role="alert" class="guest">暂时无法核对账号状态，请等待重新连接后再试。</p>
  <p v-if="live" class="guest">现在可以预览。请在下播并断开房间后导入。</p>
  <p v-if="!searched&&!busy">不用找文件夹。我们会在这台电脑上查找一代配置、备份和小程序，确认后才会导入。</p>
  <div v-if="busy" class="notice" role="status">{{busy}}</div>
  <div v-else-if="complete" class="notice done" role="status">
   <strong>{{complete}}</strong>
   <p>一代原文件已保留。请先退出一代，再核对皮肤和 OBS 挂件，避免两个工具箱占用同一端口。</p>
   <p v-if="!state.owner" class="guest">这次只改了游客排练。正式测试前，请登录主播账号后再迁移一次。</p>
   <p v-if="historyReady">本次只导入了偏好。需要投桃和场次记录，可在下方单独合并。</p>
   <div class="st-row">
    <t-button size="small" variant="outline" @click="$router.push('/live/danmu?tab=skin')">核对皮肤</t-button>
    <t-button size="small" variant="outline" @click="$router.push('/live/danmu?tab=sc')">设置超级聊</t-button>
    <t-button size="small" variant="outline" @click="$router.push('/live/danmu?tab=peach&section=ranks')">设置贡献榜</t-button>
    <t-button size="small" variant="outline" @click="$router.push('/live/danmu?tab=peach&section=history')">查看投桃记录</t-button>
    <t-button size="small" variant="outline" @click="$router.push('/live/room?tab=obs')">核对 OBS 挂件</t-button>
   </div>
  </div>
  <section v-else-if="catalog" aria-live="polite" class="notice">
   <template v-if="choice">
    <div class="source-line">
     <strong>已找到一代数据</strong>
     <span>将导入{{destination}}</span>
    </div>
    <div v-if="catalog.rows.length>1" class="choices">
     <label v-for="(s,i) in catalog.rows" :key="s.id" :title="s.location">
      <input type="radio" name="v1source" :value="s.id" v-model="chosen" @change="sourceChanged">
      <span>{{s.label}} · {{date(s.modified)}} {{i===0?'（推荐）':''}}<small v-if="s.hasHistory">含投桃或场次</small></span>
     </label>
    </div>
    <p v-else :title="choice.location">{{choice.label}} · 最后修改于 {{date(choice.modified)}}</p>
    <p class="hint" v-if="newerBackup">有备份比本机配置更新。换过电脑时，请核对上面的修改时间。</p>
    <label v-if="catalog.programs.length" class="apps">
     <input type="checkbox" v-model="includeApps" @change="autoPreview">
     同时添加我信任的一代小程序（{{program?.appCount}} 个，导入后手动启动）
    </label>
   </template>
   <template v-else-if="program">
    <strong>{{program.appCount?'找到了小程序，尚未找到一代设置':program.label}}</strong>
    <label class="apps"><input type="checkbox" v-model="includeApps" @change="autoPreview">添加我信任的小程序<span v-if="program.appCount">（{{program.appCount}} 个）</span>，导入后手动启动</label>
    <p>如需迁移偏好，请在一代点「配置备份」，下载后回来点「重新查找」。</p>
   </template>
   <template v-else>
    <strong>还没找到一代数据</strong>
    <p>在一代点「配置备份」，等备份下载完成，再回来点「重新查找」。换电脑时，把一代的 backup.zip 放在新电脑桌面也可以。</p>
   </template>
   <select v-if="catalog.programs.length>1&&(!choice||includeApps)" v-model="programId" aria-label="小程序来源" @change="autoPreview">
    <option v-for="p in catalog.programs" :key="p.id" :value="p.id">{{p.label}} · {{p.location}}</option>
   </select>
  </section>
  <section v-if="!busy&&preview" class="review" aria-live="polite">
   <template v-if="preview.canApply">
    <div class="review-title"><h3>核对导入内容</h3><span>{{preview.summary[0]}}</span></div>
    <div class="summary-pills"><span v-for="s in [...new Set(preview.summary.slice(1))]" :key="s">{{s}}</span></div>
   </template>
   <strong v-else>{{historyReady?'偏好无需更新。你可以只合并下面的记录。':'现有设置已保留，没有需要导入的变化。'}}</strong>
   <p v-if="web&&preview.canApply" class="guest">已允许导入自定义网页和高级 HTML，请确认备份来源可信。</p>
   <ul v-if="preview.notes.length"><li v-for="n in preview.notes" :key="n">{{n}}</li></ul>
   <p v-if="preview.canApply" class="hint">自动备份二代设置。{{overwrite?'允许覆盖一代有记录的偏好和同名小程序。':'保留已修改的偏好，合并名单和屏蔽词。'}}</p>
   <p v-if="expired&&preview.canApply" class="guest" role="alert">预览已过期。请点「重新预览」再核对一次。</p>
   <label class="history-opt" v-if="historyReady&&preview.canApply">
    <input type="checkbox" v-model="includeHistory" :disabled="blocked||expired" data-merge-history>
    <span>同时合并我的投桃与场次记录<small>请先确认属于自己。同一天保留二代计数，恢复偏好不会撤销统计合并。</small></span>
   </label>
  </section>
  <p v-if="!busy&&message" role="status" class="notice done">{{message}}</p>
  <p v-if="!busy&&issue" role="alert" class="guest">{{issue}}</p>
  <div v-if="!busy" class="st-row">
   <t-button v-if="expired&&preview?.canApply&&catalog" class="transfer-retry" @click="autoPreview">重新预览</t-button>
   <t-button v-else-if="preview?.canApply" :variant="state.owner?'base':'outline'" :disabled="blocked||expired" class="transfer-apply" @click="apply">{{includeHistory?'确认导入设置并合并记录':'确认导入'}}{{destination}}</t-button>
   <t-button :variant="preview?.canApply||complete?'outline':'base'" class="transfer-find" @click="discover">{{searched?'重新查找':'自动查找一代数据'}}</t-button>
   <t-button v-if="preview" variant="text" @click="cancel">取消</t-button>
  </div>
  <div v-if="!busy && historyReady&&!includeHistory" class="history">
   <span>{{preview?.canApply?'只想带回投桃与场次？':'重复日期保留二代已有计数。'}}</span>
   <t-button variant="outline" size="small" class="transfer-history" :disabled="blocked" @click="history">合并这份历史记录</t-button>
  </div>
  <details v-if="!busy" class="more">
   <summary>手动选择一代备份或文件夹 · 更多选项</summary>
   <p>换电脑时，在一代点「配置备份」，把 backup.zip 放到新电脑的桌面或下载文件夹，再点「重新查找」。</p>
   <div v-if="!complete" class="st-row">
    <label><input type="checkbox" v-model="overwrite" @change="optionsChanged"> 允许覆盖已有偏好和同名小程序</label>
    <label><input type="checkbox" v-model="web" @change="optionsChanged"> 包含可信网页和高级 HTML</label>
   </div>
   <div class="st-row">
    <t-button size="small" variant="outline" class="transfer-directory" @click="manual('directory')">选择一代数据文件夹</t-button>
    <t-button size="small" variant="outline" class="transfer-zip" @click="manual('zip')">选择一代备份 ZIP</t-button>
    <t-button size="small" variant="outline" @click="manual('apps')">批量添加小程序</t-button>
   </div>
   <p>手动导入时选择用户目录下的 acfun-live-toolbox，或一代安装目录里的 resources/app/applets。仅导入可信文件。不会迁移登录状态、推流路径或端口。</p>
  </details>
 </div>
</template>
<script setup lang="ts">
import {computed,ref,onBeforeUnmount,onMounted} from 'vue'
import {useRoute} from 'vue-router'
import {state,cfg,act,ask,now,stateStale} from '../stores/studio'
type Source={id:string,label:string,location:string,modified:number,hasHistory:boolean,historyIssue?:boolean,appCount:number}
type Catalog={rows:Source[],programs:Source[]}
type Preview={summary:string[],notes:string[],token:string,canApply:boolean,expiresAt:number,hasHistory:boolean,historyIssue?:boolean,manual?:Catalog}
const route=useRoute(),busy=ref(''),complete=ref(''),searched=ref(false)
const live=computed(()=>!!state.value?.liveId||!!state.value?.goal?.activeSession)
const blocked=computed(()=>live.value||stateStale.value)
const includeHistory=ref(false),historyDone=ref(false),issue=ref(''),message=ref('')
const web=ref(false),overwrite=ref(false),includeApps=ref(false),chosen=ref(''),programId=ref('')
const catalog=ref<Catalog|null>(null)
const preview=ref<Preview|null>(null)
const choice=computed(()=>catalog.value?.rows.find(x=>x.id===chosen.value))
const newerBackup=computed(()=>{const rows=catalog.value?.rows||[];return rows.some(x=>x.modified>(rows[0]?.modified||0))})
const program=computed(()=>catalog.value?.programs.find(x=>x.id===programId.value))
const historyReady=computed(()=>choice.value?.hasHistory&&!choice.value?.historyIssue&&!historyDone.value)
const step=computed(()=>complete.value?2:preview.value||choice.value||program.value?1:0)
const expired=computed(()=>!!preview.value&&preview.value.expiresAt<=now.value)
const destination=computed(()=>state.value?.owner?'到账号 '+state.value.owner:'到游客排练')
const date=(n:number)=>new Date(n).toLocaleString('zh-CN',{hour12:false})
const mountedFor={version:state.value.version,epoch:state.value.epoch}
let disposed=false,applying=false
function report(reason:string){if(!disposed)issue.value=reason}
function drop(){
 if((preview.value||busy.value)&&state.value?.version===mountedFor.version&&state.value.epoch===mountedFor.epoch)void act('migrationDrop')
 preview.value=null
}
function cancel(){
 drop();catalog.value=null;complete.value='';includeApps.value=false
 includeHistory.value=false;historyDone.value=false;issue.value='';message.value=''
 chosen.value='';programId.value=''
}
function choose(result:Catalog){
 catalog.value=result
 chosen.value=result.rows[0]?.id||''
 programId.value=result.programs[0]?.id||''
}
function review(p?:Preview){
 if(disposed)return
 if(p?.manual){
  choose(p.manual)
  includeApps.value=!!programId.value
 }
 if(choice.value&&p){
  choice.value.hasHistory=p.hasHistory
  choice.value.historyIssue=p.historyIssue
 }
 preview.value=p||null
 if(!p?.canApply||!historyReady.value)includeHistory.value=false
}
onBeforeUnmount(()=>{disposed=true;if(!applying)drop()})
onMounted(()=>{if(route.query.tab==='migrate'||route.query.migrate==='1')void discover()})
async function discover(){
 if(busy.value)return
 cancel();overwrite.value=false;web.value=false;busy.value='正在这台电脑上查找一代数据…';searched.value=true
 try{
  const result=await act('migrationFind',{},'',report)
  if(!result||disposed){issue.value||='查找未完成，可重新查找或在下方选择一代备份。';return}
  choose(result)
 }finally{busy.value=''}
 if(chosen.value||programId.value)await autoPreview()
}
function sourceChanged(){
 includeHistory.value=false;historyDone.value=false;web.value=false;overwrite.value=false
 includeApps.value=false;message.value=''
 void autoPreview()
}
async function autoPreview(){
 if(busy.value||disposed||!catalog.value)return
 complete.value='';issue.value='';drop()
 if(!chosen.value&&!includeApps.value)return
 busy.value='正在核对可迁移的内容…'
 try{
  const p=await act('migrationAuto',{id:chosen.value,apps:includeApps.value?programId.value:'',web:web.value,overwrite:overwrite.value},'',report)
  review(p)
  if(!p&&!disposed)issue.value||='无法预览，请先退出一代，再重新查找或改选其他备份。'
 }finally{busy.value=''}
}
function optionsChanged(){
 if(choice.value||program.value)void autoPreview()
 else drop()
}
async function manual(mode:string){
 if(busy.value)return
 if(catalog.value||preview.value){web.value=false;overwrite.value=false}
 cancel();busy.value='请选择一代文件…'
 try{
  const p=await act('migrationPreview',{mode,web:web.value,overwrite:overwrite.value},'',report)
  if(p)searched.value=true
  review(p)
 }finally{busy.value=''}
}
function apply(){
 const token=preview.value?.token
 if(!token||!preview.value?.canApply||busy.value||expired.value||blocked.value)return
 const merge=!!(includeHistory.value&&historyReady.value)
 const perform=async()=>{
  if(disposed||busy.value||preview.value?.token!==token||expired.value||blocked.value)return
  applying=true
  busy.value=merge?'正在备份并导入设置和历史记录…':'正在备份并导入设置…'
  issue.value='';message.value=''
  try{
   const ok=await act('migrationApply',{token,includeHistory:merge},'',report)
   if(!ok){issue.value||='导入未确认，请核对当前账号后重新查找。';return}
   complete.value=ok
   if(merge)historyDone.value=true
   overwrite.value=false;web.value=false
  }finally{applying=false;busy.value='';preview.value=null;includeHistory.value=false}
 }
 if(JSON.stringify(cfg.value)!==JSON.stringify(state.value.config)){
  ask('有改动还没保存。继续导入会放弃这些草稿，是否继续？',perform)
 }else void perform()
}
function history(){
 const id=chosen.value
 if(!id||blocked.value||!historyReady.value)return
 ask('确认这些投桃和场次记录属于你，并合并'+destination.value+'？合并前会保存统计备份。恢复偏好不会撤销统计合并。',async()=>{
  if(disposed||busy.value||chosen.value!==id||blocked.value||!historyReady.value)return
  busy.value='正在备份和合并历史…';issue.value=''
  try{
   const result=await act('migrationHistory',{id,confirm:true},'',report)
   if(!result){issue.value||='记录合并未确认，请检查投桃记录。';return}
   historyDone.value=true;includeHistory.value=false
   if(preview.value?.canApply&&!complete.value)message.value=result
   else{complete.value=[complete.value,result].filter(Boolean).join('。');preview.value=null}
  }finally{busy.value=''}
 })
}
function revert(){
 if(!state.value.migrationTime||busy.value||blocked.value)return
 ask('恢复最近一次迁移前的直播偏好和投桃目标？当前已保存的偏好会先备份。投桃数量与场次不变，未保存的草稿会丢失。',async()=>{
  if(disposed||busy.value||blocked.value)return
  cancel();busy.value='正在恢复设置…'
  try{message.value=await act('migrationUndo',{},'',report)||''}finally{busy.value=''}
 })
}
</script>
<style scoped>
.transfer-steps,.summary-pills,.review-title,.transfer-steps span{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.transfer-steps{gap:12px;margin:4px 0}
.transfer-steps span{font-size:14px;color:var(--td-text-color-secondary)}
.transfer-steps span:not(:last-child)::after{content:"";width:clamp(12px,3vw,40px);height:1px;background:var(--td-component-stroke);margin-left:4px}
.transfer-steps b{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;font-weight:600;font-size:13px;background:var(--td-bg-color-secondarycontainer)}
.transfer-steps .current{color:var(--td-brand-color);font-weight:600}
.transfer-steps .current b{background:var(--td-brand-color);color:#fff}
.transfer-steps .finished b{background:var(--td-success-color-1);color:var(--td-success-color-7)}
.review-title span{color:var(--td-text-color-secondary);font-size:13px}
.summary-pills{margin:8px 0;gap:6px}
.summary-pills span{background:var(--td-bg-color-secondarycontainer);border-radius:5px;padding:4px 8px;font-size:13px}
.summary-pills span::before{content:"✓";color:var(--td-success-color-7);margin-right:6px}
.history-opt{display:flex;gap:8px;align-items:baseline;cursor:pointer;line-height:1.6}
.history-opt input{flex-shrink:0}
.transfer small {display:block; font-size:12px; color:var(--td-text-color-secondary); font-weight:normal}
.choices small {display:inline; margin-left:8px;}
.history-opt {background:var(--td-bg-color-secondarycontainer);padding:10px 12px;border-radius:7px;font-weight:500}
.transfer p.hint {color:var(--td-text-color-secondary);font-size:13px}
.transfer [role=alert] {overflow-wrap:anywhere}
.transfer .more {border-top:1px solid var(--td-component-border);padding-top:12px;margin-top:14px}
.transfer .more summary{color:var(--td-brand-color);font-weight:500}
.transfer .st-row .t-button{max-width:100%}
.transfer .choices label {overflow-wrap:anywhere}
.transfer .choices input,.transfer .apps input {flex-shrink:0}
.transfer .review h3 {margin:0;font-size:15px}
.transfer .review {margin:16px 0 12px}
.transfer p.hint {margin:8px 0;line-height:1.6}
.transfer .guest.st-row {margin:12px 0;justify-content:space-between}
.transfer .source-line+ p {margin:4px 0 0}
.transfer .notice .apps {margin-top:8px}
.transfer .history-opt small {font-size:13px}
.transfer .st-head {gap:8px;flex-wrap:wrap}
.transfer .more summary{line-height:22px}
.transfer .history {margin:2px 0 10px}
.transfer .summary-pills:empty{display:none}
.transfer .st-row,.source-line,.history { display:flex; align-items:center; flex-wrap:wrap; gap:12px; margin:12px 0 }
.transfer .guest { color:var(--td-warning-color-7,var(--td-warning-color)) }
.notice { padding:14px 16px; border-radius:8px; background:var(--td-brand-color-light); overflow-wrap:anywhere }
.notice.done { background:var(--td-success-color-1) }
.notice p:last-child { margin-bottom:0 }
.source-line { margin:0; justify-content:space-between }
.choices { display:grid; gap:8px; margin-top:12px; max-height:144px; overflow:auto }
.choices label,.apps,.more label { cursor:pointer; display:flex; align-items:center; gap:6px }
.transfer input { accent-color:var(--td-brand-color); margin:0 }
.review { margin:12px 0; overflow-wrap:anywhere }
.review ul { max-height:100px; overflow:auto; padding-left:20px; margin:8px 0; color:var(--td-text-color-secondary) }
.history { color:var(--td-text-color-secondary); font-size:13px }
.more summary { color:var(--td-brand-color); cursor:pointer; font-size:13px }
.transfer select { max-width:100%; margin-top:10px }
</style>
