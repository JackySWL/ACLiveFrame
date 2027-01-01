<template>
 <template v-if="tab==='official'">
   <div class="st-box">
    <div class="st-head"><h3>AcFun 官方弹幕流</h3><t-button variant="outline" @click="save()">保存官方来源</t-button></div>
    <div class="st-row"><t-input class="grow" v-model="officialUid"  :placeholder="state.room||'房间 UID'"/><t-button variant="outline" @click="officialUid=state.owner">我的房间</t-button>
     <t-select style="width:140px" v-model="theme"><t-option label="默认主题" value="default"/><t-option label="汉仪" value="hanyi"/><t-option label="兰亭" value="lanting"/></t-select>
    </div>
    <div class="st-row"><t-checkbox v-model="officialClub">只显示本房间粉丝牌</t-checkbox><t-checkbox v-model="officialAvatar">显示头像</t-checkbox><t-button variant="outline" :disabled="!officialUrl" @click="copy(officialUrl)">复制官方链接</t-button><t-button :disabled="!officialUrl" @click="preview=!preview">{{preview?'关闭预览':'预览官方来源'}}</t-button></div>
    <StudioOfficialPreview v-if="preview&&officialUrl" :url="officialUrl"/>
   </div>
   <StudioChat tab="official"/>
 </template>
 <div v-if="lab&&['vote','draw','songs','sing'].includes(tab)" class="st-box" style="background:var(--td-brand-color-light)">
    <b>彩排中 · 使用模拟观众</b>
    <span v-if="tab==='vote'||tab==='draw'">直接开始即可替换相应示例。投票和抽奖共用 OBS 地址，结束模拟后恢复原来的互动。</span>
    <span v-else>本次曲库、队列和统计只用于彩排，不会影响正式歌单。模拟不播放音乐，不公开回复。</span>
    <small v-if="tab==='draw'">会员身份按示例等级分配，不读取真实会员名单。</small>
    <div class="st-row" v-if="tab==='vote'&&g.vote?.active"><button v-for="(option,i) in g.vote.options" :key="option.name" class="diy-choice" :disabled="lab.status!=='running'" @click="simulate('vote',Number(i)+1)">模拟投「{{option.name}}」 · {{option.votes}} 票</button></div>
    <t-button v-if="tab==='draw'&&g.draw?.active" variant="outline" :disabled="lab.status!=='running'" @click="simulate('draw')">模拟观众参加 · {{g.draw.total}} 人</t-button>
    <div v-if="tab==='songs'" class="st-row">
   <t-input data-song-sim-title class="grow" v-model="trialSong" :maxlength="120" clearable placeholder="输入想试的歌名，留空用示例曲目" @enter="trySong"/>
   <t-button data-song-simulate variant="outline" :disabled="lab.status!=='running'||!g.accept" @click="trySong">模拟点歌</t-button>
   <small v-if="!g.accept">请先打开下方「接受观众点歌」。</small>
   <small v-else-if="g.result" data-song-reply>{{g.result}}</small>
  </div>
  </div>
 <template v-if="tab==='vote'">
  <div class="st-box">
   <div class="st-head"><h3>创建投票</h3><t-radio-group v-model="paid" variant="default-filled"><t-radio-button :value="0">弹幕投票</t-radio-button><t-radio-button :value="1">礼物投票</t-radio-button></t-radio-group></div>
   <label class="st-label">问题<t-input v-model="vote.title" :maxlength="80" /></label>
   <label class="st-label">选项，每行一个<t-textarea v-model="options" :autosize="{minRows:3,maxRows:10}"/></label>
   <div class="st-row"><label v-if="paid" class="grow"><t-input v-model="vote.gift" placeholder="礼物全名，如 主页桃子"/></label><t-checkbox v-if="paid" :checked="true" disabled>每人一票</t-checkbox><t-checkbox v-else v-model="vote.unique">每人一票</t-checkbox>时长<t-input-number v-model="vote.seconds" suffix="秒" :min="0" :max="86400"/></div>
   <div class="st-row" v-if="paid"><t-button variant="outline" size="small" @click="loadGifts">读取房间礼物</t-button><t-select v-if="gifts.length" class="grow" v-model="vote.gift" filterable><t-option v-for="x in gifts" :key="x" :value="x" :label="x"/></t-select></div>
   <p>{{paid?'先送出指定礼物，再':''}}发送序号、选项或「投票@选项」参与。时长填 0 时手动结束。</p>
   <div class="st-row"><t-button variant="outline" @click="save()">保存投票设置</t-button><t-button variant="outline" @click="copy(options.split('\n').filter((v:string)=>v.trim()).map((v:string)=>'投票@'+v.trim()).join('　'))">复制投票口令</t-button></div>
   <div class="st-row"><t-button :disabled="!!g.vote?.active&&(!lab||lab.voteCustom)||!!(paid&&!vote.gift.trim())" @click="startVote">开始计票</t-button>
   <t-button variant="outline" :disabled="!g.vote?.active" @click="game('endVote')">停止计票</t-button><t-button variant="text" v-if="g.vote&&!g.vote.active" @click="game('clearVote')">收起结果</t-button></div>
  </div>
  <div class="st-box" v-if="g.vote">
   <div class="st-head"><h3>{{g.vote.title}}</h3><t-tag>{{g.vote.active?(g.vote.until?remaining(g.vote.until)+' 秒':'进行中'):'已结束'}}</t-tag></div>
   <div v-for="(x,i) in g.vote.options" :key="x.name">
    <div class="st-head"><strong>{{Number(i)+1}}　{{x.name}}</strong>{{x.votes}} 票</div>
    <t-progress :percentage="Math.round(x.votes*100/voteCount)" />
    <small v-if="x.people.length">{{x.people.join('、')}}{{x.votes>x.people.length?'（仅列前 '+x.people.length+' 票）':''}}</small>
   </div>
  </div>
  <div class="st-box"><StudioLink name="投票与抽奖" src="interaction"/></div>
 </template>
 <template v-if="tab==='draw'">
  <div class="st-box">
        <div class="st-head"><h3>限时抽奖</h3><t-button variant="outline" @click="saveDraw">保存抽奖设置</t-button></div>
        <p v-if="drawLive">本轮规则已锁定，修改表单仅用于下一轮。当前报名范围和人数见下方奖池。</p>
   <div class="st-fields"><label>奖品<t-input v-model="draw.prize"/></label><label>中奖人数<t-input-number v-model="draw.count" :min="1" :max="100"/></label><label>倒计时，0 为手动开奖<t-input-number v-model="draw.seconds" :min="0" :max="86400" suffix="秒"/></label></div>
   <div class="st-row" data-member-draw>
    <strong>谁能参加</strong>
    <button type="button" class="diy-choice" v-for="option in scopes" :key="option[0]" :data-scope="option[0]" :aria-pressed="draw.memberScope===option[0]" :disabled="drawLive" @click="pickScope(option[0])">{{option[1]}}</button>
    <t-select v-if="needsTier" :disabled="drawLive" v-model="draw.tierId" style="max-width:180px" placeholder="选择等级">
     <t-option v-for="item in (lab?state.config.club.tiers:state.club?.tiers)" :key="item.id" :value="item.id" :label="item.name+(item.retired?'（保留期）':'')"/>
    </t-select>
    <t-button size="small" theme="primary" variant="text" @click="$router.push('/live/peach-club')">桃友会设置</t-button>
   </div>
        <t-alert v-if="gateProblem&&(!drawLive||g.draw?.memberGate)" theme="warning" :message="gateProblem+(drawLive?' 目前不能新增会员报名，已报名名单保留。':'')"/>
   <p v-if="draw.memberScope!=='all'">先看报名时的有效会员身份，再核对参与条件。到期前已入池的观众保留本轮资格。</p>
   <p>通过资格检查后，发口令、送指定礼物或新关注任选一项。每个账号只记一次，留空的条件不生效。</p>
   <div class="st-row"><t-input class="grow" v-model="draw.keyword" placeholder="弹幕口令"/><t-input class="grow" v-model="draw.gift" placeholder="礼物全名"/><t-checkbox v-model="draw.follow">新关注</t-checkbox><t-checkbox v-model="draw.medal">还需粉丝牌</t-checkbox></div>
   <div class="st-row"><t-checkbox v-model="draw.contains">包含口令即可</t-checkbox><t-checkbox v-model="draw.battle">倒计时结束后逐轮淘汰</t-checkbox>
    <t-button size="small" variant="outline" @click="loadGifts">读取礼物</t-button>
    <t-select v-if="gifts.length" class="grow" filterable v-model="draw.gift"><t-option v-for="x in gifts" :key="x" :value="x" :label="x"/></t-select>
   </div>
          <div v-if="!drawLive" class="st-row">
            <t-button data-trial-draw theme="primary" variant="outline" :loading="tryingDraw" @click="tryDraw">{{drawDemo?'再试抽一次':'用 7 位示例观众试抽'}}</t-button>
            <small>不发消息，不进入真实奖池</small>
            <t-button v-if="drawDemo" variant="text" @click="drawDemo=null">收起示例</t-button>
          </div>
          <div v-if="drawDemo&&!drawLive" data-trial-pool class="diy-note">
            <div class="st-head"><b>模拟抽奖 · {{drawDemo.range}} · 7 人中 {{drawDemo.total}} 人可参加</b>
              <t-tag theme="warning">仅本机示例</t-tag>
            </div>
            <p>假设每位观众都已满足口令、礼物或关注条件中的一项。这里按所选会员范围和粉丝牌筛选。</p>
            <div v-for="sample in drawDemo.rows" :key="sample.name" class="st-line">
              <ClubMark v-if="sample.icon" :icon="sample.icon" :label="sample.tier" :size="25"/><span v-else style="width:25px" aria-hidden="true"/>
              <b>{{sample.name}}</b><span class="grow">{{sample.tier}}{{sample.carried?'（上月达标，仍有效）':''}} · {{sample.medal?'有本房粉丝牌':'无本房粉丝牌'}}</span>
              <t-tag :theme="sample.reason==='可参加'?'success':'default'">{{sample.reason}}</t-tag>
            </div>
            <strong>示例中奖　{{drawDemo.winners.join('、')||'无人符合条件'}}</strong>
          </div>
          <div class="st-row"><t-button data-start-draw :loading="drawing" :disabled="drawLive||!!gateProblem||!(String(draw.keyword||'').trim()||String(draw.gift||'').trim()||draw.follow)" @click="startDraw">开始抽奖</t-button>
   <t-button variant="outline" :disabled="!(g.draw?.active||g.draw?.round)" @click="game('finish')">立即开奖</t-button>
   <t-button variant="outline" v-if="g.draw?.active" @click="game('round',{n:0})">转入逐轮淘汰</t-button>
   <t-button variant="text" v-if="g.draw" @click="ask('清空抽奖名单及本轮结果？',()=>game('cancelDraw'))">重置</t-button></div>
   <StudioLink name="抽奖挂件" src="interaction"/>
  </div>
  <div class="st-box" v-if="g.draw">
   <div class="st-head"><h3>{{g.draw.prize}} · {{g.draw.total}} 人</h3><t-tag>{{g.draw.active?(g.draw.until?remaining(g.draw.until)+' 秒':'等待手动开奖'):g.draw.round?'逐轮淘汰中':'已开奖'}}</t-tag></div>
          <div v-if="g.draw.memberGate||g.draw.medal" class="st-row" data-current-gate><t-tag v-if="g.draw.memberGate" theme="primary" variant="light">{{g.draw.memberGate.label}}</t-tag><t-tag v-if="g.draw.medal">需本房间粉丝牌</t-tag>
            <span>{{[g.draw.keyword?'口令「'+g.draw.keyword+'」':'',g.draw.gift?'送'+g.draw.gift:'',g.draw.follow?'新关注':''].filter(Boolean).join(' 或 ')}}</span>
          </div>
   <div v-if="g.draw.round" class="st-row"><t-button @click="game('round',{n:1})">随机淘汰一人</t-button><t-button @click="game('round',{n:Math.floor(g.draw.total/2)})">随机淘汰一半</t-button></div>
   <div class="st-row" v-if="g.draw.round"><t-button size="small" @click="game('round',{n:Math.max(0,g.draw.total-g.draw.count)})">淘汰至中奖人数</t-button></div>
   <div v-if="!g.draw.active&&!g.draw.round" class="st-row">
    <t-button variant="outline" @click="ask('从当前名单重新抽取，原结果将替换。继续？',()=>game('redraw'))">重新抽取</t-button>
    <t-button variant="outline" @click="download('中奖结果.json',{prize:g.draw.prize,winners:g.draw.selected})">保存中奖结果</t-button>
    <t-link v-if="!lab" v-for="x in g.draw.selected" :key="x.uid" theme="primary" @click="act('profile',{uid:x.uid})">{{x.name}} · {{x.uid}} 的主页</t-link>
   </div>
   <strong v-if="!g.draw.active&&!g.draw.round">{{g.draw.winners.join('、')||'无人参与'}}</strong>
   <div class="st-row"><t-checkbox v-model="showPool">查看名单</t-checkbox><t-checkbox v-model="chance">显示中奖概率</t-checkbox><t-button variant="outline" size="small" @click="exportPool">导出名单</t-button></div>
   <p v-if="chance&&g.draw.total">每人中奖概率约 {{Math.min(100,g.draw.count*100/g.draw.total).toFixed(2)}}%</p>
          <div class="st-list" v-if="showPool"><div class="st-line" v-for="x in g.pool" :key="x.uid">{{x.name}} · {{x.uid}}<t-tag v-if="x.member">{{x.member}}</t-tag><t-button size="small" variant="text" @click="copy(x.uid)">复制 UID</t-button></div></div>
  </div>
 </template>
 <template v-if="tab==='notice'">
  <div class="st-box"><div class="st-head"><h3>公告机器人</h3><t-button variant="outline" @click="save()">保存公告草稿</t-button></div>
   <t-textarea v-model="notice.value" :maxlength="120" placeholder="输入要发到当前房间的公告"/>
   <div class="st-row">每隔<t-input-number v-model="notice.interval" :min="10" :max="3600" suffix="秒"/>发送一次</div>
   <p>启动后按间隔向房间 {{state.room||'—'}} 发送。切换房间、退出账号或发送失败时停止。</p>
   <div class="st-row"><t-button :disabled="!!g.notice||!notice.value.trim()||!state.liveId||!state.owner" @click="ask('开始定时向当前房间发送公告？',()=>game('notice',notice))">启动公告</t-button><t-button variant="outline" :disabled="!g.notice" @click="game('notice')">停止</t-button><span v-if="g.notice">下一次发送还剩 {{remaining(g.notice.next)}} 秒</span></div>
   <p v-if="g.notice">{{g.notice.value}}</p>
  </div>
 </template>
 <SongDesk v-if="tab==='songs'||tab==='sing'" :key="[state.owner,state.room,lab?.id].join(':')"/>
 <StudioTools v-if="tab==='tools'"/>
 <div class="st-box" v-if="['vote','draw','tools'].includes(tab)">
  <div class="st-head"><h3>互动挂件外观</h3><t-button size="small" @click="save()">保存外观</t-button></div>
  <div class="st-row"><t-input class="grow" v-model="cfg.gameBg" placeholder="背景图片链接" clearable/><t-button variant="outline" @click="gameImage">选择图片</t-button></div>
  <div class="st-row">不透明度<t-input-number v-model="cfg.gameOpacity" :min="10" :max="100" suffix="%"/>缩放<t-input-number v-model="cfg.gameZoom" :min="50" :max="300" suffix="%"/></div>
 </div>
