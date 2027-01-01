'use strict'
// DOM-independent except for lodash/date-fns globals bundled in the opaque frame.
function legacyHelpers(current,room,visual={}){
 const row=x=>x||current||{},data=x=>row(x).data||{}
 const info=x=>[1000,1005,1008].includes(row(x).type)?data(x).danmuInfo||data(x):data(x)
 const user=x=>row(x).type===1007?info(x).fansInfo||{}:info(x).userInfo||{}
 const medal=x=>user(x).medal||{},gift=x=>data(x).giftDetail||{}
 const content=x=>row(x).type===1000?String(data(x).content||''):''
 const time=x=>row(x).type===1007?info(x).joinTime:info(x).sendTime
 function getContentWithEmoji(x){
   const configured=visual.emoOn?(visual.emotes||[]).filter(e=>e.key&&e.value).sort((a,b)=>b.key.length-a.key.length):[]
   const src=content(x)
   if(!configured.length)return src
   let result='',count=0
   for(let i=0;i<src.length;){
     const em=configured.find(e=>src.startsWith(e.key,i))
     if(!em){result+=_.escape(src[i++]);continue}
     i+=em.key.length
     if(++count>(visual.emoMax||3))continue
     if(!/^(https?:\/\/|\/(?:assets|imgs)\/)/.test(em.value)){result+=_.escape(em.value);continue}
     result+='<img style="max-width:'+Math.max(8,Math.min(+em.scale||48,200))+'px;margin-left:8px;vertical-align:bottom" src="'+_.escape(em.value)+'">'
   }
   return result
 }
 const getters={
  getDanmuInfo:info,getUserInfo:user,getTime:time,setTime:(x,t)=>{info(x)[row(x).type===1007?'joinTime':'sendTime']=t;return row(x)},
  getUID:x=>user(x).userID,getAvatar:x=>user(x).avatar,getNickName:x=>user(x).nickname,
  getMedal:medal,getMedalName:x=>medal(x).clubName,getMedalLevel:x=>medal(x).level,
  getDanmakuType:x=>row(x).type,getBackendMsgType:x=>row(x).type===1000?0:undefined,
  getContent:content,getUnscapedContent:x=>_.unescape(data(x).content||''),getContentWithEmoji,
  getGift:x=>row(x).type===1005?{display:true,...data(x)}:{display:false},
  getGiftName:x=>gift(x).giftName,getGiftNumber:x=>data(x).count,getGiftCombo:x=>data(x).combo,
  getGiftValue:x=>gift(x).payWalletType===1?data(x).value:0,
  getRichText:x=>(data(x).segments||[]).map(s=>s.segment?.userInfo?.nickname||s.segment?.text||'').join(' ')||data(x).content,
  getBackendMsgDataAsBackendPushDanmakuMsgData:x=>row(x).type===1000?data(x):null
 }
 const testers={hasTime:x=>!!time(x),hasMedal:x=>!!medal(x).clubName,hasAvatar:x=>!!user(x).avatar,hasNickName:x=>!!user(x).nickname,
   hasGift:x=>row(x).type===1005,hasContent:x=>!!content(x),
   isManager:(x,s)=>!!user(x).managerType||!!s?.managerList?.some(m=>m.userInfo?.userID===user(x).userID),
   isOwner:(x,s)=>!!user(x).userID&&String(user(x).userID)===String(s?.userSession?.userID||room||row(x).liverUID)}
 return {getters,testers}
}

