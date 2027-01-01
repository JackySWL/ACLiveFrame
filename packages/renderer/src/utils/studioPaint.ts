// Decode the subset we can edit without losing stops. The original value is
// never serialized until the user edits it. Other imported CSS stays intact.
export type Shade = { hex:string; alpha:number; at:string }
export type Paint = { angle:number; stops:Shade[] }
const clamp=(n:number,hi:number)=>Math.max(0,Math.min(hi,n))
const asByte=(n:number)=>Math.round(clamp(n,255)).toString(16).padStart(2,'0')
export function shade(input:string):Shade|null{
 const s=String(input||'').trim().toLowerCase()
 if(s==='transparent')return {hex:'#000000',alpha:0,at:''}
 if(['white','black'].includes(s))return {hex:s==='white'?'#ffffff':'#000000',alpha:100,at:''}
 if(/^#(?:[a-f0-9]{3,4}|[a-f0-9]{6}|[a-f0-9]{8})$/.test(s)){
   const value=s.length<=5?s.slice(1).split('').map(x=>x+x).join(''):s.slice(1)
   return {hex:'#'+value.slice(0,6),alpha:value.length===8?Math.round(parseInt(value.slice(6),16)*100/255):100,at:''}
 }
 const rgb=s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*(\d*\.?\d+))?\s*\)$/)
 if(rgb)return {hex:'#'+rgb.slice(1,4).map(x=>asByte(Number(x))).join(''),alpha:Math.round(clamp(Number(rgb[4]??1),1)*100),at:''}
 return null
}
export function decodePaint(value:string):Paint|null{
 const color=shade(value)
 if(color)return {angle:135,stops:[color]}
 const gradient=String(value||'').trim().match(/^linear-gradient\((.*)\)$/i)
 if(!gradient)return null
 const items=gradient[1].split(/,(?![^()]*\))/).map(s=>s.trim())
 const direction=items[0]?.match(/^(-?\d+(?:\.\d+)?)deg$/)
 const angle=direction?(Number(direction[1])%360+360)%360:180
 if(direction)items.shift()
 if(items.length<2||items.length>8)return null
 const stops:Shade[]=[]
 for(const raw of items){
   const at=raw.match(/\s+(\d*\.?\d+%)$/)?.[0]||''
   const c=shade(at?raw.slice(0,-at.length):raw)
   if(!c)return null
   stops.push({...c,at})
 }
 return {angle,stops}
}
export function asColor({hex,alpha}:Shade){
 return alpha>=100?hex:'rgba('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(', ')+', '+clamp(alpha,100)/100+')'
}
export function encodePaint(p:Paint){
 if(p.stops.length===1)return asColor(p.stops[0])
 return 'linear-gradient('+p.angle+'deg, '+p.stops.map(s=>asColor(s)+s.at).join(', ')+')'
}
export function paintName(value:string){
 const parsed=decodePaint(value)
 if(!parsed)return value?'自定义':'默认'
 if(parsed.stops.length>1)return parsed.stops.length+' 色渐变'
 return parsed.stops[0].alpha===0?'透明':parsed.stops[0].alpha===100?'纯色':'半透明'
}
