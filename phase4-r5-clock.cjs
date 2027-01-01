'use strict'
// In-process time acceleration. No system clock, app profile, or live network changes.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const real=Date,root=fs.mkdtempSync(path.join(os.tmpdir(),'local-duration-'))
const start=new real(2026,11,15,18,0,0,0).getTime()
let clock=start
global.Date=class Clock extends real{
 constructor(...args){if(args.length)super(...args);else super(clock)}
 static now(){return clock}
}
try{
 const {Studio}=require('./native/engine.cjs')
 let e=new Studio(root)
 e.switchOwner('123')
 e.update({rows:120,combine:false,visible:['danmaku','gift'],keepSeconds:15,local:{keepSeconds:15}})
 let messages=0,duplicates=0,peaches=0
 const samples=[]
 for(let hour=0;hour<36;hour++){
  clock=start+hour*3600000
  if(hour===18){
   e=new Studio(root)
   e.switchOwner('123')
   assert.equal(e.goal.getSnapshot().activeSession.peachCount,12)
   assert.equal(e.meta.history.length,18)
  }
  if(hour%12===0)e.stream('show-'+hour,true)
  const gift={room_id:'123',user_id:'75',user_name:'A',ts:clock,event_type:'gift',content:'桃',raw:{peachSource:'homepage_gift_message',count:2,messageKey:'p-'+hour}}
  e.receive(gift);e.receive(gift);peaches+=2
  for(let sec=0;sec<3600;sec++){
   clock=start+(hour*3600+sec)*1000
   if(sec<3570)for(let n=0;n<4;n++){
    const i=++messages
    const row={room_id:'123',user_id:String(i%2000+3),user_name:'观众',ts:clock,event_type:'danmaku',content:'测试'+i,raw:{messageKey:'m-'+i}}
    e.receive(row)
    if(i%5===0){e.receive(row);duplicates++}
   }
   e.tick()
   assert(e.transient.size<=3000&&e.lines.length<=120&&e.localLines.length<=120)
   if(sec%60===0)JSON.stringify(e.publicData())
  }
  assert.equal(e.lines.length,0);assert.equal(e.localLines.length,0)
  const state=e.goal.getSnapshot()
  const today=(hour<6?hour+1:(hour-6)%24+1)*2
  assert.equal(state.todayRealCount,today)
  assert.equal(state.activeSession.peachCount,(hour%12+1)*2)
  assert.equal(e.meta.history.length,hour+1)
  if(hour%6===5){
   global.gc()
   samples.push({hour:hour+1,heapMiB:+(process.memoryUsage().heapUsed/1048576).toFixed(2),today,session:state.activeSession.peachCount,keys:e.transient.size})
  }
  if(hour%12===11)e.stream('show-'+(hour-11),false)
 }
 assert.equal(e.goal.getSnapshot().activeSession,null)
 assert.equal(e.meta.records.length,3)
 assert.equal(e.meta.history.reduce((n,x)=>n+x.count,0),peaches)
 console.log(JSON.stringify({hours:36,sessions:3,rollovers:2,reloadAtHour:18,messages,duplicates,uniqueGifts:36,peaches,samples}))
}finally{global.Date=real;fs.rmSync(root,{recursive:true,force:true})}
