<template>
 <div class="lab" :class="{embedded:!standalone}" data-lab>
  <header class="head">
   <div><div class="eyebrow"><span class="dot"></span>ACLiveFrame　/　第七阶段</div>
    <h1>模拟直播 <small>仅本机</small></h1></div>
   <div class="safety">模拟观众 · 独立榜单 · 无需登录<br>不会开播、推流或向直播间发消息</div>
  </header>
  <div class="alert" v-if="problem||data.error" role="alert">{{problem||data.error}}</div>
  <section class="card controls">
   <p v-if="!standalone&&!active" class="hint" style="margin-bottom:12px"><b>先确认 OBS 没有推流或录制。</b>开始后，已有的工具箱挂件会切到模拟画面。结束模拟后自动恢复。无需连接 WebSocket。</p>
   <div v-if="active&&data.shared" class="row" style="margin-bottom:12px">
    <b>OBS 沿用原地址</b><span class="grow">换页也能继续彩排</span>
    <button v-for="link in shortcuts" :key="link[0]" @click="goPlugin(link[0])">{{link[1]}}</button>
   </div>
   <div class="row">
    <b class="status" :class="room?.status" data-status>{{labels[room?.status]||'等待开始'}}</b>
    <time>{{duration(room?.elapsed||0)}}</time>
    <select aria-label="模拟压力" v-model="preset" @change="changeLoad" :disabled="busy||active&&!running" data-preset>
     <option v-for="(opt,key) in modes" :value="key" :key="key">{{opt}}</option>
    </select>
    <span class="grow"></span>
    <button v-if="!active" class="primary" data-start :disabled="busy||!ready" @click="command('start',{preset,demo:preset!=='manual'})">{{room?'再模拟一场':'开始模拟'}}</button>
    <template v-else>
     <button v-if="running" data-pause @click="command('pause')">暂停</button>
     <button v-if="room.status==='paused'" class="primary" data-resume @click="command('resume')">继续模拟</button>
     <button v-if="running" data-drop @click="command('drop')">模拟掉线</button>
     <button v-if="room.status==='offline'" class="primary" data-recover @click="command('recover')">模拟重连</button>
     <button class="danger" data-abort @click="command('abort')">异常下播</button>
     <button class="primary" data-end @click="command('end')">结束模拟</button>
    </template>
   </div>
   <div class="metrics" v-if="room">
    <div v-for="pair in metrics" :key="pair[0]"><span>{{pair[0]}}</span><strong>{{pair[1]}}</strong></div>
   </div>
   <div v-if="room" class="hint strip">掉线 {{room.drops}} 次　重连 {{room.reconnects}} 次　中断 {{Math.floor(room.lostMs/1000)}} 秒
    <span v-if="room.status==='offline'">　输入已中断，模拟时钟继续计时。</span>
    <span v-else-if="!active">　{{data.shared?'模拟已结束，OBS 挂件已恢复，原地址可继续使用。':'场次已封存，临时模拟链接已失效。'}}开始新场会替换本场数据。</span>
    <span v-else>　{{room.rate? '自动生成观众事件，可随时切换压力。':'当前只接收手动模拟事件。'}}</span>
   </div>
   <p v-else class="hint">推荐先按「开始模拟」，再试一次掉线与重连。自动档开场会送入 10 条示例事件，手动档从零开始。</p>
  </section>
  <div v-if="room" class="columns">
   <section class="card console">
    <div class="row"><h2>模拟观众</h2><span class="grow"></span><button class="link" :disabled="!running" @click="command('demo')">演示一组事件</button></div>
    <form class="row" @submit.prevent="sendMessage">
     <input aria-label="模拟弹幕" class="grow" data-text placeholder="输入弹幕，也能试试投票@2" maxlength="120" v-model="message" :disabled="!running">
     <button :disabled="!running||!message.trim()" type="submit" data-send>模拟发送</button>
    </form>
    <div v-if="data.shared" class="row small">
      <input v-model="giftName" placeholder="礼物名称，例如星光" maxlength="40" aria-label="模拟礼物名称"/>
      <input v-model.number="giftCount" type="number" min="1" max="9999" aria-label="礼物数量" style="width:72px"/>
      <button :disabled="!running||busy" @click="command('inject',{kind:'gift',count:giftCount,text:giftName})">模拟送礼</button>
    </div>
    <div class="chips">
     <button v-for="item in actions" :key="item[0]" :data-action="item[0]" :disabled="!running||busy" @click="inject(item[0],item[2])">{{item[1]}}</button>
    </div>
    <div class="row small"><span>投桃</span><button v-for="n in [10,66,233,520]" :key="n" class="peach" :data-peach="n" :disabled="!running" @click="inject('peach',n)">{{n}} 桃</button></div>
    <div class="lines" data-lines>
     <div v-for="x in room.lines" :key="x.id" :class="{gift:x.kind==='gift'}"><span>{{x.name}}</span> {{x.text}}{{x.repeat>1?' × '+x.repeat:''}}</div>
     <p v-if="!room.lines.length">等待模拟观众的第一条消息</p>
    </div>
   </section>
   <section class="card screens" v-if="active">
    <div class="row"><h2>挂件预览</h2><span class="grow"></span>
     <button class="link" data-grid @click="grid=!grid">{{grid?'单个预览':'同时看 '+data.feeds.length+' 个'}}</button></div>
    <div class="row" v-if="!grid">
     <select class="grow" v-model="screen" @change="copied=false" aria-label="选择挂件" data-screen>
      <option v-for="(label,key) in availableNames" :key="key" :value="key">{{label}}</option>
     </select>
     <button :disabled="!feed" v-if="!grid" @click="copyURL">{{copied?'已复制':data.shared?'复制 OBS 地址':'复制模拟链接'}}</button>
    </div>
    <div class="grid" :class="{eight:grid}">
     <div v-for="f in visible" :key="f.key" class="screen">
      <iframe :src="f.preview" :data-overlay="f.key" :title="names[f.key]" referrerpolicy="no-referrer"></iframe>
      <span v-if="grid">{{names[f.key]}}</span>
     </div>
    </div>
    <p v-if="grid" class="hint">同时显示 {{data.feeds.length}} 路会增加电脑负担。自定义网页使用内置安全示例。</p>
    <p v-else-if="data.shared" class="hint">在 OBS 添加「浏览器」来源，粘贴地址即可。投票和抽奖共用一个挂件。旧版临时模拟链接请换成这里的地址。自定义网页使用安全示例。</p>
    <p v-else class="hint">可在 OBS 的独立测试场景添加浏览器来源。模拟链接仅本场有效。请勿放入正式场景。</p>
   </section>
   <section v-else class="card">
    <h2>本场事件明细</h2><div class="breakdown">
     <div v-for="(label,k) in eventNames" :key="k"><span>{{label}}</span><b>{{room.counts[k]}}</b></div>
    </div>
    <p>本场投桃前三名</p><p v-for="p in room.top.slice(0,3)" :key="p.key">{{p.nickname}}　{{p.peachCount}} 桃</p>
   </section>
  </div>
  <section v-if="room" class="card games">
   <div><h2>弹幕投票</h2>
    <p>{{room.vote?.title||'请到插件管理创建投票'}}</p>
    <div class="row"><button v-for="(option,i) in room.vote?.options" :key="option.name" :disabled="!running||!room.vote?.active" :data-vote="Number(i)+1" @click="inject('vote',Number(i)+1)">投{{option.name}} · {{option.votes}} 票</button></div>
   </div>
   <div><h2>{{room.draw?.prize||"抽奖"}} <small>{{room.draw?.total||0}} 人</small></h2>
    <p>{{room.draw?.active?'每位观众只能参加一次':room.draw?.winners.join('、')||(room.draw?'本轮无人中奖':'已取消开奖')}}</p>
    <div class="row"><button data-draw :disabled="!running||!room.draw?.active" @click="inject('draw')">参加</button>
    <button data-finish v-if="room.vote?.active||room.draw?.active||room.draw?.round" :disabled="!running" @click="command('finish')">开奖并结束投票</button>
    <button v-else data-round :disabled="!running" @click="command('round')">新一轮投票与抽奖</button></div>
   </div>
   <div><h2>点歌与歌回 <small>待唱 {{room.queue}} 首</small></h2><p>{{room.songs[0]||'只测试队列，不播放音乐'}}</p>
    <div class="row"><button data-song :disabled="!running" @click="inject('song')">模拟点歌</button><button data-sung :disabled="!running||!room.queue" @click="command('sung')">首曲已唱</button></div>
   </div>
  </section>
  <section class="card verification">
   <div class="row"><h2>自动验收</h2><span class="grow"></span>
    <template v-if="report?.state!=='working'">
     <button v-for="h in [0,8,24]" :key="h" :data-check="h" :disabled="!ready||busy" @click="command('check',{hours:h})">{{h?h+' 小时加速':'快速验收'}}</button>
    </template>
    <button v-else data-cancel @click="command('cancel')">取消验收</button>
   </div>
   <p class="hint">使用另一间模拟房，独立核对互动、掉线、跨日和多档压力。加速测试使用虚拟时钟，实际耗时另计。</p>
   <div v-if="report" class="result" :data-result="report.state">
    <b v-if="report.state==='working'">正在验收 · 已完成 {{report.checks.length}} 项 {{report.hours?' · '+duration(report.seconds*1000):''}}</b>
    <b v-else-if="report.state==='done'">{{report.checks.length}} 项通过　{{report.hours?report.hours+' 小时模拟 · '+number(report.total)+' 条事件 · ':''}}实际用时 {{(report.ms/1000).toFixed(2)}} 秒</b>
    <b v-else-if="report.state==='failed'" class="danger">未通过　{{report.reason}}</b>
    <b v-else>已取消验收</b>
    <details v-if="report.checks?.length"><summary>逐项结果</summary>
     <div v-for="c in report.checks" :key="c.title"><strong>✓ {{c.title}}</strong>　{{c.detail}}</div>
    </details>
   </div>
   <div class="row foot"><span class="hint">{{standalone?'退出后关闭本场。':'切换页面会继续模拟，请在正式开播前结束模拟。'}}导出的汇总不含弹幕正文和账号信息。</span><span class="grow"></span>
    <button v-if="room||report" data-export @click="save">导出汇总</button></div>
  </section>
 </div>
