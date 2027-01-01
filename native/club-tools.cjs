'use strict'
const fs=require('node:fs'),path=require('node:path')
const {randomUUID,randomInt}=require('node:crypto')
const {memberGate,inScope}=require('./club.cjs')
const {cnMonth,monthStart,DAY,cleanClub,ruleKey}=require('./lib/club')
const {Ledger,support,uidOK}=require('./club-ledger.cjs')
const {parse}=require('./engine.cjs')
const demoNow=Date.parse('2027-01-15T20:00:00+08:00')
const demoPeople=['小满','月白','青团','南风','阿卷','小桔','小雪']
function example(input,fn){
 const cfg=cleanClub(input||{})
 const db=new Ledger(':memory:','900000100',demoNow)
 try{
  const sample=(i,n,p,g=0)=>{
   const d=new Date(demoNow);d.setUTCMonth(d.getUTCMonth()-n)
   const at=d.valueOf()+(i===5&&n===1?15*DAY:0)
   db.record({month:cnMonth(at),uid:'77'+(i+1),at,p,g:Math.round(g*1000),name:demoPeople[i],label:p?'主页桃子':'星光',stable:true,key:'demo'+i+'/'+n,fp:'example'+i+'/'+n},cfg,demoNow)
  }
  for(const [i,months] of [3,6,12,1,1,2,1].entries()){
   const t=cfg.tiers[Math.min(i%3,cfg.tiers.length-1)]
   for(let n=months-1;n>=0;n--){
    if(i===5&&n===0)continue
    if(i===6)continue
    if(i===4){if(cfg.tiers[0].p>1)sample(i,0,Math.floor(cfg.tiers[0].p/2));continue}
    if((i%2===1||cfg.mode==='gift')&&cfg.mode!=='peach')sample(i,n,0,t.g)
    else sample(i,n,t.p)
   }
  }
  db.reload(demoNow)
  return fn(db,cfg,demoNow)
 }finally{db.close()}
}
// Seven named samples only. Never copy entries to the live draw or touch the
// broadcaster's account. Both draw paths use the same gate and expiry checks.
function drawExample(club,options){
 const prefs={...club.prefs,...club.currentRules()}
 const gate=memberGate(options,club.choices())
 return example(prefs,(db,c,now)=>{
  const rows=demoPeople.map((name,i)=>{
   const a=db.member('77'+(i+1),now,c)
   const medal=i%2===0||i===3
   const reason=!inScope(gate,a)?a?'等级不符':'无有效会员':options.medal&&!medal?'缺本房间粉丝牌':'可参加'
   const carried=a&&a.month!==cnMonth(now)
   return {name,medal,tier:a?.tier.name||'非会员',icon:a?.tier.icon||'',carried:!!carried,reason}
  })
  const pool=rows.filter(x=>x.reason==='可参加')
  const total=pool.length,winners=[],count=Math.max(1,Math.min(100,Math.floor(Number(options.count)||1)))
  while(pool.length&&winners.length<count)winners.push(pool.splice(randomInt(pool.length),1)[0].name)
  return {rows,total,winners,range:gate?.label||'全部观众'}
 })
}
function historyRows(db,owner,start,now){
 if(!db?.all)return Promise.resolve([])
 const sql=`SELECT CAST(g.user_id AS TEXT) uid,u.nickname,g.send_time,g.count,g.combo,g.value,
  g.combo_id,g.gift_id,g.gift_name,g.price,g.pay_wallet_type,g.club_excluded IS NULL AS legacy
  FROM live_gifts g LEFT JOIN users u ON u.user_id=g.user_id
  WHERE g.liver_id=? AND g.send_time>=? AND g.send_time<=? AND g.user_id>0 AND g.gift_id<>999001
   AND g.pay_wallet_type<>2 AND g.value>0 AND COALESCE(g.club_excluded,
    CASE WHEN json_valid(u.raw_json) THEN json_extract(u.raw_json,'$.anonymousUser') END,0)=0
  ORDER BY g.send_time,g.id LIMIT 12001`
 return new Promise((resolve,reject)=>db.all(sql,[owner,start,now],(error,rows)=>error?reject(Error('本机礼物记录暂时无法读取，请稍后重试')):resolve(rows)))
}
async function previewHistory(engine,db,valid){
 const club=engine.club
 if(!club.here||!club.store)throw Error('请先在自己的直播间开启桃友会')
 const owner=engine.owner,now=engine.now(),month=cnMonth(now),key=ruleKey(club.currentRules())
 const token=randomUUID(),start=monthStart(month)
 club.pending={token,until:now+180000}
 const gifts=await historyRows(db,owner,start,now)
 if(!valid()||engine.club!==club||!club.here||club.pending?.token!==token||cnMonth(engine.now())!==month)throw Error('账号、房间或设置已变化，请重新核对')
 if(gifts.length>12000)throw Error('本机当月礼物记录超过 12000 条，为保证完整性，此次未导入')
 const list=[],keys=new Set(),users=new Set()
 let p=0,g=0,skipped=0
 function take(uid,name,ts,raw){
  const e={room_id:owner,user_id:String(uid),user_name:name,event_type:'gift',ts,raw}
  const row=support(e,parse(e),owner,now)
  if(!row||row.month!==month||keys.has(row.key)||club.store.already(row)){skipped++;return}
  keys.add(row.key);list.push(row);users.add(row.uid);p+=row.p;g+=row.g
 }
 for(const h of engine.meta.history){
  if(h.noMember||!h.key||h.time<start||h.time>now||!uidOK(h.uid))continue
  take(h.uid,h.name,h.time,{peachSource:'homepage_gift_message',messageKey:h.key,count:h.count})
 }
 for(const v of gifts){
  take(v.uid,v.nickname,v.send_time,{count:v.count,comboID:v.combo_id,combo:v.combo,value:v.value,giftDetail:{giftID:v.gift_id,giftName:v.gift_name,price:v.price,payWalletType:v.pay_wallet_type}})
 }
 club.pending={token,rows:list,key,month,until:engine.now()+180000}
 return {token,month,users:users.size,total:list.length,p,g,skipped,limited:engine.meta.history.length>=2000,legacy:gifts.some(g=>g.legacy),peachesOnly:!db?.all}
}
function mergeHistory(engine,d){
 const club=engine.club,s=club.pending,now=engine.now()
 if(!club.here||!club.store||!s?.rows||!s.token||s.token!==d.token||d.confirm!==true||s.until<=now||s.month!==cnMonth(now)||s.key!==ruleKey(club.currentRules()))throw Error('请再次预览本月记录并确认补记')
 club.pending=null
 const added=club.store.merge(s.rows,club.prefs,now)
 club.version++;club.cache=null;club.refreshOld()
 engine.signal('live')
 return '已补记 '+added+' 笔，应援和有效期已更新'
}
async function pickIcon(engine,electron,win,valid){
 const {canceled,filePaths}=await electron.dialog.showOpenDialog(win,{title:'选择小徽章图片',properties:['openFile'],filters:[{name:'图片',extensions:['png','jpg','jpeg','webp']}]})
 if(canceled||!valid())return ''
 const filename=filePaths[0]
 const ext=/\.(png|jpe?g|webp)$/i.exec(filename)?.[1].toLowerCase()
 const stat=fs.lstatSync(filename)
 if(!ext||!stat.isFile()||stat.size>2*1024*1024)throw Error('请选 2 MB 以内的 PNG、JPG 或 WebP 图片')
 const input=await fs.promises.readFile(filename)
 if(!valid())return ''
 if(input.length>2*1024*1024)throw Error('请选 2 MB 以内的图片')
 try{require('./emote-pack.cjs').check(input,ext)}catch{throw Error('图片内容和格式不符，请选 PNG、JPG 或 WebP')}
 // Use Chromium for all three formats. Electron nativeImage does not decode WebP.
 return new Uint8Array(input)
}
function saveIcon(engine,electron,data,valid){
 if(!valid())return ''
 const prefix='data:image/png;base64,'
 const invalid=()=>{throw Error('图标无法读取，请重新选择图片')}
 if(typeof data!=='string'||data.length>180000||!data.startsWith(prefix))invalid()
 const bytes=Buffer.from(data.slice(prefix.length),'base64')
 if(bytes.length<33||bytes.subarray(0,16).toString('hex')!=='89504e470d0a1a0a0000000d49484452')invalid()
 const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20)
 if(!w||!h||Math.max(w,h)>128)invalid()
 const image=electron.nativeImage.createFromBuffer(bytes)
 const {width,height}=image.getSize()
 if(width!==w||height!==h)invalid()
 const png=image.toPNG()
 if(!png.length||png.length>256*1024)invalid()
 return require('./emote-pack.cjs').store(engine.dir,[{bytes:png,ext:'png'}])[0]
}
function iconData(engine,id){
 if(!require('./lib/club').isAsset(id))return ''
 try{
  if(!engine.config.club.tiers.some(t=>t.icon===id)&&!engine.club?.store?.sql('SELECT 1 FROM rules WHERE instr(json,?)>0 LIMIT 1').get(id))return ''
  const file=path.join(engine.dir,'assets',path.basename(id)),stat=fs.lstatSync(file)
  if(stat.size>256*1024||!stat.isFile())return ''
  const bytes=fs.readFileSync(file)
  if(!bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))return ''
  return 'data:image/png;base64,'+bytes.toString('base64')
 }catch{return ''}
}
module.exports={example,previewHistory,mergeHistory,pickIcon,saveIcon,iconData,drawExample}
