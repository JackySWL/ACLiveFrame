'use strict'
// Distribution policy is resolved once, before any profile, plug-in or import.
// Public R5.3 builds have the same viewer features as the dedicated edition.
// Old public builds, missing metadata and unknown channels remain host-only.
const communityVersion = v => typeof v==='string' && /^5\.(?:[3-9]|\d{2,})\.\d+$/.test(v)
function canShowPeach(pkg,status){
 if(pkg?.private!==true||pkg.name!=='ACLiveFrame')return false
 const community=communityVersion(pkg.version)
 const internal=/-internal\./.test(pkg.version||'')
 if(Object.hasOwn(pkg,'displayChannel'))return community?['public','internal'].includes(pkg.displayChannel):internal&&pkg.displayChannel==='internal'
 return !!pkg.devDependencies&&status?.version===pkg.version&&(community
   ? status.channel==='public-candidate'
   : internal&&status.channel==='internal'&&status.publicationAuthorized===false)
}
function displayChannel(pkg,status,argv){
 const internal=argv.includes('--internal')
 const restricted=argv.includes('--host-only')
 if([internal,restricted,argv.some(x=>x==='--public'||x==='--public-preview')].filter(Boolean).length>1)throw Error('一次只能选择一种显示模式')
 if(restricted)return 'host-only'
 if(Object.hasOwn(pkg,'displayChannel')||!canShowPeach(pkg,status)||internal&&status.publicationAuthorized!==false)throw Error('显示模式与版本或发布状态不匹配')
 return internal?'internal':'public'
}
const pkg=require('../package.json')
let status
if(pkg.devDependencies&&!Object.hasOwn(pkg,'displayChannel')){
 try{status=require('../release-status.json')}catch{}
}
const audiencePeach=canShowPeach(pkg,status)
const isPeach=x=>!!x&&(x.peach===true||x.kind==='gift'&&(Number(x.giftId)===999001||x.giftName==='主页桃子'))
const canDisplay=x=>audiencePeach||!isPeach(x)
function isPeachEvent(e){
 if(e?.event_type!=='gift')return false
 const raw=e.raw||{},detail=raw.giftDetail||raw.gift||{}
 return raw.peachSource==='homepage_gift_message'||isPeach({kind:'gift',giftId:detail.giftID??detail.giftId??detail.id??raw.giftID??raw.giftId,giftName:detail.giftName||detail.name||raw.giftName})
}
const peachPanel=k=>k==='peachGoal'||k==='peachLeaderboard'
module.exports=Object.freeze({canShowPeach,displayChannel,audiencePeach,isPeach,isPeachEvent,canDisplay,peachPanel})
