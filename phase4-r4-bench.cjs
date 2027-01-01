'use strict'
const {performance}=require('node:perf_hooks')
const fs=require('node:fs'),os=require('node:os'),p=require('node:path'),assert=require('node:assert/strict')
const base=p.resolve(process.argv[2]||'.','native'),{Studio}=require(p.join(base,'engine.cjs'))
const root=fs.mkdtempSync(p.join(os.tmpdir(),'acl-benchmark-'))
const e=new Studio(root);e.switchOwner(123)
const state=e.goal.exportArchive(),now=Date.now()
for(let i=1;i<=500;i++)state.todayContributors['u'+i]={nickname:'昵称'+i,userId:i,peachCount:i,giftEvents:1,lastSendTime:now}
state.todayRealCount=125250
for(let i=1;i<=300;i++)state.dailyHistory.push({date:new Date(now-i*86400000).toISOString().slice(0,10),realCount:i,total:i,target:500,giftEvents:i,updatedAt:now-i*86400000})
fs.writeFileSync(e.file('peach-goal'),JSON.stringify(state))
e.switchOwner('');e.switchOwner(123)
const blocked=Array.from({length:2500},(_,i)=>String(20000+i))
e.update({blocked,watched:blocked,rows:120,combine:false})
let counter=0
const send=i=>e.receive({event_type:'danmaku',room_id:'123',user_id:String(100+i%100),user_name:'样例用户'+i%100,ts:now,content:'测试弹幕'+i,raw:{}})
const test=(n,cb)=>{
 const run=()=>{const a=performance.now();for(let i=0;i<n;i++)cb(i);return performance.now()-a}
 run()
 const list=Array.from({length:5},run).sort((x,y)=>x-y)
 return {iterations:n,medianMs:+list[2].toFixed(2)}
}
const bench={}
bench.messages=test(10000,send)
bench.ignored=test(10000,i=>e.receive({event_type:'danmaku',room_id:'345',user_id:'1234',user_name:'x',content:'不在此房间'+i,ts:now}))
bench.public=test(500,()=>{const data=e.publicData();counter+=data.goal.todayTop.length;assert.equal(data.lines.length,120)})
assert(counter>0)
const frame=e.publicData()
assert.equal(frame.goal.todayRealCount,125250)
assert.equal(frame.goal.todayTop[0].userId,500)
bench.fullBytes=Buffer.byteLength(JSON.stringify(frame))
const render=require(p.join(base,'outputs.cjs')).selectFrame
bench.bytes8=0
for(const kind of ['danmaku','superChat','interaction','applets','tools','peachLeaderboard','peachGoal','danmakuSelf']){
 const item=render?render(frame,kind):frame
 bench.bytes8+=Buffer.byteLength(JSON.stringify(item))
}
bench.elimination=test(3,()=>{
 e.game('draw',{count:1,keyword:'参加',battle:true,seconds:0})
 for(let i=1;i<=12000;i++)e.entries.set(''+i,{uid:''+i,name:'User'+i})
 e.game('round',{n:6000})
 assert.equal(e.entries.size,6000)
})
fs.rmSync(root,{recursive:true,force:true})
console.log(JSON.stringify(bench))