</template>
<script setup lang="ts">
import {ref,computed,watch} from 'vue'
import {useRoute} from 'vue-router'
import {copyObj} from '../stores/studio'
import SongDesk from '../components/SongDesk.vue'
import {act,game,cfg,state,save,remaining,ask,copy,download} from '../stores/studio'
import StudioOfficialPreview from '../components/StudioOfficialPreview.vue'
import ClubMark from '../components/ClubMark.vue'
import StudioLink from '../components/StudioLink.vue'
import StudioTools from '../components/StudioTools.vue'
import StudioChat from './StudioChat.vue'
defineProps<{tab:string}>()
function field(form:string,key:string){return computed({get:()=>cfg.value.forms[form][key],set:v=>{cfg.value.forms[form][key]=v}})}
const officialUid=field('official','uid')
const officialClub=field('official','club'),officialAvatar=field('official','avatar'),theme=field('official','theme'),preview=ref(false)
const sourceUid=computed(()=>officialUid.value||state.value.room)
const officialUrl=computed(()=>/^\d+$/.test(sourceUid.value)?'https://live.acfun.cn/room/'+sourceUid.value+'?theme='+theme.value+'&showAuthorclubOnly='+officialClub.value+'&showAvatar='+officialAvatar.value:'')
const gifts=ref<string[]>([])
async function loadGifts(){const data=await act('gifts');if(data)gifts.value=[...new Set<string>(['主页桃子',...data])]}
async function gameImage(){const v=await act('asset',{kind:'image'});if(v)cfg.value.gameBg=v}
const lab=computed(()=>state.value.rehearsal)
const g=computed(()=>lab.value?.games||state.value.games)
const trialSong=ref('')
function trySong(){
 const r=lab.value
 if(r?.status==='running'&&g.value.accept)void act('simulation',{op:'inject',id:r.id,kind:'song',text:trialSong.value.trim()})
}
function simulate(kind:string,answer=1){
 const r=lab.value
 if(r)void act('simulation',{op:'inject',id:r.id,kind,answer})
}
const vote=computed(()=>cfg.value.forms.vote),options=field('vote','options'),paid=field('vote','paid')
const voteCount=computed(()=>g.value.vote?.options.reduce((n:number,x:any)=>n+x.votes,0)||1)
function startVote(){void game('vote',{...vote.value,unique:paid.value?true:vote.value.unique,gift:paid.value?vote.value.gift:'',options:options.value.split('\n')})}
// A shortcut to a members-only draw is a one-round choice. It must never
// become the ordinary audience default when a different panel is saved.
const draw=ref<any>(copyObj(cfg.value.forms.draw))
const chance=field('draw','chance'),showPool=field('draw','showPool'),drawing=ref(false)
async function saveDraw(){
 const value={...draw.value,chance:chance.value,showPool:showPool.value}
 const forms={...state.value.config.forms,draw:value}
 if(await act('config',{value:{forms},partial:true},'抽奖设置已保存'))cfg.value.forms.draw=copyObj(state.value.config.forms.draw)
}
async function startDraw(){
 if(drawing.value||gateProblem.value||drawLive.value)return
 if(lab.value)drawDemo.value=null
 if(drawDemo.value){
  ask('将退出示例，开始本轮正式抽奖。示例观众不会参加。',()=>{drawDemo.value=null;void startDraw()})
  return
 }
 drawing.value=true
 try{await game('draw',draw.value)}finally{drawing.value=false}
}
const scopes=[['all','全部观众'],['active','有效会员'],['min','指定等级及以上'],['exact','仅限指定等级']] as const
const drawLive=computed(()=>(!lab.value||lab.value.drawCustom)&&!!(g.value.draw?.active||g.value.draw?.round))
const drawDemo=ref<any>(null),tryingDraw=ref(false)
const trialKey=computed(()=>JSON.stringify([draw.value.memberScope,draw.value.tierId,draw.value.medal,draw.value.count,drawLive.value,state.value?.club?.tiers]))
watch(trialKey,()=>{drawDemo.value=null})
async function tryDraw(){
 if(drawLive.value||tryingDraw.value)return
 const key=trialKey.value
 tryingDraw.value=true
 try{
  const result=await act('club',{op:'drawExample',options:draw.value})
  if(key===trialKey.value)drawDemo.value=result
 }finally{tryingDraw.value=false}
}
const needsTier=computed(()=>['min','exact'].includes(draw.value.memberScope))
const gateProblem=computed(()=>{
 if(draw.value.memberScope==='all')return ''
 if(lab.value)return needsTier.value&&!state.value.config.club.tiers.some((t:any)=>t.id===draw.value.tierId)?'请选择模拟等级':''
 if(!state.value.owner)return '请先用右上角的二代主播账号登录。'
 if(!state.value.club?.enabled)return '请先在「直播 → 桃友会」中启用会员。'
 if(!state.value.club?.here)return '请把弹幕来源切回「我的直播间」，再开会员专场。'
 if(state.value.club.error)return state.value.club.error
 if(needsTier.value&&!state.value.club.tiers.some((x:any)=>x.id===draw.value.tierId))return '请重新选择有效的会员等级。'
 return ''
})
function pickScope(value:string){
 draw.value.memberScope=value
 const items=lab.value?state.value.config.club.tiers:state.value.club?.tiers||[]
 if(needsTier.value&&!items.some((x:any)=>x.id===draw.value.tierId))draw.value.tierId=items[0]?.id||''
}
const clubRoute=useRoute()
if(drawLive.value){
 const round=g.value.draw
 for(const k of ['prize','keyword','gift','follow','medal','contains','battle','count'])draw.value[k]=round[k]
 draw.value.memberScope=round.memberGate?.scope||'all'
 draw.value.tierId=round.memberGate?.id||''
}else if(clubRoute.query.tab==='draw'&&clubRoute.query.members==='1'&&draw.value.memberScope==='all')pickScope('active')
const exportPool=()=>download('抽奖名单.json',{prize:g.value.draw.prize,pool:g.value.pool,winners:g.value.draw.winners})
const notice=computed(()=>cfg.value.forms.notice)
</script>
