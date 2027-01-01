'use strict'
// The rehearsal never gets an account, credentials, a ledger, real games or a directory.
// Only copy settings that affect the visuals. Local media stays with the existing HTTP server.
const {fields}=require('./parity.cjs')
const keys=[...fields,'peachLook','local','widgets','toolWidgets','emotes','emoOn','emoMax','rules','enabled','scWeb','slots','showNext',
 'scPeach','scGift','scGiftMode','scGiftNames','giftRules','scPeachWindow','scGiftWindow','board','capsules',
 'gameZoom','gameOpacity','gameBg','trackColor','trackSize','trackOutline','trackStroke','lyricsColor','lyricsSize','lyricOutline','lyricStroke','songKeyword']
const games=new Set(['vote','draw','endVote','clearVote','finish','cancelDraw','redraw','round','timer','tool','song','accept','addSong','addList','lyrics','clearSongs','libraryOnly','showRequester','songMode','randomWaiting','newSongSession'])
function visuals(r,engine){
 const c=engine.config,s=r.studio
 if(!r.songInit){s.songDesk.seed(engine.songDesk);r.songInit=true}
 const patch=structuredClone(Object.fromEntries(keys.filter(k=>Object.hasOwn(c,k)).map(k=>[k,c[k]])))
 Object.assign(s.config,patch)
 s.config.club.tiers=structuredClone(c.club.tiers)
 // Give fictional viewers deterministic example ranks, without ever opening a database.
 if(!s.club){
  const {memberGate,inScope}=require('./club.cjs')
  s.club={
   reset(){},tick(){},line(){},broadcast(){},
   member(uid){
     const tiers=s.config.club.tiers,rank=Number(uid)%(tiers.length+1)
     return rank?{rank,tier:tiers[rank-1]}:null
   },
   drawGate:d=>memberGate(d,s.config.club.tiers.map((t,i)=>({...t,rank:i+1}))),
   eligible(gate,x){return inScope(gate,this.member(x.uid))}
  }
 }
 s.goal.updateConfig(structuredClone(engine.goal.getLiveSnapshot().config))
}
function shifted(g,studio){
 const out={...g}
 const delta=Date.now()-studio.now()
 for(const name of ['vote','draw']){
   const item=g[name]
   if(item?.active&&item.until)out[name]={...item,until:item.until+delta}
 }
 if(g.timers){
  const timerNow=studio.timerNow?.()??studio.now()
  const offset=Date.now()-timerNow
  out.timers={}
  for(const [k,t] of Object.entries(g.timers)){
   const n=out.timers[k]={...t}
   if(t.started){
    if(studio.freeze){n.elapsed+=Math.max(0,timerNow-t.started);n.started=0}
    else n.started+=offset
   }
   if(g.tool?.timer===t)out.tool={...g.tool,timer:n}
  }
 }
 return out
}
function summary(r){
 const s=r.studio,g=shifted(s.games,s)
 return {id:r.id,status:r.status,viewers:r.viewers.length,voteCustom:!!r.voteCustom,drawCustom:!!r.drawCustom,
  games:{...g,vote:g.vote&&{...g.vote,eligible:undefined},pool:Array.from(s.entries.values())}}
}
function control(r,name,value={}){
 if(!r?.active)throw Error('本场模拟已结束，请重新打开插件')
 if(r.status!=='running')throw Error('请先恢复模拟直播')
 if(!games.has(name))throw Error('模拟中只能使用本地投票、抽奖、点歌和工具')
 const s=r.studio,g=s.games
 if(name==='tool'||name==='timer')r.customTool=true

 if(s.game(name,value)===false)throw Error('请检查歌单或重复歌曲')
 if(name==='vote'||name==='draw')r[name+'Custom']=true
 if(name==='clearVote')r.voteCustom=false
 if(name==='cancelDraw')r.drawCustom=false
}
module.exports={visuals,summary,control,shifted}
