'use strict'
// Only this instance sees synthetic input. It has no profile directory, event bus,
// login, music resolver, real-room listeners or persistence callback.
const {Studio,settings}=require('./engine.cjs')
const {PeachGoalCore}=require('./lib/goal')
const {randomUUID}=require('node:crypto')
const presets={
 manual:{viewers:10,rate:0},quiet:{viewers:30,rate:2},normal:{viewers:300,rate:8},
 busy:{viewers:3000,rate:40},peak:{viewers:10000,rate:120}
}
const messageKinds=['enter','leave','danmaku','like','follow','banana','gift','peach','shareLive','joinClub','richText','vote','draw','song']
const phrases=['这场聊什么？','前排就座！','画面很清楚','主播加油！','新来的，打个招呼','收到啦～','声音刚刚好','一起看弹幕','今天也来报到','桃子准备好了！']
const demoPage='<!doctype html><meta charset="utf-8"><style>body{color:white;font:18px sans-serif}div{padding:5px 10px;background:#152644e0;margin:4px;border-left:3px solid #57ddbc}</style><script>addEventListener("message",e=>{if(e.source!==parent||typeof e.data!=="string")return;try{const x=JSON.parse(e.data).data;const row=document.createElement("div");row.textContent=x.userInfo.nickname+"　"+x.content;document.body.prepend(row);while(document.body.childElementCount>10)document.body.lastChild.remove()}catch{}})</script><body></body>'
class MemoryStudio extends Studio{
 switchOwner(){
  this.owner='900000000001'
  this.config=settings({keepSeconds:60,rows:36,songCooldown:0,songApi:'',songAuto:false,tts:false,obsSync:false,html:demoPage,queueMax:20})
  this.resolveMusic=()=>{throw Error('模拟房间不提供网络音乐')}
  this.meta={history:[],records:[],keys:[]}
  this.seen=new Set()
  this.transient=new Set()
  this.goal=new PeachGoalCore({memoryOnly:true,now:this.now})
  this.resetRoom()
 }
 file(){throw Error('模拟房间不能读取账号文件')}
 persist(){}
 update(){throw Error('模拟房间不能修改账号设置')}
 publicData(local,privateFields){
  const s=super.publicData(local,privateFields)
  // The overlay uses the browser's wall clock for animation. Preserve remaining life on pause.
  const offset=Date.now()-this.now()
  // Avoid rebuilding every card for a millisecond of scheduler jitter.
  if(this.freeze||this.offset===undefined||Math.abs(this.offset-offset)>180)this.offset=offset
  const card=x=>({...x,test:true,end:x.end+this.offset,frozen:!!this.freeze})
  for(const game of [s.vote,s.draw])if(game?.active&&game.until){
    game.until+=this.offset
    if(this.freeze)game.frozenSeconds=Math.max(0,Math.ceil((game.until-this.offset-this.now())/1000))
  }
  s.cards=s.cards.map(card)
  s.capsules=s.capsules.map(card)
  s.lines=s.lines.map(x=>({...x,test:true}))
  return s
 }
}
function valued(v,min,max){
 if(!Number.isInteger(v)||v<min||v>max)throw Error('数值超出模拟范围')
 return v
}
class Simulation{
 constructor(preset='normal',origin=Date.now(),seed=3107){
  if(!Object.hasOwn(presets,preset))throw Error('请重新选择压力档位')
  this.id=randomUUID()
  this.clock=origin
  this.elapsed=0
  this.seed=seed
  this.studio=new MemoryStudio(null,()=>{},()=>this.clock)
  this.status='running'
  this.fraction=0
  this.drops=0
  this.reconnects=0
  this.lostMs=0
  this.total=0
  this.counts=Object.fromEntries(messageKinds.map(k=>[k,0]))
  this.bananas=0
  this.peaches=0
  this.gifts=0
  this.viewers=[]
  this.spares=[]
  this.nextId=0
  this.load(preset)
  this.initial=this.viewers.length
  this.adjustment=0
  this.studio.stream(this.id,true,'离线模拟')
  this.round()
  this.refresh()
 }
 get active(){return ['running','paused','offline'].includes(this.status)}
 random(max){
  let x=this.seed
  x^=x<<13;x^=x>>>17;x^=x<<5
  this.seed=x>>>0
  return Math.floor(this.seed/4294967296*max)
 }
 load(preset){
  if(!Object.hasOwn(presets,preset))throw Error('请重新选择压力档位')
  const n=presets[preset].viewers
  this.adjustment=(this.adjustment||0)+n-this.viewers.length
  this.preset=preset
  this.fraction=0
  while(this.viewers.length<n)this.join()
  while(this.viewers.length>n)this.depart(this.viewers.length-1)
 }
 join(){
  const id=this.spares.pop()||++this.nextId
  this.viewers.push(id)
  return id
 }
 depart(i){
  const id=this.viewers[i],last=this.viewers.pop()
  if(i<this.viewers.length)this.viewers[i]=last
  this.spares.push(id)
  return id
 }
 round(){
  const s=this.studio
  s.game('vote',{title:'下场播什么？',options:['游戏','聊天'],unique:true,seconds:0})
  s.game('draw',{keyword:'参加',prize:'模拟福袋',count:2,seconds:0})
  s.game('accept',{enabled:true})
 }
 inject(kind,{count=1,text='',position,answer=1}={}){
  if(this.status!=='running')throw Error('请先恢复模拟直播')
  if(!messageKinds.includes(kind))throw Error('不支持的模拟事件')
  valued(count,1,9999)
  valued(answer,1,kind==='vote'?this.studio.games.vote?.options.length||2:2)
  if(typeof text!=='string'||text.length>120)throw Error('文字最多 120 字')
  if(kind==='enter'&&this.viewers.length>=12000)throw Error('模拟观众已满')
  if(kind==='leave'&&this.viewers.length<=1)throw Error('请至少保留一名模拟观众')
  const games=this.studio.games
  let index=position===undefined?this.random(this.viewers.length):valued(position,0,this.viewers.length-1)
  // Prefer an unused viewer for a manual rehearsal, while explicit positions test de-duplication.
  if(position===undefined&&this.integrated&&(kind==='draw'||kind==='vote')){
    const seen=kind==='draw'?this.studio.entries:this.studio.voters
    for(let i=0;i<Math.min(this.viewers.length,64)&&seen.has(String(800000000000+this.viewers[index]));i++)index=(index+1)%this.viewers.length
  }
  const n=kind==='enter'?this.join():kind==='leave'?this.depart(index):this.viewers[index]
  const name='小桃'+String(n).padStart(3,'0')
  const raw={messageKey:'sim:'+this.id+':'+(this.total+1),userInfo:{medal:{clubName:'桃园',level:n%20+1,uperID:this.studio.room}}}
  let event_type=kind,content=''
  switch(kind){
   case 'vote':
    if(games.vote?.active&&games.vote.gift)this.inject(games.vote.gift==='主页桃子'?'peach':'gift',{position:index,text:games.vote.gift})
    event_type='danmaku';content='投票@'+answer;break
   case 'draw':
    if(games.draw?.active&&!games.draw.keyword){
     if(games.draw.follow)event_type='follow'
     else return this.inject(games.draw.gift==='主页桃子'?'peach':'gift',{position:index,text:games.draw.gift})
    }else{event_type='danmaku';content=games.draw?.keyword||'参加'}
    break
   case 'song':{
    const available=this.studio.songDesk.lib.items
    const example=games.libraryOnly&&available.length?available[this.counts.song%available.length].title:'练习曲 '+(this.counts.song%12+1)
    event_type='danmaku';content=(this.studio.config.songKeyword||'点歌')+'@'+(text.trim()||example);break
   }
   case 'danmaku':content=text.trim()||phrases[this.random(phrases.length)];break
   case 'leave':event_type='richText';content='离开了模拟房间';raw.segments=[{text:content}];break
   case 'richText':raw.segments=[{text:'点亮了粉丝牌'}];break
   case 'banana':case 'gift':case 'peach':
    event_type='gift';raw.count=count
    if(kind==='peach')raw.peachSource='homepage_gift_message'
    else raw.giftDetail=kind==='banana'?{giftID:1,giftName:'香蕉',payWalletType:2,price:0}:{giftID:777,giftName:text.trim().slice(0,40)||'星光',payWalletType:1,price:10000}
    break
  }
  const event={room_id:this.studio.room,user_id:String(800000000000+n),user_name:name,ts:this.clock,event_type,content,raw}
  const x=this.studio.receive(event)
  if(!x||x.test)throw Error('模拟事件未经过完整处理')
  this.total++;this.counts[kind]++
  if(kind==='peach')this.peaches+=count
  if(kind==='banana')this.bananas+=count
  if(kind==='gift')this.gifts+=count
  return event
 }
 traffic(){
  const n=this.random(1000),delta=this.viewers.length-presets[this.preset].viewers
  const kind=n<560?'danmaku':n<680?'like':n<780?(delta<=-3||delta<3&&n%2?'enter':'leave'):
   n<820?'banana':n<868?'vote':n<906?'draw':n<919?'song':n<934?'follow':n<950?'shareLive':
   n<966?'joinClub':n<981?'richText':n<995?'gift':'peach'
  if(kind==='peach')this.inject(kind,{count:[1,10,66,233,520][this.random(5)]})
  else if(kind==='vote')this.inject(kind,{answer:this.random(this.studio.games.vote?.options.length||2)+1})
  else if(kind==='banana')this.inject(kind,{count:1+this.random(5)})
  else this.inject(kind)
 }
 refresh(){
  const s=this.studio
  s.receive({room_id:s.room,event_type:'displayInfo',raw:{watchingCount:this.viewers.length,likeCount:this.counts.like,diamondCount:this.gifts*10}})
  s.receive({room_id:s.room,event_type:'bananaCount',raw:{bananaCount:this.bananas}})
  if(!this.customTool)s.game('tool',{label:'模拟在线观众',value:this.viewers.length+' 人'})
 }
 // No global fake clock. A caller advances at most one second per step.
 step(ms=1000){
  valued(ms,1,1000)
  if(!this.active||this.status==='paused')return
  const before=Math.floor(this.elapsed/1000)
  this.clock+=ms;this.elapsed+=ms
  if(this.status==='offline')this.lostMs+=ms
  else{
   this.fraction+=ms*presets[this.preset].rate
   while(this.fraction>=1000){this.traffic();this.fraction-=1000}
  }
  if(before!==Math.floor(this.elapsed/1000)){
   this.studio.tick()
   this.refresh()
  }
 }
 demo(){
  for(const [kind,position,count] of [['enter',0,1],['like',1,1],['banana',2,3],['gift',3,1],['peach',1,66],['vote',1,1],['draw',1,1],['draw',2,1],['song',3,1],['danmaku',1,1]])this.inject(kind,{position:position%this.viewers.length,count})
  this.refresh()
 }
 action(op,d={}){
  if(!this.active)throw Error('本场已结束')
  const s=this.studio
  if(op==='end'||op==='abort'){
   this.finalGoal=s.goal.getLiveSnapshot()
   s.game('endVote')
   if(op==='end')s.game('finish')
   else if(s.games.draw?.active)s.game('cancelDraw')
   s.game('accept',{enabled:false})
   s.receive({event_type:'end',room_id:s.room})
   s.stream(this.id,false)
   this.status=op==='end'?'ended':'aborted'
   return
  }
  if(op==='pause'&&this.status==='running'){this.status='paused';s.freeze=true;return}
  if(op==='resume'&&this.status==='paused'){this.status='running';s.freeze=false;s.offset=undefined;return}
  if(op==='drop'&&this.status==='running'){this.drops++;this.status='offline';return}
  if(op==='recover'&&this.status==='offline'){this.reconnects++;this.status='running';return}
  if(this.status!=='running')throw Error('请先恢复模拟直播')
  switch(op){
   case 'demo':this.demo();break
   case 'load':this.load(d.preset);break
   case 'inject':this.inject(d.kind,d);break
   case 'round':this.voteCustom=this.drawCustom=false;this.round();break
   case 'finish':s.game('endVote');s.game('finish');break
   case 'sung':{
    const row=s.games.playing||s.games.songs.find(x=>x.status==='待唱')
    if(!row)throw Error('暂无待唱歌曲')
    s.game('song',{id:row.id,op:'已唱'});break
   }
   default:throw Error('不支持的模拟操作')
  }
  this.refresh()
 }
 snapshot(){
  const s=this.studio,data=s.publicData(),goal=this.finalGoal||data.goal||s.goal.getLiveSnapshot()
  return {id:this.id,status:this.status,preset:this.preset,elapsed:this.elapsed,rate:presets[this.preset].rate,
   viewers:this.viewers.length,total:this.total,counts:{...this.counts},bananas:this.bananas,gifts:this.gifts,
   peaches:goal.activeSession?.peachCount||0,top:goal.sessionTop,target:goal.target,today:goal.todayTotal,
   lines:data.lines.slice(-16).reverse().map(x=>({id:x.id,kind:x.kind,name:x.name,text:x.message,repeat:x.repeat||1})),
   vote:data.vote,draw:data.draw,songs:data.songs,queue:s.games.songs.filter(x=>x.status==='待唱').length,
   cards:s.cards.length,drops:this.drops,reconnects:this.reconnects,lostMs:this.lostMs}
 }
}
module.exports={Simulation,presets,messageKinds}
