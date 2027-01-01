'use strict'
// Short offline regression probe. No wall-clock sleep and no network.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const assert=require('node:assert/strict')
const {Studio}=require('./native/engine.cjs')
const {TERM}=require('./native/lib/club')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'peach5-probe-'))
const count=1000,lines=10000,owner='50000001'
const start=Date.parse('2027-01-01T20:00:00+08:00')
let now=start
const s=new Studio(root,()=>{},()=>now)
const snapshot=()=>{global.gc?.();const m=process.memoryUsage();return {heapMiB:Math.round(m.heapUsed/1048576*100)/100,rssMiB:Math.round(m.rss/1048576*10)/10}}
const output={events:{contributors:count,comments:lines},node:process.version,arch:process.arch}
const measure=(task,fn)=>{
 const time=performance.now()
 fn()
 output[task]=Math.round(100*(performance.now()-time))/100
}
try{
 s.switchOwner(owner)
 s.update({enabled:false,club:{enabled:true},rows:25})
 s.stream('probe',true)
 output.before=snapshot()
 const gift=i=>({room_id:owner,user_id:String(10000+i),user_name:'本地示例'+i,ts:now,event_type:'gift',raw:{count:1,value:520000,giftDetail:{giftID:102,giftName:'花束',payWalletType:1},messageKey:'fixture'+i}})
 measure('giftsMs',()=>{for(let i=0;i<count;i++){now=start+i*1000;s.receive(gift(i))}})
 assert.equal(s.club.report({}).earned,count)
 s.game('draw',{memberScope:'active',seconds:0,count:1})
 measure('commentsAndDrawMs',()=>{
  for(let i=0;i<lines;i++){
   const n=i%(count*2)
   s.receive({room_id:owner,user_id:String(10000+n),user_name:'本地示例'+n,ts:++now,event_type:'danmaku',content:'参加',raw:{}})
  }
 })
 assert.equal(s.entries.size,count)
 output.maxRows=s.lines.length
 assert(output.maxRows<=25)
 measure('firstReportPageMs',()=>assert.equal(s.club.report({tab:'active'}).rows.length,25))
 measure('payload100Ms',()=>{for(let i=0;i<100;i++)JSON.stringify(s.publicData(false,true))})
 output.after=snapshot()
 assert.equal(s.club.firstSeen.size,count)
 assert.equal(s.club.store.sql("SELECT COUNT(*) n FROM visits WHERE kind='first'").get().n,count)
 measure('staggeredExpiryMs',()=>{
  for(let i=0;i<count;i++){
   now=start+TERM+i*1000;s.club.tick(now)
   assert.equal(s.club.store.active.size,count-1-i)
  }
 })
 assert.equal(s.entries.size,count)
 assert.equal(s.club.report({}).active,0)
 assert.equal(s.club.report({}).earned,count)
 s.switchOwner('')
 output.afterLogout=snapshot()
 console.log(JSON.stringify(output,null,2))
}finally{
 s.club?.close()
 fs.rmSync(root,{recursive:true,force:true,maxRetries:2})
}
