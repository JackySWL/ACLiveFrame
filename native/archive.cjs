'use strict'
const fs=require('node:fs'),path=require('node:path')
function archive(engine){
 return {format:'aclive-stats-1',owner:engine.owner,goal:engine.goal.exportArchive(),history:engine.meta.history,records:engine.meta.records,keys:engine.meta.keys}
}
function decode(file,Zip){
 if(fs.statSync(file).size>200*1024*1024)throw Error('压缩包过大')
 if(path.extname(file).toLowerCase()==='.zip'){
  const {archiveEntries,fold}=require('./legacy-input.cjs')
  const files=new Map([...archiveEntries(new Zip(file),true)].map(([key,f])=>[fold(key),f]))
  const parse=name=>{
   const entry=files.get(fold(name))
   if(!entry)return
   if(entry.header.size>15e6)throw Error('统计文件超过 15 MB')
   return JSON.parse(entry.getData().toString('utf8').replace(/^\uFEFF/,''))
  }
  return parse('aclive-stats.json')||{goal:parse('peach-goal.json'),history:parse('peach-history.json'),records:parse('recordList.json')}
 }
 if(fs.statSync(file).size>15e6)throw Error('统计文件超过 15 MB')
 const src=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
 if(Array.isArray(src))return src.some(x=>x?.liveID||x?.liveId)?{records:src}:{history:src}
 if(src?.currentDate||Array.isArray(src?.dailyHistory)||Array.isArray(src?.streamHistory))return {goal:src}
 return src
}
function prepare(engine,source,goal){
 if(!source||typeof source!=='object')throw Error('请使用有效的直播统计备份')
 if(source.format==='aclive-stats-1'&&source.owner&&String(source.owner)!==engine.owner)throw Error('备份与当前二代 UID 不匹配')
 // Adding standalone replay IDs is safe in a connected room. It never
 // replaces the active session, counters, receipt ordering or dedup window.
 const videosOnly=Array.isArray(source.records)&&!source.history&&!source.goal&&!source.keys&&!source.format
 if(!videosOnly&&goal.getLiveSnapshot().activeSession)throw Error('下播后才能合并历史，以免影响本场统计')
 const history=Array.isArray(source.history)?source.history:[]
 const records=Array.isArray(source.records)?source.records:[]
 if(!source.goal?.currentDate&&!source.goal?.dailyHistory?.length&&!source.goal?.streamHistory?.length&&!history.length&&!records.length)throw Error('未找到直播统计数据')
 const seen=new Set(),rows=[],latest=Date.now()+3600000
 const fingerprint=h=>JSON.stringify([Number(h.time),String(h.uid||''),Number(h.count),h.uid?'':h.name])
 const legacy=new Set(),identified=new Set()
 let ignored=0
 for(const h of history){
  const key=String(h?.dedupKey||h?.key||'').slice(0,180),time=Number(h?.sendTime||h?.time||h?.capturedAt),count=Number(h?.peachCount??h?.count)
  if(!Number.isSafeInteger(count)||count<1||!Number.isSafeInteger(time)||time<1||time>latest||h?.isTest===true||h?.test===true||key.startsWith('test:')){ignored++;continue}
  if(key&&seen.has(key))continue
  const item={time,count,key,uid:String(h.senderUserId||h.uid||'').slice(0,30),name:String(h.senderNickname||h.name||'观众').slice(0,80),avatar:String(h.senderAvatar||h.avatar||'').slice(0,2048)}
  if(h.noMember)item.noMember=true
  const sig=fingerprint(item)
  if(key){seen.add(key);identified.add(sig)}
  else if(legacy.has(sig))continue
  else legacy.add(sig)
  rows.push(item)
 }
 const have=new Set(engine.meta.history.map(fingerprint)),keys=new Set(engine.meta.history.map(h=>h.key).filter(Boolean))
 const anonymous=new Set(engine.meta.history.filter(h=>!h.key).map(fingerprint))
 const imported=rows.filter(h=>h.key?!keys.has(h.key)&&!engine.seen.has(h.key)&&!anonymous.has(fingerprint(h)):
  !identified.has(fingerprint(h))&&!have.has(fingerprint(h))).sort((a,b)=>b.time-a.time)
 const stats=videosOnly?{days:0,sessions:0,limited:0}:goal.mergeArchive(source.goal,imported)
 const added=imported.slice(0,Math.max(0,2000-engine.meta.history.length))
 const detail=[...engine.meta.history,...added].sort((a,b)=>b.time-a.time)
 const retained=new Set()
 // Keep the receiving computer's existing de-duplication window. Prefer
 // recent imported keys when the archive exceeds the retained detail limit.
 const capacity=Math.max(0,4000-engine.seen.size)
 for(const key of [...imported.map(h=>h.key),...(Array.isArray(source.keys)?[...source.keys].reverse():[])]){
  if(retained.size>=capacity)break
  if(typeof key==='string'&&key&&key.length<=180&&!key.startsWith('test:')&&!engine.seen.has(key))retained.add(key)
 }
 const dedup=new Set([...[...retained].reverse(),...engine.seen])
 const videos=engine.meta.records.slice(),ids=new Set(videos.map(x=>String(x.liveId)))
 let limited=stats.limited+imported.length-added.length
 for(const r of records){
  const id=String(r?.liveId||r?.liveID||'')
  if(ids.has(id))continue
  const start=Number(r?.started??0),end=Number(r?.ended??0)
  if(!/^[\w-]{1,120}$/.test(id)||![start,end].every(Number.isSafeInteger)||start<0||end<0||end&&end<start||Math.max(start,end)>latest){ignored++;continue}
  if(videos.length>=1000){limited++;continue}
  ids.add(id)
  videos.push({liveId:id,title:String(r.time||r.title||'历史直播').slice(0,100),started:start,ended:end})
 }
 const n=videos.length-engine.meta.records.length
 if(videosOnly)return {changed:n>0,meta:{...engine.meta,records:videos},dedup:engine.seen,goalChanged:false,message:(n?'已合并 '+n+' 条录像':'没有需要新增的统计或录像')+(limited?'。录像列表已满，跳过 '+limited+' 条':'')+(ignored?'。已跳过 '+ignored+' 条无效记录':'')}
 const meta={history:detail,records:videos,keys:Array.from(dedup)}
 const changed=!!(added.length||stats.days||stats.sessions||n||retained.size)
 const summary=[stats.days&&stats.days+' 天统计',stats.sessions&&stats.sessions+' 场统计',added.length&&added.length+' 条投桃明细',n&&n+' 条录像'].filter(Boolean)
 const message=(summary.length?'已合并 '+summary.join('、'):changed?'已补充去重记录':'没有需要新增的统计或录像')+
  (source.goal||history.length?'。重复日期保留本机计数':'')+(limited?'。达到保留上限，跳过 '+limited+' 项':'')+(ignored?'。已跳过 '+ignored+' 条测试或无效记录':'')
 return {changed,meta,dedup,message,goalChanged:!!(stats.days||stats.sessions)}
}
function merge(engine,source){
 return require('./import-store.cjs').apply(engine,{history:source}).message
}
module.exports={archive,decode,merge,prepare}
