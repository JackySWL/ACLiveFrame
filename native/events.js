'use strict'
// Keep the browser iframe and Socket.IO payloads identical. No raw SDK objects.
function customEvent(d,x){
 const userInfo={userID:Number(x.uid)||0,nickname:x.name,avatar:x.avatar,medal:{clubName:x.medal,level:x.level,uperID:Number(x.medalOwner)||0},managerType:x.manager?1:0}
 const data={content:x.message,count:x.count,combo:x.combo,value:Math.round(x.pay*1000),sendTime:x.time,userInfo,danmuInfo:{sendTime:x.time,userInfo}}
 if(x.kind==='gift')data.giftDetail={giftName:x.giftName,pngPic:x.giftIcon,webpPic:x.giftIcon,giftID:x.giftId||0,payWalletType:x.wallet||0}
 if(x.kind==='richText')data.segments=x.segments?.length?x.segments:[{type:1901,segment:{text:x.message}}]
 if(x.kind==='joinClub'){data.fansInfo=userInfo;data.joinTime=x.time}
 if(x.kind==='shareLive')data.sharePic=x.sharePic
 return {type:d.types[x.kind],liverUID:Number(d.room)||0,peachSource:x.peach?'homepage_gift_message':undefined,isTest:!!x.test,combineCount:x.repeat||1,data}
}
if(typeof module!=='undefined')module.exports={customEvent}

