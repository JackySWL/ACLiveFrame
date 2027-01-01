'use strict'
// Avoid cumulative floating point error on repeated fractional charges.
function adjustCredit(engine,uid,change){
 const before=engine.credits.get(uid)||0
 engine.credits.set(uid,Math.max(0,Number((before+change).toFixed(9))))
}
function feedback(engine,x,reason){
 const g=engine.games
 const message=String(x.name).slice(0,12)+' · '+String(reason).slice(0,110)
 g.result=message
 if(g.feedback&&engine.owner&&g.accept)engine.signal('feedback',message)
 engine.signal('game')
}
async function request(engine,x,match,resolve){
 const g=engine.games,c=engine.config,uid=x.uid,epoch=engine.roomEpoch
 const owner=uid===engine.owner
 const turn=engine.pending
 const valid=()=>engine.pending===turn&&g===engine.games&&g.accept&&epoch===engine.roomEpoch&&engine.config.songApi===c.songApi
 const desk=engine.songDesk,sing=g.songMode==='sing'
 let row
 const tell=msg=>{desk?.reject(row,msg);if(valid())feedback(engine,x,msg)}
 const raw=match[2].trim().replace(/[@＠]$/,'').trim()
 const suffix=/^(.*?)#(\d+)$/.exec(raw)
 const q=(suffix?suffix[1]:raw).trim(),pos=suffix?Number(suffix[2]):1
 if(!q||c.songWords.some(w=>q.includes(w)))return tell('歌名不符合点歌设置')
 const number=match[1]==='编号点歌',lookup=match[1]==='查歌'
 const index=desk?.index
 if(!lookup&&desk)row=desk.record(q,x,number)
 if(engine.pending.has(uid))return tell('上一首仍在处理，请稍后再试')
 if(engine.pending.size>=10)return tell('请求较多，请稍后再试')
 if(sing&&(number||lookup))return tell('歌回模式请直接点歌名')
 if(row?.outside&&g.libraryOnly)return tell('本场只接曲库里的歌，请换一首')
 if(number&&!/^[1-9]\d{0,19}$/.test(q))return tell('请输入歌曲编号')
 if(lookup&&!c.songApi)return tell('尚未配置查歌服务')
 if(!number&&!lookup&&(!Number.isSafeInteger(pos)||pos<1))return tell('搜索序号从 1 开始')
 if(!lookup&&!owner){
   if((engine.cooldown.get(uid)||0)>Date.now())return tell('点歌冷却中')
   if(!sing&&(engine.credits.get(uid)||0)<c.songPrice)return tell('点歌券不足')
 }
 const pending=engine.pending
 pending.add(uid)
 try{
   const entry={title:q,name:x.name,uid,number,lookup}
   const localMatch=!sing&&!lookup&&!number&&!suffix&&desk?.local?.match(q)
   const local=localMatch?.localSong
   if(local){
    try{desk.local.index.resolve(local)}catch{return tell('本地歌曲已移动，请主播重新扫描，未扣点歌券')}
   }
   if(!sing&&c.songApi&&!local&&!localMatch?.localAmbiguous){
    let track
    if(number){track={id:q,title:q}}
    else{
      const results=await resolve(c.songApi,'search',q)
      if(!valid())return
      if(lookup){
       g.matches=results.slice(0,10)
       return tell(results.length?results.slice(0,3).map((s,i)=>(i+1)+'.'+s.title+' '+s.artist).join(' / '):'没有找到歌曲')
      }
      track=results[pos-1]
    }
    if(!track?.id||!track.title||c.songWords.some(w=>track.title.includes(w)))return tell('未找到可用歌曲')
    if(row&&!number){
    row.outside=!require('./song-desk.cjs').includes(index,track.title,track.artist)
    if(row.outside&&g.libraryOnly)return tell('匹配到的歌曲不在个人曲库，未扣点歌券')
   }
   if(!await resolve(c.songApi,'check',track.id))return tell('歌曲不可用，未扣点歌券')
    if(!valid())return
    entry.title=track.title+(track.artist?' · '+track.artist:'');entry.id=track.id;entry.number=false
   }
   if(!valid())return
   if(!sing&&!owner&&(engine.credits.get(uid)||0)<c.songPrice)return tell('点歌券不足')
   if(!engine.addSong(entry,row))return tell('未加入歌单，请检查剩余位置、重复点歌或不想唱列表')
   if(!owner&&!lookup){
    if(!sing&&c.songPrice)adjustCredit(engine,uid,-c.songPrice)
    if(c.songCooldown)engine.cooldown.set(uid,Date.now()+c.songCooldown*1000)
   }
   tell('已加入 '+entry.title)
   if(!sing&&c.songAuto&&!g.playing&&(local||(c.songApi&&!localMatch?.localAmbiguous))&&!lookup)engine.signal('autoplay')
 }catch{tell('音乐服务未能提供该歌曲，未扣点歌券')}
 finally{
  pending.delete(uid)
  if(row?.status==='处理中'){desk.reject(row,'接单或设置已变更');if(desk===engine.songDesk)engine.signal('game')}
 }
}
function skip(engine,x){
 const g=engine.games,c=engine.config,now=Date.now()
 if(!g.playing||!(x.uid===engine.owner||c.skipSong))return
 if(x.uid!==engine.owner&&now-engine.skipped<c.skipCooldown*1000)return feedback(engine,x,'切歌冷却中')
 const next=g.songs.find(s=>s.id!==g.playing.id&&!s.lookup&&s.status==='待唱'&&s.uids?.includes(x.uid))
 if(c.switchTicket&&x.uid!==engine.owner){
   if(!next)return feedback(engine,x,'没有找到你点的待播歌曲')
   const price=Math.max(1,c.songPrice)
   if((engine.credits.get(x.uid)||0)<price)return feedback(engine,x,'切歌券不足')
   adjustCredit(engine,x.uid,-price)
 }
 engine.skipped=now
 engine.signal('skip',{id:g.playing.id,nextId:next?.id})
}
function timer(g,d,now=Date.now()){
 const key=d.mode,op=d.op
 if(!['up','down'].includes(key)||!['start','pause','resume','reset','show'].includes(op))throw Error('请重新选择计时操作')
 const current=g.timers?.[key]
 let t=current
 if(op==='reset'||op==='start'){
   if(op==='start'&&current?.started)return
   const seconds=Number(d.seconds??(current?.span?current.span/1000:60))
   if(key==='down'&&(!Number.isInteger(seconds)||seconds<1||seconds>86400))throw Error('倒计时可设为 1 秒至 24 小时')
   t={mode:key,span:key==='up'?0:seconds*1000,elapsed:0,started:op==='start'?now:0,reset:op==='reset'}
   g.timers||={}
   g.timers[key]=t
 }
 if(!t)return
 if(op==='pause'&&t.started){
   t.elapsed+=Math.max(0,now-t.started)
   if(key==='down')t.elapsed=Math.min(t.elapsed,t.span)
   t.started=0
 }
 if(op==='resume'&&!t.started&&(key==='up'||t.elapsed<t.span)){t.started=now;t.reset=false}
 // Pausing or resetting a background timer must not displace the current overlay.
 if((op==='pause'||op==='reset')&&g.tool?.timer!==current)return
 if((op==='pause'||op==='reset')&&!current)return
 g.tool={label:key==='up'?'秒表':'倒计时',timer:t}
}
module.exports={request,skip,timer,adjustCredit}
