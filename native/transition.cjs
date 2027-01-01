'use strict'
// Parse user-selected data in an on-demand worker. Never execute imported code here.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads')
const {settings}=require('./engine.cjs')
const site=require('./site.cjs')
const {portable}=require('./backup.cjs')
const {migrate}=require('./services.cjs')
const labels={danmakuFlowOfficial:'官方弹幕姬',danmakuSong:'歌回助手',giftVote:'弹幕礼物投票',lottery:'限时抽奖',robot:'公告机器人',songPicker:'弹幕点歌台',toolCollection:'工具合集',vote:'弹幕投票'}
const MB=1024*1024
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const fingerprint=data=>crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex')
function clean(k,v){
 if(/^(?:__proto__|constructor|prototype|userSession|loginSession|session|cookie[s]?|authorization|auth|credentials?|[a-z_]*(?:token|secret|password|apiKey|accessKey|privateKey))$/i.test(k))return
 return v
}
const {source,verify,historyInfo,hasRecords}=require('./legacy-input.cjs')
function parse(files,key,limit=5*MB){
 const f=files.get(key)
 if(!f)return
 if(f.size>limit)throw Error(key+' 过大')
 try{return JSON.parse(f.read().toString('utf8').replace(/^\uFEFF/,''),clean)}
 catch{throw Error(key+' 格式有误，请检查原文件')}
}
const binary=k=>/\.(gif|webp|png|jpe?g|woff2?|ttf|otf|ogg|wav|mp3)$/i.test(k)
function applets(files,base,prefs,overwrite,notes){
 const result=[...base]
 let count=0
 for(const [key] of files){
  if(!/^(?:[^/]+\/)?index\.vue$/.test(key))continue
  const prefix=key.slice(0,-9),folder=prefix.slice(0,-1)
  const meta=parse(files,prefix+'config.json',MB)
  if(!meta?.name){notes.push('忽略缺少名称的目录 '+folder);continue}
  const name=String(meta.name).trim().slice(0,60)
  const i=result.findIndex(a=>a.name===name)
  if(i>=0&&!overwrite){notes.push('保留同名小程序 '+name);continue}
  const old=result[i],extra=Object.create(null)
  for(const [k,f] of files){
   if(!k.startsWith(prefix))continue
   const rel=k.slice(prefix.length)
   if(['config.json','index.vue','obs.vue'].includes(rel))continue
   if(f.size>4e6)throw Error(name+' 的组件或素材过大')
   extra[rel]=f.read().toString(binary(rel)?'base64':'utf8')
  }
  const load=k=>{
   const f=files.get(prefix+k)
   if(!f)return ''
   if(f.size>4e6)throw Error(name+' 单个组件超过 4 MB')
   return f.read().toString('utf8').replace(/^\uFEFF/,'')
  }
  const pref=prefs?.[name]||prefs?.[folder]
  const item={id:old?.id||crypto.randomUUID(),revision:Date.now(),name,folder,description:String(meta.description||'').slice(0,140),main:load('index.vue'),obs:load('obs.vue'),files:extra,settings:old?.settings||pref?.settings||pref||{},liveOnly:!!meta.configurations?.liveOnly,multiple:!!meta.configurations?.multiple}
  if(!item.main.trim())throw Error(name+' 缺少面板内容')
  if(i>=0)result[i]=item
  else result.push(item)
  count++
 }
 if(!count&&!notes.length)throw Error('请选择一代 applets 文件夹或包含 index.vue 和 config.json 的目录')
 return {result,count}
}
function statistics({file,mode}){
 const files=source(file,mode,true)
 const result={goal:parse(files,'peach-goal.json',15e6),history:parse(files,'peach-history.json',15e6),records:parse(files,'recordList.json',15e6)}
 verify(files.watched())
 if(!hasRecords(result.goal,result.history,result.records))throw Error('这一份没有可合并的统计记录')
 return result
}
function mergeOptions(cfg,data,defaults,overwrite,names,notes){
 for(const key of ['widgets','toolWidgets']){
  if(!Object.hasOwn(data,key))continue
  const styles=plain(data[key])?data[key]:{}
  if(plain(styles.peachLeaderboard)&&(key==='widgets'||!data.board))data.board=styles.peachLeaderboard
  delete styles.peachLeaderboard
  for(const [type,part] of Object.entries(styles)){
   if(plain(part)&&Array.isArray(part.widgets)&&part.widgets.length<150&&part.widgets.every(w=>plain(w)&&plain(w.value)))continue
   if(typeof part?.advHtml==='string'&&part.advHtml.trim())continue
   notes.push('已跳过无法读取的皮肤分类 '+type)
   delete styles[type]
  }
  if(Object.keys(styles).length)data[key]=styles
  else{
   delete data[key]
   if(key==='widgets')delete data.useBasicSkin
   else if(data.local)delete data.local.useBasicSkin
  }
 }
 if(data.local&&!Object.keys(data.local).length)delete data.local
 if(data.voiceMode==='xf')notes.push('一代语音密钥不会迁移。如需讯飞播报，请在二代重新填写。')
 if(data.giftRules&&cfg.scGiftMode==='count'){
  delete data.giftRules
  notes.push('保留二代按件数触发礼物超级聊的设置')
 }
 for(const key of ['rules','giftRules'])if(data[key]){
  const seen=new Set()
  const rows=data[key].filter(r=>{
   if(!Number.isFinite(r.min)||r.min<0.001||r.min>1e7||Math.round(r.min*1000)/1000!==r.min||
      !Number.isFinite(r.seconds)||r.seconds<1||r.seconds>86400||seen.has(r.min))return false
   seen.add(r.min);return true
  }).slice(0,30)
  if(rows.length!==data[key].length)notes.push('部分超级聊档位重复或无效，已跳过，请在超级聊中核对门槛和时长')
  if(rows.length)data[key]=rows
  else{delete data[key];delete data.enabled}
 }
 const normalized=settings(data)
 function merge(current,value,standard,name){
  if(same(current,value))return current
  if(overwrite||current===undefined||same(current,standard))return value
  notes.push('保留你在二代改过的'+(name||'直播偏好'))
  return current
 }
 function patch(current,values,raw,standard,name){
  const next={...current}
  for(const key of Object.keys(raw||{})){
   if(!Object.hasOwn(values||{},key)||['constructor','prototype','__proto__'].includes(key))continue
   if(standard&&Object.hasOwn(standard,key)&&typeof raw[key]!==typeof standard[key])continue
   const before=current?.[key],after=values[key]
   if(plain(before)&&plain(after)&&after.advHtml&&!before.advHtml){
    const {advHtml,advCss,...layout}=after
    if(same(layout,before)){next[key]=after;continue}
   }
   next[key]=merge(before,after,standard?.[key],name)
  }
  return next
 }
 // Desktop settings inherit the final audience settings only when the user
 // has no independent desktop configuration. Apply them last.
 for(const key of Object.keys(data)){
  if(key==='local'||!Object.hasOwn(defaults,key)||same(cfg[key],normalized[key]))continue
  if(!overwrite&&['words','blocked','watched','songUsers','songWords'].includes(key)){
   cfg[key]=[...new Set([...cfg[key],...normalized[key]])]
  }else if(!overwrite&&['emotes','playlist','themes'].includes(key)){
   const [id,limit,label]=key==='emotes'?['key',500,'表情']:key==='playlist'?['id',2000,'歌单']:['name',100,'超级聊主题']
   const existing=new Map(cfg[key].map(x=>[x[id],x]))
   const merged=cfg[key].slice()
   for(const item of normalized[key]){
    if(existing.has(item[id])){
     if(!same(existing.get(item[id]),item))notes.push('保留二代已有的同名'+label)
    }else if(merged.length<limit){existing.set(item[id],item);merged.push(item)}
    else{notes.push(label+'已达到数量上限，剩余内容未导入');break}
   }
   cfg[key]=merged
  }else if(key==='forms'){
   const forms={...cfg.forms}
   for(const k of Object.keys(data.forms))if(Object.hasOwn(defaults.forms,k)){
    forms[k]=patch(forms[k],normalized.forms[k],data.forms[k],defaults.forms[k],names[k])
   }
   cfg.forms=forms
  }else if(['widgets','toolWidgets','chains','customPages','customFiles'].includes(key)){
   cfg[key]=patch(cfg[key],normalized[key],data[key],{},names[key]||'同名项目')
  }else cfg[key]=merge(cfg[key],normalized[key],defaults[key],names[key])
 }
 if(data.local){
  const existing=cfg.local
  cfg.local=patch(existing||{},normalized.local,data.local,defaults,names.local)
 }
}
function convertMedia(cfg,base,files,media,notes){
 const found=new Map(),copied=new Set()
 const pattern=/(?:https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?)?\/configFiles\/((?:images|fonts|voices|audio|sounds)\/[^"'\r\n?#<>]+?\.(?:png|jpe?g|gif|webp|ttf|otf|woff2?|mp3|wav|ogg))(?=$|[\s"')?#;,])/gi
 function convert(value,old){
  if(value===old)return value
  if(typeof value==='string'){
   let missing=false
   const result=value.replace(pattern,(match,k,offset)=>{
    // Do not substitute a remote URL just because it contains /configFiles/.
    if(offset&&/[\w./:-]/.test(value[offset-1])&&/https?:\/\/[^\s"']+$/i.test(value.slice(0,offset)))return match
    try{k=decodeURIComponent(k)}catch{}
    const id=k.normalize('NFC').toLowerCase()
    if(found.has(id))return found.get(id)
    const asset=files.get(k)
    if(!asset||!asset.size||asset.size>24*MB){
     notes.push('缺少或无法复制素材 '+k+'，请核对原备份')
     missing=true
     return ''
    }
    const bytes=asset.read()
    // Stable filenames make repeated imports idempotent. A changed image
    // receives a new name so that previous snapshots continue to work.
    const hex=crypto.createHash('sha256').update(bytes).digest('hex')
    const name=[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20,32)].join('-')+path.extname(k).toLowerCase()
    if(!copied.has(name)){media.push([name,bytes]);copied.add(name)}
    found.set(id,'/assets/'+name)
    return found.get(id)
   })
   return missing&&typeof old==='string'?old:result
  }
  if(Array.isArray(value))return value.map((v,i)=>convert(v,old?.[i]))
  if(plain(value))return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,convert(v,old?.[k])]))
  return value
 }
 for(const key of ['emotes','themes','rules','giftRules','widgets','toolWidgets','gameBg','chains','customPages','customFiles','html','board']){
  if(!Object.hasOwn(cfg,key)||same(cfg[key],base[key]))continue
  if(key==='emotes'){
   const index=new Map(base.emotes.map(x=>[x.key,x]))
   const list=cfg.emotes.map(x=>convert(x,index.get(x.key))).filter(x=>x.value)
   if(list.length||!cfg.emotes.length)cfg.emotes=list
   else delete cfg.emotes
  }else cfg[key]=convert(cfg[key],base[key])
 }
 cfg.applets=cfg.applets.map(app=>{
  const old=base.applets.find(item=>item.id===app.id)
  if(same(app.settings,old?.settings))return app
  return {...app,settings:convert(app.settings,old?.settings)}
 })
}
function plan({file,mode,json,current,overwrite=false,web=false,appsFile,automatic=false}){
 if(appsFile&&mode!=='apps'){
  const first=plan({file:appsFile,mode:'apps',current,overwrite})
  const merged=plan({file,mode,current:{...current,config:first.config},overwrite,web,automatic})
  merged.watched.push(...first.watched)
  merged.preview.summary.push(...first.preview.summary.slice(1))
  merged.preview.notes.push(...first.preview.notes)
  if(first.preview.canApply&&!merged.preview.canApply)merged.preview.summary[0]='将添加小程序'
  merged.preview.canApply ||= first.preview.canApply
  return merged
 }
 const base=current.config,defaults=settings({}),files=mode==='json'?new Map():source(file,mode)
 if(mode==='json'){
  const bytes=Buffer.from(JSON.stringify(json))
  files.set('config.json',{size:bytes.length,read:()=>bytes})
  files.watched=()=>[]
 }
 const names={rules:'投桃超级聊档位',giftRules:'礼物超级聊档位',themes:'超级聊主题',enabled:'超级聊开关',scWeb:'超级聊在 OBS 的显示方式',slots:'同时置顶数量',showNext:'下一档提示',board:'投桃贡献榜',useBasicSkin:'当前皮肤选择',widgets:'观众端样式',toolWidgets:'桌面端样式',emotes:'表情',local:'主播桌面显示',vote:'投票',draw:'抽奖',official:'官方弹幕',notice:'公告',songs:'点歌',voiceRules:'语音规则',target:'每日目标',title:'挂件标题',barColor:'进度颜色',textColor:'文字颜色',bgColor:'背景颜色',showIcon:'桃子图标',showPercent:'百分比',leaderboardMode:'展示榜单',leaderboardIntervalSec:'榜单轮换间隔',leaderboardLimit:'榜单人数',leaderboardCompact:'榜单间距',leaderboardFontSize:'榜单字号',leaderboardAvatars:'榜单头像',leaderboardShowTotal:'榜单总数'}
 const notes=[],media=[],summary=[],changes=[]
 let cfg={...base},goal,appCount=0
 if(mode==='apps'){
  const apps=applets(files,base.applets,null,overwrite,notes)
  if(files.has('index.vue')){
   const name=parse(files,'config.json')?.name
   const item=apps.result.find(x=>x.name===name&&!x.folder)
   if(item&&!base.applets.includes(item))item.folder=path.basename(file)
  }
  appCount=apps.count
  cfg.applets=apps.result
  summary.push('本地小程序 '+appCount+' 个')
 }else{
  const input=parse(files,'config.json',24*MB)||{}
  if(input.format)throw Error('这是二代备份，请使用下方的导入 ZIP 功能')
  const src=input.config||input
  if(!plain(src))throw Error('配置文件格式无效')
  const optional=(key,limit)=>{
   if(!files.has(key))return
   try{
    const item=parse(files,key,limit)
    if(plain(item))return item
   }catch{}
   notes.push('已跳过无法读取的 '+key+'，其他内容仍可导入')
  }
  const library=optional('superchat.json')
  if(library)src.superchat=library
  const apps={...(plain(src.applets)?src.applets:{}),...optional('applets.json')}
  for(const [id,name] of Object.entries(labels)){
   const a=optional(id+'.json')||optional(name+'.json')||optional('applets/'+id+'.json')||optional('applets/'+name+'.json')||apps[name]
   if(plain(a))apps[id]=a
  }
  for(const item of base.applets){
   if(/^[^/\\]+$/.test(item.name)&&!/^(config|superchat|peach-.*|applets|recordList|login|account|user)$/i.test(item.name)){
    const pref=apps[item.folder]||optional(item.name+'.json')||optional('applets/'+item.name+'.json')
    if(pref)apps[item.name]=pref
   }
  }
  src.applets=apps
  for(const side of ['web','toolBox']){
   const style=optional('styles/'+side+'.json')||optional(side+'.json')
   if(style&&(!plain(src[side]?.settingOfType)||!Object.keys(src[side].settingOfType).length))
    src[side]={...src[side],settingOfType:style.settingOfType||style}
  }
  const candidate=optional('peach-goal.json',15e6)?.config
  if(plain(candidate)){
   const values=Object.entries(current.goal).filter(([k,v])=>Object.hasOwn(candidate,k)&&typeof candidate[k]===typeof v)
   if(values.length){
    const clean=require('./lib/goal').sanitizeConfig({...current.goal,...candidate},current.goal)
    goal=Object.fromEntries(values.filter(([k])=>!same(current.goal[k],clean[k])).map(([k])=>[k,clean[k]]))
    if(!Object.keys(goal).length)goal=undefined
   }
  }
  let data={}
  try{data=migrate(src,{scGiftMode:base.scGiftMode},{partial:true}).config}
  catch(e){if(!e.message.startsWith('未识别到'))throw e}
  const pages=[...files].filter(([k])=>k.startsWith('selfDanmaku/'))
  if(pages.length){
   if(web)site.readOld(pages.map(([k,f])=>({entryName:k,header:{size:f.size},getData:f.read})),data)
   else notes.push('未勾选自定义网页，跳过 '+pages.length+' 个文件')
  }
  if(!web){
   for(const key of ['widgets','toolWidgets'])if(data[key]){
    for(const [type,part] of Object.entries(data[key])){
     if(!plain(part)||(typeof part.advHtml!=='string'&&typeof part.advCss!=='string'))continue
     if(part.advHtml)notes.push('已跳过高级网页模板。信任来源时，可在更多选项里勾选自定义网页重试')
     delete part.advHtml
     delete part.advCss
     if(!Array.isArray(part.widgets))delete data[key][type]
    }
    if(!Object.keys(data[key]).length){
     delete data[key]
     if(key==='widgets')delete data.useBasicSkin
     else if(data.local)delete data.local.useBasicSkin
    }
   }
  }
  if(Object.keys(apps).length){
   cfg.applets=base.applets.map(a=>{
    const pref=apps[a.name]||apps[a.folder]
    if(!plain(pref)||!overwrite&&Object.keys(a.settings).length)return a
    return {...a,settings:pref.settings||pref}
   })
   if(apps.vote&&apps.giftVote)notes.push('同时识别到两份投票设置。内置投票先用弹幕投票，礼物投票的偏好可随原小程序导入。')
  }
  if(goal&&!overwrite){
   const standard=require('./lib/goal').DEFAULT_CONFIG
   for(const k of Object.keys(goal))if(!same(current.goal[k],standard[k])){delete goal[k];notes.push('保留当前的'+(names[k]||'投桃目标设置'))}
   if(!Object.keys(goal).length)goal=undefined
  }
  if(goal)summary.push('投桃目标与样式')
  data.applets=cfg.applets
  convertMedia(data,base,files,media,notes)
  cfg.applets=data.applets;delete data.applets
  mergeOptions(cfg,data,defaults,overwrite,names,notes)
  if(!Object.keys(data).length&&!goal&&!notes.length&&!summary.length&&same(cfg.applets,base.applets)&&
     !files.has('peach-goal.json')&&!files.has('recordList.json')&&!files.has('peach-history.json'))
   throw Error('没有识别到一代配置，请选择含 config.json 的一代数据文件夹或 backup.zip')
 }
 cfg=settings(cfg)
 cfg.applets=cfg.applets.map(a=>{
  const old=base.applets.find(item=>item.id===a.id)
  return old&&same({...a,revision:old.revision},old)?old:a
 })
 for(const k of Object.keys(cfg))if(!same(cfg[k],base[k]))changes.push(k)
 if(media.length){
  const content=JSON.stringify(changes.map(k=>cfg[k]))
  const changed=new Set([...content.matchAll(/\/assets\/([\da-f-]{36}\.[a-z0-9]+)/gi)].map(m=>m[1]))
  const original=new Set([...JSON.stringify(changes.map(k=>base[k])).matchAll(/\/assets\/([\da-f-]{36}\.[a-z0-9]+)/gi)].map(m=>m[1]))
  for(let i=media.length-1;i>=0;i--)if(!changed.has(media[i][0])||original.has(media[i][0]))media.splice(i,1)
  if(media.length)summary.push('本地素材 '+media.length+' 份')
 }
 if(same({...current.goal,...goal},current.goal))goal=undefined
 const groups={watched:'特别关心',blocked:'黑名单',words:'屏蔽词',songUsers:'点歌黑名单',voiceRules:'语音播报',applets:'小程序及偏好',widgets:'OBS 皮肤',toolWidgets:'桌面皮肤',board:'投桃榜',rules:'超级聊规则',giftRules:'礼物超级聊规则',themes:'主题库',local:'本地弹幕',forms:'互动表单',emotes:'表情',html:'自定义网页',chains:'语音规则',playlist:'歌单'}
 summary.unshift(changes.length?'将更新 '+changes.length+' 项直播偏好':goal?'仅更新投桃目标':'设置没有变化')
 for(const key of changes){
  if(key==='forms'){
   for(const k of Object.keys(cfg.forms))if(!same(base.forms[k],cfg.forms[k]))summary.push(({notice:'自动公告',vote:'投票',official:'官方弹幕',draw:'抽奖'})[k])
  }else if(groups[key])summary.push(groups[key])
  else if(['visible','showPeach','filter','blockUsers','blockWords','rows','clubOnly','clubLevel','combineGift','combineLike','combineEnter','reverse','markManager','markWatched','markRank'].includes(key))summary.push('观众端显示')
  else if(['enabled','scWeb','slots','showNext'].includes(key))summary.push('超级聊开关与置顶')
  else if(['tts','volume','speakKinds','voiceMode','rate','ignoreSelf','speakMin','combineVoice'].includes(key))summary.push('语音播报')
  else if(key.startsWith('song')||key.startsWith('lyric')||key.startsWith('track'))summary.push('点歌台')
 }
 const info=mode==='apps'?{hasHistory:false}:historyInfo(key=>{
  const f=files.get(key)
  if(!f)return
  if(f.size>15e6)throw Error()
  return f.read()
 })
 if(info.historyIssue)notes.push('有统计文件损坏或超过 15 MB。偏好仍可导入，请另选完整备份合并历史。')
 const watched=files.watched()
 verify(watched)
 return {config:cfg,goal,media,watched,preview:{...info,summary:[...new Set(summary.filter(Boolean))],notes:[...new Set(notes)].slice(0,30),canApply:!!(changes.length||goal)}}
}

