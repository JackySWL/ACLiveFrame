'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {Studio,settings}=require('./native/engine.cjs')
const {SKIN_PACKS,SKIN_SC_THEMES}=require('./native/lib/skinPacks.js')
const featured=SKIN_PACKS.filter(s=>s.encore)
test('Encore: three named motion sets and four separate SC levels each',()=>{
 assert.deepEqual(featured.map(s=>s.id),['encore-pop','encore-bit','encore-moon'])
 assert.equal(new Set(SKIN_PACKS.map(s=>s.id)).size,11)
 assert.equal(new Set(SKIN_SC_THEMES.map(s=>s.id)).size,44)
 for(const s of featured){
  assert.equal(s.motion,true)
  assert.deepEqual(SKIN_SC_THEMES.filter(t=>t.id.startsWith('skin_'+s.id+'_')).map(t=>t.triggerValue),[10,66,233,520])
 }
})
test('Encore: independent desktop and audience, reversible custom widgets and opt out',t=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'encore-ui-'))
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}))
 const studio=new Studio(folder)
 for(const s of featured){
  studio.config=settings({skin:s.id,useBasicSkin:true,local:{skin:'encore-bit',useBasicSkin:true,encoreSC:false}})
  const view=local=>studio.publicData(local).visual
  assert.equal(view(false).encore,s.id)
  assert.equal(view(true).encore,undefined)
  studio.config.local.encoreSC=true
  studio.config.encoreSC=false
  assert.equal(view(true).encore,'encore-bit')
  assert.equal(view(false).encore,undefined)
  studio.config.encoreSC=true
  studio.config.useBasicSkin=false
  assert.equal(view(false).encore,undefined)
 }
})
test('Encore: all art is local and transparent assets are present',()=>{
 const css=fs.readFileSync('native/encore.css','utf8')
 const art=Array.from(css.matchAll(/url\('\.\/(assets\/imgs\/skin\/en-[\w-]+\.(?:webp|svg))'\)/g),m=>m[1])
 assert.equal(art.length,21)
 assert(!/url\([^)]*https?:/i.test(css))
 for(const a of art){
  const raw=fs.readFileSync(path.join('native',a))
  if(a.endsWith('.webp')){
   assert.equal(raw.toString('ascii',8,12),'WEBP')
   assert(raw.includes('ALPH')||raw.includes('VP8L'))
  }else assert.doesNotMatch(raw.toString(),/<script\b|<foreignObject|onload=|href\s*=\s*["']https?:/i)
 }
})

test('Encore: ordinary A-site gifts use platform art even at a peach threshold',()=>{
 const {parse}=require('./native/engine.cjs')
 const from=giftDetail=>parse({event_type:'gift',raw:{count:520,giftDetail}})
 const link='https://example.invalid/a.png'
 const item=from({pngPic:link,webpPic:'https://example.invalid/b.webp'})
 assert.equal(item.peach,false)
 assert.equal(item.giftIcon,link)
 assert.equal(from({pngPic:'invalid',webpPic:link}).giftIcon,link)
 assert.equal(from({smallPngPic:'//example.invalid/a.png'}).giftIcon,link)
 assert.equal(from({pngPicList:[{url:link}]}).giftIcon,link)
 assert.equal(from({pngPic:'file:///invalid'}).giftIcon,'')
 assert.equal(from({}).giftIcon,'')
})
test('Encore: four display tiers follow the counted row, including the boundaries',()=>{
 const w={}
 require('node:vm').runInNewContext(fs.readFileSync('native/encore.js','utf8'),{window:w})
 for(const [n,tier] of [[1,10],[10,10],[65,10],[66,66],[232,66],[233,233],[519,233],[520,520],[9000,520]]){
  const x=require('./native/engine.cjs').parse({event_type:'gift',raw:{count:n,messageKey:'test:'+n,peachSource:'homepage_gift_message'}})
  assert.equal(w.encore.peachTier(x.count),tier)
  assert.equal(x.giftIcon,'/imgs/common/peach-tier'+([10,66,233,520].indexOf(tier)+1)+'.png')
 }
})
test('Encore: only the sender updates their current SC, without refreshing its lifetime',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'encore-sc-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 let now=Date.now()
 const studio=new Studio(dir,()=>{},()=>now)
 studio.config=settings({enabled:true,skin:'encore-moon',useBasicSkin:true})
 const post=(user_id,content)=>studio.receive({event_type:'danmaku',user_id,content,raw:{isTest:true}})
 studio.receive({event_type:'gift',user_id:'37',raw:{count:520,messageKey:'test:1',isTest:true,peachSource:'homepage_gift_message'}})
 assert.equal(studio.cards.length,1)
 const end=studio.cards[0].end
 const before=studio.cards[0].content
 post('52','旁人的弹幕')
 assert.equal(studio.cards[0].content,before)
 now+=1000
 post('37','我的第一句')
 assert.equal(studio.cards[0].content,'我的第一句')
 now+=2000
 post('37','第二句！')
 assert.equal(studio.cards[0].content,'第二句！')
 assert.equal(studio.cards[0].end,end)
 assert.equal(studio.cards[0].amount,520)
 now=end+1
 post('37','已到期')
 assert.equal(studio.cards.length,0)
})