</template>
<script setup lang="ts">
import {computed,onMounted,onBeforeUnmount,ref,shallowRef} from 'vue'
const api=window as any
const standalone=!!api.offlineLab
const shortcuts=[['vote','自定义投票'],['draw','限时抽奖'],['tools','工具'],['songs','点歌与歌回']]
const giftName=ref('星光'),giftCount=ref(1)
function goPlugin(tab:string){window.location.hash='/plugins/management?tab='+tab}
const labels:Record<string,string>={running:'模拟中',paused:'已暂停',offline:'模拟掉线',ended:'正常结束',aborted:'异常结束'}
const modes={manual:'手动 · 10 人',quiet:'轻量 · 30 人 · 2 条/秒',normal:'日常 · 300 人 · 8 条/秒',busy:'热闹 · 3,000 人 · 40 条/秒',peak:'高峰 · 10,000 人 · 120 条/秒'}
const names:Record<string,string>={danmaku:'弹幕流',superChat:'超级聊',peachGoal:'投桃目标',peachLeaderboard:'投桃榜',interaction:'投票与抽奖',applets:'点歌与歌词',tools:'直播小工具',danmakuSelf:'自定义网页示例'}
const actions:[string,string,number?][]=[['enter','进入'],['leave','离开'],['like','点赞'],['follow','关注'],['banana','香蕉 × 3',3],['gift','礼物'],['shareLive','分享'],['joinClub','入团'],['richText','富文本']]
const eventNames={danmaku:'弹幕',enter:'进入',leave:'离开',like:'点赞',follow:'关注',peach:'投桃',banana:'香蕉',gift:'礼物',richText:'富文本',shareLive:'分享',joinClub:'入团',vote:'投票消息',draw:'抽奖消息',song:'点歌消息'}
const data=shallowRef<any>({feeds:[]}),room=computed(()=>data.value.room),report=computed(()=>data.value.report)
const availableNames=computed(()=>Object.fromEntries((data.value.feeds||[]).map((f:any)=>[f.key,names[f.key]])))
const problem=ref(''),message=ref(''),preset=ref('normal'),screen=ref('danmaku')
const ready=ref(false),busy=ref(false),grid=ref(false),copied=ref(false)
const active=computed(()=>['running','offline','paused'].includes(room.value?.status))
const running=computed(()=>room.value?.status==='running')
const feed=computed(()=>data.value.feeds.find((x:any)=>x.key===screen.value))
const visible=computed(()=>grid.value?data.value.feeds:feed.value?[feed.value]:[])
const number=(n:number)=>n.toLocaleString('zh-CN')
const metrics=computed(()=>{const r=room.value;return [['模拟在线',number(r.viewers)],['事件总量',number(r.total)],['点赞',number(r.counts.like)],['香蕉',number(r.bananas)],['普通礼物',number(r.gifts)],['本场投桃',number(r.peaches)],['今日目标',number(r.today)+' / '+r.target]]})
function duration(ms:number){
 const s=Math.floor(ms/1000)
 return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':')
}
let disposed=false,seq=0,poll:number,copyTimer:number
const call=(d:any)=>standalone?api.offlineLab.command(d):api.electronApi.studio('simulation',d)
async function command(op:string,d:any={}){
 if(disposed||busy.value)return false
 const token=++seq
 if(op!=='state'){busy.value=true;problem.value=''}
 try{
  const next=await call({id:room.value?.id,...d,op})
  if(token!==seq||disposed)return false
  data.value=next
  if(op==='start'||op==='end'||op==='abort'){message.value='';grid.value=false;copied.value=false}
  if(active.value)preset.value=next.room.preset
  ready.value=true
  return true
 }catch(e:any){
  if(token===seq)problem.value=String(e?.message||'模拟请求失败').split('Error: ').pop()||'访问模拟房间失败'
  return false
 }finally{
  if(op!=='state')busy.value=false
  if(token===seq&&!disposed&&(active.value||report.value?.state==='working'||!ready.value)){
   clearTimeout(poll);poll=window.setTimeout(()=>void command('state'),450)
  }
 }
}
function changeLoad(){if(running.value)void command('load',{preset:preset.value})}
function inject(kind:string,n=1){return command('inject',kind==='vote'?{kind,answer:n}:{kind,count:n})}
async function sendMessage(){
 if(message.value.trim()&&await command('inject',{kind:'danmaku',text:message.value.trim()}))message.value=''
}
async function copyURL(){
 try{
  await navigator.clipboard.writeText(feed.value.url)
  copied.value=true;clearTimeout(copyTimer);copyTimer=window.setTimeout(()=>copied.value=false,2000)
 }catch{problem.value='复制失败，请手动复制 '+feed.value.url}
}
function save(){
 const r=room.value
 const summary=r?{status:r.status,elapsed:r.elapsed,counts:r.counts,total:r.total,viewers:r.viewers,peaches:r.peaches,gifts:r.gifts,bananas:r.bananas,drops:r.drops,reconnects:r.reconnects,lostMs:r.lostMs,votes:r.vote?.options||[],participants:r.draw?.total,queue:r.queue}:null
 const json=JSON.stringify({mode:'离线模拟，不含平台实播验证',summary,checks:report.value},null,2)
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}))
 a.download='ACLiveFrame-模拟验收-'+Date.now()+'.json';a.click()
 window.setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
