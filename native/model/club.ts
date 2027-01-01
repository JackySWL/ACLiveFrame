// Shared by the real ledger, the renderer and the offline rehearsal.
export const DAY=86400000
export const TERM=30*DAY
export const OFFSET=8*3600000
export const maxLevels=24
export const icons=[
 {id:'spring',label:'投桃报李'},{id:'valor',label:'侠骨柔情'},{id:'cloud',label:'羽化登仙'},
 {id:'🌸',label:'桃花'},{id:'🌙',label:'月亮'},{id:'🐑',label:'小羊'},{id:'❄️',label:'雪花'},{id:'⭐',label:'星星'}
]
export const inks={
 lilac:['浅紫','#dec8ff','#6530a2'],jade:['青碧','#94ffe4','#006357'],honey:['蜜金','#ffe297','#7e4e03'],
 rose:['桃粉','#ffbfd9','#942149'],azure:['天蓝','#b2e5ff','#084c86'],rainbow:['彩色字','#efc7ff','#662a94']
} as const
export const modes={either:'任一达标',mix:'合并达标',peach:'只算投桃',gift:'只算礼物'} as const
export type Mode=keyof typeof modes
export type Ink=keyof typeof inks
export type Tier={id:string,name:string,p:number,g:number,icon:string,color:Ink}
export const welcomeLimit=60
export const welcomeSample='欢迎【昵称】回来，今天也是闪闪发光的【等级】！'
export const welcomeTokens=['昵称','等级','连续月数'] as const
export type WelcomeLine={id:string,text:string}
export type ClubPrefs={
 enabled:boolean,mode:Mode,tiers:Tier[],web:boolean,local:boolean,petals:boolean,tint:boolean,
 badge:'smart'|'corner'|'after'|'silent',welcome:'each'|'few'|'once'|'off',phrase:'back'|'grand'|'fun',
 customWelcome:boolean,welcomeMessage:string,welcomeOverrides:WelcomeLine[],
 cheer:boolean,first:boolean,encore:boolean,cards:boolean
}
export type ClubRules=Pick<ClubPrefs,'tiers'|'mode'>
export const tierDefaults=():Tier[]=>[
 {id:'spring',name:'桃友',p:520,g:520,icon:'spring',color:'lilac'},
 {id:'valor',name:'桃侠',p:1314,g:1314,icon:'valor',color:'lilac'},
 {id:'cloud',name:'桃仙',p:1980,g:1980,icon:'cloud',color:'honey'}
]
export const clubDefaults=():ClubPrefs=>({
 enabled:false,tiers:tierDefaults(),mode:'either',web:true,local:true,petals:true,tint:true,
 badge:'smart',welcome:'each',phrase:'back',cheer:true,first:true,encore:false,cards:true,
 customWelcome:false,welcomeMessage:welcomeSample,welcomeOverrides:[]
})
export function cnMonth(ms:number):string{return new Date(ms+OFFSET).toISOString().slice(0,7)}
export function monthStart(month:string):number{
 if(!/^(19|20|21)\d\d-(0[1-9]|1[0-2])$/.test(month))throw Error('请选择有效月份')
 return Date.parse(month+'-01T00:00:00+08:00')
}
export function nextMonth(key:string){return cnMonth(monthStart(key)+32*DAY)}
export function priorMonth(key:string){return cnMonth(monthStart(key)-1)}
export function chinaDate(ms:number,clock=true){
 if(!ms)return '—'
 return new Date(ms+OFFSET).toISOString().slice(0,clock?16:10).replace('T',' ')
}
export function isAsset(s:string){return /^\/assets\/[a-f0-9-]{36}\.png$/.test(s)}
export function iconPath(s:string){
 return isAsset(s)?s:['spring','valor','cloud'].includes(s)?'/imgs/club/'+s+'.svg':''
}
const safe=(s:unknown):s is string=>typeof s==='string'&&!!s.trim()&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(s)
export function oneGlyph(s:string){
 return safe(s)&&s.length<20&&Array.from(new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(s)).length===1
}
export function validNumber(n:number,gift=false,zero=false){
 return Number.isFinite(n)&&n>=(zero?0:gift?.001:1)&&n<=(gift?999999.999:999999)&&(gift?Math.round(n*1000)/1000===n:Number.isInteger(n))
}
export function checkTiers({mode,tiers}:ClubRules):string{
 if(!Object.hasOwn(modes,mode))return '请选择一种达标方式'
 if(!Array.isArray(tiers)||!tiers.length||tiers.length>maxLevels)return '请设置 1 到 '+maxLevels+' 个等级'
 const names=new Set(),ids=new Set()
 for(const [i,t] of tiers.entries()){
  const tag='第 '+(i+1)+' 档'
  if(!t||!safe(t.id)||!/^[\w-]{1,48}$/.test(t.id)||ids.has(t.id))return tag+'的编号无效，请重新添加'
  if(!safe(t.name)||Array.from(t.name.trim()).length>8||t.name.length>18)return tag+'请填 1 到 8 个字的称号'
  if(names.has(t.name.trim()))return tag+'的称号重复了，换一个试试'
  if(!safe(t.icon)||(!iconPath(t.icon)&&!oneGlyph(t.icon)))return tag+'请选一枚图标'
  if(!Object.hasOwn(inks,t.color))return tag+'请选一种颜色'
  if(!validNumber(t.p))return tag+'桃数需为 1 到 999999 的整数'
  if(!validNumber(t.g,true))return tag+'礼物价值应在 0.001 到 999999.999 AC币之间，最多三位小数'
  if(i&&mode!=='gift'&&t.p<=tiers[i-1]!.p)return tag+'桃数要高于上一档'
  if(i&&mode!=='peach'&&t.g<=tiers[i-1]!.g)return tag+'礼物门槛要高于上一档'
  names.add(t.name.trim());ids.add(t.id)
 }
 return ''
}
export function welcomeLineProblem(s:unknown):string{
  if(typeof s!=='string'||!s.trim())return '请写一句欢迎语，或选择内置欢迎语'
  if(s.length>2*welcomeLimit||Array.from(s).length>welcomeLimit)return '欢迎语最多 '+welcomeLimit+' 个字'
  if(!safe(s)||/[\u2028\u2029\u061c\u200e\u200f\ud800-\udfff]/u.test(s)||!s.replace(/[\s\u200b-\u200d\u2060\ufeff]/g,''))return '请去掉换行或隐藏的控制字符'
  return ''
}
export function checkWelcome(c:ClubPrefs):string{
  if(!c.customWelcome||c.welcome==='off')return ''
  const globalIssue=welcomeLineProblem(c.welcomeMessage)
  if(globalIssue)return '通用欢迎语　'+globalIssue
  for(const line of c.welcomeOverrides){
    const tier=c.tiers.find(t=>t.id===line.id)
    if(!tier)continue
    const issue=welcomeLineProblem(line.text)
    if(issue)return tier.name+'　'+issue
  }
  return ''
}
export function cleanClub(input:Partial<ClubPrefs>):ClubPrefs{
 const c=clubDefaults()
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('桃友会设置无效')
 for(const k of ['enabled','web','local','petals','tint','cheer','first','encore','cards'] as const)
  if(typeof input[k]==='boolean')c[k]=input[k] as boolean
 for(const k of ['mode','welcome','phrase','badge'] as const)if(input[k]!==undefined)Object.assign(c,{[k]:input[k]})
 if(!['each','once','few','off'].includes(c.welcome)||!['back','grand','fun'].includes(c.phrase)||!['smart','corner','after','silent'].includes(c.badge))throw Error('请重新选择徽章或欢迎语')
 if(input.tiers!==undefined)c.tiers=input.tiers
 const error=checkTiers(c)
 if(error)throw Error(error)
 c.tiers=c.tiers.map(({id,name,p,g,icon,color})=>({id,name:name.trim(),p,g,icon,color}))
  // Keep the three old preset IDs valid for profiles reopened with R5.
  // Do not put personal welcome copy into the monthly accounting rules.
  c.customWelcome=input.customWelcome===true
  if(input.welcomeMessage!==undefined)c.welcomeMessage=input.welcomeMessage
  if(input.welcomeOverrides!==undefined){
    if(!Array.isArray(input.welcomeOverrides)||input.welcomeOverrides.length>maxLevels)throw Error('请检查分等级欢迎语')
    const seen=new Set<string>()
    for(const item of input.welcomeOverrides){
      if(!item||typeof item.id!=='string'||typeof item.text!=='string'||seen.has(item.id))throw Error('请检查分等级欢迎语')
      seen.add(item.id)
      if(c.tiers.some(t=>t.id===item.id))c.welcomeOverrides.push({id:item.id,text:item.text})
    }
  }
  const issue=checkWelcome(c)
  if(issue)throw Error(issue)
  c.welcomeMessage=welcomeLineProblem(c.welcomeMessage)?welcomeSample:c.welcomeMessage.trim()
  c.welcomeOverrides=c.welcomeOverrides.filter(v=>!welcomeLineProblem(v.text)).map(v=>({id:v.id,text:v.text.trim()}))
 return c
}
export function ruleKey(c:ClubRules){
 return JSON.stringify([c.mode,c.tiers.map(t=>[t.id,c.mode==='gift'?0:t.p,c.mode==='peach'?0:Math.round(t.g*1000)])])
}
// Gifts in the ledger always use integer thousandths of an AC coin.
// Cap each contribution at the threshold before multiplying. Even the largest
// permitted pair then fits comfortably in the exact integer range.
export function progress(mode:Mode,t:Tier,p:number,g:number){
 const P=t.p,G=Math.round(t.g*1000),a=Math.min(p,P)*G,b=Math.min(g,G)*P,full=P*G
 const score=mode==='mix'?a+b:mode==='either'?Math.max(a,b):mode==='gift'?b:a
 const left=Math.max(0,full-score),needed:string[]=[]
 if(mode!=='gift')needed.push((mode==='mix'?Math.ceil(left/G):Math.max(0,P-p))+' 桃')
 if(mode!=='peach')needed.push((mode==='mix'?Math.ceil(left/P):Math.max(0,G-g))/1000+' AC币')
 return {pass:!left,percent:left?Math.min(99,Math.floor(score/full*100)):100,gap:needed.join(' 或 ')}
}
export function getRank(rules:ClubRules,p:number,g:number){
 for(let i=rules.tiers.length-1;i>=0;i--)if(progress(rules.mode,rules.tiers[i]!,p,g).pass)return i+1
 return 0
}
export function welcomeText(phrase:ClubPrefs['phrase'],rank:string,user:string){
 return phrase==='grand'?'尊贵的'+rank+' '+user+' 已进入直播间':phrase==='fun'?rank+' '+user+' 来串门啦！':'欢迎'+rank+' '+user+' 回来！'
}
// Preview, local reminders and OBS use the same single pass. A nickname that
// happens to contain a placeholder stays literal. Never parse HTML or code.
export function memberWelcome(c:ClubPrefs,tier:Pick<Tier,'id'|'name'>,user:string,months:number){
  const nick=String(user||'').replace(/[\x00-\x1f\x7f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/g,'').trim()||'观众'
  if(!c.customWelcome)return welcomeText(c.phrase,tier.name,nick)
  const line=c.welcomeOverrides.find(v=>v.id===tier.id)?.text??c.welcomeMessage
  if(welcomeLineProblem(line))return welcomeText(c.phrase,tier.name,nick)
  const n=Number.isSafeInteger(months)&&months>0?months:1
  const text=line.trim().replace(/【(昵称|等级|连续月数)】/gu,(_,key)=>key==='昵称'?nick:key==='等级'?tier.name:String(n))
  if(text.length<=96)return text
  const parts=Array.from(new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(text),s=>s.segment)
  return parts.length>96?parts.slice(0,95).join('')+'…':text
}
export function appearance(c:ClubPrefs,t:Tier,months:number){
 const icon=iconPath(t.icon)
 return {name:t.name,image:icon,glyph:icon?'':t.icon,layout:c.badge,color:c.tint?t.color:'',
  light:c.tint?inks[t.color][2]:'',dark:c.tint?inks[t.color][1]:'',petals:c.petals?Math.max(0,Math.min(months-1,5)):0}
}
export function position(badge:ClubPrefs['badge'],fan:boolean,avatar:boolean){
 return badge==='silent'?'silent':badge==='smart'&&!fan?'label':badge==='after'||!avatar?'after':'corner'
}
export function milestone(months:number){
 return months>=12?Math.floor(months/12)*12:months>=6?6:months>=3?3:0
}
export function exampleLabel(mode:Mode,t:Tier){
 if(mode==='peach')return '累计 '+t.p+' 桃就能成为'+t.name+'，礼物不计入。'
 if(mode==='gift')return '累计 '+t.g+' AC币礼物就能成为'+t.name+'，投桃不计入。'
 if(mode==='either')return t.p+' 桃 或 '+t.g+' AC币礼物，达成一项就是'+t.name+'。'
 const half=Math.floor(t.p/2),gift=Math.ceil((t.p-half)*Math.round(t.g*1000)/t.p)/1000
 return half?'两边按比例凑。比如 '+half+' 桃加 '+gift+' AC币礼物就能成为'+t.name+'。':'投桃和礼物按各自完成比例合计，凑满 100% 即达标。'
}
