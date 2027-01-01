'use strict'
const {audienceRow,Studio,save,read,rulesFrom,styles,SKIN_PACKS,LEADERBOARD_STYLE_PRESETS,settings}=require('./engine.cjs')
const {audiencePeach,peachPanel}=require('./distribution.cjs')
const {outputs,routes}=require('./outputs.cjs')
const {obs,synth,music}=require('./services.cjs')
const path=require('node:path'),fs=require('node:fs')
function install({tokenManager:auth,roomManager:rooms,peachGiftMonitor:monitor,databaseManager,getMainWindow,electron=require('electron')}){
 const {app,ipcMain,BrowserWindow,globalShortcut}=electron
 const root=path.join(app.getPath('userData'),'studio')
 const portFile=path.join(root,'port.json')
 const signalFile=path.join(root,'signal-port.json')
 const {signals}=require('./signals.cjs')
 const {recovery,rate,modes}=require('./recovery.cjs')
 let pace='balanced',quick=''
 let bus,signalEpoch,migration,catalog,searchSerial=0
 const toolFile=path.join(root,'stream-tool.json')
 let streamTool={file:'',enabled:false}
 try{
   const pref=read(toolFile,null)
   if(pref&&typeof pref.file==='string')streamTool={file:pref.file,enabled:pref.enabled===true}
 }catch{}
 function checkTool(f){
   if(!/^[A-Za-z]:[\\/]/.test(f)||!f.toLowerCase().endsWith('.exe')||path.resolve(f).toLowerCase()===path.resolve(process.execPath).toLowerCase()||!fs.existsSync(f)||!fs.statSync(f).isFile())throw Error('请重新选择本机推流程序')
 }
 async function openTool(){
   checkTool(streamTool.file)
   if(await electron.shell.openPath(streamTool.file))throw Error('推流工具启动失败，请检查程序路径')
 }
 const dep=require('node:module').createRequire(path.join(app.getAppPath(),'packages/main/dist/index.cjs'))
 let currentOverlay=''
 let port=Number(process.env.ACL_TEST_PORT||read(portFile,1299)),engine,web,overlay,locked=false,seq=0,timer,dirty=false,xf,observing=false
 const keys=[]
 let lastFeedback=0
 const wc=()=>getMainWindow()?.webContents
 const push=(event,d)=>{const c=wc();if(c&&!c.isDestroyed())c.send('aclive.studio.change',event,d)}
 const official=require('./official.cjs').officialPreview(electron,getMainWindow,push)
 let lab,labEpoch
 const rehearsal=require('./rehearsal.cjs')
 const controlMusic=require('./music-client.cjs').mediaController()
 const activeLab=()=>lab?.room?.active?lab.room:null
 function broadcasting(){
   const own=engine.owner&&rooms.getRoomInfo(engine.owner)
   return engine.goal.getLiveSnapshot().activeSession?.liveId||own?.liveId||own?.adapter?.getCurrentLiveId?.()
 }
 const change=(type,data)=>{
   if(!engine)return
   if(lab&&((type==='owner')||(activeLab()&&labEpoch!==engine.roomEpoch)))lab.close()
   if(activeLab()&&['config','goal'].includes(type))rehearsal.visuals(lab.room,engine)
   if(bus){
    if(signalEpoch!==engine.roomEpoch){official.close();signalEpoch=engine.roomEpoch;bus.reset()}
    else if(type==='config')bus.reload()
    else if(type==='goal')bus.notify()
   }
   if(type==='owner'){catalog=null;searchSerial++;migration?.clear();lastFeedback=0;official.close();xf=null;closeOverlay();push('owner',engine.version)}
   if(type==='feedback'){
     if(Date.now()-lastFeedback<4000)return
     lastFeedback=Date.now()
     const g=engine.games
     send(data).catch(()=>{if(g===engine.games){g.feedback=false;push('error','点歌反馈发送失败，已停止公开回复')}})
     return
   }
   if(type==='notice'){
     const g=engine.games
     if(g.notice!==data||g.sending)return
     g.sending=true
     send(data.value).catch(e=>{if(g===engine.games&&g.notice===data){g.notice=null;push('error',e.message);change('game')}}).finally(()=>{g.sending=false});return
   }
   if(type==='skip'||type==='autoplay'){push(type,{...data,epoch:engine.roomEpoch});return}
   if(type==='arrival'){push(type,data);return}
   if(type==='clubHost'){push(type,data);return}
   if(type==='stopVoice'){push(type);return}
   if(type==='speak'){push(type,{...data,version:engine.version,epoch:engine.roomEpoch});return}
   web?.emit()
   if(!['live','game','card','clearSample','rehearse','sample','officialPreview'].includes(type))dirty=true
   if(!timer)timer=setTimeout(()=>{timer=null;push('refresh',dirty);dirty=false},modes[pace])
 }
 engine=new Studio(root,change)
 if(streamTool.enabled&&!process.env.ACL_TEST_PORT)openTool().catch(()=>{engine.error='推流工具未能启动，请在直播偏好中重新选择程序';change('web')})
 const getContext=()=>({port,userID:Number(engine.owner)||0,socket:bus?.status.port||0,liveID:liveId()||'',clubName:engine.lines.findLast(x=>!x.test&&x.medalOwner===engine.room&&x.medal)?.medal||''})
 signalEpoch=engine.roomEpoch
 const signalPref=Number(process.env.ACL_SIGNAL_TEST_PORT||(process.env.ACL_TEST_PORT?0:read(signalFile,4396)))
 bus=signals(engine,Number.isInteger(signalPref)&&signalPref>=0&&signalPref<=65535?signalPref:4396,getContext,()=>change('web'))
 engine.onVisible=x=>bus.message(x)
 web=outputs(engine,()=>change('web'),port,getContext)
 engine.webReady=()=>!!web.status.base&&!web.status.error
 const sync=async info=>{
   const current=++seq
   if(!info)info=await auth.getTokenInfo().catch(()=>null)
   if(current===seq)engine.switchOwner(auth.isAuthenticated()?info?.userID:'')
 }
 const logout=()=>{++seq;engine.switchOwner('')}
 auth.on('loginSuccess',x=>sync(x.tokenInfo))
 auth.on('tokenStateChanged',x=>x.isAuthenticated?sync(x.tokenInfo):logout())
 auth.on('logout',logout)
 const ready=Promise.all([sync(),bus.ready])
 function liveId(){
   const r=rooms.getRoomInfo(engine.room)
   return r?.liveId||r?.adapter?.getCurrentLiveId?.()||(engine.owner===engine.room?engine.goal.getLiveSnapshot().activeSession?.liveId:null)
 }
 function api(){if(!engine.owner||!auth.isAuthenticated())throw Error('请使用二代右上角账号登录');return auth.getApiInstance()}
 async function unwrap(promise){
   const result=await promise
   if(!result?.success)throw Error(result?.error?.message||result?.message||'平台请求失败，请检查直播状态和账号权限')
   return result.data??true
 }
 async function send(content){
   if(!liveId())throw Error('请先连接正在直播的房间')
   if(!String(content||'').trim())throw Error('请填写弹幕内容')
   await unwrap(api().danmu.sendDanmu(String(liveId()),String(content).trim().slice(0,200)))
   return '已发送'
 }
 function closeOverlay(){
   while(keys.length)globalShortcut.unregister(keys.pop())
   if(overlay&&!overlay.isDestroyed())overlay.destroy()
   overlay=null;locked=false;currentOverlay=''
 }
 function toggleLock(){if(overlay){locked=!locked;overlay.setIgnoreMouseEvents(locked,{forward:true});change('web')}}
 function desktop(name){
   if(!audiencePeach&&peachPanel(name))throw Error('当前模式的投桃仅在主播后台显示')
   closeOverlay()
   if(!name)return
   const mini=name==='monitor'
   if((!mini&&!routes.includes(name))||!web.status.base||name==='danmakuSelf')throw Error('挂件尚未就绪')
   const c=engine.config
   currentOverlay=name
   const win=overlay=new BrowserWindow({width:mini?410:c.desktopWidth,height:mini?340:c.desktopHeight,frame:false,transparent:true,alwaysOnTop:c.alwaysTop,skipTaskbar:false,show:false,title:'直播挂件',webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,backgroundThrottling:false}})
   win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault())
   win.once('ready-to-show',()=>win.showInactive())
   win.once('closed',()=>{if(win===overlay){overlay=null;closeOverlay();change('web')}})
   win.loadURL(web.status.base+'/obs/'+(mini?'danmaku?desktop=1&monitor=1':name+'?desktop=1'))
   if(c.hotkeys)for(const [key,fn] of [['Ctrl+F1',()=>win.isVisible()?win.hide():win.showInactive()],['Ctrl+F2',toggleLock],['Ctrl+F3',closeOverlay]]){
     if(globalShortcut.register(key,fn))keys.push(key)
   }
 }
 function state(full){
   const g=engine.games,monitorInfo=monitor.getStatus()
   const {lastPollAt,enabled,running,pollIntervalSec}=monitorInfo
   const goal=full?engine.goal.getSnapshot():engine.goal.getLiveSnapshot()
   if(!full){delete goal.dailyHistory;delete goal.streamHistory}
   const status={version:engine.version,owner:engine.owner,room:engine.room,epoch:engine.roomEpoch,goal,lines:engine.displayLines(true),cards:engine.cards.filter(x=>x.end>Date.now()),games:{...g,pool:Array.from(engine.entries.values()),vote:g.vote&&{...g.vote,eligible:undefined}},monitor:{lastPollAt,enabled,running,pollIntervalSec},obs:web.status,port,signal:bus.status,appVersion:app.getVersion?.()||"2.9.8",streamTool,desktop:currentOverlay,locked,keys,xf:!!xf,error:engine.goal.writeError||engine.error,liveId:liveId(),metrics:engine.metrics,rooms:rooms.getAllRooms().map(({roomId,status,label})=>({roomId,status,label}))}
   status.rehearsal=activeLab()?rehearsal.summary(lab.room):null
   status.club=engine.club.status()
   status.audiencePeach=audiencePeach
   status.displayChannel=require('../package.json').displayChannel||'unknown'
   if(full&&engine.migrationTime==null){
    try{engine.migrationTime=Number(require('./transition.cjs').latestSnapshot(engine.dir)?.split('-')[2])||0}catch{engine.migrationTime=0}
   }
   if(full)Object.assign(status,{migrationTime:engine.migrationTime,configSerial:engine.configSerial,config:engine.config,history:engine.meta.history,records:engine.meta.records})
   return status
 }
 async function command(action,d={}){
   if(action==='simulation'){
    await ready
    lab??=new (require('./simulation-host.cjs').SimulationHost)({
     guard(){
       if(broadcasting()||observing||quick||engine.games.notice||engine.games.feedback)throw Error('请先下播，结束 OBS 操作、定时公告和点歌反馈，以免发送彩排内容')
       labEpoch=engine.roomEpoch
     },
     visuals:r=>rehearsal.visuals(r,engine),
     attach:r=>web.rehearse(r),
     notify:()=>change('game')
    })
    if(d.op==='start'&&d.version!==undefined&&(d.version!==engine.version||d.epoch!==engine.roomEpoch))throw Error('账号或房间已切换，请重试')
    return lab.command(d)
   }
   await ready
   if(action==='state')return state(d.full!==false)
   if(action==='assets')return {effects:require('./lib/labels.json'),fields:require('./parity.cjs').fields,localStyles:require('./assets/styles/toolBox.json'),skins:SKIN_PACKS,boards:LEADERBOARD_STYLE_PRESETS,styles,tiers:Object.fromEntries(['peach',...SKIN_PACKS.map(x=>x.id)].map(id=>[id,rulesFrom(id)]))}
   if(action==='sessionIdle'){
     const id=engine.goal.getLiveSnapshot().activeSession?.liveId
     if(id&&engine.owner&&engine.owner===String(d.owner))engine.stream(id,false)
     return
   }
   if(action==='sessionStart'||action==='sessionEnd'){
     if(action==='sessionStart'&&engine.owner===String(d.owner))lab?.close()
     if(engine.owner&&engine.owner===String(d.owner))engine.stream(d.id,action==='sessionStart',d.title)
     return
   }
   if(d.version!==engine.version||d.epoch!==engine.roomEpoch)throw Error('房间或账号已切换，请重试')
   const valid=()=>d.version===engine.version&&d.epoch===engine.roomEpoch
   if(activeLab()&&(['port','send','music','poll','add','remove','kick','clip','maintenance','resetPrefs','reconnectRoom'].includes(action)||
      action==='obs'&&['setup','start'].includes(d.cmd)||action==='recovery'&&['restore','undo'].includes(d.op)))
      throw Error('模拟直播中，请先结束模拟再操作')
   const importReady=(history=false)=>{
    if(activeLab())throw Error('请先结束模拟再导入或恢复')
    if(!valid())throw Error('账号或房间已变化，请重新查找')
    if(liveId()||engine.goal.getLiveSnapshot().activeSession||observing)throw Error('请先结束直播并等待 OBS 操作完成，再导入或恢复')
    if(engine.goal.writeError||history&&(engine.blockedFiles.has('history')||engine.historyRetry))throw Error('当前统计无法安全写入，请检查磁盘和目录权限')
   }
   switch(action){
    case 'club':{
      const club=engine.club,tools=require('./club-tools.cjs')
      switch(d.op){
       case 'rules':return club.currentRules()
     case 'drawExample':return tools.drawExample(club,d.options||{})
     case 'bookSave':return require('./club-transfer.cjs').save(engine,electron.dialog,getMainWindow(),valid,d.month)
     case 'bookChoose':return require('./club-transfer.cjs').choose(engine,electron.dialog,getMainWindow(),valid)
     case 'bookMerge':return require('./club-transfer.cjs').restore(engine,d)
     case 'bookCancel':club.restore=null;return true
     case 'impact':return club.impact(d.id)
       case 'report':return d.demo===true?
        tools.example(d.prefs,(db,c,now)=>db.report({...d,month:'2027-01'},c,now)):club.report(d)
       case 'detail':return d.demo===true?
        tools.example(d.prefs,db=>db.detail({...d,month:'2027-01'})):club.open().detail(d)
       case 'icon':return tools.pickIcon(engine,electron,getMainWindow(),valid)
       case 'saveIcon':return tools.saveIcon(engine,electron,d.png,valid)
     case 'iconData':return tools.iconData(engine,d.asset)
       case 'previewHistory':return tools.previewHistory(engine,databaseManager?.getDb(),valid)
       case 'mergeHistory':return tools.mergeHistory(engine,d)
     case 'previewThanks':
      if(d.demo)throw Error('示例不会出现在直播画面里')
      return club.prepareThanks(d)
       case 'thanks':
        if(d.demo||d.confirm!==true)throw Error('请先预览真实名单，再确认展示')
        return club.thanks(d)
       case 'stop':club.curtain=null;change('live');return true
       default:throw Error('未识别的桃友会操作')
      }
    }
    case 'setPace':pace=rate(d.pace);return pace
    case 'recovery':{
      if(['restore','undo'].includes(d.op)&&(observing||engine.goal.getLiveSnapshot().activeSession?.liveId||(engine.owner&&engine.room===engine.owner&&liveId())))throw Error('请在本人下播并结束 OBS 操作后再恢复')
      const result=recovery(engine,d.op,d.ui)
      if(result.ui){pace=result.ui.pace;closeOverlay();push('clear')}
      return result
    }
    case 'cancelQuick':if(d.id===quick)quick='';return true
    case 'officialPreview':return official.update(d)
    case 'config':{
     const previous=engine.room
     engine.update(d.value)
     if(previous!==engine.room){closeOverlay();push('clear')}
     break
    }
    case 'goal':{
      const config=d.board?{board:d.board}:undefined
      require('./import-store.cjs').apply(engine,{config,goal:d.value||{}})
      break
    }
    case 'total':engine.goal.setTodayTotal(Number(d.value));break
    case 'reset':engine.goal.resetTodayTotal();break
    case 'rehearse':engine.rehearse(d.kind);break
    case 'sample':{
       if(d.source)require('./super-chat.cjs').sample(engine,d.source,d.index)
       else engine.sample(Number(d.n),String(d.content||'').slice(0,150))
       break
     }
    case 'clearSample':require('./super-chat.cjs').clearSamples(engine);engine.localLines=engine.localLines.filter(x=>!x.test);engine.lines=engine.lines.filter(x=>!x.test);engine.cards=engine.cards.filter(x=>!x.test);break
    case 'poll':{api();const res=await monitor.pollNow(true);if(res.error)throw Error('检查失败，请确认登录状态或稍后重试');return '获取到 '+Number(res.newCount||0)+' 条新记录'}
    case 'musicClient':return controlMusic(d,()=>valid()&&!d.labId&&!activeLab()&&engine.games.songMode==='music')
    case 'localMusic':{
      if(activeLab()||d.labId)throw Error('请先结束模拟，再选择或播放本地音乐')
      const current=engine.songDesk
      return current.local.command(d,electron.dialog,getMainWindow(),()=>valid()&&current===engine.songDesk&&!activeLab())
    }
    case 'songDesk':{
    const room=activeLab()
    if((d.labId||'')!==(room?.id||''))throw Error('模拟场次已切换，请重新打开曲库')
    return (room?.studio||engine).songDesk.command(d.op,d)
   }
   case 'game':
     if(activeLab()||d.labId){
       if(!activeLab()||d.labId!==lab.room.id)throw Error('模拟场次已切换，请重新打开插件')
       rehearsal.control(lab.room,d.name,d.value)
       web.emit();change('game');return true
     }
     if(d.name==='newSongSession'&&liveId())throw Error('直播中会自动统计，请在下播后再开始新场')
    if(d.name==='feedback'&&d.value?.enabled&&!liveId())throw Error('请连接正在直播的房间');if(engine.game(d.name,d.value)===false)throw Error('未加入，请核对重复歌曲、歌单上限和不想唱列表');break
    case 'send':return send(d.value)
    case 'gifts':{
      if(activeLab())return d.details?[{giftID:777,giftName:'星光',price:10000}]:['星光','香蕉']
      if(!liveId())throw Error('请连接正在直播的房间')
      const r=await unwrap(api().gift.getLiveGiftList(String(liveId())))
      const list=Array.isArray(r)?r:r.giftList||r.gifts||[]
      if(d.details)return list.map(x=>({giftId:x.giftID??x.giftId??x.id,giftID:x.giftID??x.giftId??x.id,giftName:x.giftName||x.name,price:x.price??x.giftPrice}))
      return list.map(x=>x.giftName||x.name).filter(Boolean)
    }
    case 'voicePreview':{
      const x={name:'小桃子',time:Date.now(),uid:'sample',kind:d.kind,message:d.text,medal:'粉丝牌',level:5,count:66,pay:66,combo:1,giftName:'主页桃子'}
      return require('./parity.cjs').speech(engine.config,x,v=>engine.phrase(v))
    }
    case 'audience':{
      const room=engine.room,id=liveId()
      if(!room)throw Error('请先选择房间')
      if(!id&&d.kind!=='guard')throw Error('请先连接正在直播的房间')
      if(d.kind==='top'&&engine.topUsers.length)return engine.topUsers
      const client=api()
      const rows=await unwrap(d.kind==='guard'
        ? (auth.getBadgeRank ? auth.getBadgeRank(Number(room)) : client.badge.getBadgeRank(Number(room)))
        : client.live.getWatchingList(String(id)))
      if(!valid()||id!==liveId())throw Error('直播或房间已变更')
      const list=(Array.isArray(rows)?rows:[]).slice(0,1000).map(audienceRow)
      if(d.kind!=='top')return list
      const value=r=>{const n=parseFloat(r.amount)||0;return n*(r.amount.includes('万')?10000:1)}
      return list.filter(r=>value(r)>0).sort((a,b)=>value(b)-value(a))
    }
    case 'managers':return unwrap(api().manager.getManagerList())
    case 'add':case 'remove':case 'kick':{
      if(!/^\d{1,16}$/.test(d.uid))throw Error('请填写有效 UID')
      const manager=api().manager
      if(action==='kick'){
       if(engine.room!==engine.owner||!liveId())throw Error('请在自己的直播间使用')
       await unwrap(manager.authorKick(String(liveId()),Number(d.uid)))
      }else await unwrap(manager[action==='add'?'addManager':'deleteManager'](Number(d.uid)))
      return '操作已完成'
    }
    case 'reconnectWeb':bus.reset();web.reconnect();return '网页挂件正在重新连接'
    case 'reconnectRoom':{
      const rid=engine.room
      if(!engine.owner||!auth.isAuthenticated())throw Error('请先登录后再连接弹幕')
      if(!/^[1-9]\d*$/.test(rid)||!Number.isSafeInteger(+rid))throw Error('请先在房间管理中选择房间')
      const current=rooms.getRoomInfo(rid)
      if(current&&['connecting','reconnecting'].includes(current.status))return '正在连接弹幕，请稍候'
      if(!current&&rooms.getRoomCount()>=3)throw Error('已达同时采集上限，请先断开其他房间')
      const ok=current?await rooms.reconnectRoom(rid):await rooms.addRoom(rid)
      if(!valid())throw Error('房间或账号已切换，请重试')
      if(!ok||rooms.getRoomInfo(rid)?.status!=='open')throw Error('弹幕连接失败，请确认房间正在直播后重试')
      return '弹幕采集已连接'
    }
    case 'openRoom':{
      if(!engine.room)throw Error('请先选择房间')
      await electron.shell.openExternal('https://live.acfun.cn/live/'+engine.room)
      return
    }
    case 'clipEditor':{
      const current=liveId()
      if(!engine.room||!current)throw Error('请先连接正在直播的房间')
      const info=await unwrap(api().live.getLiveClipInfo(+engine.room,String(current)))
      if(!valid()||liveId()!==current)throw Error('当前直播已切换')
      if(!info?.url||!info?.redirectURL)throw Error('当前直播暂无可用的剪辑地址')
      const url=new URL(info.redirectURL)
      if(url.origin!=='https://onvideoapi.kuaishou.com'||url.pathname!=='/rest/infra/sts'||url.username||url.password)throw Error('平台剪辑入口暂不可用')
      await electron.shell.openExternal(url.href)
      return
    }
    case 'summary':{
      if(!engine.meta.records.some(r=>r.liveId===d.id))throw Error('请先选择当前账号的历史直播')
      const data=await unwrap(api().live.getSummary(d.id))
      return Object.fromEntries(['liveDurationMs','watchCount','likeCount','giftCount','bananaCount','diamondCount'].map(k=>[k,Number.isFinite(+data[k])?+data[k]:null]))
    }
    case 'clip':return unwrap(d.value===undefined?api().live.checkLiveClipPermission():api().live.setLiveClipPermission(!!d.value))
    case 'replay':return unwrap(api().replay.getLiveReplay(String(d.id)))
    case 'records':{
      if(!Array.isArray(d.value)||!d.value.some(r=>r?.liveID||r?.liveId))throw Error('请选择一代的场次文件 recordList.json')
      return require('./archive.cjs').merge(engine,{records:d.value})
    }
    case 'emotes':return require('./emote-pack.cjs').command(engine,d,electron.dialog,getMainWindow(),valid)
    case 'asset':return require('./assets.cjs').pick(d.kind,getMainWindow(),electron,engine,valid)
    case 'music':if(engine.games.songMode==='sing')throw Error('歌回模式不会播放音乐');return music(engine.config.songApi,d.cmd,d.value)
    case 'voiceKeys':xf=d.value;break
    case 'synth':return synth(xf,d.text,engine.config.rate)
    case 'archive':return require('./archive.cjs').archive(engine)
    case 'importArchive':{
     importReady(true)
     const archive=require('./archive.cjs')
     const r=await electron.dialog.showOpenDialog(getMainWindow(),{properties:['openFile'],filters:[{name:'直播历史',extensions:['json','zip']}]})
     if(r.canceled||!valid())return '已取消'
     importReady(true)
     const input=await require('./transition.cjs').scan({mode:'archive',file:r.filePaths[0]})
     importReady(true)
     return archive.merge(engine,input)
    }
    case 'migrationFind':{
      const discover=require('./discover.cjs')
      const serial=++searchSerial
      catalog=null
      migration ||= require('./transition.cjs').manager()
      migration.clear()
      const found=await require('./transition.cjs').scan({mode:'detect',locations:discover.locations(electron)})
      if(!valid()||serial!==searchSerial)throw Error('账号或房间已切换，请重新查找')
      catalog=discover.catalog(engine,found)
      return catalog.display
    }
    case 'migrationAuto':{
      if(!catalog)throw Error('请重新查找一代数据')
      const chosen=catalog,selected=d.id?chosen.resolve(d.id):chosen.resolve(d.apps,'programs')
      const appsFile=d.id&&d.apps?chosen.resolve(d.apps,'programs').file:undefined
      const sourceCurrent=()=>{
       if(!valid()||catalog!==chosen)return false
       if(d.id)chosen.resolve(d.id)
       if(d.apps)chosen.resolve(d.apps,'programs')
       return true
      }
      return migration.preview(engine,{...selected,appsFile,overwrite:d.overwrite===true,web:d.web===true,automatic:true},sourceCurrent)
    }
    case 'migrationHistory':{
      if(!catalog||d.confirm!==true)throw Error('请先确认历史记录归属')
      importReady(true)
      const chosen=catalog,selected=chosen.resolve(d.id)
      const data=await require('./transition.cjs').scan({mode:'statistics',selected})
      importReady(true)
      if(chosen!==catalog)throw Error('来源已变更，请重新查找')
      chosen.resolve(d.id)
      return require('./archive.cjs').merge(engine,data)
    }
    case 'migrationPreview':{
      if(!['directory','zip','apps'].includes(d.mode))throw Error('请选择一代数据来源')
      const serial=++searchSerial
      const zip=d.mode==='zip',isApp=d.mode==='apps'
      const folder=path.join(app.getPath('home'),'acfun-live-toolbox')
      const options=zip?{properties:['openFile'],filters:[{name:'一代设置备份',extensions:['zip']}]}:{properties:['openDirectory']}
      if(d.mode==='directory'&&fs.existsSync(folder))options.defaultPath=folder
      const {canceled,filePaths}=await electron.dialog.showOpenDialog(getMainWindow(),options)
      if(canceled||!valid()||serial!==searchSerial)return null
      migration ||= require('./transition.cjs').manager()
      const discover=require('./discover.cjs'),item=discover.selected(filePaths[0],d.mode)
      const selected=catalog=discover.catalog(engine,{rows:isApp?[]:[item],programs:isApp?[item]:[]})
      const current=()=>valid()&&catalog===selected&&!!selected.resolve(item.id,isApp?'programs':'rows')
      const result=await migration.preview(engine,{file:item.file,mode:item.mode,overwrite:d.overwrite===true,web:d.web===true},current)
      if(!current())throw Error('选择已变化，请重新核对')
      return {...result,manual:selected.display}
    }
    case 'migrationDrop':migration?.clear();return true
    case 'migrationApply':
    case 'migrationUndo':{
      importReady()
      migration ||= require('./transition.cjs').manager()
      let result
      if(action==='migrationApply'){
       if(d.includeHistory===true)result=await migration.applyWithHistory(engine,d.token,()=>importReady(true))
       else migration.apply(engine,d.token)
      }else{migration.clear();migration.undo(engine)}
      closeOverlay();push('clear')
      return action==='migrationApply'?'迁移完成，已保留迁移前的设置'+(result?'。'+result.message:''):'已恢复上一次迁移前的设置'
    }
    case 'backup':return require('./backup.cjs').portable(engine)
    case 'folder':fs.mkdirSync(engine.dir,{recursive:true});return electron.shell.openPath(engine.dir)
    case 'zip':
    case 'restore':{
      const zip=require('./backup.cjs'),transfer=require('./transition.cjs')
      const filters=[{name:'设置与素材',extensions:['zip']}],dialog=electron.dialog
      if(action==='zip'&&d.write){
        const {filePath,canceled}=await dialog.showSaveDialog(getMainWindow(),{filters,defaultPath:'ACLiveFrame-settings.zip'})
        if(canceled||!valid())return '已取消'
        const bytes=await transfer.scan({mode:'export',dir:engine.dir,current:zip.portable(engine)})
        if(!valid())return '已取消'
        const temp=path.join(path.dirname(filePath),'.backup-'+require('node:crypto').randomUUID()+'.tmp')
        const fd=fs.openSync(temp,'wx')
        try{
         try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
         fs.renameSync(temp,filePath)
        }catch(e){try{fs.unlinkSync(temp)}catch{}throw e}
        return '已备份设置与素材'
      }
      importReady()
      let args
      if(action==='zip'){
       const {filePaths,canceled}=await dialog.showOpenDialog(getMainWindow(),{filters,properties:['openFile']})
       if(canceled||!valid())return '已取消'
       args={mode:'restoreZip',file:filePaths[0]}
      }else args={mode:'restoreJson',json:d.value}
      importReady()
      const current=zip.portable(engine),r=await transfer.scan({...args,current})
      importReady()
      if(current.config!==engine.config||JSON.stringify(current.goal)!==JSON.stringify(zip.portable(engine).goal))throw Error('当前偏好有变化，请重新导入')
      if(r.watched)require('./legacy-input.cjs').verify(r.watched)
      if(r.preview&&!r.preview.canApply)throw Error('未发现可更新的设置，请在「一代迁移」核对内容')
      // Settings transfer never changes the room that receives chat.
      r.config.room=engine.config.room
      transfer.commit(engine,r)
      closeOverlay();push('clear')
      return r.preview?.notes.length?'已导入设置，部分内容已跳过。可在「一代迁移」核对详情':'已导入设置，原偏好已备份'
    }
    case 'preview':{
     if(!audiencePeach&&peachPanel(d.src))throw Error('当前模式的投桃仅在主播后台显示')
     if(!routes.includes(d.src)||!web.status.base)throw Error('挂件尚未准备好')
     await electron.shell.openExternal(web.status.base+'/obs/'+d.src)
     return
    }
    case 'profile':{
      if(!/^\d{1,16}$/.test(d.uid))throw Error('无效的 UID')
      await electron.shell.openExternal('https://www.acfun.cn/u/'+d.uid)
      return
    }
    case 'recap':{
      api();await electron.shell.openExternal('http://ac.sizzwoo.cc/rank/u/'+engine.owner)
      return
    }
    case 'desktop':desktop(d.value);break
    case 'lock':toggleLock();break
    case 'appletSettings':{
      const target=engine.config.applets.find(x=>x.id===d.id)
      if(!target||!d.value||typeof d.value!=='object'||Array.isArray(d.value)||Buffer.byteLength(JSON.stringify(d.value))>65536)throw Error('小程序设置无效或超过 64 KB')
      engine.update({applets:engine.config.applets.map(x=>x===target?{...x,settings:d.value}:x)})
      break
    }
    case 'maintenance':return require('./maintenance.cjs').run(engine,d.cmd,d.draft)
    case 'signalPort':{
      const n=Number(d.value)
      if(!Number.isInteger(n)||n<1024||n>65535||n===port)throw Error('请选择 1024 至 65535 内不同于网页的端口')
      if(n===bus.status.port&&bus.status.ready)return true
      const active=bus,next=signals(engine,n,getContext,()=>change('web'))
      if(!await next.ready||!valid()||active!==bus){next.close();throw Error(next.status.error||'配置已变更，原端口保留')}
      try{save(signalFile,n)}catch(e){next.close();throw e}
      bus=next;active.close();web.reconnect();break
    }
    case 'port':{
      const n=Number(d.value)
      if(!Number.isInteger(n)||n<1024||n>65535)throw Error('可用范围为 1024 至 65535')
      if(n===bus.status.port)throw Error('网页端口和信令端口不能相同')
      if(port!==n||web.status.error){
       const next=outputs(engine,()=>change('web'),n,getContext),active=web
       if(!await next.ready||activeLab()||!valid()||web!==active){next.close();throw Error('网页端口不可用或配置已变更，原端口保留')}
       try{save(portFile,n)}catch(e){next.close();throw e}
       closeOverlay();web=next;port=n;active.close()
      }
      break
    }
    case 'streamTool':{
      if(d.cmd==='open'){await openTool();return true}
      let next
      if(d.cmd==='choose'){
        const r=await electron.dialog.showOpenDialog(getMainWindow(),{properties:['openFile'],title:'选择本机的 OBS 或直播助手',filters:[{name:'推流工具',extensions:['exe']}]})
        if(r.canceled||!valid())return
        checkTool(r.filePaths[0])
        next={file:r.filePaths[0],enabled:false}
      }else if(d.cmd==='clear')next={file:'',enabled:false}
      else if(d.cmd==='sync'){
        if(d.enabled===true)checkTool(streamTool.file)
        next={file:streamTool.file,enabled:d.enabled===true}
      }else throw Error('未知的推流工具操作')
      save(toolFile,next);streamTool=next;break
    }
    case 'resetPrefs':{
      save(path.join(engine.dir,'before-reset-'+Date.now()+'.json'),require('./backup.cjs').portable(engine))
      engine.update(settings({}));closeOverlay();push('clear');break
    }
    case 'card':engine.card(d);break
    case 'obsAddress':{
      if(observing)throw Error('OBS 正在执行操作，请稍后保存')
      if(typeof d.obsUrl!=='string')throw Error('请填写 OBS 连接地址')
      engine.update({obsUrl:d.obsUrl})
      break
    }
    case 'launchObs':{
      const r=await electron.dialog.showOpenDialog(getMainWindow(),{properties:['openFile'],title:'选择要启动的 OBS 程序',filters:[{name:'OBS Studio',extensions:['exe']}]})
      if(!r.canceled&&valid()){
       const f=r.filePaths[0]
       if(!/^obs(32|64)?\.exe$/i.test(path.basename(f)))throw Error('请选择 OBS Studio 程序')
       const error=await electron.shell.openPath(f);if(error)throw Error('无法打开 OBS Studio')
      }
      return
    }
    case 'obs':{
      if(observing)throw Error('OBS 正在执行操作')
      const address=engine.config.obsUrl
      if(d.address!==undefined&&d.address!==address)throw Error('OBS 地址已变化，请重新测试连接')
      if(['setup','start'].includes(d.cmd))api()
      const automation=d.automatic===true
      if(automation){
        if(!d.id||d.takeover||!['setup','start'].includes(d.cmd)||!Number.isFinite(d.expires)||Date.now()>=d.expires)throw Error('推流信息已失效，请刷新')
        quick=d.id
      }
      observing=true
      const current=()=>valid()&&address===engine.config.obsUrl&&(!automation||quick===d.id&&Date.now()<d.expires&&auth.isAuthenticated())
      try{return await obs(dep('obs-websocket-js').default,address,d.cmd,d,current)}finally{observing=false;quick=''}
    }
    case 'restart':app.relaunch();app.quit();return
    default:throw Error('不支持的操作')
   }
   change(action)
   return true
 }
 ipcMain.handle('aclive.studio',async(e,action,d)=>{
   const c=wc()
   if(!c||e.sender!==c||!e.senderFrame||e.senderFrame!==c.mainFrame)throw Error('仅限主窗口操作')
   const ver=engine.version
   const result=await command(action,d)
   if(ver!==engine.version&&!['state','assets','simulation'].includes(action))throw Error('账号已切换')
   return result
 })
 const interval=setInterval(()=>{try{if(engine.owner&&!auth.isAuthenticated())logout();if(activeLab()&&broadcasting()){lab.close();change('game')}engine.tick()}catch{engine.error='请检查配置文件写入权限'}},1000)
 app.once('before-quit',()=>{lab?.close();clearInterval(interval);clearTimeout(timer);engine.songDesk.close();engine.club?.close();engine.goal.retryWrite(true);if(engine.historyRetry)engine.persist();official.close();closeOverlay();bus.close();web.close();ipcMain.removeHandler('aclive.studio')})
 return {ready,receive(e){
   if(e.event_type==='end'&&String(e.room_id)===engine.owner)engine.stream(engine.goal.getLiveSnapshot().activeSession?.liveId,false)
   engine.receive(e)
 }}
}
module.exports={install}
