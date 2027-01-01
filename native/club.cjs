'use strict'
const path=require('node:path'),fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const {cnMonth,monthStart,appearance,ruleKey,memberWelcome,milestone}=require('./lib/club')
const {Ledger,support,uidOK,text}=require('./club-ledger.cjs')
const {key:songKey}=require('./song-desk.cjs')
const online=(engine)=>!!engine.owner&&engine.owner===engine.room
const pick=({id,name,icon,color})=>({id,name,icon,color})
function memberGate(d,tiers){
 const scope=d.memberScope??'all'
 if(scope==='all')return
 if(scope==='active')return {scope,label:'有效会员'}
 if(!['exact','min'].includes(scope))throw Error('请重新选择抽奖范围')
 const t=tiers.find(v=>v.id===d.tierId)
 if(!t)throw Error('请重新选择抽奖等级')
 return {scope,id:t.id,rank:t.rank,label:scope==='min'?t.name+'及以上':'仅限'+t.name}
}
function inScope(gate,a){
 if(!gate)return true
 return !!a&&(gate.scope==='active'||gate.scope==='min'&&(a.tier.id===gate.id||a.rank>=gate.rank)||gate.scope==='exact'&&a.tier.id===gate.id)
}
const softError='读取或保存桃友会记录失败。请检查磁盘空间与目录权限，再点月度统计重试。'
class Club{
 constructor(engine){
  this.engine=engine
  this.version=0
  this.error=''
  this.reset()
  this.sync()
 }
 get prefs(){return this.engine.config.club}
 get enabled(){return !!this.prefs?.enabled&&!!this.engine.owner}
 get here(){return this.enabled&&online(this.engine)}
 get file(){return path.join(this.engine.dir,'peach-club.sqlite3')}
 reset(){
  this.pending=null
  this.restore=null
  this.preview=null
  this.banners=[]
  this.curtain=null
  this.session=''
  this.encore=[]
  this.chosen=null
  this.recent=new Map()
  this.firstSeen=new Set()
  this.lastVisit=0
 }
 close(){
  this.reset()
  this.store?.close()
  this.store=null
  this.legacy=[];this.cache=null
 }
 open(){
  if(!uidOK(this.engine.owner))throw Error('请先登录二代主播账号')
  if(!this.store){
   fs.mkdirSync(this.engine.dir,{recursive:true})
   this.store=new Ledger(this.file,this.engine.owner,this.engine.now())
  }
  return this.store
 }
 sync(){
  this.version++
  this.restore=null
  if(this.lastFrequency!==this.prefs?.welcome){
   this.recent.clear()
   this.lastFrequency=this.prefs?.welcome
  }
  this.pending=null
  this.preview=null
  this.cache=null
  if(!this.enabled){this.close();this.error='';return}
  try{
   this.open()
   this.refreshOld()
   if(!this.here||!this.prefs.web)this.curtain=null
   this.banners=[]
   if(this.here)this.live(this.engine.goal?.getLiveSnapshot().activeSession?.liveId)
   this.error=''
  }catch{this.error=softError}
 }
 live(id){
  if(!this.here||!this.store||!id||String(id).startsWith('homepage-peach-'))return
  const session=text(id,150)
  if(!session||session===this.session)return
  this.reset()
  try{
   this.encore=this.store.visits(session,'encore',100).map(x=>({uid:x.uid,...JSON.parse(x.body)}))
   this.chosen=this.store.visits(session,'chosen')[0]?.body||null
   this.session=session
  }catch{this.error=softError}
 }
 currentRules(){
  const month=cnMonth(this.engine.now())
  if(!this.store)return {...this.prefs,pending:false,month}
  try{
   if(!this.cache||this.cache.month!==month)this.cache={month,...this.store.policy(month,this.prefs)}
  }catch{
   this.error=softError
   return {...this.prefs,pending:false,month}
  }
  return this.cache
 }
 impact(id){
  const now=this.engine.now()
  let affected=0,last=0
  for(const list of this.store?.active.values()||[]){
   let match=false
   for(const a of list)if(a.tier.id===id&&a.end>now){
    match=true
    last=Math.max(last,a.end)
   }
   if(match)affected++
  }
  return {affected,last}
 }
 choices(){
  const policy=this.currentRules()
  const opts=policy.tiers.map((t,i)=>({...pick(t),rank:i+1}))
  // Old tiers continue to work until the final entitlement attached to them ends.
  if(this.enabled&&this.store){
   for(const a of this.legacy||[]){
    if(a.end>this.engine.now()&&!opts.some(o=>o.id===a.tier.id))opts.push({...pick(a.tier),rank:this.store.order(a,policy),retired:true})
   }
  }
  return opts.sort((a,b)=>a.rank-b.rank)
 }
 refreshOld(){
  const old=new Map()
  for(const list of this.store?.active.values()||[])for(const a of list){
   if(!old.has(a.tier.id)||old.get(a.tier.id).end<a.end)old.set(a.tier.id,a)
  }
  this.legacy=Array.from(old.values())
  this.legacyMonth=cnMonth(this.engine.now())
 }
 status(){
  const c=this.currentRules()
  return {version:this.version,enabled:this.enabled,here:this.here,month:c.month,pending:c.pending,
    tiers:this.choices(),session:!!this.session,error:this.error,since:this.store?.since||0,
    encore:this.here&&this.prefs.encore?this.encore:[],chosen:this.here?this.chosen:null,curtainEnd:this.curtain?.until||0}
 }
 tick(now){
  if(this.restore&&this.restore.until<=now)this.restore=null
  if(!this.enabled||!this.store)return
  let changed=false
  try{
   const previous=this.store.active
   if(this.store.tick(now)){
    // Expiring a single award need not rescan the entire room. The list of
    // retired tiers is rebuilt on a month, rule, import or clock change.
    const month=cnMonth(now)
    if(month!==this.legacyMonth||previous!==this.store.active||now<this.lastNow){
     this.refreshOld();this.cache=null;this.pending=null
    }
    this.version++;changed=true
   }
   this.lastNow=now
   if(this.pending&&this.pending.until<=now)this.pending=null
   if(this.preview&&this.preview.expires<=now)this.preview=null
   if(this.curtain?.until<=now){this.curtain=null;changed=true}
   if(this.curtain&&this.curtain.names.length>8){
    const page=Math.floor((now-this.curtain.start)/4000)
    if(this.curtain.page!==page){this.curtain.page=page;changed=true}
   }
   if(this.banners.some(a=>a.until<=now)){this.banners=this.banners.filter(a=>a.until>now);changed=true}
   if(this.recent.size&&now-this.lastVisit>60000){
    this.lastVisit=now
    if(this.prefs.welcome!=='once'||this.session)for(const [uid,time] of this.recent)if(now-time>300000)this.recent.delete(uid)
   }
  }catch{this.error=softError}
  if(changed)this.engine.signal('live')
 }
 member(uid,at=this.engine.now()){
  return this.here&&this.store?.active.has(uid)?this.store.member(uid,at,this.prefs,this.currentRules()):null
 }
 line(x,local){
  if(!this.here||x.test||x.noMember||x.kind!=='danmaku'||!(local?this.prefs.local:this.prefs.web))return
  const a=this.member(x.uid)
  if(a)return appearance(this.prefs,a.tier,a.streak)
 }
 broadcast(local){
  if(!this.here||!(local?this.prefs.local:this.prefs.web))return
  const now=this.engine.now()
  const banners=this.banners.filter(x=>x.until>now)
  let curtain
  if(!local&&this.curtain?.until>now){
   const {id,month,start,until,names,count}=this.curtain
   const pages=Math.max(1,Math.ceil(names.length/8))
   const page=Math.floor(Math.max(0,now-start)/4000)%pages
   curtain={id,month,count,start,until,page,pages,names:names.slice(page*8,page*8+8)}
  }
  if(banners.length||curtain)return {banners,curtain}
 }
 hostNotice(body,kind='welcome'){
  if(this.prefs.local)this.engine.signal('clubHost',{kind,body,version:this.engine.version,epoch:this.engine.roomEpoch})
 }
 banner(a,body,reason,quietWeb=false,quietHost=false){
  const c=this.prefs,at=this.engine.now()
  if(!quietHost)this.hostNotice(body,reason)
  if(quietWeb||!c.web&&!c.local)return
  this.banners.push({id:randomUUID(),body,reason,member:appearance(c,a.tier,a.streak),until:Math.min(at+5200,a.end)})
  this.banners=this.banners.slice(-2)
 }
 record(e,x,quietWeb,quietHost=quietWeb){
  if(!this.enabled||x.kind!=='gift'||x.test)return
  const now=this.engine.now(),row=support(e,x,this.engine.owner,now)
  if(!row)return
  const before=this.member(x.uid,now)
  try{
   const result=this.open().record(row,this.prefs,now)
   if(!result)return
   this.error='';this.version++;this.cache=null
   if((quietWeb&&quietHost)||!this.here||result.late||!result.earned||now-row.at>600000)return
   const a=this.member(x.uid,now)
   if(!a||a.start!==row.at)return
   if(this.prefs.cheer){
    const verb=!before?'点亮了':before.rank<a.rank?'升级为':before.rank===a.rank?'续期了':'点亮了'
    this.banner(a,x.name+' '+verb+'「'+a.tier.name+'」！','cheer',quietWeb,quietHost)
   }
   if(!quietHost&&this.prefs.cards&&result.joined&&milestone(a.streak)===a.streak)this.hostNotice(x.name+' 达成连续 '+a.streak+' 个月，月度统计中可保存纪念签。','card')
  }catch{this.error=softError}
 }
 interact(e,x,visible){
  if(!this.here||!this.store||x.test||x.noMember||!uidOK(x.uid))return
  if(!['enter','danmaku'].includes(x.kind))return
  const now=this.engine.now(),a=this.member(x.uid,now)
  if(!a)return
  const c=this.prefs
  try{
   if(x.kind==='enter'&&visible&&c.welcome!=='off'){
    const last=this.recent.get(x.uid)
    if(last!==undefined&&now-last<(c.welcome==='few'?300000:1200))return
    if(c.welcome==='once'){
     if(this.session){if(!this.store.visit(this.session,'welcome',x.uid,now))return}
     else if(last!==undefined)return
    }
    this.recent.set(x.uid,now)
    if(this.recent.size>10000)this.recent.delete(this.recent.keys().next().value)
    this.banner(a,memberWelcome(c,a.tier,x.name,a.streak),'welcome')
   }
   if(x.kind!=='danmaku')return
   if(visible&&c.first&&c.local&&this.session){
    const seen=this.firstSeen??=new Set()
    const token=this.session+'|'+x.uid
    if(!seen.has(token)){
     if(this.store.visit(this.session,'first',x.uid,now))this.hostNotice(a.tier.name+' '+x.name+' 本场首次发言'+(a.streak>1?' · 连续 '+a.streak+' 个月':''),'first')
     seen.add(token)
     if(seen.size>12000)seen.delete(seen.values().next().value)
    }
   }
   if(!c.encore||!this.engine.games.accept||!this.session||this.chosen||this.encore.length>=100)return
   const title=/^返场[@＠](.+)$/u.exec(x.message.trim())?.[1]?.trim()
   const cfg=this.engine.config
   if(!title||title.length>100||cfg.songUsers.includes(x.uid)||cfg.songWords.some(w=>title.includes(w)))return
   const entry={title,name:x.name,tier:a.tier.name,outside:!this.engine.songDesk.contains(title)}
   if(this.store.visit(this.session,'encore',x.uid,now,JSON.stringify(entry)))this.encore.push({uid:x.uid,...entry})
  }catch{this.error=softError}
 }
 selectEncore(d){
  const {engine}=this,c=engine.config
  if(!this.here||!this.prefs.encore||!engine.games.accept||!this.session||!this.store||this.chosen)throw Error('请在本场开启会员返场，且每场只能选一首')
  const item=this.encore.find(s=>s.uid===d.uid)
  if(!item||c.blocked.includes(item.uid)||c.songUsers.includes(item.uid)||c.songWords.some(w=>item.title.includes(w))||c.words.some(w=>item.title.includes(w)||item.name.includes(w)))throw Error('候选已失效或已被屏蔽')
  if(engine.games.songs.some(s=>s.status==='待唱'&&songKey(s.title)===songKey(item.title)))throw Error('这首歌已经在待唱队列中，可选其他候选')
  if(engine.games.libraryOnly&&!engine.songDesk.contains(item.title))throw Error('目前仅接受曲库内的点歌，请选择其他候选')
   const backup=engine.games.songs.slice()
  try{
   this.store.transaction(()=>{
    if(!this.store.visit(this.session,'chosen','host',engine.now(),item.title))throw Error('本场已经选择过返场')
    if(!engine.addSong(item))throw Error('未加入，请检查待唱上限和不想唱列表')
   })
  }catch(e){engine.games.songs=backup;throw e}
  const row=engine.songDesk.record(item.title,item)
   row.reason='桃友返场'
   row.outside=item.outside??row.outside
   engine.songDesk.link(engine.games.songs.at(-1),row)
   this.chosen=item.title
 }
 drawGate(d){
  if(!d.memberScope||d.memberScope==='all')return
  if(!this.here||!this.store||this.error)throw Error('请先在自己的直播间开启桃友会，并检查账本状态')
  return memberGate(d,this.choices())
 }
 eligible(gate,x){
  if(!gate)return true
  const a=this.member(x.uid)
  if(!a||this.error||x.test||x.noMember)return false
  if(gate.scope==='min'){
   const rank=this.currentRules().tiers.findIndex(t=>t.id===gate.id)+1
   if(rank)return a.rank>=rank
  }
  return inScope(gate,a)
 }
 report(q){
  if(!this.engine.owner||(!this.store&&!fs.existsSync(this.file)))return null
  try{
   this.tick(this.engine.now())
   const data=this.open().report(q,this.prefs,this.engine.now())
   this.error=''
   return data
  }catch{throw Error('会员月报读取失败，请检查月份、筛选范围和磁盘状态')}
 }
 prepareThanks({month,showNames=false}){
  if(!this.here||!this.store||!this.prefs.web)throw Error('请先开启本房间的会员观众画面')
  if(this.engine.webReady&&!this.engine.webReady())throw Error('请检查本机挂件服务')
  monthStart(month)
  if(month>cnMonth(this.engine.now()))throw Error('请选择已经开始的月份')
  const count=this.store.sql('SELECT COUNT(*) AS n FROM scores WHERE month=? AND rank>0').get(month).n
  if(!count)throw Error('这个月还没有达标观众')
  let names=[]
  if(showNames===true){
   const c=this.engine.config,hidden=new Set(c.blocked)
   names=this.store.sql('SELECT uid,name FROM scores WHERE month=? AND rank>0 ORDER BY first,uid LIMIT 1001').all(month)
    .filter(v=>!hidden.has(v.uid)&&!c.words.some(w=>v.name.includes(w))).map(v=>v.name.slice(0,20))
   if(count>1000)throw Error('超过 1000 位桃友，请选择仅展示人数')
  }
  const now=this.engine.now(),duration=Math.max(20000,Math.ceil(names.length/8)*4000)
  this.preview={token:randomUUID(),month,count,names,duration,expires:now+180000}
  return this.preview
 }
 thanks({token}){
  const now=this.engine.now(),draft=this.preview
  if(!this.here||!this.store||!this.prefs.web||!draft||draft.token!==token||draft.expires<=now)throw Error('请先重新预览月末谢幕')
  if(this.engine.webReady&&!this.engine.webReady())throw Error('请检查本机挂件服务')
  const {month,count,names,duration}=draft
  this.preview=null
  this.curtain={id:randomUUID(),month,count,names,start:now,until:now+duration,page:0}
  this.engine.signal('live')
  return true
 }
}
module.exports={Club,memberGate,inScope}
