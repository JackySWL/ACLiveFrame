'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {settings,rulesFrom,SKIN_PACKS}=require('./native/engine.cjs')
const fs=require('node:fs'),path=require('node:path')
const get=id=>SKIN_PACKS.find(s=>s.id===id)
const jade={skin:'jade-hills',bg:'#e6f6ec',ink:'#133f38',accent:'#086b60'}
const orange={skin:'citrus-post',bg:'#fff4dc',ink:'#573a2a',accent:'#a84016'}
test('R4 旧插画选择在两端独立迁移，保留关闭动画、字体、字号和自定义色',()=>{
 const input={...jade,skinMotion:false,fontSize:26,opacity:72,local:{...orange,bg:'#012345',ink:'#ffffff',font:'/fonts/我的字体.ttf',skinMotion:true,opacity:92}}
 const untouched=structuredClone(input)
 const v=settings(input,{fromDisk:true})
 assert.deepEqual(input,untouched)
 assert.equal(v.skin,'snowy-cabin')
 assert.equal(v.skinMotion,false)
 assert.equal(v.fontSize,26)
 assert.equal(v.opacity,72)
 assert.equal(v.bg,get(v.skin).previewBg)
 assert.equal(v.ink,get(v.skin).previewText)
 assert.equal(v.accent,get(v.skin).previewNick)
 assert.equal(v.local.skin,'lucky-lamb')
 assert.equal(v.local.skinMotion,true)
 for(const k of ['bg','ink','accent','font','opacity'])assert.equal(v.local[k],input.local[k])
 assert.deepEqual(settings(v),v)
 const other=settings({...orange,local:jade})
 assert.equal(other.local.bg,get('snowy-cabin').previewBg)
 assert.equal(other.ink,get('lucky-lamb').previewText)
 assert.equal(other.accent,get('lucky-lamb').previewNick)
 for(const [old,id] of [[jade.skin,'snowy-cabin'],[orange.skin,'lucky-lamb']]){
  assert.deepEqual(rulesFrom(old),rulesFrom(id))
  assert.deepEqual(rulesFrom(id).map(x=>x.min),[10,66,233,520])
 }
})
test('R4 两款新皮肤的默认弹幕、礼物和全部置顶配色均足够清楚',()=>{
 const luminance=hex=>{
  assert.match(hex,/^#[0-9a-f]{6}$/i)
  return hex.slice(1).match(/../g).reduce((s,b,i)=>{
   const v=parseInt(b,16)/255
   return s+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  },0)
 }
 const check=(x,y)=>{
  const [l,h]=[luminance(x),luminance(y)].sort((a,b)=>a-b)
  assert((h+.05)/(l+.05)>=4.5,x+' on '+y)
 }
 for(const id of ['snowy-cabin','lucky-lamb']){
  const s=get(id)
  for(const ink of [s.previewText,s.previewNick])check(ink,s.previewBg)
  for(const bg of s.giftPillGradient.match(/#[a-f0-9]{6}/gi))for(const ink of [s.giftNickColor,s.giftTextColor])check(ink,bg)
  for(const rule of rulesFrom(id))for(const bg of rule.color.match(/#[a-f0-9]{6}/gi))check(rule.theme.panelStyle.color,bg)
 }
})
test('R4 离线试色、工具箱选择页和 OBS 都包含新的角色层，静态插画不假装在运动',()=>{
 const css=fs.readFileSync(path.join(__dirname,'native/skin-art.css'),'utf8')
 const preview=require('./scripts/preview-skins.cjs').gallery()
 for(const file of ['native/overlay.js','packages/renderer/src/components/StudioSkins.vue']){
  const s=fs.readFileSync(path.join(__dirname,file),'utf8')
  for(const label of ['snowy-cabin','lucky-lamb','af-mascot'])assert(s.includes(label))
 }
 for(const name of ['af-fall','af-snowhello','af-blink','af-bow','af-wish','af-lambhello'])assert(css.includes('@keyframes '+name))
 assert.equal((preview.match(/data-motion="on"/g)||[]).length>=8,true)
 assert.doesNotMatch(preview,/青瓷听雨|蜜柑来信|url\('\.\/assets/)
 for(const label of ['初雪小屋','咩咩迎春','星鲸漫游','花火夏祭'])assert(preview.includes(label))
})
