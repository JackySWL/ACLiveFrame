// One flag for this installation. Do not store an account, nickname or room ID.
const key='aclive.peachClub.guide.v1'
let seenDuringSession=false
export function needClubGuide(){
 if(seenDuringSession)return false
 try{return window.localStorage.getItem(key)!=='1'}catch{return true}
}
export function markClubGuideSeen(){
 seenDuringSession=true
 try{window.localStorage.setItem(key,'1')}catch{/* Replaying the guide must work even with unavailable storage. */}
}
