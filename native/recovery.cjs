'use strict'
const fs=require('node:fs'),{read,save,settings}=require('./engine.cjs')
// Only consume the previous snapshot after settings have been written. If Windows
// locks the backup, disallow replay in this process and tell the user.
const usedUndo=new Map()
const modes={eco:480,balanced:140,fast:95}
const rate=v=>Object.hasOwn(modes,v)?v:'balanced'
const mode=v=>['obs','manual','portrait'].includes(v)?v:'obs'
function controls(v){return {simple:v?.simple===true,pace:rate(v?.pace),flow:mode(v?.flow)}}
function profile(engine,ui){
 const c=structuredClone(engine.config)
 // Preserve private integrations and room routing in-place. Never duplicate credentials.
 for(const k of ['room','songApi','applets','obsUrl','voiceRules','toolWidgets','widgets','audio','emotes','source','background','css','html'])delete c[k]
 return {format:'studio-recovery-1',owner:engine.owner,time:Date.now(),ui:controls(ui),config:c}
}
function recovery(engine,action,ui) {
 const file=engine.file('last-good'),undo=engine.file('before-recovery')
 const local=fn=>{
   if(fs.statSync(fn).size>24*1024*1024)throw Error('恢复点过大')
   const data=read(fn,null)
   if(data?.format!=='studio-recovery-1'||data.owner!==engine.owner||!Number.isSafeInteger(data.time)||!data.config||typeof data.config!=='object'||!Object.hasOwn(data.config,'skin'))throw Error('恢复点无效或不属于本账号')
   if(fn===undo&&usedUndo.get(fn)===data.time)throw Error('已经撤销过这次恢复')
   const valid=settings(data.config),clean=profile({...engine,config:valid},data.ui)
   return {...clean,time:data.time}
 }
 if(action==='list'){
   const date=f=>{try{return local(f).time}catch{return null}}
   return {saved:date(file),undo:date(undo)}
 }
 if(engine.error||engine.goal?.writeError)throw Error('请先检查配置文件与磁盘写入权限')
 const snapshot=profile(engine,ui)
 if(Buffer.byteLength(JSON.stringify(snapshot))>24*1024*1024)throw Error('当前配置过大')
 if(action==='mark'){save(file,snapshot);return {saved:snapshot.time}}
 if(action!=='restore'&&action!=='undo')throw Error('未知恢复操作')
 const target=local(action==='undo'?undo:file)
 if(action==='restore'){save(undo,snapshot);usedUndo.delete(undo)}
 // Recovery should not re-enable a ledger the broadcaster has since paused.
 engine.update({...target.config,club:{...target.config.club,enabled:engine.config.club.enabled}})
 if(action==='undo'){
   try{fs.renameSync(undo,engine.file('recovery-applied'));usedUndo.delete(undo)}
   catch{usedUndo.set(undo,target.time);return {time:target.time,ui:target.ui,undoLocked:true}}
 }
 return {time:target.time,ui:target.ui}
}
module.exports={recovery,controls,rate,modes}
