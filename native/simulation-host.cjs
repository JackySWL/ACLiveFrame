'use strict'
const {Worker}=require('node:worker_threads')
const {performance}=require('node:perf_hooks')
const path=require('node:path')
const {Simulation}=require('./simulation.cjs')
const {outputs,routes}=require('./outputs.cjs')
const {audiencePeach,peachPanel}=require('./distribution.cjs')
class SimulationHost{
 constructor(bridge=null){
  this.bridge=bridge
  this.room=null;this.web=null;this.worker=null;this.report=null
  this.timer=null;this.error=''
 }
 sync(){
  clearInterval(this.timer);this.timer=null;this.advance=null
  if(!this.room?.active||this.room.status==='paused')return
  // Interpolate only the timer display between 125 ms event ticks. Preserve the
  // sub-tick fraction when pausing; a stopwatch never drives the event generator.
  const room=this.room
  let last=Math.round(performance.now())
  const pending=()=>Math.max(0,Math.min(500,Math.round(performance.now())-last))
  room.studio.timerNow=()=>room.clock+(room.studio.freeze?0:pending())
  this.advance=()=>{
    const ms=pending()
    last=Math.round(performance.now())
    if(ms)room.step(ms)
  }
  this.timer=setInterval(()=>{
   try{
    // No catch-up burst after sleep or when the CPU is busy.
    const {total,elapsed}=this.room
    this.advance()
    if(total!==this.room.total||Math.floor(elapsed/1000)!==Math.floor(this.room.elapsed/1000)){this.web?.emit();if(Math.floor(elapsed/1000)!==Math.floor(this.room.elapsed/1000))this.bridge?.notify()}
   }catch{
    this.error='模拟运行已中止，请重新开始'
    this.stop('abort')
   }
  },125)
 }
 async open(preset,demo){
  if(this.room?.active)throw Error('请先结束本场模拟')
  this.bridge?.guard()
  const r=this.room=new Simulation(preset)
  if(this.bridge){
   r.integrated=true
   try{
    this.bridge.visuals(r)
    if(demo===true)r.demo()
    this.web=this.bridge.attach(r)
    this.error='';this.sync();this.bridge.notify()
   }catch(e){this.stop('abort');throw e}
   return
  }
  this.error=''
  if(demo===true)r.demo()
  try{
   const web=this.web=outputs(r.studio,()=>{},0,()=>({liveID:'simulation'}),true)
   if(!await web.ready)throw Error('本机挂件服务启动失败')
   if(this.room!==r||!r.active){web.close();return}
  }catch{
   this.web?.close();this.web=null
   this.error='挂件服务启动失败，仍可在下方查看模拟事件和互动'
  }
  if(this.room===r&&r.active)this.sync()
 }
 stop(op){
  clearInterval(this.timer);this.timer=null;this.advance=null
  this.web?.close();this.web=null
  if(this.room?.active){this.room.action(op);this.bridge?.notify()}
 }
 cancel(){
  const w=this.worker
  if(w){this.worker=null;this.report={state:'cancelled'};void w.terminate().catch(()=>{})}
 }
 close(){
  this.cancel()
  this.stop('abort')
  this.room=null;this.report=null;this.error=''
 }
 run(hours){
  if(![0,8,24].includes(hours)||this.worker)throw Error('请选择一项未在运行的验收')
  const w=this.worker=new Worker(path.join(__dirname,'simulation-check.cjs'),{
   workerData:{mode:'simulation',hours},resourceLimits:{maxOldGenerationSizeMb:96}
  })
  this.report={state:'working',hours,seconds:0,total:0,checks:[]}
  const fail=reason=>{this.report={...this.report,state:'failed',reason}}
  w.on('message',({progress,result,failure})=>{
   if(w!==this.worker)return
   if(progress)Object.assign(this.report,progress)
   else if(failure)fail(failure)
   else if(result?.ok)this.report={state:'done',...result}
  })
  w.on('error',()=>{if(w===this.worker)fail('验收进程发生错误')})
  w.on('exit',code=>{
   if(w!==this.worker)return
   if(this.report.state==='working'||code!==0)fail('验收进程提前结束')
   this.worker=null
  })
 }
 state(){
  const w=this.web?.status
  return {shared:!!this.bridge,room:this.room?.snapshot()||null,report:this.report,error:this.error,
   feeds:w?.base?routes.filter(key=>audiencePeach||!peachPanel(key)).map(key=>({key,url:w.base+'/obs/'+key,preview:w.base+'/obs/'+key+'?preview='+w.previewKey})):[]}
 }
 async command(d){
  if(!d||typeof d!=='object')throw Error('无效的模拟请求')
  const op=d.op
  switch(op){
   case 'state':break
   case 'start':await this.open(d.preset,d.demo);break
   case 'check':this.run(d.hours);break
   case 'cancel':this.cancel();break
   case 'close':if(this.bridge&&this.room?.active&&d.id!==this.room.id)throw Error('场次已切换');this.close();break
   default:{
    if(!this.room||this.room.id!==d.id)throw Error('模拟场次已切换，请重试')
    if(op==='end'||op==='abort')this.stop(op)
    else{
     if(['pause','drop','recover'].includes(op)&&this.room.active&&this.room.status!=='paused')this.advance?.()
     this.room.action(op,d)
     this.bridge?.notify()
     if(['drop','recover','pause','resume'].includes(op))this.sync()
     this.web?.emit()
    }
   }
  }
  return this.state()
 }
}
module.exports={SimulationHost}
