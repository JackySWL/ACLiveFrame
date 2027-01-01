<template>
 <section class="st-box song-header">
  <div class="st-head">
   <strong>今天怎么播？</strong>
   <t-button data-song-guide size="small" variant="text" theme="primary" :aria-expanded="guide" @click="guide=!guide">{{guide?'收起指引':'第一次用？看图学点歌'}}</t-button>
  </div>
  <div class="modes">
   <button type="button" data-song-mode="sing" :aria-pressed="sing" @click="changeMode('sing')">
    <SongPicture kind="mic"/>
    <span>我自己唱<small>可清唱，也可放伴奏</small></span>
   </button>
   <button type="button" data-song-mode="music" :aria-pressed="!sing" @click="changeMode('music')">
    <SongPicture kind="disc"/>
    <span>播放音乐<small>优先放本地原唱</small></span>
   </button>
   <div class="accept">
    <label class="st-row"><t-switch data-song-accept :value="!!g.accept" @change="(enabled:boolean)=>game('accept',{enabled})"/><strong>接受观众点歌</strong></label>
    <small>{{g.accept?'观众发「'+state.config.songKeyword+'@歌名」':lab?'准备好就打开开关':'连接房间后打开开关'}}</small>
   </div>
  </div>
  <div class="st-head">
   <nav aria-label="点歌与歌回">
    <button type="button" v-for="(label,key) in tabs" :key="key" :data-song-tab="key" :aria-pressed="!guide&&tab===key" @click="tab=key;guide=false">{{label}}</button>
   </nav>
   <t-button variant="text" v-if="g.libraryOnly" theme="warning" @click="tab='library';guide=false">只收曲库内歌曲</t-button>
  </div>
 </section>
 <SongGuide v-if="guide" :keyword="state.config.songKeyword" :sing="sing" :lab="!!lab" @close="guide=false"/>
 <SongLibrary v-else-if="tab==='library'"/>
 <SongStats v-else-if="tab==='stats'"/>
 <section v-else-if="tab==='settings'&&lab" class="st-box">
  <h3>彩排中</h3>
  <p>结束模拟后可调整正式设置。</p>
 </section>
 <section v-else-if="tab==='settings'" class="st-box">
  <div class="st-head"><h3>点歌设置</h3><t-button data-song-save @click="savePreferences">保存点歌设置</t-button></div>
  <div class="st-fields">
   <label>弹幕口令<t-input v-model="cfg.songKeyword" placeholder="点歌"/></label>
   <label>每人冷却时间<t-input-number v-model="cfg.songCooldown" :min="0" :max="86400" suffix="秒"/></label>
   <label>队列上限<t-input-number v-model="cfg.queueMax" :min="1" :max="200"/></label>
  </div>
  <details class="preferences"><summary>屏蔽观众或歌名</summary>
  <div class="st-fields">
   <label>禁止点歌的 UID（每行一个）<t-textarea :value="cfg.songUsers.join('\n')" @change="(v:string)=>cfg.songUsers=v.split('\n')"/></label>
   <label>屏蔽歌名关键词（每行一个）<t-textarea :value="cfg.songWords.join('\n')" @change="(v:string)=>cfg.songWords=v.split('\n')"/></label>
  </div>
  </details>
  <details v-if="!sing" class="preferences"><summary>自动播放、点歌券及在线音乐服务</summary>
   <label>音乐服务地址（选填）<t-input v-model="cfg.songApi" clearable placeholder="兼容网易云音乐 API 的服务地址"/></label>
   <p>按歌名搜索、读取歌单、自动歌词和按编号播放都需要音乐服务。备用歌单仅用于播放，和个人曲库分开。</p>
   <div class="st-row">
    <t-checkbox v-model="cfg.songAuto">空闲时自动播放观众点歌</t-checkbox>
    <t-checkbox v-model="cfg.autoNext">自动播放下一首</t-checkbox>
    <t-checkbox v-model="cfg.randomIdle">队列播完后随机播放备用歌单</t-checkbox>
   </div>
   <div class="st-fields">
    <label>点歌礼物价值，0 免费<t-input-number v-model="cfg.songPrice" :min="0"/></label>
    <label>切歌冷却时间<t-input-number v-model="cfg.skipCooldown" :min="0" :max="7200" suffix="秒"/></label>
   </div>
   <div class="st-row"><t-checkbox v-model="cfg.skipSong">允许观众发送 @切歌@</t-checkbox><t-checkbox v-model="cfg.switchTicket">切到本人待播歌曲时消耗一张券</t-checkbox></div>
  </details>
  <details class="preferences"><summary>OBS 歌名与歌词外观</summary>
  <t-checkbox v-if="!sing" v-model="cfg.translation">优先使用翻译歌词</t-checkbox>
  <div class="st-fields">
   <label v-for="(label,k) in styleFields" :key="k">{{label}}
    <t-input-number v-if="['trackSize','lyricsSize','lyricStroke','trackStroke'].includes(k)" v-model="cfg[k]" :min="k==='lyricsSize'?10:0" :step="k.endsWith('Size')?1:0.5"/>
    <t-input v-else v-model="cfg[k]"/>
   </label>
  </div>
  </details>
  <details class="preferences"><summary>互动挂件背景及大小</summary>
  <p>以下背景和缩放设置会同步到投票、抽奖和直播工具挂件。</p>
  <div class="st-row"><t-input class="grow" v-model="cfg.gameBg" placeholder="背景图片链接" clearable/><t-button variant="outline" @click="gameImage">选择图片</t-button></div>
  <div class="st-row">不透明度<t-input-number v-model="cfg.gameOpacity" :min="10" :max="100" suffix="%"/>缩放<t-input-number v-model="cfg.gameZoom" :min="50" :max="300" suffix="%"/></div>
  </details>
 </section>
 <template v-else>
  <section class="st-box">
   <div v-if="!g.playing&&!waiting.length&&status==='待唱'" class="empty" data-song-empty>
    <SongPicture :kind="lab||sing||g.localCount?'chat':'folder'"/>
    <div class="grow">
     <strong>{{lab?'先试一条模拟点歌':sing?'想唱哪首？':g.localCount?'音乐已就绪':'先选一个音乐文件夹'}}</strong>
     <p>{{lab?'在页面上方输入歌名，点「模拟点歌」。':sing?'在下方输入歌名，或等观众点歌。':g.localCount?'输入歌名，工具箱会在 '+g.localCount+' 个本地音频里找歌。':'自动找原唱和伴奏，也可以先排歌。'}}</p>
    </div>
    <t-button v-if="!lab&&!g.localCount" data-local-choose :variant="sing?'outline':'base'" :loading="selecting" @click="chooseFolder">{{sing?'选伴奏文件夹':'选音乐文件夹'}}</t-button>
    <t-button v-if="sing||g.localCount||lab" variant="outline" @click="tab='library'">从曲库选歌</t-button>
   </div>
   <div v-else-if="g.playing" class="current">
    <div v-for="(x,i) in [g.playing,nextSong]" :key="i">
     <small>{{i?'下一首':sing?'正在唱':lab?'模拟播放':playback.src?'正在播放':'手动放歌 · 请在音乐软件里播放'}}</small>
     <b>{{x?.title||(i?'等待点歌':sing?'点「开唱」开始':'从队列选一首')}}</b>
     <small v-if="x?.users?.length">{{x.users.join('、')}}</small>
    </div>
   </div>
   <div v-if="g.playing" class="st-row">
    <t-button v-if="!sing&&!lab&&!playback.src" variant="outline" data-song-copy @click="copy(g.playing.title)">复制歌名</t-button>
    <t-button data-song-op="已唱" @click="endCurrent('已唱')">{{sing?'已唱':'已播完'}}</t-button>
    <t-button data-song-op="跳过" variant="outline" @click="endCurrent('跳过')">{{sing?'跳过':'跳过本曲'}}</t-button>
    <t-button v-if="sing" data-song-op="不会唱" variant="outline" @click="endCurrent('不会唱')">不会唱</t-button>
   </div>
   <div v-if="!lab&&playback.src" class="st-row">
    <t-button data-song-toggle @click="toggleSong">{{playback.active?'暂停':'继续播放'}}</t-button>
    <input class="grow seek" data-song-seek aria-label="播放进度" type="range" min="0" step="0.1" :value="playback.time" :max="playback.duration||1" :disabled="!playback.duration" @input="seek(($event.target as HTMLInputElement).valueAsNumber)"/>
    <small>{{duration(playback.time)}} / {{duration(playback.duration)}}</small>
    <span>音量</span><t-input-number v-model="musicVolume" :min="0" :max="100" suffix="%" :allow-input-over-limit="false"/>
   </div>
   <div class="st-row">
    <t-input class="grow" data-song-add-input v-model="title" :placeholder="byId?'歌曲编号':'输入歌名，例如 月亮来信'" @enter="add"/>
    <t-button data-song-add :disabled="!title.trim()" @click="add">加入{{waitingLabel}}</t-button>
    <t-button v-if="nextSong" data-song-random variant="outline" title="随机选一首放到队首，不会自动开唱" @click="pick">随机抽一首</t-button>
   </div>
   <p v-if="g.result&&!lab" role="status">{{g.result}}</p>
   <div v-if="g.songs.length" class="st-head">
    <nav aria-label="队列筛选">
     <button v-for="option in filters" type="button" :key="option" :aria-pressed="status===option" @click="status=option">{{statusLabel(option)}}{{option==='待唱'?' '+waiting.length:''}}</button>
    </nav>
    <t-button variant="text" size="small" @click="clear">清空本队列</t-button>
   </div>
   <p v-if="!songs.length&&status!=='待唱'">这里还没有歌。</p>
   <div v-else-if="songs.length" class="st-list">
    <div v-for="x in songs" :key="x.id" class="st-line queue-line" data-song-row>
     <span class="grow">
      <t-tag v-if="x.id===nextSong?.id&&waiting.length>1" size="small" theme="primary" variant="light">下一首</t-tag>
      <button type="button" class="track" title="复制歌名" @click="copy(x.title)">{{x.title}}</button>
      <t-tag v-if="x.outside" variant="light" theme="warning">库外</t-tag>
      <br/><small>{{x.users.join('、')}}</small>
      <small v-if="!lab&&x.localEdition&&x.localEdition!==x.title"> · {{x.localEdition}}</small>
       <small v-if="!lab&&x.localSong" data-local-song> · 原唱</small>
      <small v-if="!lab&&x.localBacking" data-local-backing> · 伴奏</small>
     </span>
     <div class="st-row">
      <t-button v-if="x.lookup&&!sing&&!lab" variant="outline" size="small" @click="search(x.title)">查歌</t-button>
      <template v-if="status==='待唱'&&!x.lookup">
       <t-button v-if="!lab&&(x.localAmbiguous||x.localChoice)" data-song-versions :variant="x.localAmbiguous?'base':'text'" @click="selectVersion(x)">{{versionFor===x.id?'收起':x.localAmbiguous?'选版本':'换版本'}}</t-button>
       <t-button v-if="sing||!x.localAmbiguous||x.localSong" data-song-play :variant="sing&&!lab&&x.localBacking?'outline':'base'" :title="!sing&&!lab&&!canPlay(x)?'只更新当前歌名，需自己操作音乐软件':''" @click="start(x)">{{sing?(!lab&&x.localBacking?'清唱':'开唱'):lab?'模拟播放':canPlay(x)?'播放':'手动放歌'}}</t-button>
       <t-button v-if="!lab&&x.localBacking" data-song-backing theme="primary" :variant="sing?'base':'outline'" @click="start(x,'backing')">{{sing?'伴奏开唱':'放伴奏'}}</t-button>
       
       <t-button v-if="!lab&&!canPlay(x)&&(!sing||!x.localBacking)" data-song-copy size="small" variant="text" theme="primary" title="复制后粘贴到音乐软件搜索" @click="copy(x.title)">复制歌名</t-button>
       <t-button data-song-op="跳过" variant="outline" @click="move(x,'跳过')">跳过</t-button>
       <t-button v-if="sing" data-song-op="不会唱" variant="outline" @click="move(x,'不会唱')">不会唱</t-button>
      </template>
      <t-button v-if="status!=='待唱'" data-song-op="待唱" variant="outline" @click="move(x,'待唱')">放回{{waitingLabel}}</t-button>
      <t-button data-song-more variant="text" size="small" :aria-expanded="more===x.id" @click="more=more===x.id?'':x.id">{{more===x.id?'收起':'更多'}}</t-button>
     </div>
     <div v-if="!lab&&versionFor===x.id" class="editions" data-version-list>
       <small>选择这次要用的文件，选好后再点播放。</small>
       <button type="button" data-version-candidate v-for="item in editions.slice(0,limit)" :key="item.id" @click="confirmVersion(x,item)">
        <strong>{{item.kind==='song'?'原唱':'伴奏'}}</strong> {{item.hint || [item.title,item.artist].filter(Boolean).join(' · ')}}
       </button>
       <t-button v-if="editions.length>limit" size="small" variant="text" @click="limit+=20">显示更多版本</t-button>
      </div>
      <div class="st-row extras" v-if="more===x.id">
      <small v-if="status==='待唱'">「{{statusLabel('不想唱')}}」会挡住这首歌的后续点歌。</small>
      <t-button v-if="status==='待唱'&&!lab&&sing&&x.localSong" data-song-local size="small" variant="outline" @click="start(x,'song')">放原唱</t-button>
      <t-button v-for="op in actions" :key="op" :data-song-op="op" size="small" variant="outline" @click="move(x,op)">{{statusLabel(op)}}</t-button>
     </div>
    </div>
   </div>
   <details>
    <summary>点歌口令 · {{state.config.songKeyword}}@歌名</summary>
    <div class="st-row">
     <t-button variant="outline" @click="copy(state.config.songKeyword+'@歌名')">复制口令</t-button>
     <t-button variant="outline" :disabled="!!lab||!g.accept" @click="feedback">{{g.feedback?'停止公开反馈':'开启点歌弹幕反馈'}}</t-button>
    </div>
   </details>
   <details v-if="!sing&&!lab&&(state.config.songApi||state.config.playlist.length)" :open="!!results.length||!!g.matches?.length">
    <summary>更多 · 在线查歌、编号和备用歌单</summary>
    <div class="st-row"><t-input class="grow" v-model="title" placeholder="歌名、音频直链或歌单 ID" @enter="add"/><t-checkbox v-model="byId">按编号</t-checkbox><t-button variant="outline" :disabled="!title.trim()" @click="add">加入待播</t-button><t-button variant="outline" :disabled="!title.trim()||loading" @click="search(title)">搜索</t-button><t-button variant="outline" :disabled="!title.trim()||loading" @click="search(title,'list')">读取歌单</t-button></div>
    <p>观众可发「编号点歌@歌曲ID」或「查歌@歌名」。已保存 {{state.config.playlist.length}} 首备用歌单。</p>
    <div class="st-row">
     <t-button variant="outline" size="small" :disabled="!results.length" @click="saveList">将读取结果存为备用歌单</t-button>
     <t-button variant="outline" size="small" :disabled="!state.config.playlist.length" @click="randomTrack">随机播放一首</t-button>
    </div>
    <div v-if="g.matches?.length" class="st-list"><div v-for="(x,i) in g.matches" :key="x.id" class="st-line"><span class="grow">{{Number(i)+1}}　{{x.title}} · {{x.artist}} · {{x.id}}</span><t-button size="small" variant="outline" @click="enqueue(x)">加入</t-button></div></div>
    <div v-if="results.length" class="st-list">
     <div class="st-head"><t-button @click="addAll">全部加入</t-button><t-button variant="text" @click="results=[]">收起</t-button></div>
     <div v-for="x in results" :key="x.id" class="st-line"><span class="grow">{{x.title}} · {{x.artist}}</span><t-button size="small" variant="outline" @click="enqueue(x)">加入</t-button></div>
    </div>
   </details>
  </section>
  <MusicClients v-if="!sing&&!lab"/>
  <details class="st-box extra-panel" data-song-obs>
   <summary>OBS 显示歌名和歌词</summary>
   <div class="st-head">
    <strong>显示当前与下一首</strong>
    <label class="st-row"><t-switch data-song-show-requester :value="!!g.showRequester" @change="(enabled:boolean)=>game('showRequester',{enabled})"/>显示点歌人昵称</label>
   </div>
   <details><summary>手动更新歌词或提示</summary>
   <div class="st-row"><t-input class="grow" v-model="lyric" placeholder="输入当前歌词或提示，留空可清除"/><t-button variant="outline" @click="game('lyrics',{value:lyric})">更新字幕</t-button></div>
   <p v-if="g.lyrics">{{g.lyrics}}</p>
   </details>
   <StudioLink name="点歌与歌词" src="applets"/>
  </details>
  <details class="st-box extra-panel" data-member-encore :open="!!(encore&&!lab&&state.club.encore.length&&!state.club.chosen)">
   <summary>桃友返场 · {{lab?'彩排中':encore?'已开启':'未开启'}}</summary>
   <div class="st-head">
    <div class="st-row"><t-tag :theme="encore?'success':'default'" variant="light">{{lab?'彩排中':encore?'已开启':'未开启'}}</t-tag></div>
    <t-button variant="text" theme="primary" size="small" @click="$router.push('/live/peach-club?tab=perks')">设置会员福利</t-button>
   </div>
   <p v-if="lab">模拟不读取会员的真实返场请求。</p>
   <template v-else-if="encore">
    <p>会员发送「返场@歌名」，每人每场一次。主播任选一首加到队尾，不耗点歌券。</p>
    <p v-if="state.club.chosen">本场已选「{{state.club.chosen}}」。</p>
    <p v-else-if="!g.accept||!state.club.session">{{!g.accept?'请先打开上面的「接受观众点歌」。':'正在等本场直播连接。'}}</p>
    <p v-else-if="!state.club.encore.length">等待会员推荐，普通点歌不受影响。</p>
    <div v-else class="st-list">
     <div class="st-line" v-for="x in state.club.encore" :key="x.uid"><t-tag>{{x.tier}}</t-tag><span class="grow">{{x.name}} 推荐「{{x.title}}」</span><t-button size="small" variant="outline" data-choose-encore @click="ask('本场只能选一首。将「'+x.title+'」放到队尾？',()=>game('clubEncore',{uid:x.uid}))">选作返场</t-button></div>
    </div>
   </template>
  </details>
 </template>
