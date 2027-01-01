'use strict'
// Run against an unpacked Windows build. Only starts temporary loopback listeners
// with a disposable data directory. No Electron or platform session is opened.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const assert=require('node:assert/strict')
const WebSocket=require('ws'),{io}=require('socket.io-client')
const root=path.resolve(process.argv[2],'resources','app'),expected=process.argv[3]
const appRequire=require('node:module').createRequire(path.join(root,'package.json'))
const {Studio}=appRequire('./native/engine.cjs')
const {migrate}=appRequire('./native/services.cjs')
const {audiencePeach}=appRequire('./native/distribution.cjs')
const {outputs}=appRequire('./native/outputs.cjs')
const {signals}=appRequire('./native/signals.cjs')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const once=(emitter,name,timeout=3800)=>new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(Error('No local '+name)),timeout)
 emitter.once(name,value=>{clearTimeout(timer);resolve(value)})
 emitter.once('error',e=>{clearTimeout(timer);reject(e)})
})
async function sse(url,status=200){
 const control=new AbortController(),timer=setTimeout(()=>control.abort(),5000)
 try{
  const r=await fetch(url,{signal:control.signal})
  assert.equal(r.status,status,url)
  if(status!==200){await r.text();return}
  const reader=r.body.getReader(),decoder=new TextDecoder()
  let text=''
  while(!text.includes('\n\n')){
   const part=await reader.read()
   if(part.done)break
   text+=decoder.decode(part.value,{stream:true})
   assert(text.length<4e6)
  }
  await reader.cancel()
  return JSON.parse(text.split('\n\n')[0].replace(/^data: /,''))
 }finally{clearTimeout(timer);control.abort()}
}
async function wsFrame(base,source,deny=false){
 const ws=new WebSocket(base.replace(/^http/,'ws')+'/obs-feed?source='+source,{origin:base,handshakeTimeout:3500})
 try{
  const payload=once(ws,'message')
  if(deny){await assert.rejects(payload,e=>/hang up|reset|closed|403|404/i.test(e.message));return}
  return JSON.parse((await payload).toString())
 }finally{ws.terminate()}
}
async function run(){
 assert(['public','internal','host-only'].includes(expected));assert.equal(audiencePeach,expected!=='host-only')
 assert.equal(appRequire('./package.json').displayChannel,expected)
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ac-obs-gates-')),signalsSeen=[],busEvents=[]
 const engine=new Studio(temp,(type,body)=>signalsSeen.push({type,body}))
 let web,bus,client,checks=0
 try{
  engine.switchOwner('32771')
  const legacy=migrate({web:{filter:{types:[1000,1005]}},toolBox:{filter:{types:[1000,1005]}}},engine.config)
  engine.update(legacy.config)
  assert(engine.config.showPeach&&engine.config.local.showPeach)
  engine.update({...migrate({format:'aclive-native-1',config:{...engine.config,audiencePeach:true,displayChannel:'internal',scWeb:true,slots:1,capsules:true,tts:true,showPeach:true,filter:false,local:{filter:false,showPeach:true}}},engine.config).config,
   club:{...engine.config.club,enabled:true,web:true,local:true,cheer:true}})
  assert.equal(engine.config.audiencePeach,undefined)
  const context=()=>({port:Number(new URL(web.status.base).port),socket:bus.status.port})
  web=outputs(engine,()=>{},0,context)
  assert(await web.ready)
  const base=web.status.base
  bus=signals(engine,0,context,()=>{})
  assert(await bus.ready)
  engine.onVisible=x=>bus.message(x)
  const addr='http://127.0.0.1:'+bus.status.port
  client=io(addr,{transports:['websocket'],query:{id:'danmakuWeb'},reconnection:false,extraHeaders:{Origin:base}})
  client.on('transmit',frame=>busEvents.push(JSON.parse(frame)))
  await once(client,'connect')
  const first=once(client,'transmit')
  client.emit('transmit',JSON.stringify({to:'server',event:'register-client',data:{states:['changedDanmaku','roomStatus']}}))
  await first
  const event=(id,name,peach,count)=>engine.receive({event_type:'gift',room_id:engine.owner,ts:Date.now(),user_id:id,user_name:name,raw:{messageKey:'evt.'+id,count:peach?count:1,value:count*1000,giftDetail:{giftName:peach?'主页桃子':'花束',giftID:peach?999001:86,payWalletType:1},...(peach?{peachSource:'homepage_gift_message'}:{})}})
  event('1001','测试玫瑰',false,66)
  event('1002','测试花束',false,233)
  event('900301','私有投桃样本',true,520)
  event('900302','第二投桃样本',true,1314)
  engine.rehearse('peach')
  assert.equal(engine.goal.getLiveSnapshot().todayRealCount,1834)
  assert.equal(engine.displayLines(true).filter(x=>x.peach).length,3)
  assert.equal(engine.club.member('900302').tier.id,'valor')
  assert(signalsSeen.some(e=>e.type==='clubHost'&&e.body.body.includes('第二投桃样本')))
  assert.equal(signalsSeen.filter(e=>e.type==='speak').length,audiencePeach?4:2)
  assert(engine.cards.some(x=>x.peach))
  const privateMarker=/私有投桃样本|第二投桃样本|主页桃子|90030[12]|"peach":true|"peachCount":|"todayTotal":|"giftId":999001/
  const verify=frame=>{
   checks++
   assert(frame)
   if(!audiencePeach){
    assert(!('goal' in frame));assert(!('board' in frame.visual));assert.doesNotMatch(JSON.stringify(frame),privateMarker)
    if(frame.cards){assert.equal(frame.cards[0]?.name,'测试花束');assert.equal(frame.capsules[0]?.name,'测试玫瑰')}
   }
   if(frame.lines){
    assert(frame.lines.some(x=>x.name==='测试玫瑰'))
    assert.equal(frame.lines.some(x=>x.peach),audiencePeach)
   }
  }
  for(const suffix of ['', '&desktop=1']){
   verify(await sse(base+'/events?full=1'+suffix))
   verify(await sse(base+'/events?source=unknown'+suffix))
   for(const kind of ['danmaku','danmakuSelf','superChat','tools','applets','interaction']){
    verify(await sse(base+'/events?source='+kind+suffix))
    verify(await wsFrame(base,kind+suffix))
   }
  }
  for(const key of ['peachGoal','peachLeaderboard']){
   const api=key==='peachGoal'?'/api/peach-goal':'/api/peach-leaderboard'
   const response=await fetch(base+api)
   assert.equal(response.status,audiencePeach?200:404)
   if(audiencePeach)assert.equal((await response.json()).todayRealCount,1834)
   else await response.text()
   await sse(base+api+'/events?desktop=1',audiencePeach?200:404)
   await sse(base+'/events?source='+key+'&desktop=1',audiencePeach?200:404)
   const payload=await wsFrame(base,key+'&desktop=1',!audiencePeach)
   if(audiencePeach)assert(payload.goal)
   const html=await (await fetch(base+'/obs/'+key+'?preview='+web.status.previewKey+'&desktop=1')).text()
   assert.equal(html.includes('overlay.js'),audiencePeach)
   if(!audiencePeach)assert.doesNotMatch(html,/<script|<iframe|私有投桃样本/)
  }
  await wait(85)
  const legacyLines=busEvents.filter(m=>m.event==='sendDanmaku')
  assert.equal(legacyLines.length,audiencePeach?5:2)
  assert.match(JSON.stringify(legacyLines),/测试花束/)
  if(!audiencePeach){
   assert.doesNotMatch(JSON.stringify(busEvents),privateMarker)
   assert.throws(()=>engine.game('draw',{gift:'主页桃子'}),/公开版/)
   assert.throws(()=>engine.game('vote',{gift:'主页桃子',options:['1','2']}),/公开版/)
  }
  console.log('PASS '+expected+': '+checks+' SSE/WS frames, both goal APIs, OBS sources, Socket.IO, gift slots, TTS, legacy imports, host membership and stats')
 }finally{
  client?.close();bus?.close();web?.close();engine.club?.close();engine.goal.retryWrite(true)
  fs.rmSync(temp,{recursive:true,force:true,maxRetries:3})
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})

