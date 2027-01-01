'use strict'
// One SQLite file per broadcaster. Only actual support and explicit local imports
// enter this store. The renderer never receives a database connection.
const {DatabaseSync}=require('node:sqlite')
const {createHash}=require('node:crypto')
const {cnMonth,monthStart,priorMonth,nextMonth,DAY,TERM,getRank,ruleKey,milestone,cleanClub}=require('./lib/club')
const uidOK=v=>/^[1-9]\d{0,19}$/.test(String(v||''))
const hash=parts=>createHash('sha256').update(JSON.stringify(parts)).digest('hex')
const text=(v,max=70)=>String(v||'').replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,max)
function timestamp(v,now){
 const t=Math.trunc(Number(v))
 if(!Number.isSafeInteger(t)||t<=0)return 0
 return t<1e11&&now>1e12?t*1000:t
}
function excluded(evt){
 if(!evt)return false
 const info=evt.danmuInfo
 return !!(evt.clubExcluded||evt.synthetic||evt.isTest||evt.isHistory||evt.anonymousUser||
  evt.userInfo?.anonymousUser||info?.isHistory||info?.anonymousUser||info?.userInfo?.anonymousUser||
  /^(?:test|sim):/i.test(evt.messageKey||evt.messageId||evt.messageID||info?.messageId||info?.messageID||evt.actionId||evt.message_id||''))
}
function restricted(e){
 return excluded(e)||excluded(e.raw)||excluded(e.raw?.raw)
}
function support(e,x,owner,now){
 if(!uidOK(owner)||!x||x.kind!=='gift'||!uidOK(x.uid)||x.uid===owner||x.test||String(e.room_id)!==owner)return
 const r=e.raw||{},detail=r.giftDetail||r.gift||{}
 if(restricted(e))return
 const source=x.peach?'peach':'gift'
 if(!x.peach&&(x.wallet===2||x.giftId===999001||x.giftName==='香蕉'||x.giftName==='主页桃子'))return
 const rawValue=Number(r.value??(detail.price??detail.giftPrice??0)*x.count)
 const p=x.peach?x.count:0,g=x.peach?0:rawValue
 if(!Number.isSafeInteger(p)||!Number.isSafeInteger(g)||p<0||g<0||p>1e8||g>1e11||p+g===0)return
 if(!x.peach&&(x.wallet!==1&&(x.wallet!==0||Number(r.value||0)<=0)))return
 const stable=text(x.peach?x.key:r.messageKey||r.messageId||r.messageID||r.danmuInfo?.messageId||r.danmuInfo?.messageID||r.actionId||e.message_id,240)
 if(/^(?:test|sim):/i.test(stable))return
 // The SDK can set event.ts to the arrival clock. The nested send time is
 // authoritative, particularly across midnight or after a reconnect.
 const sent=timestamp(r.danmuInfo?.sendTime||r.sendTimeMs||r.sendTime||e.ts,now)
 if(!sent&&!stable||sent>now+300000)return
 const at=Math.min(now,sent||now)
 if(at<0||at<now-370*DAY)return
 const fp=hash([source,x.uid,at,x.giftId||x.giftName,x.count,p,g,String(r.comboID??r.comboId??''),Number(x.combo)||1])
 const key=stable?hash([source,x.uid,stable]):fp
 return {key,fp,uid:x.uid,at,p,g,label:text(x.giftName,55),name:text(x.name)||'观众',month:cnMonth(at),stable:!!stable}
}
const schema=[
 'CREATE TABLE IF NOT EXISTS info (id TEXT PRIMARY KEY,value TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS rules (month TEXT PRIMARY KEY,json TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS support (key TEXT PRIMARY KEY,fp TEXT NOT NULL,uid TEXT NOT NULL,at INTEGER NOT NULL,month TEXT NOT NULL,p INTEGER NOT NULL,g INTEGER NOT NULL,label TEXT NOT NULL,name TEXT NOT NULL,origin TEXT NOT NULL,stable INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS support_user ON support(uid,month,at)',
 'CREATE INDEX IF NOT EXISTS support_fp ON support(fp)',
 'CREATE TABLE IF NOT EXISTS scores (month TEXT NOT NULL,uid TEXT NOT NULL,name TEXT NOT NULL,p INTEGER NOT NULL,g INTEGER NOT NULL,rank INTEGER NOT NULL,streak INTEGER NOT NULL,last INTEGER NOT NULL,first INTEGER NOT NULL,PRIMARY KEY(month,uid))',
 'CREATE INDEX IF NOT EXISTS scores_user ON scores(uid,month)',
 'CREATE INDEX IF NOT EXISTS scores_report ON scores(month,rank DESC,last DESC,uid)',
 'CREATE TABLE IF NOT EXISTS awards (month TEXT NOT NULL,uid TEXT NOT NULL,rank INTEGER NOT NULL,start INTEGER NOT NULL,end INTEGER NOT NULL,PRIMARY KEY(month,uid,rank))',
 'CREATE INDEX IF NOT EXISTS awards_end ON awards(end)',
 'CREATE INDEX IF NOT EXISTS awards_start ON awards(start)',
 'CREATE INDEX IF NOT EXISTS awards_uid ON awards(uid,end)',
 'CREATE TABLE IF NOT EXISTS visits (session TEXT NOT NULL,kind TEXT NOT NULL,uid TEXT NOT NULL,at INTEGER NOT NULL,body TEXT NOT NULL,PRIMARY KEY(session,kind,uid))',
 'CREATE INDEX IF NOT EXISTS visits_at ON visits(at)'
]
const compact=(rules)=>({mode:rules.mode,tiers:rules.tiers})
function best(list,at,rankOf){
 let hit=null,streak=0,high=0
 for(const a of list||[]){
  if(a.start>at||at>=a.end)continue
  const rank=rankOf?rankOf(a):a.rank
  if(!hit||rank>high||(rank===high&&a.start>hit.start)){hit=a;high=rank}
  streak=Math.max(streak,a.streak)
 }
 return hit&&{...hit,rank:high,streak}
}
const awardSelect='SELECT a.*,s.streak FROM awards a INNER JOIN scores s ON a.month=s.month AND a.uid=s.uid '
class Ledger{
 constructor(file,owner,now){
  if(!uidOK(owner))throw Error('请先登录主播账号')
  this.owner=owner
  this.statements=new Map()
  this.policies=new Map()
  this.active=new Map()
  this.next=Infinity
  this.db=new DatabaseSync(file)
  try{
   this.db.exec('PRAGMA busy_timeout=450;PRAGMA journal_mode=WAL;PRAGMA synchronous=NORMAL;PRAGMA cache_size=-2048;PRAGMA trusted_schema=OFF;')
   this.transaction(()=>{
    for(const s of schema)this.db.exec(s)
    const put=this.sql('INSERT OR IGNORE INTO info(id,value) VALUES (?,?)')
    put.run('owner',owner);put.run('since',String(now));put.run('schema','1')
    const info=Object.fromEntries(this.sql('SELECT id,value FROM info').all().map(r=>[r.id,r.value]))
    if(info.owner!==owner||info.schema!=='1')throw Error('会员账本不属于当前账号或版本不兼容')
    this.since=Number(info.since)
    this.sql('DELETE FROM visits WHERE at<?').run(now-31*DAY)
   })
   this.reload(now)
  }catch(e){this.close();throw e}
 }
 close(){this.statements.clear();this.db?.close();this.db=null;this.active.clear();this.policies.clear()}
 sql(s){
  let stmt=this.statements.get(s)
  if(!stmt){stmt=this.db.prepare(s);this.statements.set(s,stmt)}
  return stmt
 }
 transaction(fn){
  this.db.exec('BEGIN IMMEDIATE')
  try{const result=fn();this.db.exec('COMMIT');return result}
  catch(e){try{this.db.exec('ROLLBACK')}catch{};this.policies.clear();throw e}
 }
 rules(month,current,lock=false){
  let r=this.policies.get(month)
  if(!r){
   const row=this.sql('SELECT json FROM rules WHERE month=?').get(month)
   if(!row&&!lock)return compact(current)
   r=compact(row?cleanClub(JSON.parse(row.json)):current)
   if(!row)this.sql('INSERT INTO rules VALUES(?,?)').run(month,JSON.stringify(r))
   this.policies.set(month,r)
  }
  return r
 }
 policy(month,cfg){
  const rules=this.rules(month,cfg)
  return {...rules,tiers:rules.tiers.map(t=>this.look(t,cfg)),pending:ruleKey(rules)!==ruleKey(cfg)}
 }
 look(t,cfg){
  const target=cfg.tiers.find(v=>v.id===t.id)
  return target?{...t,name:target.name,icon:target.icon,color:target.color}:t
 }
 // Rank is a position in one month's table, never a permanent tier ID.
 // Place a retired tier between its surviving neighbours for the remainder
 // of its term. Never rewrite the historical rank or thresholds.
 order(a,policy){
  const tiers=policy.tiers
  if(tiers[a.rank-1]?.id===a.tier.id)return a.rank
  const pos=id=>tiers.findIndex(t=>t.id===id)+1
  const current=pos(a.tier.id)
  if(current)return current
  const old=this.rules(a.month).tiers
  let lo=0,hi=old.length+1,left=0,right=tiers.length+1
  for(let i=a.rank-1;i>=1;i--){const n=pos(old[i-1].id);if(n){lo=i;left=n;break}}
  for(let i=a.rank+1;i<=old.length;i++){const n=pos(old[i-1].id);if(n){hi=i;right=n;break}}
  if((!left&&right>tiers.length)||left>=right)return a.rank
  return left+(right-left)*(a.rank-lo)/(hi-lo)
 }
 append(cache,row){
  const list=cache.get(row.uid)||[]
  const tier=this.rules(row.month).tiers[row.rank-1]
  if(!tier)throw Error('缺少历史档位')
  list.push({...row,tier})
  cache.set(row.uid,list)
 }
 reload(now){
  const fresh=new Map()
  let until=Infinity
  for(const row of this.sql(awardSelect+'WHERE a.end>? AND a.start<=?').all(now,now)){
   this.append(fresh,row);until=Math.min(until,row.end)
  }
  this.future=this.sql('SELECT MIN(start) AS ms FROM awards WHERE start>?').get(now).ms??Infinity
  this.active=fresh
  this.clock=now;this.next=until
 }
 syncUser(uid,now){
  this.active.delete(uid)
  for(const row of this.sql(awardSelect+'WHERE a.uid=? AND a.end>? AND a.start<=?').all(uid,now,now)){
   this.append(this.active,row);this.next=Math.min(this.next,row.end)
  }
 }
 tick(now){
  const reset=now<this.clock||now>=this.future||cnMonth(now)!==cnMonth(this.clock)
  const changed=reset||now>=this.next
  if(reset)this.reload(now)
  else if(changed){
   // Expiry can be staggered by seconds. Keep unrelated viewers out of
   // the hot path when a single award ends.
   const ended=this.sql('SELECT DISTINCT uid FROM awards WHERE end>? AND end<=?').all(this.clock,now)
   for(const {uid} of ended){
    const keep=this.active.get(uid)?.filter(a=>a.end>now)
    if(keep?.length)this.active.set(uid,keep)
    else this.active.delete(uid)
   }
   this.next=this.sql('SELECT MIN(end) AS ms FROM awards WHERE end>?').get(now).ms??Infinity
  }
  this.clock=now
  return changed
 }
 member(uid,now,cfg,policy=this.rules(cnMonth(now),cfg)){
  const rankOf=a=>this.order(a,policy)
  const active=best(this.active.get(uid),now,rankOf)
  if(!active)return null
  const later=best(this.active.get(uid),active.end,rankOf)
  return {...active,tier:this.look(active.tier,cfg),after:later?{name:this.look(later.tier,cfg).name,end:later.end}:null}
 }
 already(row){
  if(this.sql('SELECT 1 AS ok FROM support WHERE key=?').get(row.key))return true
  // Use the fingerprint only if either side lacks a platform message ID.
  // Two real receipts can have the same sender, time, amount and gift.
  if(!row.stable)return !!this.sql('SELECT 1 AS ok FROM support WHERE fp=? LIMIT 1').get(row.fp)
  return !!this.sql('SELECT 1 AS ok FROM support WHERE fp=? AND stable=0 LIMIT 1').get(row.fp)
 }
 write(row,origin){
  const {key,fp,uid,at,month,p,g,label,name,stable}=row
  this.sql('INSERT INTO support VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(key,fp,uid,at,month,p,g,label,name,origin,+stable)
 }
 updateScore(row,policy,prior){
  const {month,uid,at,name}=row
  const p=(prior?.p||0)+row.p,g=(prior?.g||0)+row.g
  if(!Number.isSafeInteger(p)||!Number.isSafeInteger(g))throw Error('本月累计超过安全范围')
  const rank=getRank(policy,p,g)
  let first=prior?.first||0,streak=prior?.streak||0
  const earned=rank>(prior?.rank||0)
  if(earned){
   if(!first){
    first=at
    streak=1+(this.sql('SELECT streak FROM scores WHERE month=? AND uid=?').get(priorMonth(month),uid)?.streak||0)
   }
   this.sql('INSERT INTO awards VALUES(?,?,?,?,?)').run(month,uid,rank,at,at+TERM)
  }
  const score={month,uid,name,p,g,rank,streak,last:at,first}
  this.sql('INSERT OR REPLACE INTO scores VALUES(?,?,?,?,?,?,?,?,?)').run(month,uid,name,p,g,rank,streak,at,first)
  return {score,earned,joined:earned&&!prior?.first}
 }
 // A late homepage notification can move a threshold crossing earlier. Recompute
 // that viewer only, in event time, with the original month's rules.
 rebuild(uid,from){
  this.sql('DELETE FROM awards WHERE uid=? AND month>=?').run(uid,from)
  this.sql('DELETE FROM scores WHERE uid=? AND month>=?').run(uid,from)
  let last
  for(const row of this.sql('SELECT * FROM support WHERE uid=? AND month>=? ORDER BY month,at,rowid').iterate(uid,from)){
   last=this.updateScore(row,this.rules(row.month),last?.month===row.month?last:null).score
  }
 }
 record(row,cfg,now){
  if(!row||this.already(row))return
  const {uid,month,at}=row
  const prior=this.sql('SELECT * FROM scores WHERE uid=? ORDER BY month DESC LIMIT 1').get(uid)
  const late=prior&&prior.last>at
  const result=this.transaction(()=>{
   const policy=this.rules(month,cfg,true)
   this.write(row,'live')
   if(late){this.rebuild(uid,month);return {late:true}}
   return this.updateScore(row,policy,prior?.month===month?prior:null)
  })
  if(result.earned||result.late)this.syncUser(uid,now)
  return result
 }
 /**
  * Import is explicit and bounded. Never take computed tiers, awards, names
  * of members or amounts from a viewer-facing client as proof of support.
  */
 merge(rows,cfg,now,backup=null){
  const uids=new Map()
  let added=0
  const since=backup?Math.min(this.since,backup.since):this.since
  this.transaction(()=>{
   if(backup){
    for(const [month,policy] of backup.rules){
     if(ruleKey(this.rules(month,policy))!==ruleKey(policy))throw Error(month+' 的入会规则与本机记录不同，未合并')
    }
   }
   for(const row of rows){
    if(this.already(row))continue
    this.rules(row.month,backup?backup.rules.get(row.month):cfg,true)
    this.write(row,backup?row.origin:'local');added++
    if(!uids.has(row.uid)||uids.get(row.uid)>row.month)uids.set(row.uid,row.month)
   }
   for(const [uid,from] of uids)this.rebuild(uid,from)
   if(added&&since!==this.since)this.sql("UPDATE info SET value=? WHERE id='since'").run(String(since))
  })
  if(added)this.since=since
  this.reload(now)
  return added
 }
 visit(session,kind,uid,at,body=''){
  return this.sql('INSERT OR IGNORE INTO visits VALUES(?,?,?,?,?)').run(session,kind,uid,at,body).changes===1
 }
 visits(session,kind,limit=100){
  return this.sql('SELECT uid,body,at FROM visits WHERE session=? AND kind=? ORDER BY at,rowid LIMIT ?').all(session,kind,limit)
 }
 report(q,cfg,now){
  this.tick(now)
  const current=cnMonth(now),month=q.month||current
  monthStart(month)
  if(month>current)throw Error('请选择本月或之前的月份')
  const rules=this.rules(month,cfg)
  const reportAt=month===current?now:monthStart(nextMonth(month))-1
  let active=this.active
  if(month!==current){
   active=new Map()
   for(const row of this.sql(awardSelect+'WHERE a.end>? AND a.start<=?').all(reportAt,reportAt))this.append(active,row)
  }
  const totals=this.sql('SELECT COUNT(*) AS supporters,COUNT(CASE WHEN rank>0 THEN 1 END) AS earned,COALESCE(SUM(p),0) AS p,COALESCE(SUM(g),0) AS g,COUNT(CASE WHEN streak>=2 THEN 1 END) AS repeat FROM scores WHERE month=?').get(month)
  const counts=this.sql('SELECT rank,COUNT(*) AS n FROM scores WHERE month=? AND rank>0 GROUP BY rank').all(month)
  const returning=this.sql('SELECT COUNT(*) AS n FROM scores s WHERE s.month=? AND s.rank>0 AND s.streak=1 AND EXISTS(SELECT 1 FROM scores p WHERE p.uid=s.uid AND p.month<s.month AND p.rank>0)').get(month).n
  const tiers=rules.tiers.map((t,i)=>({...month===current?this.look(t,cfg):t,count:counts.find(v=>v.rank===i+1)?.n||0}))
  const tab=['members','active'].includes(q.tab)?q.tab:'supporters'
  const limit=q.export?50000:25
  const page=Math.min(100000,Math.max(1,Math.trunc(+q.page||1)))
  const offset=(page-1)*limit
  const name=text(q.name,48)
  const allActive=tab==='active'
  const where=' WHERE s.month=?'+(tab==='members'?' AND s.rank>0':'')+(name?' AND (instr(s.name,?)>0 OR instr(s.uid,?)>0)':'')
  const args=name?[month,name,name]:[month]
  let total,raw
  if(allActive){
   const select=' FROM awards a JOIN scores s ON a.uid=s.uid AND a.month=s.month WHERE a.start<=? AND a.end>?'+(name?' AND (instr(s.name,?)>0 OR instr(s.uid,?)>0)':'')
   const params=name?[reportAt,reportAt,name,name]:[reportAt,reportAt]
   total=this.sql('SELECT COUNT(DISTINCT a.uid) AS n'+select).get(...params).n
   raw=this.sql('WITH matches AS (SELECT a.uid,MAX(a.rank) AS high,MAX(s.name) AS fallback'+select+' GROUP BY a.uid ORDER BY high DESC,a.uid LIMIT ? OFFSET ?) SELECT m.uid,coalesce(s.name,m.fallback) AS name,coalesce(s.p,0) AS p,coalesce(s.g,0) AS g,coalesce(s.rank,0) AS rank,coalesce(s.streak,0) AS streak,s.first FROM matches m LEFT JOIN scores s ON s.uid=m.uid AND s.month=? ORDER BY m.high DESC,m.uid').all(...params,limit,offset,month)
  }else{
   total=this.sql('SELECT COUNT(*) AS n FROM scores s'+where).get(...args).n
   raw=this.sql('SELECT s.* FROM scores s'+where+' ORDER BY rank DESC,last DESC,uid LIMIT ? OFFSET ?').all(...args,limit,offset)
  }
  if(q.export&&total>limit)throw Error('名单超过 5 万人，请先按昵称或 UID 筛选')
  const rankOf=a=>this.order(a,rules)
  const rows=raw.map(x=>{
   const a=best(active.get(x.uid),reportAt,rankOf)
   const after=a&&best(active.get(x.uid),a.end,rankOf)
   const card=milestone(x.streak)
   return {...x,earned:x.rank?tiers[x.rank-1]:null,active:a?(month===current?this.look(a.tier,cfg):a.tier):null,
    end:a?.end||0,after:after?{name:this.look(after.tier,cfg).name,end:after.end}:null,card,
    activeStreak:a?.streak||0}
  })
  return {month,current,reportAt,tiers,total,page,limit,rows,tab,since:this.since,active:active.size,...totals,
   mode:rules.mode,returning,newcomers:totals.earned-totals.repeat-returning,partial:this.since>monthStart(priorMonth(month))}
 }
 detail({uid,month,page=1}){
  if(!uidOK(uid))throw Error('请选择观众')
  monthStart(month)
  const offset=Math.min(1000000,Math.max(0,(Math.trunc(+page||1)-1)*30))
  const policy=this.rules(month,cleanClub({}),false)
  const total=this.sql('SELECT COUNT(*) AS n FROM support WHERE uid=? AND month=?').get(uid,month).n
  const events=this.sql('SELECT at,p,g,label,origin FROM support WHERE uid=? AND month=? ORDER BY at DESC,rowid DESC LIMIT 30 OFFSET ?').all(uid,month,offset)
  const awards=this.sql('SELECT month,start,end,rank FROM awards WHERE uid=? AND month<=? AND end>? ORDER BY start,rank').all(uid,month,monthStart(month)).map(a=>({...a,name:this.rules(a.month).tiers[a.rank-1].name}))
  // Use each original schedule. Multiple tiers can be reached in one second.
  const latest=new Map()
  for(const a of awards){
   const prior=latest.get(a.month)
   const previous=this.rules(a.month).tiers[a.rank-1].id
   const same=awards.some(v=>v.month<a.month&&v.end>a.start&&this.rules(v.month).tiers[v.rank-1].id===previous)
   a.reason=a.month!==month?(a.month===priorMonth(month)?'上月延续':'前期延续'):same?'跨月续期':prior?'升级':'本月达标'
   latest.set(a.month,a.rank)
  }
  const first=this.sql('SELECT MIN(first) AS ms FROM scores WHERE uid=? AND rank>0 AND month<=?').get(uid,month).ms
  return {events,awards,total,first,policy}
 }
}
module.exports={Ledger,support,uidOK,text,best,restricted}
