'use strict'
const {Simulation,presets,messageKinds}=require('./simulation.cjs')
const {performance}=require('node:perf_hooks')
const {parentPort,workerData}=require('node:worker_threads')
function check(value,detail){if(!value)throw Error(detail)}
function sample(){return Math.round(process.memoryUsage().heapUsed/104857.6)/10}
function suite(hours=0,progress=()=>{}){
 if(![0,8,24].includes(hours))throw Error('不支持的验收时长')
 const began=performance.now(),checks=[]
 const pass=(title,detail)=>{checks.push({title,detail});progress({checks:checks.slice(),hours})}
 const origin=new Date(2025,0,15,20).getTime()
 const a=new Simulation('manual',origin),s=a.studio
 const add=(kind,position=0,count=1,text='')=>a.inject(kind,{position,count,text})
 add('enter');add('leave');add('like');add('follow');add('joinClub');add('shareLive');add('richText');add('danmaku',0,1,'第一条弹幕')
 a.refresh()
 check(s.lines.length===8&&s.lines.at(-1).message==='第一条弹幕'&&s.metrics.watchingCount===10&&s.metrics.likeCount===1,'弹幕或在线人数不符')
 pass('观众与消息','进出、点赞、关注、入团、分享、富文本和普通弹幕')
 add('banana',0,5);a.refresh()
 check(!s.cards.length&&s.metrics.bananaCount===5,'香蕉不应触发付费卡片')
 add('gift',0,2)
 check(s.cards[0]?.amount===20&&!s.cards[0]?.peach,'礼物价值不符')
 pass('香蕉与普通礼物','香蕉单独计数，2 份星光触发超级聊')
 for(const [i,n] of [10,66,233,520].entries()){
  const e=add('peach',i,n)
  check(s.cards[0]?.amount===n&&s.cards[0]?.peach,'投桃卡片异常')
  check(!s.receive(e),'重复桃子再次入账')
 }
 const goal=s.goal.getLiveSnapshot()
 check(goal.todayTotal===829&&goal.activeSession.peachCount===829&&goal.sessionTop[0].peachCount===520,'投桃榜或累计数不符')
 pass('投桃与防重','4 档合计 829 桃，重复投递未入账，榜首 520 桃')
 add('vote');a.inject('vote',{position:0,answer:2});a.inject('vote',{position:1,answer:2})
 check(s.games.vote.options.map(x=>x.votes).join(',')==='1,1','重复投票')
 pass('弹幕投票','同一观众重复投票只计一次')
 add('draw');add('draw');add('draw',1);add('draw',2)
 a.action('finish');add('draw',3);add('vote',4)
 check(s.games.draw.total===3&&new Set(s.games.draw.winners).size===2&&s.voters.size===2,'抽奖去重或结算后锁定异常')
 pass('抽奖与结算','3 位有效参与者，2 位不同的中奖者，结算后停止计入')
 add('song',1,1,'练习曲 A');add('song',2,1,'练习曲 A');add('song',2,1,'练习曲 A')
 check(s.games.songs.length===1&&s.games.songs[0].uids.length===2,'点歌合并失败')
 a.action('sung')
 check(!a.snapshot().queue,'完成曲目没有移出待唱队列')
 pass('点歌队列','同曲合并、同人去重、已唱出队，全程不播放音乐')
 check(messageKinds.every(k=>a.counts[k]),'事件覆盖不全')
 a.action('pause');a.step()
 check(a.elapsed===0,'暂停期间仍推进')
 a.action('resume');a.action('drop')
 const n=a.total
 for(let i=0;i<70;i++)a.step()
 check(!s.lines.length&&n===a.total&&a.lostMs===70000,'掉线期间收到事件或弹幕未过期')
 a.action('recover');add('danmaku')
 check(a.total===n+1&&s.goal.getLiveSnapshot().activeSession.peachCount===829,'重连恢复失败')
 pass('暂停与掉线','断开 70 秒后重连，旧弹幕过期，投桃总数保留')
 a.action('round');add('draw')
 a.action('abort')
 check(!s.games.draw&&!s.goal.getSnapshot().activeSession&&a.snapshot().peaches===829,'异常结束仍开奖或本场未关闭')
 const b=new Simulation('manual',origin)
 check(!b.snapshot().total&&!b.snapshot().peaches&&!b.studio.lines.length&&!b.studio.cards.length&&!b.snapshot().queue,'上一场污染下一场')
 pass('异常下播与隔离','未开奖的活动取消，新场次的榜单、弹幕、卡片和点歌清空')
 const midnight=new Simulation('manual',new Date(2025,0,15,23,59,59,500).getTime())
 midnight.inject('peach',{count:66});midnight.step();midnight.inject('peach',{count:10})
 check(midnight.snapshot().today===10&&midnight.snapshot().peaches===76,'跨日统计错误')
 midnight.action('end')
 const archived=midnight.studio.goal.getSnapshot()
 check(!archived.activeSession&&archived.streamHistory[0].peachCount===76,'本场投桃未正确结算')
 pass('跨午夜与正常下播','昨日 66 桃，今日 10 桃，本场共 76 桃')
 for(const preset of ['quiet','normal','busy','peak']){
  const r=new Simulation(preset,origin)
  for(let i=0;i<30;i++)r.step()
  check(r.total===30*presets[preset].rate&&r.studio.lines.length<=36&&r.studio.cards.length<=100,'压力档计数异常')
  pass(presets[preset].viewers+' 人档',presets[preset].rate+' 条/秒，30 个模拟秒共 '+r.total+' 条')
 }
 const samples=[]
 let total=0,peaches=0,outages=0,rounds=0
 if(hours){
  const r=new Simulation('normal',origin),e=r.studio
  const duration=hours*3600
  let expected=0,expectedToday=0,peakCards=0,maxQueue=0
  const day=e.goal.getLiveSnapshot().date
  for(let t=1;t<=duration;t++){
   const at=t%3600
   if(at===901)r.action('drop')
   if(at===916)r.action('recover')
   if(at===1801)r.action('load',{preset:'peak'})
   if(at===1831)r.action('load',{preset:'normal'})
   if(r.status==='running')expected+=presets[r.preset].rate
   const before=r.peaches
   r.step()
   if(t===14400)expectedToday=0
   expectedToday+=r.peaches-before
   peakCards=Math.max(peakCards,e.cards.length)
   maxQueue=Math.max(maxQueue,e.games.songs.length)
   if(t%60===0){
    const d=r.snapshot()
    check(expected===d.total&&d.total===Object.values(d.counts).reduce((a,b)=>a+b,0),'事件数不一致')
    check(d.top.length<=5&&d.peaches===r.peaches&&d.today===expectedToday,'场次与自然日投桃统计不一致')
    check(d.viewers===r.initial+r.adjustment+d.counts.enter-d.counts.leave&&d.viewers===e.metrics.watchingCount,'进出人数不一致')
    check(e.metrics.likeCount===d.counts.like&&e.metrics.bananaCount===r.bananas,'点赞或香蕉计数不一致')
    check(peakCards<=100&&maxQueue<=400&&d.queue<=20&&e.lines.length<=36&&e.localLines.length<=36&&e.seen.size<=4000&&e.transient.size<=3000&&e.meta.history.length<=2000,'缓存超过上限')
    if(t%600===0){
     r.action('finish');rounds++
     check(new Set(e.games.draw.winners).size===2&&e.voters.size>0,'自动互动结算异常')
     r.action('round')
     if(d.queue)r.action('sung')
    }
    if(t%3600===0)samples.push({hour:t/3600,events:r.total,heapMiB:sample(),peakCards,maxQueue})
    if(t%600===0)progress({hours,seconds:t,total:r.total})
   }
  }
  r.action('end')
  const meta=e.goal.getSnapshot()
  total=r.total;peaches=r.peaches;outages=r.reconnects
  check(r.elapsed===duration*1000&&outages===hours&&r.lostMs===15000*hours&&day!==meta.date&&!meta.activeSession&&meta.streamHistory[0].peachCount===peaches,'长时场次结算不完整')
  pass(hours+' 小时加速演练',total+' 条事件，'+outages+' 次重连，'+rounds+' 轮互动，每分钟核对计数和缓存上限')
 }
 return {hours,total,peaches,outages,rounds,samples,checks,ms:Math.round(performance.now()-began),ok:true}
}
module.exports={suite}
if(parentPort&&workerData?.mode==='simulation'){
 try{
  const result=suite(workerData.hours,v=>parentPort.postMessage({progress:v}))
  parentPort.postMessage({result})
 }catch(e){parentPort.postMessage({failure:e.message})}
}