function scan(args,signal){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(__filename,{workerData:args,resourceLimits:{maxOldGenerationSizeMb:384}})
  const abort=()=>{worker.terminate();reject(Error('已取消，请重新预览'))}
  signal?.addEventListener('abort',abort,{once:true})
  const timer=setTimeout(()=>{worker.terminate();reject(Error('读取超时，请拆分后预览'))},45000)
  worker.once('message',result=>result.error?reject(Error(result.error)):resolve(result.value))
  worker.once('error',reject)
  worker.once('exit',code=>{signal?.removeEventListener('abort',abort);clearTimeout(timer);if(code)reject(Error('无法处理该目录，请检查文件大小'))})
 })
}
function latestSnapshot(dir){
 if(!fs.existsSync(dir))return
 return fs.readdirSync(dir).filter(f=>/^before-transition-\d+-[0-9a-f-]{36}\.json$/.test(f)).sort().at(-1)
}
function commit(engine,pending,history){
 const previous=portable(engine)
 if(engine.goal.writeError||engine.blockedFiles.has('settings'))throw Error('当前设置无法安全保存，请检查目录权限')
 const dir=engine.dir,latest=latestSnapshot(dir)
 const time=Math.max(Date.now(),(Number(latest?.split('-')[2])||0)+1)
 const id=crypto.randomUUID(),snapshot='before-transition-'+time+'-'+id+'.json'
 const point={id,at:time,value:{...previous,owner:engine.owner}}
 const r=require('./import-store.cjs').apply(engine,{...pending,history},point)
 engine.migrationTime=time
 return history?{snapshot,message:r.message}:snapshot
}
function undo(engine){
 const file=latestSnapshot(engine.dir)
 if(!file)throw Error('当前账号暂无迁移前快照')
 const location=path.join(engine.dir,file),stat=fs.lstatSync(location)
 if(!stat.isFile()||stat.size>24*MB)throw Error('迁移前快照无法读取')
 const v=JSON.parse(fs.readFileSync(location,'utf8'))
 if(v.format!=='aclive-native-1'||v.owner!==undefined&&v.owner!==engine.owner||!plain(v.config)||!plain(v.goal))throw Error('备份格式不正确或不属于当前账号')
 // A v1 transfer never changes the current room or grants membership tracking.
 const config=settings({...v.config,room:engine.config.room,club:{...v.config.club,enabled:engine.config.club.enabled}})
 return commit(engine,{config,goal:v.goal,media:[]})
}
function manager(){
 let pending,timer,controller,revision=0
 function clear(){
  revision++;clearTimeout(timer);pending=null
  controller?.abort();controller=undefined
 }
 function check(engine,x){
  if(engine.version!==x.version||engine.roomEpoch!==x.epoch||engine.dir!==x.dir||fingerprint(portable(engine))!==x.stamp)throw Error('房间、账号或偏好已变化，请重新预览')
  if(!x.valid())throw Error('账号或来源已变化，请重新预览')
 }
 async function preview(engine,args,valid){
  clear()
  const request=revision,current=portable(engine)
  const context={valid,version:engine.version,epoch:engine.roomEpoch,dir:engine.dir,stamp:fingerprint(current)}
  const worker=controller=new AbortController()
  try{
   const result=await scan({...args,current},worker.signal)
   if(request!==revision)throw Error('账号或偏好已变化，请重新预览')
   check(engine,context)
   const token=crypto.randomUUID(),expiresAt=Date.now()+180000
   if(result.preview.canApply){
    pending={...context,token,result,expiresAt,selected:{file:args.file,mode:args.mode}}
    timer=setTimeout(clear,180000);timer.unref()
   }
   return {...result.preview,token,expiresAt}
  }finally{if(controller===worker)controller=undefined}
 }
 function take(engine,token){
  const x=pending
  if(!x||x.token!==token)throw Error('预览已失效，请重新查找')
  clear()
  if(Date.now()>=x.expiresAt)throw Error('来源或预览已失效，请重新查找')
  check(engine,x);verify(x.result.watched)
  return x
 }
 function apply(engine,token){
  return commit(engine,take(engine,token).result)
 }
 async function applyWithHistory(engine,token,ready){
  const x=take(engine,token),request=revision
  if(!x.result.preview.hasHistory||x.result.preview.historyIssue||x.selected.mode==='apps')throw Error('这份数据没有可安全合并的历史，请单独导入设置')
  ready()
  const history=await scan({mode:'statistics',selected:x.selected})
  if(request!==revision||Date.now()>=x.expiresAt)throw Error('预览已失效，请重新查找')
  check(engine,x);verify(x.result.watched);ready()
  return commit(engine,x.result,history)
 }
 return {preview,apply,applyWithHistory,clear,undo}
}
module.exports={plan,scan,commit,manager,applets,source,undo,latestSnapshot}