</template>
<script setup lang="ts">
import {ref,shallowRef,computed,watch,onBeforeUnmount} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {act,game,cfg,state,ask,copy,copyObj,randomTrack,playback,playSong,toggleSong,seek,finishSong,musicVolume,playLocal,localMusic} from '../stores/studio'
import StudioLink from './StudioLink.vue'
import SongLibrary from './SongLibrary.vue'
import SongStats from './SongStats.vue'
import SongGuide from './SongGuide.vue'
import SongPicture from './SongPicture.vue'
import MusicClients from './MusicClients.vue'

const tabs={desk:'点歌台',library:'个人曲库',stats:'本场点歌统计',settings:'点歌设置'}
const tab=ref<keyof typeof tabs>('desk'),guide=ref(false)
const lab=computed(()=>state.value.rehearsal)
const g=computed(()=>lab.value?.games||state.value.games)
const sing=computed(()=>g.value.songMode==='sing')
const waitingLabel=computed(()=>sing.value?'待唱':'待播')
const encore=computed(()=>state.value.config.club.encore&&state.value.club?.here)
const status=ref('待唱'),title=ref(''),lyric=ref(''),byId=ref(false)
const filters=computed(()=>sing.value?['待唱','已唱','跳过','不会唱','不想唱']:['待唱','已唱','跳过','不想唱'])
const actions=computed(()=>status.value==='待唱'?['置顶','已唱','不想唱','删除']:['删除'])
const more=ref(''),selecting=ref(false)
const versionFor=ref(''),editions=shallowRef<any[]>([]),limit=ref(20)
watch([status,sing,tab,()=>g.value.localRev,()=>state.value.epoch,()=>lab.value?.id],()=>{versionFor.value='';editions.value=[]})
async function selectVersion(song:any){
 if(lab.value||versionFor.value===song.id){versionFor.value='';return}
 versionFor.value=song.id;limit.value=20;editions.value=[]
 const versions=await act('localMusic',{op:'versions',songId:song.id})
 if(versionFor.value!==song.id||disposed)return
 if(!versions?.length){versionFor.value='';return}
 editions.value=versions
}
async function confirmVersion(song:any,item:any){
 if(lab.value||versionFor.value!==song.id)return
 if(await game('localVersion',{songId:song.id,id:item.id}))versionFor.value=''
}
watch(status,()=>more.value='')
watch(()=>g.value.songs.length,n=>{if(!n)status.value='待唱'})
const waiting=computed(()=>g.value.songs.filter((s:any)=>s.id!==g.value.playing?.id&&s.status==='待唱'))
const nextSong=computed(()=>waiting.value.find((s:any)=>!s.lookup))
const songs=computed(()=>status.value==='待唱'?waiting.value:g.value.songs.filter((s:any)=>s.status===status.value))
function statusLabel(value:string){
 const map:Record<string,string>={待唱:'待播',已唱:'已播',不想唱:'不想播'}
 return sing.value?value:map[value]||value
}
const results=ref<any[]>([]),loading=ref(false)
let generation=0,disposed=false
onBeforeUnmount(()=>{disposed=true;generation++})
watch(sing,()=>{
 generation++
 loading.value=false;results.value=[];byId.value=false
 status.value='待唱';title.value='';lyric.value='';more.value=''
})
function duration(seconds:number){
 const n=Math.max(0,Math.floor(seconds||0))
 return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
}
function changeMode(mode:string){
 if((mode==='sing')===sing.value)return
 const run=()=>game('songMode',{mode})
 if(g.value.playing||g.value.accept)ask('切换后暂停接收点歌和公开反馈，当前歌曲放回原队列。两边队列分别保留，切换后请重新开启接收。',run)
 else void run()
}
async function chooseFolder(){
 if(lab.value||selecting.value)return
 selecting.value=true
 try{
  const result=await localMusic('choose')
  if(disposed||!result)return
  if(!result.count)MessagePlugin.warning('未找到可用音频，请换一个音乐文件夹。')
  else MessagePlugin.success('找到了 '+result.count+' 个音频，可在个人曲库中加入歌名。')
  tab.value='library'
 }finally{selecting.value=false}
}
function canPlay(x:any){return (!!x.localSong&&!x.trackId)||(!sing.value&&((!!state.value.config.songApi&&!x.localAmbiguous)||(!x.viewer&&/^https?:\/\//.test(x.title))))}
function start(x:any,kind?:'song'|'backing'){
 const run=()=>{
  if(kind&&!lab.value)return playLocal(x,kind)
  if(!lab.value&&!sing.value&&!canPlay(x))return game('song',{id:x.id,op:'播放'})
  return lab.value||sing.value?game('song',{id:x.id,op:'播放'}):playSong(x,x.trackId)
 }
 if(g.value.playing)ask('当前歌曲会放回队列。现在切换到「'+x.title+'」？',run)
 else void run()
}
function endCurrent(op:string){
 const id=g.value.playing?.id
 if(!id)return
 if(lab.value||sing.value||!playback.value.src)void game('song',{id,op})
 else void finishSong(id,undefined,op==='跳过')
}
async function move(x:any,op:string){
 if(await game('song',{id:x.id,op})&&op==='待唱')status.value='待唱'
}
async function pick(){
 if(await game('randomWaiting')){
  status.value='待唱'
  if(nextSong.value)MessagePlugin.success('下一首 · '+nextSong.value.title)
 }
}
function clear(){
 const warning=sing.value?'':'同时会清空本场音乐点歌券。'
 ask('清空当前模式的队列和处理列表？'+warning+'另一模式的队列、个人曲库和本场统计都会保留。',()=>game('clearSongs'))
}
function feedback(){
 if(lab.value)return
 if(g.value.feedback)void game('feedback',{enabled:false})
 else ask('用当前二代账号向当前房间公开回复点歌结果？关闭点歌或切换房间后停止。',()=>game('feedback',{enabled:true}))
}
async function enqueue(track:any){
 const result=await game('addSong',track)
 if(result===false)MessagePlugin.warning('没有加入，请检查是否已在队列、达到上限或在不想唱列表。')
 if(result)status.value='待唱'
 return result
}
async function add(){
 const q=title.value.trim(),number=byId.value&&!sing.value
 if(!q)return
 if(q.length>120){MessagePlugin.warning('歌名或链接最长 120 字，请缩短后再试');return}
 if(number&&!/^[1-9]\d{0,19}$/.test(q)){MessagePlugin.warning('请填写数字歌曲编号');return}
 if(await enqueue({title:q,number,id:number?q:''})&&title.value.trim()===q)title.value=''
}
async function search(value:string,cmd='search'){
 if(sing.value||lab.value||loading.value)return
 if(!state.value.config.songApi){MessagePlugin.warning('请先到「点歌设置」填写并保存音乐服务地址');return}
 const request=++generation
 loading.value=true
 try{
  const r=await act('music',{cmd,value:value.trim()})
  if(request!==generation)return
  results.value=r||[]
  if(r&&!r.length)MessagePlugin.info('没有找到歌曲')
 }finally{if(request===generation)loading.value=false}
}
async function addAll(){
 const before=waiting.value.length
 if(!await game('addList',{items:results.value}))return
 const added=Math.max(0,waiting.value.length-before)
 MessagePlugin.info('新增 '+added+' 首。重复、拒唱或超出队列上限的歌曲不会重复加入。')
 if(added){status.value='待唱';results.value=[]}
}
const styleFields={trackSize:'歌名字号',trackColor:'歌名颜色',trackOutline:'歌名轮廓',trackStroke:'歌名描边宽度',lyricsSize:'歌词字号',lyricsColor:'歌词颜色',lyricOutline:'歌词轮廓',lyricStroke:'歌词描边宽度'}
async function saveFields(value:Record<string,any>,message:string){
 if(lab.value||disposed)return
 if(await act('config',{value,partial:true},message)&&!disposed){
  for(const k of Object.keys(value))cfg.value[k]=copyObj(state.value.config[k])
 }
}
async function gameImage(){
 const link=await act('asset',{kind:'image'})
 if(link&&!disposed)cfg.value.gameBg=link
}
function savePreferences(){
 const keys=['songKeyword','songCooldown','queueMax','songUsers','songWords','gameBg','gameOpacity','gameZoom',...Object.keys(styleFields)]
 if(!sing.value)keys.push('songApi','songPrice','skipCooldown','skipSong','switchTicket','songAuto','autoNext','randomIdle','translation')
 void saveFields(Object.fromEntries(keys.map(k=>[k,cfg.value[k]])),'点歌设置已保存')
}
function saveList(){
 const playlist=copyObj(results.value)
 if(!playlist.length)return
 const run=()=>saveFields({playlist},'备用歌单已保存')
 if(state.value.config.playlist.length)ask('用本次读取结果替换已有的备用歌单？个人曲库不会改变。',run)
 else void run()
}
</script>
<style scoped>
.extra-panel{display:block}
.extra-panel>summary{cursor:pointer;font-weight:600;line-height:1.65}
.extra-panel[open]>*+*{margin-top:12px}
.song-header{gap:10px}
.song-header>.st-head>strong,.empty strong{font-size:17px}
.modes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(204px,100%),1fr));gap:12px}
nav{display:flex;gap:6px;flex-wrap:wrap}
.modes button,nav button,.track{font:inherit;text-align:left;color:inherit;cursor:pointer;background:transparent;border:0}
.modes button,nav button{border-radius:8px;padding:7px 12px}
.modes button{position:relative;border:1px solid var(--td-component-border);display:flex;align-items:center;gap:8px;font-size:17px;font-weight:600;line-height:1.5;padding:8px 20px 8px 8px}
.modes svg{width:clamp(50px,5vw,69px)}
.modes small{display:block;font-weight:400;overflow-wrap:anywhere}
.modes button[aria-pressed=true]{border-color:var(--td-brand-color)}
.modes button[aria-pressed=true]::after{content:'✓';position:absolute;top:6px;right:6px;width:18px;border-radius:50%;font:600 12px/18px sans-serif;text-align:center;background:var(--td-brand-color);color:white}
.accept{align-self:center;display:grid;gap:6px;justify-content:center;padding:6px}
nav button:hover,.modes button:hover{background:var(--td-bg-color-secondarycontainer)}
nav button[aria-pressed=true],.modes button[aria-pressed=true]{background:var(--td-brand-color-light);color:var(--td-brand-color);font-weight:600}
.empty{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:13px 16px;background:var(--td-brand-color-light);border-radius:10px}
.empty .grow{min-width:min(180px,100%)}
.empty p{margin-top:4px}
.seek{min-width:100px;accent-color:var(--td-brand-color);cursor:pointer}
.current{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.current>div{display:flex;flex-direction:column;gap:3px;padding:12px 15px;border-radius:8px;background:var(--td-bg-color-secondarycontainer);overflow-wrap:anywhere}
.current>div:first-child{background:var(--td-brand-color-light)}
.current b{font-size:17px}
.current small{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.queue-line{flex-wrap:wrap}
.editions{display:grid;flex-basis:100%;gap:7px;padding:10px;border-radius:8px;background:var(--td-bg-color-secondarycontainer)}
.editions button{border-radius:6px;cursor:pointer;text-align:left;overflow-wrap:anywhere;line-height:1.6;font:inherit;padding:8px 12px;color:inherit;background:var(--td-bg-color-container);border:1px solid var(--td-component-border)}
.editions button:hover{border-color:var(--td-brand-color)}
.editions strong{color:var(--td-brand-color);margin-right:8px}
.queue-line .grow{min-width:140px}
.queue-line .st-row{gap:6px}
.queue-line .extras{flex-basis:100%;justify-content:flex-end}
.track{padding:0;color:var(--td-brand-color);overflow-wrap:anywhere;font-size:16px;font-weight:600}
.track:hover{text-decoration:underline}
summary{cursor:pointer;color:var(--td-text-color-secondary)}
details[open]>*+*{margin-top:10px}
.preferences{border-top:1px solid var(--td-component-stroke);padding-top:13px}
.preferences summary{font-size:15px;color:var(--td-text-color-primary)}
</style>
