'use strict'
// Only loopback sockets created by this in-process simulation are eligible targets.
const {SimulationHost}=require('../native/simulation-host.cjs')
const WS=require('ws')
const {performance,monitorEventLoopDelay}=require('node:perf_hooks')
const assert=require('node:assert/strict')
const delay=ms=>new Promise(r=>setTimeout(r,ms))
async function soak(seconds=90){
 assert(Number.isInteger(seconds)&&seconds>=30&&seconds<=86400)
 const lab=new SimulationHost(),connections=[],h=monitorEventLoopDelay({resolution:20})
 const frames={},samples=[],errors=[]
 try{
  const {feeds,room}=await lab.command({op:'start',preset:'peak'})
  assert.equal(feeds.length,8)
  const action=(op,d={})=>lab.command({op,id:room.id,...d})
  for(const {key,url} of feeds){
   const root=new URL(url).origin
   assert.match(root,/^http:\/\/127\.0\.0\.1:\d+$/)
   const sock=new WS(root.replace('http:','ws:')+'/obs-feed?source='+key,{origin:root})
   frames[key]=0
   sock.on('message',data=>{const frame=JSON.parse(data);if(frame.room!==lab.room.studio.room)errors.push(key);frames[key]++})
   sock.on('error',err=>errors.push(err.message))
   connections.push(sock)
  }
  const before=performance.now()
  h.enable()
  for(let second=1;second<=seconds;second++){
   await delay(Math.max(0,before+second*1000-performance.now()))
   if(second===10)await action('drop')
   if(second===13)await action('recover')
   if(second%10===0||second===seconds){
    const {room}=lab.state()
    global.gc?.()
    const mem=process.memoryUsage()
    samples.push({second,elapsed:room.elapsed,events:room.total,heapMiB:+(mem.heapUsed/1048576).toFixed(1),rssMiB:+(mem.rss/1048576).toFixed(1)})
   }
  }
  h.disable()
  const {room:r}=await action('end')
  assert.equal(r.total,Math.floor((r.elapsed-r.lostMs)*120/1000))
  assert.equal(r.reconnects,1)
  assert.deepEqual(errors,[])
  assert.ok(Object.values(frames).every(n=>n>=2))
  console.log(JSON.stringify({wallMs:Math.round(performance.now()-before),p99ms:+(h.percentile(99)/1e6).toFixed(1),resolutionMs:20,events:r.total,elapsed:r.elapsed,lostMs:r.lostMs,frames,samples},null,2))
 }finally{h.disable();for(const socket of connections)socket.terminate();lab.close()}
}
soak(Number(process.argv[2]||90)).catch(e=>{console.error(e);process.exitCode=1})