// Run only after exports are available to the legacy ZIP and JSON readers.
if(!isMainThread&&workerData?.mode){
 try{
  if(workerData.mode==='detect')parentPort.postMessage({value:require('./discover.cjs').detect(workerData.locations)})
  else if(workerData.mode==='statistics')parentPort.postMessage({value:statistics(workerData.selected)})
  else if(workerData.mode==='archive')parentPort.postMessage({value:require('./archive.cjs').decode(workerData.file,require('adm-zip'))})
  else if(workerData.mode==='export'){
   const {dir,current}=workerData
   const buffer=require('./backup.cjs').pack(require('adm-zip'),{dir},current).toBuffer()
   if(buffer.length>150*MB)throw Error('备份 ZIP 超过 150 MB，请减少素材后重试')
   const value=Uint8Array.from(buffer)
   parentPort.postMessage({value},[value.buffer])
  }
  else {
   const value=workerData.mode==='restoreZip'?require('./backup.cjs').prepare(require('adm-zip'),null,workerData.file,{current:workerData.current,web:true}):
     workerData.mode==='restoreJson'?require('./backup.cjs').fromJson(workerData.current,workerData.json):plan(workerData)
   value.media=value.media.map(([k,v])=>[k,Uint8Array.from(v)])
   parentPort.postMessage({value},value.media.map(([,v])=>v.buffer))
  }
 }catch(e){parentPort.postMessage({error:e.message})}
}
