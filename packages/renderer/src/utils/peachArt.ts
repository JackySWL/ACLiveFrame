export const peachTiers=[
 {n:10,label:'蜜桃粉',range:'1–65 桃',color:'#ff8daa',file:'peach.svg',base:1},
 {n:66,label:'暖橙金',range:'66–232 桃',color:'#ffa941',file:'gift.webp',base:2},
 {n:233,label:'霓虹紫粉',range:'233–519 桃',color:'#ca96ff',file:'233.webp',base:3},
 {n:520,label:'至尊鎏金',range:'520 桃起',color:'#ffcd48',file:'520.webp',base:4}
]
export type Tier=typeof peachTiers[number]
export const classic=(tier:Tier)=>'/imgs/common/peach-tier'+tier.base+'.png'
export const tierFor=(count:number)=>peachTiers[count>=520?3:count>=233?2:count>=66?1:0]!
export function peachArt(tier:Tier,look:any,surface:any){
 if(look?.mode==='custom')return look.icons?.[tier.n]||classic(tier)
 if(look?.mode!=='classic'&&surface?.useBasicSkin&&/^encore-(pop|bit|moon)$/.test(surface.skin)){
  return '/imgs/skin/'+surface.skin.replace('encore-','en-')+'-'+tier.file
 }
 if(look?.mode!=='classic'&&surface?.useBasicSkin&&/^(lucky-lamb|snowy-cabin|star-whale|hanabi-night|sakura-glass|cream-sweet|cyber-neon|obsidian-gold)$/.test(surface.skin)){
  return '/imgs/skin/'+surface.skin+'-'+tier.n+'.webp'
 }
 return classic(tier)
}
