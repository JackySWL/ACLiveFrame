'use strict'
// Portable receipts. Keep this file separate from shareable theme / settings
// bundles. Never open a supplied database or trust a stored membership level.
const fs=require('node:fs'),path=require('node:path')
const {createHash,randomUUID}=require('node:crypto')
const {cnMonth,monthStart,cleanClub,ruleKey,isAsset}=require('./lib/club')
const {uidOK,text}=require('./club-ledger.cjs')
const magic='ACLiveFrame.Peaches.v1'
const size=48*1024*1024,limit=100000
const hash=buffer=>createHash('sha256').update(buffer).digest('hex')
const error='备份格式不正确或文件不完整，原账本未改变'
const tooBig='单个文件最多 10 万笔、48 MB，请按月分别备份'
const ext='peachbook'
const filters=[{name:'桃友会记录（含观众资料）',extensions:[ext]}]
// The settings archive only covers currently configured tiers. Include the
// small, rasterized emblems in historical schedules with the private receipts.
const pngHeader=Buffer.from('89504e470d0a1a0a0000000d49484452','hex')
const pngEnd=Buffer.from('0000000049454e44ae426082','hex')
function smallPng(buf){
 return buf.length>=45&&buf.length<=256*1024&&buf.subarray(0,16).equals(pngHeader)
  &&buf.subarray(-12).equals(pngEnd)&&[16,20].every(i=>buf.readUInt32BE(i)>0&&buf.readUInt32BE(i)<=256)
}
function badges(engine,rules){
 const arts=new Map()
 let bytes=0
 for(const rule of rules.values())for(const {icon} of rule.tiers){
  if(!isAsset(icon)||arts.has(icon))continue
  const data=require('./club-tools.cjs').iconData(engine,icon).split(',')[1]
  if(!data||!smallPng(Buffer.from(data,'base64')))continue
  bytes+=data.length
  if(bytes>size)throw Error(tooBig)
  arts.set(icon,data)
 }
 return [...arts]
}
function readBadges(list,rules){
 const allowed=new Set()
 for(const {tiers} of rules.values())for(const t of tiers)if(isAsset(t.icon))allowed.add(t.icon)
 const arts=new Map()
 if(!Array.isArray(list)||list.length>allowed.size)throw Error(error)
 for(const pair of list){
  if(!Array.isArray(pair)||pair.length!==2)throw Error(error)
  const [id,b64]=pair
  if(!allowed.has(id)||arts.has(id)||typeof b64!=='string'||b64.length>350000)throw Error(error)
  const png=Buffer.from(b64,'base64')
  if(!smallPng(png)||png.toString('base64')!==b64)throw Error(error)
  arts.set(id,png)
 }
 return arts
}
function withBadges(engine,db,backup,merge){
 const dir=path.join(engine.dir,'assets'),copied=[],mapped=new Map()
 try{
  // Only a newly created schedule may use the recovered pictures. Existing
  // schedules and local files win every conflict. Never use a supplied path.
  for(const [month,rule] of backup.rules){
   if(db.sql('SELECT 1 FROM rules WHERE month=?').get(month))continue
   for(const [i,tier] of rule.tiers.entries()){
    const old=tier.icon
    if(!isAsset(old))continue
    const bytes=backup.badges.get(old)
    if(!bytes){tier.icon=['spring','valor','cloud'][Math.min(i,2)];continue}
    if(!mapped.has(old)){
     fs.mkdirSync(dir,{recursive:true})
     if(fs.lstatSync(dir).isSymbolicLink())throw Error('请检查素材目录')
     const filename=randomUUID()+'.png',file=path.join(dir,filename)
     let image=bytes
     if(process.versions.electron){
      const raster=require('electron').nativeImage.createFromBuffer(bytes)
      if(raster.isEmpty()||raster.getSize().width>256||raster.getSize().height>256)throw Error(error)
      image=raster.toPNG()
      if(!smallPng(image))throw Error(error)
     }
     fs.writeFileSync(file,image,{flag:'wx'})
     copied.push(file);mapped.set(old,'/assets/'+filename)
    }
    tier.icon=mapped.get(old)
   }
  }
  return merge()
 }catch(e){
  for(const file of copied)try{fs.unlinkSync(file)}catch{}
  throw e
 }
}
function ready(engine,restore=false){
 if(!uidOK(engine.owner))throw Error('请先登录原主播账号')
 if(restore&&(engine.room!==engine.owner||engine.goal.getLiveSnapshot().activeSession||engine.games.draw?.active||engine.games.draw?.round))throw Error('请先结束本场直播和抽奖，在自己的房间恢复')
}
function encode(engine,month=''){
 ready(engine)
 if(month)monthStart(month)
 if(!engine.club.store&&!fs.existsSync(engine.club.file))throw Error('暂时没有应援记录可备份')
 const store=engine.club.open()
 const query='SELECT * FROM support'+(month?' WHERE month=?':'')+' ORDER BY rowid LIMIT 100001'
 const rules=new Map(),rows=[]
 for(const r of store.sql(query).iterate(...(month?[month]:[]))){
  if(rows.length>=limit)throw Error(tooBig)
  if(!rules.has(r.month))rules.set(r.month,store.rules(r.month))
  rows.push([r.key,r.fp,r.uid,r.at,r.p,r.g,r.label,r.name,r.origin,r.stable])
 }
 if(!rows.length)throw Error('所选范围还没有可备份的应援')
 const payload=JSON.stringify({owner:engine.owner,since:store.since,all:!month,rules:[...rules],rows,badges:badges(engine,rules)})
 const buffer=Buffer.from(magic+'\n'+hash(payload)+'\n'+payload,'utf8')
 if(buffer.length>size)throw Error(tooBig)
 return {buffer,total:rows.length}
}
function decode(buffer,owner,now){
 if(!Buffer.isBuffer(buffer)||buffer.length>size||!uidOK(owner))throw Error(error)
 // The checksum detects accidental damage, not authorship. Always request
 // explicit consent for the selected file and validate every field.
 const body=buffer.subarray(magic.length+66)
 if(buffer.subarray(0,magic.length+66).toString()!==magic+'\n'+hash(body)+'\n')throw Error(error)
 let src
 try{src=JSON.parse(body.toString('utf8'))}catch{throw Error(error)}
 if(!src||src.owner!==owner)throw Error('这份桃友会记录不属于当前主播账号')
 const validClock=v=>Number.isSafeInteger(v)&&v>=946684800000&&v<=now
 if(!validClock(src.since)||!Array.isArray(src.rules)||!src.rules.length||src.rules.length>1200||!Array.isArray(src.rows)||!src.rows.length||src.rows.length>limit)throw Error(error)
 const rules=new Map(),rows=[],seen=new Set(),used=new Set()
 for(const pair of src.rules){
  if(!Array.isArray(pair)||pair.length!==2)throw Error(error)
  const [month,rule]=pair
  if(typeof month!=='string'||!validClock(monthStart(month))||rules.has(month)||!Array.isArray(rule?.tiers))throw Error(error)
  const {tiers,mode}=cleanClub(rule)
  rules.set(month,{tiers,mode})
 }
 const id=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
 for(const fields of src.rows){
  if(!Array.isArray(fields)||fields.length!==10)throw Error(error)
  const [key,fp,uid,at,p,g,label,name,origin,stable]=fields
  if(!id(key)||!id(fp)||seen.has(key)||typeof uid!=='string'||!uidOK(uid)||uid===owner||!validClock(at))throw Error(error)
  if(!Number.isSafeInteger(p)||p<0||p>1e8||!Number.isSafeInteger(g)||g<0||g>1e11||!!p===!!g)throw Error(error)
  if(typeof name!=='string'||typeof label!=='string'||!['live','local'].includes(origin)||![0,1].includes(stable)||(!stable&&key!==fp))throw Error(error)
  const month=cnMonth(at)
  if(!rules.has(month))throw Error(error)
  seen.add(key);used.add(month)
  rows.push({key,fp,uid,at,month,p,g,label:text(label,55),name:text(name)||'观众',origin,stable:!!stable})
 }
 if(used.size!==rules.size)throw Error(error)
 return {rules,rows,since:src.all===true?src.since:now,badges:readBadges(src.badges??[],rules)}
}
function stage(engine,buffer){
 ready(engine,true)
 const c=engine.club,now=engine.now()
 c.restore=null
 const backup=decode(buffer,engine.owner,now)
 const db=c.store||(fs.existsSync(c.file)?c.open():null)
 if(db)for(const [month,rules] of backup.rules){
  if(ruleKey(db.rules(month,rules))!==ruleKey(rules))throw Error(month+' 已有不同的门槛，未合并。请核对备份')
 }
 const ids=new Set()
 let total=0
 for(const row of backup.rows)if(!db?.already(row)){ids.add(row.uid);total++}
 const months=[...backup.rules.keys()].sort(),token=randomUUID()
 if(total)c.restore={token,until:now+180000,backup}
 return {token,users:ids.size,total,skipped:backup.rows.length-total,from:months[0],to:months.at(-1),badges:backup.badges.size}
}
function restore(engine,d){
 ready(engine,true)
 const c=engine.club,now=engine.now(),item=c.restore
 if(!item||item.token!==d.token||item.until<=now||d.confirm!==true)throw Error('请重新选择备份并确认恢复')
 c.restore=null
 const db=c.open()
 const n=withBadges(engine,db,item.backup,()=>db.merge(item.backup.rows,c.prefs,now,item.backup))
 c.pending=null;c.preview=null;c.version++;c.cache=null;c.refreshOld()
 engine.signal('live')
 return '已合并 '+n+' 笔记录，当前设置没有改变'
}
async function choose(engine,dialog,win,valid){
 ready(engine,true)
 const club=engine.club
 club.restore=null
 const r=await dialog.showOpenDialog(win,{properties:['openFile'],title:'只选择自己导出的桃友会备份',filters})
 if(r.canceled||!valid())return
 const file=r.filePaths[0]
 if(!file||path.extname(file).toLowerCase()!=='.'+ext)throw Error(error)
 const stat=await fs.promises.lstat(file)
 if(stat.size>size||!stat.isFile())throw Error(error)
 const data=await fs.promises.readFile(file)
 if(!valid()||engine.club!==club)return
 return stage(engine,data)
}
async function save(engine,dialog,win,valid,month){
 ready(engine)
 if(month)monthStart(month)
 const r=await dialog.showSaveDialog(win,{title:'保存到自己的电脑，不要公开分享',defaultPath:'桃友会-'+(month||'全量')+'-'+Date.now()+'.'+ext,filters})
 if(r.canceled||!r.filePath||!valid())return
 const destination=r.filePath
 if(path.extname(destination).toLowerCase()!=='.'+ext)throw Error('请保留 .peachbook 文件后缀')
 const {buffer,total}=encode(engine,month)
 // A new file only. Never overwrite an earlier recovery point.
 try{await fs.promises.writeFile(destination,buffer,{flag:'wx',mode:0o600})}
 catch(e){throw Error(e.code==='EEXIST'?'该文件已存在，请换一个新文件名':'保存失败，请核对可用空间和目录权限')}
 return '已备份 '+total+' 笔应援记录，请私下保管'
}
module.exports={encode,decode,stage,restore,choose,save}
