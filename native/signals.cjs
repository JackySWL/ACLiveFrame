'use strict'
const http=require('node:http')
const Server=require('./lib/signal.cjs')
const {types}=require('./engine.cjs')
const {canDisplay}=require('./distribution.cjs')
const {customEvent}=require('./events.js')
function signals(engine,port,getContext,onStatus){
 const server=http.createServer((req,res)=>{res.writeHead(404);res.end()})
 let stopped=false
 const status={port,ready:false,error:'',clients:0}
 const originOk=origin=>!origin||origin==='http://127.0.0.1:'+getContext().port||origin==='http://localhost:'+getContext().port
 const io=new Server(server,{serveClient:false,maxHttpBufferSize:262144,pingInterval:15000,pingTimeout:60000,
   cors:{origin:(origin,next)=>next(null,originOk(origin)),credentials:true},
   allowRequest:(req,next)=>next(null,['127.0.0.1:'+status.port,'localhost:'+status.port].includes(req.headers.host)&&originOk(req.headers.origin))})
 const set=new Set()
 const send=(socket,event,data,from='server')=>socket.emit('transmit',JSON.stringify({event,data,from,to:socket.data.name}))
 function publish(to,event,data,from='server',except){
  for(const s of set)if(s!==except&&s.data.name===to)send(s,event,data,from)
 }
 function snapshot(states,changes=[]){
  const c=getContext(),out={}
  const publicState={
   userSession:{userID:Number(engine.owner)||0},userProfile:{userID:Number(engine.owner)||0},
   roomProfile:{liverUID:Number(engine.room)||0,liveID:c.liveID||''},rank:{clubName:c.clubName||''},
   streamStatus:{step:c.liveID?'danmakuing':'idle'},roomStatus:engine.metrics,changedDanmaku:changes,
   managerList:[],danmakuProfile:{general:{port:c.port,socket:status.port}}
  }
  for(const k of states)if(Object.hasOwn(publicState,k))out[k]=publicState[k]
  return out
 }
 function notify(update){
  for(const s of set)if(s.data.states){
   if(update&&!s.data.states.includes('changedDanmaku'))continue
   const data=snapshot(s.data.states,update?[update]:[])
   const str=JSON.stringify(data)
   if(update||s.data.last!==str){s.data.last=str;send(s,'server-response',data)}
  }
 }
 io.on('connection',s=>{
  const id=s.handshake.query.id
  if(typeof id!=='string'||!id.trim()||id==='server'||id.length>128||set.size>=64)return s.disconnect(true)
  s.data.name=id;set.add(s);status.clients=set.size;onStatus()
  s.once('disconnect',()=>{set.delete(s);status.clients=set.size;if(!stopped)onStatus()})
  s.on('transmit',raw=>{
   if(typeof raw!=='string')return
   let m
   try{m=JSON.parse(raw)}catch{return}
   if(typeof m?.event!=='string'||typeof m.to!=='string'||m.event.length>128)return
   if(m.to==='server'){
    if(m.event!=='register-client'||!Array.isArray(m.data?.states))return
    s.data.states=[...new Set([...(s.data.states||[]),...m.data.states.filter(k=>typeof k==='string')])].slice(0,40)
    if(m.data.force)s.data.last=null
    notify();return
   }
   if(['sendDanmaku','sendMockDanmaku','update-style','restartDanmaku','server-response','acfun-api-res'].includes(m.event))return
   publish(m.to,m.event,m.data,id,s)
  })
 })
 const ready=new Promise(resolve=>{
   server.on('error',e=>{status.error=e.code==='EADDRINUSE'?'信令端口已被占用，请更换端口':e.code;status.ready=false;onStatus();resolve(false)})
   server.listen(port,'127.0.0.1',()=>{
    status.port=server.address().port;status.ready=true;onStatus();resolve(true)
   })
 })
 return {ready,status,notify,
   message(line){
    if(!set.size||!canDisplay(line))return
    const item=customEvent({room:engine.room,types},line)
    publish('danmakuWeb','sendDanmaku',item);notify(item)
   },
   reload(){for(const name of ['danmakuWeb','peachLeaderboard'])publish(name,'update-style',{});notify()},
   reset(){publish('danmakuWeb','restartDanmaku',{});for(const s of set)s.data.last=null;notify()},
   close(){stopped=true;status.ready=false;io.close();server.closeAllConnections?.()}
 }
}
module.exports={signals}