onMounted(()=>void command('state'))
onBeforeUnmount(()=>{
 disposed=true;clearTimeout(poll);clearTimeout(copyTimer)
 if(standalone)void call({op:'close'}).catch(()=>{})
})
</script>

<style scoped>
.lab{font-size:14px;color:#192e46;line-height:1.5;display:flex;flex-direction:column;gap:14px;font-variant-numeric:tabular-nums;--border:#dce4ed;--accent:#125bdd}
.lab.embedded{container-type:inline-size;flex:1;min-height:0;overflow:auto;padding:16px;background:#f4f6fa}
.lab *{box-sizing:border-box}
.lab>*{flex-shrink:0}
.head,.row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.head{justify-content:space-between;padding:2px 3px}
h1,h2,p{margin:0}
h1{font-size:25px;font-weight:700;letter-spacing:.5px}
h2{font-size:16px;font-weight:650}
.eyebrow,.safety{font-size:12px;color:#526883}
.eyebrow{font-weight:600;display:flex;gap:8px;align-items:center;color:#30587e}
.dot{width:10px;height:10px;border-radius:50%;background:#08a283;display:inline-block}
.safety{text-align:right}
.card{border:1px solid var(--border);padding:16px 18px;border-radius:12px;background:white;min-width:0;box-shadow:0 2px 4px #192e4604}
.grow{flex:1;min-width:0}
button,input,select{font:inherit;font-size:13px;color:inherit;height:33px;border:1px solid #cdd9e6;background:white;border-radius:6px;padding:0 12px;transition:border-color .12s}
input:focus,select:focus,button:focus-visible{outline:2px solid #4a8ff5;outline-offset:1px}
button,select{cursor:pointer}
button:hover:enabled{border-color:var(--accent);color:var(--accent);background:#f2f6ff}
:disabled{opacity:.5;cursor:default}
.primary,.primary:hover:enabled{background:var(--accent);border-color:var(--accent);color:white;font-weight:600;padding:0 20px}
.primary:hover:enabled{background:#104bc3}
.danger,.aborted,.offline{color:#af3d2b}
.link{padding:0;color:var(--accent);border:0;height:25px}
small,.status{font-size:12px;font-weight:600;background:#ecf2fb;color:#345886;border-radius:6px;padding:4px 9px;vertical-align:middle}
.running,h1 small{background:#dff7ee;color:#007559}
.offline,.aborted,.alert{color:#a13820;background:#fff3ee}
.alert{padding:12px;border-radius:8px}
time{font-size:17px;font-weight:600;letter-spacing:.7px;margin-right:12px}
.metrics{border-top:1px solid #edf0f5;margin-top:14px;padding:12px 0 0;display:grid;grid-template-columns:repeat(6,1fr) 1.6fr;gap:8px}
.metrics div{display:flex;flex-direction:column}
.metrics span,.hint,.lines p,.breakdown span{font-size:12px;color:#596e86}
.metrics strong{font-size:19px;font-weight:650}
.metrics div:nth-last-child(-n+2) strong,.gift{color:#af3564}
.hint{margin-top:9px}
.columns,.games,.grid,.chips,.breakdown{display:grid;gap:14px}
.columns{grid-template-columns:minmax(380px,.95fr) 1.05fr}
.console,.screens,.games>div{display:flex;flex-direction:column;gap:10px;min-width:0}
.chips{grid-template-columns:repeat(5,1fr);gap:6px}
.chips button,.small button{padding:0 6px;height:29px}
.small{font-size:13px}
.peach{color:#a7315c;background:#fff6f9;border-color:#f5d5e3}
.lines{border-radius:8px;background:#f6f8fb;overflow:auto;height:148px;font-size:13px;line-height:1.85;padding:7px 12px;overflow-wrap:anywhere}
.lines span{font-weight:600;color:#326596;margin-right:6px}
.grid{gap:6px;grid-template-columns:minmax(0,1fr);flex:1}
.grid.eight{grid-template-columns:repeat(2,minmax(0,1fr))}
.screen{position:relative;border-radius:7px;overflow:hidden;background:linear-gradient(120deg,#1a2942,#263653);min-height:218px}
.eight .screen{min-height:95px}
.screen span{position:absolute;left:0;top:0;padding:0 6px;font-size:10px;line-height:13px;color:white;background:#102036db;border-radius:0 0 5px 0;pointer-events:none}
iframe{display:block;width:100%;height:100%;border:0;position:absolute;inset:0}
.eight iframe{width:200%;height:200%;transform:scale(.5);transform-origin:top left}
.eight iframe[data-overlay="interaction"]{width:256%;height:256%;transform:scale(.39)}
.console .lines{flex:1 1 auto;min-height:120px;max-height:255px}
.screens .hint{margin-top:0}
.games{grid-template-columns:1fr 1.15fr 1fr}
.games>div:not(:last-child){border-right:1px solid var(--border)}
.games p{font-size:13px;color:#45607b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:94%}
.breakdown{grid-template-columns:repeat(2,1fr);margin:15px 0;gap:10px}
.breakdown div{display:flex;justify-content:space-between;background:#f6f8fb;border-radius:4px;padding:4px 10px}
.result{background:#f2f9f7;color:#08644e;border-radius:8px;margin-top:10px;padding:12px 16px}
details{font-size:13px;margin-top:8px;line-height:2;color:#355c62}
summary{cursor:pointer}
.foot{margin-top:12px;padding-top:10px;border-top:1px solid #edf0f5}
.foot .hint{margin-top:0}
@media(max-width:1020px){.card{padding:12px}.metrics strong{font-size:16px}.games button{padding:0 8px}.columns{grid-template-columns:1fr 1fr}.chips{grid-template-columns:repeat(4,1fr)}}
@container(max-width:740px){.columns,.games{grid-template-columns:1fr}.metrics{grid-template-columns:repeat(4,1fr)}}
@media(max-width:780px){.columns,.games{grid-template-columns:1fr}.metrics{grid-template-columns:repeat(4,1fr)}.safety{text-align:left}}
</style>
