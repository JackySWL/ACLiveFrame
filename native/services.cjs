'use strict'
const crypto=require('node:crypto')
function synth(api,text,speed){
 if(!api?.apiKey||!api.apiSecret||!api.appID||!api.voiceName)throw Error('请先填写讯飞参数')
 return new Promise((resolve,reject)=>{
   const host='tts-api.xfyun.cn',date=new Date().toUTCString()
   const sig=crypto.createHmac('sha256',api.apiSecret).update('host: '+host+'\ndate: '+date+'\nGET /v2/tts HTTP/1.1').digest('base64')
   const auth=Buffer.from('api_key="'+api.apiKey+'", algorithm="hmac-sha256", headers="host date request-line", signature="'+sig+'"').toString('base64')
   const ws=new WebSocket('wss://'+host+'/v2/tts?'+new URLSearchParams({authorization:auth,date,host}))
   const buf=[]
   let finished=false,bytes=0
   const close=()=>{finished=true;clearTimeout(timer);try{ws.close()}catch{}}
   const fail=()=>{if(finished)return;close();reject(Error('讯飞合成失败，请检查参数和网络'))}
   const timer=setTimeout(fail,15000)
   ws.onerror=ws.onclose=fail
   ws.onopen=()=>{if(finished)return;try{ws.send(JSON.stringify({common:{app_id:api.appID},business:{aue:'lame',sfl:1,vcn:api.voiceName,speed:Math.min(100,Math.round(speed*50)),volume:80,pitch:50,tte:'UTF8'},data:{text:Buffer.from(String(text).slice(0,240)).toString('base64'),status:2}}))}catch{fail()}}
   ws.onmessage=e=>{
    if(finished)return
    try{
     const r=JSON.parse(e.data)
     if(r.code)return fail()
     if(r.data.audio){if(r.data.audio.length>12e6)return fail();const part=Buffer.from(r.data.audio,'base64');bytes+=part.length;if(bytes>8e6)return fail();buf.push(part)}
     if(r.data.status===2){if(!bytes)return fail();close();resolve('data:audio/mpeg;base64,'+Buffer.concat(buf).toString('base64'))}
    }catch{fail()}
   }
 })
}
// Only local, curated messages may reach the renderer. OBS errors can contain
// plugin text, service settings and other data that must never be echoed.
class ObsProblem extends Error{}
function obsProblem(error,connected,hasPassword){
 if(error instanceof ObsProblem)return error.message
 if(error?.code===4005)return hasPassword?'OBS 身份认证失败，请在本机重新填写 WebSocket 密码。':'OBS 需要身份认证，请在「房间管理 → OBS 与推流」填写 WebSocket 密码。'
 if(error?.code===4009||/subprotocol|unexpected server response/i.test(error?.message||''))return '这个端口没有完成 OBS WebSocket 5.x 握手。请核对 OBS 显示的服务器端口，勿填弹幕挂件或 RTMP 的端口。'
 if(!connected&&/ECONNREFUSED/.test(String(error?.code)+' '+String(error?.message)))return '本机没有响应。请先打开 OBS，检查「工具 → WebSocket 服务器设置」里的服务开关和端口。'
 if(!connected)return '未能连接 OBS。请打开 OBS，在「工具 → WebSocket 服务器设置」检查服务开关和端口。'
 return 'OBS 未能完成操作，请核对连接和当前推流、录制状态。'
}
async function obs(OBS,url,cmd,d,valid){
 const client=new OBS()
 let connected=false
 const inspect=cmd==='check'&&d.detail===true
 async function wait(op,ms=6500,label='OBS 操作超时，请核对实际状态后再试'){
  let timer
  try{return await Promise.race([op,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new ObsProblem(label)),ms)})])}
  finally{clearTimeout(timer)}
 }
 async function call(...args){
  // obs-websocket-js may leave a call pending after the socket closes.
  let closed
  const lost=new Promise((_,reject)=>{
   closed=()=>reject(new ObsProblem('OBS 连接已断开，请重新测试连接。'))
   client.once?.('ConnectionClosed',closed)
  })
  try{return await wait(Promise.race([client.call(...args),lost]))}
  finally{client.off?.('ConnectionClosed',closed)}
 }
 const current=()=>{if(!valid())throw new ObsProblem('账号已切换或操作已取消，请重新确认。')}
 async function streamState(){
  const s=await call('GetStreamStatus')
  if(typeof s?.outputActive!=='boolean'||(s.outputReconnecting!==undefined&&typeof s.outputReconnecting!=='boolean'))throw new ObsProblem('无法确认 OBS 推流状态，请检查连接后重试。')
  return {active:s.outputActive||s.outputReconnecting===true,reconnecting:s.outputReconnecting===true}
 }
 try{
  await wait(client.connect(url,d.password||'',{eventSubscriptions:0}),6500,'OBS 连接超时，请检查 WebSocket 服务和端口。')
  connected=true
  const status=await streamState()
  current()
  if(cmd==='check'){
    const summary=status.active?'OBS 正在推流':'连接成功，OBS 空闲'
    if(!inspect)return summary
    const record=await call('GetRecordStatus')
    current()
    const recording=record?.outputActive,paused=record?.outputPaused===true
    if(typeof recording!=='boolean'||(!recording&&paused))throw new ObsProblem('已连接 OBS，但无法确认录制状态。请重新测试。')
    const stream=status.reconnecting?'OBS 正在重新连接推流':status.active?summary:recording?'连接成功，未推流':summary
    return {ok:true,active:status.active,recording,detail:stream+' · '+(recording?(paused?'录制已暂停':'正在录制'):'未录制')}
  }
  if(cmd==='record'||cmd==='stopRecord'){
    const recording=await call('GetRecordStatus')
    current()
    if(typeof recording?.outputActive!=='boolean')throw new ObsProblem('无法确认 OBS 录制状态，请重新测试。')
    if(cmd==='record'&&recording.outputActive)return recording.outputPaused?'录制已暂停，请在 OBS 中恢复':'OBS 已在录制'
    if(cmd==='stopRecord'&&!recording.outputActive)return 'OBS 未在录制'
    await call(cmd==='record'?'StartRecord':'StopRecord')
    return cmd==='record'?'录制已开始':'录制已停止'
  }
  if(cmd==='stop'){
    if(!status.active)return 'OBS 已停止'
    await call('StopStream');return '已停止推流'
  }
  const takeover=cmd==='start'&&d.takeover===true&&!d.automatic
  if(!['setup','start'].includes(cmd)||(status.active&&!takeover))throw new ObsProblem('请先确认 OBS 当前的推流状态')
  if(typeof d.url!=='string'||!/^rtmps?:\/\/[^\s/]+(?:\/[^\s]*)?$/i.test(d.url)||typeof d.key!=='string'||!d.key.trim()||/[\r\n]/.test(d.key))throw new ObsProblem('请在创建直播页面生成有效推流信息')
  if(status.active){
    await call('StopStream')
    for(let i=0;i<20;i++){
      await new Promise(r=>setTimeout(r,300))
      current()
      if(!(await streamState()).active)break
      if(i===19)throw new ObsProblem('请先确认 OBS 已经停止')
    }
  }
  current()
  // Keep OBS credentials inside the main process. Never return raw settings to the UI.
  const matches=value=>{
   const cfg=value?.streamServiceSettings
   return value?.streamServiceType==='rtmp_custom'&&cfg?.server===d.url&&cfg.key===d.key&&
    (cfg.use_auth===false||cfg.use_auth===undefined)
  }
  const automatic=d.automatic===true
  let unchanged=false
  if(automatic){
    let existing
    try{existing=await call('GetStreamServiceSettings')}
    catch{throw new ObsProblem('无法读取 OBS 当前服务，请在 OBS 关闭设置窗口后重试。本次未写入。')}
    current()
    unchanged=matches(existing)
    if((await streamState()).active)throw new ObsProblem('OBS 正在推流或重连，已保留原设置。')
    current()
  }
  if(!unchanged){
    try{await call('SetStreamServiceSettings',{streamServiceType:'rtmp_custom',streamServiceSettings:{server:d.url,key:d.key,use_auth:false}})}
    catch{throw new ObsProblem('OBS 未确认写入。请检查 OBS 推流设置，核对后再试。本次没有发起新推流。')}
    if(!valid())throw new ObsProblem('账号已切换或操作已取消，设置已写入，未启动推流')
    if(automatic){
      let result
      try{result=await call('GetStreamServiceSettings')}
      catch{throw new ObsProblem('写入后无法回读，请检查 OBS 的「设置 → 推流」。本次未启动推流。')}
      if(!matches(result))throw new ObsProblem('请核对 OBS 中的推流配置，回读不一致，未启动推流')
      current()
    }
  }
  if(cmd==='start'){
    if((await streamState()).active)throw new ObsProblem('请检查 OBS 已有的推流，本次开播已取消')
    current()
    try{await call('StartStream')}
    catch{throw new ObsProblem('OBS 未确认启动，可能正在传送画面。请先查看 OBS 推流状态，避免重复启动。')}
    return 'OBS 已开始推流'
  }
  if(automatic&&d.report===true)return {ok:true,unchanged}
  return '推流信息已写入 OBS'
 }catch(e){
  const detail=obsProblem(e,connected,!!d.password)
  if(inspect||d.automatic===true&&d.report===true)return {ok:false,detail}
  throw Error(detail)
 }finally{try{await wait(client.disconnect(),1200)}catch{}}
}
async function music(api,cmd,value){
 let base
 try{base=new URL(api)}catch{throw Error('请填写可用的音乐 API 服务地址')}
 if(base.protocol!=='https:'&&!(base.protocol==='http:'&&['localhost','127.0.0.1'].includes(base.hostname)))throw Error('音乐服务需要 HTTPS 或本机地址')
 async function get(name,q){
   const url=new URL(name,base.href.replace(/\/?$/,'/'));url.search=new URLSearchParams(q)
   const r=await fetch(url,{signal:AbortSignal.timeout(12000),redirect:'error'})
   if(!r.ok)throw Error('音乐服务暂不可用')
   return r.json()
 }
 const tracks=r=>r?.map(i=>({title:i.name,id:String(i.id),artist:(i.ar||i.artists||[]).map(a=>a.name).join(' / ')})).slice(0,150)||[]
 if(cmd==='search')return tracks((await get('cloudsearch',{keywords:value,limit:15})).result?.songs)
 if(cmd==='list')return tracks((await get('playlist/track/all',{id:value,limit:150})).songs)
 const song=(await get('song/url',{id:value})).data?.[0]
 if(!/^https?:\/\//.test(song?.url))throw Error('音乐服务没有返回可播放的地址')
 if(cmd==='check')return true
 const text=await get('lyric',{id:value}).catch(()=>null)
 return {url:song.url,lyrics:text?.lrc?.lyric||'',translation:text?.tlyric?.lyric||''}
}
function migrate(input,base,{partial=false}={}){
 if(!input||typeof input!=='object')throw Error('请选择设置 JSON')
 const src=input.config||input,common=src.common||src
 if(input.format==='aclive-native-1'){
  // A shareable settings file is never permission to start a viewer ledger.
  // Old R3/R4 files have no such field. Preserve the current room's choice.
  const config={...input.config}
  if(typeof config.showPeach!=='boolean'&&Array.isArray(config.visible))config.showPeach=config.visible.includes('gift')
  if(config.club&&typeof config.club==='object')config.club={...config.club,enabled:base?.club?.enabled===true}
  else if(base?.club)config.club=base.club
  return {config,goal:input.goal}
 }
 const out={},ids=xs=>xs.map(x=>String(x?.userID||x?.uid||x?.userId||x))
 if(src.web?.settingOfType||src.settingOfType||src.peachLeaderboard||src[1000]?.widgets||src[1000]?.advHtml)out.widgets=src.web?.settingOfType||src.settingOfType||src
 if(src.toolBox?.settingOfType)out.toolWidgets=src.toolBox.settingOfType
 if(Array.isArray(common.blackList))out.blocked=ids(common.blackList)
 if(Array.isArray(common.likeList))out.watched=ids(common.likeList)
 if(Array.isArray(common.keywords))out.words=common.keywords.map(x=>typeof x==='string'?x:x?.keyword||x?.word||'').filter(Boolean)
 const themes=src.superchat?.list||src.list
 if(Array.isArray(themes)&&themes.some(x=>x?.value?.background)){
  out.themes=themes.filter(x=>x?.value?.background).map(x=>({name:String(x.label||x.name||x.id||'旧主题'),theme:x.value}))
 }
 const sc=common.superChat
 if(Array.isArray(sc?.rules)&&sc.rules.length){
   const mapped=sc.rules.filter(x=>x&&typeof x==='object').map(x=>{
     const linked=x.themeID!=null&&Array.isArray(themes)?themes.find(t=>t?.id!=null&&String(t.id)===String(x.themeID)):null
     const theme=x.theme||linked?.value
     // v1 allowed a zero threshold. Use the lowest positive paid unit
     // (1/1000 of an AC coin) and a whole peach for that tier.
     const old=Number(x.triggerValue)
     return {themeName:linked?.label||linked?.name||'',theme,min:old===0 ? 0.001 : old,seconds:Number(x.listDuration)/1000,
       color:theme?.background?.backgroundColor||'#d25882',title:theme?.config?.text||''}
   })
   if(mapped.some(r=>!Number.isInteger(r.min))){
     const peach=new Map()
     for(const r of [...mapped].sort((a,b)=>a.min-b.min)){
       const min=Math.ceil(r.min)
       peach.set(min,{...r,min})
     }
     out.rules=[...peach.values()]
     if(!base.giftRules?.length&&base.scGiftMode!=='count')out.giftRules=mapped
   }else if(mapped.length)out.rules=mapped
 }
 if(out.widgets)out.useBasicSkin=false
 if(typeof sc?.enable==='boolean')out.enabled=sc.enable
 if(typeof sc?.webEnable==='boolean')out.scWeb=sc.webEnable
 if(sc?.maxPinCount)out.slots=Number(sc.maxPinCount)
 if(typeof sc?.showNextLevel==='boolean')out.showNext=sc.showNextLevel
 if(typeof common.emotion==='boolean')out.emoOn=common.emotion
 if(common.emotionMax)out.emoMax=Number(common.emotionMax)
 if(Array.isArray(common.emojis))out.emotes=common.emojis.filter(x=>x?.pattern&&x.url).map(x=>({key:x.pattern,value:x.url,scale:x.scale}))
 const filters=require('./parity.cjs').importFilters,kinds=require('./engine.cjs').types
 if(src.web)Object.assign(out,filters(src.web,kinds))
 if(src.toolBox){
   out.local=filters(src.toolBox,kinds)
   if(out.toolWidgets)out.local.useBasicSkin=false
   if(!Object.keys(out.local).length)delete out.local
 }
 const apps=src.applets
 if(apps&&typeof apps==='object'){
   const app=k=>apps[k]?.settings||apps[k]
   // A saved applet is a patch. The v1 file has no fields for e.g. member
   // eligibility, so filling defaults here used to erase unrelated v2 settings.
   const forms={}
   const official=app('danmakuFlowOfficial'),notice=app('robot'),vote=app('vote')||app('giftVote'),draw=app('lottery')
   const put=(key,values)=>{
    const changes=Object.fromEntries(Object.entries(values).filter(([,v])=>v!=null&&(typeof v!=='number'||Number.isFinite(v))))
    if(Object.keys(changes).length)forms[key]=changes
   }
   if(official)put('official',{uid:official.liverUID!=null?String(official.liverUID):undefined,avatar:official.showAvatar,club:official.showAuthorclubOnly,theme:official.theme})
   if(notice)put('notice',{value:notice.content,interval:notice.period!=null?Number(notice.period):undefined})
   if(vote){
    const choices=Array.isArray(vote.voteItem)?vote.voteItem.map(v=>typeof v==='string'?v:v?.keyword||v?.name||'').filter(Boolean).join('\n'):undefined
    put('vote',{title:vote.title,options:choices,unique:vote.norepeat,gift:vote.giftName,paid:vote.giftName!=null?Number(!!vote.giftName):undefined})
   }
   if(draw)put('draw',{prize:draw.title,keyword:draw.lotteryType==='gift'?'':draw.keyword,gift:draw.lotteryType==='gift'?draw.giftName:draw.lotteryType==='keyword'?'':undefined,
    medal:draw.shouldHaveMedal,battle:draw.enableBattleRoyale,chance:draw.showChance,showPool:draw.showPoolName,seconds:draw.countDown!=null?Number(draw.countDown)*60:undefined})
   if(Object.keys(forms).length){
    out.forms=partial?{}:structuredClone(base.forms||require('./parity.cjs').options.forms)
    for(const [k,v] of Object.entries(forms))out.forms[k]={...out.forms[k],...v}
   }
   for(const style of [draw,vote])if(style){
    if(style.backgroundImage)out.gameBg=style.backgroundImage
    if(style.zoom)out.gameZoom=+style.zoom
    if(style.opacity!=null)out.gameOpacity=+style.opacity
   }
   const pick=app('songPicker'),sing=app('danmakuSong')
   if(sing?.keyWord)out.songKeyword=String(sing.keyWord)
   if(pick?.coolingTime!=null||sing?.coolingTime!=null)out.songCooldown=60*Number(pick?.coolingTime??sing?.coolingTime)
   if(pick){
    const map={translateFirst:'translation',autoPlay:'songAuto',allowSwitch:'skipSong',lyricSize:'lyricsSize',lyricColor:'lyricsColor',lyricShadow:'lyricOutline',lyricOutline:'lyricStroke',titleSize:'trackSize',titleColor:'trackColor',titleShadow:'trackOutline',titleOutline:'trackStroke',playSongListWhenEmpty:'randomIdle'}
    for(const [from,to] of Object.entries(map))if(pick[from]!=null)out[to]=pick[from]
    if(pick.switchCooling!=null)out.skipCooldown=Number(pick.switchCooling)*60
    if(typeof pick.needGift==='boolean')out.songPrice=pick.needGift?Number(pick.giftValue):0
    if(Array.isArray(pick.peopleBlackList))out.songUsers=ids(pick.peopleBlackList)
    if(Array.isArray(pick.keywordBlackList))out.songWords=pick.keywordBlackList
    if(Array.isArray(pick.songList))out.playlist=pick.songList.map(x=>({id:x?.id||x,title:String(x?.name||x?.id||x)}))
   }
 }
 const robot=src.toolBox?.robotSetting
 if(robot&&typeof robot==='object'){
   const types=require('./engine.cjs').types
   if(Array.isArray(robot.enable)){
    const enabled=new Set(robot.enable.map(Number))
    out.speakKinds=Object.keys(types).filter(k=>enabled.has(types[k]))
    out.tts=out.speakKinds.length>0
   }
   if(robot.speed!=null)out.rate=(Number(robot.speed)||2)/2
   if(robot.volume!=null)out.volume=Number(robot.volume)
   if(typeof robot.ignoreOwner==='boolean')out.ignoreSelf=robot.ignoreOwner
   if(robot.giftLevel!=null)out.speakMin=Number(robot.giftLevel)
   if(typeof robot.comboReading==='boolean')out.combineVoice=robot.comboReading
   if(robot.rtype)out.voiceMode=robot.rtype==='kdxf'?'xf':'system'
   if(robot.rules&&typeof robot.rules==='object')out.chains=Object.fromEntries(Object.entries(types).filter(([,id])=>Array.isArray(robot.rules[id])).map(([k,id])=>[k,robot.rules[id]]))
 }
 if(!Object.keys(out).length)throw Error('未识别到可导入的配置，原设置已保留')
 return {config:partial?out:{...base,...out}}
}
module.exports={synth,obs,music,migrate}
