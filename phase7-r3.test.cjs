'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {Studio,settings,parse,SKIN_PACKS,rulesFrom}=require('./native/engine.cjs')
const chat=require('./native/super-chat.cjs')
const {pack,unpack}=require('./native/backup.cjs')
const {migrate}=require('./native/services.cjs')
const Zip=require('adm-zip')
const {selectFrame}=require('./native/outputs.cjs')
const ts=require('typescript')
const js=ts.transpileModule(fs.readFileSync(path.join(__dirname,'packages/renderer/src/utils/studioPaint.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
const paint={}
new Function('exports',js)(paint)
function make(t,config={}){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'af-r3-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 let time=Date.now(),seq=0
 const e=new Studio(root,()=>{},()=>time)
 e.switchOwner('88')
 e.update(config)
 const gift=(value=10000,count=1,giftName='花束',uid='7',extra={},wallet=1)=>e.receive({room_id:e.room,event_type:'gift',ts:time,user_id:uid,user_name:'测试'+uid,
    raw:{count,value,giftDetail:{giftID:222,giftName,payWalletType:wallet},messageKey:'demo-'+seq++,...extra}})
 const peach=(count,uid='7',extra={})=>gift(count,count,'主页桃子',uid,{peachSource:'homepage_gift_message',...extra})
 return {root,e,gift,peach,step(ms){time+=ms;e.tick()}}
}
const tier=(min,seconds=60,title='谢谢')=>({min,seconds,title,color:'#246db2'})
test('R3 两套独立门槛和置顶时间，礼物不会改变真实投桃',t=>{
 const {e,gift,peach}=make(t,{rules:[tier(2,33,'投桃啦')],giftRules:[tier(.25,9,'礼物啦'),tier(10,28,'大礼物')]})
 gift(249);peach(1)
 assert.equal(e.cards.length,0)
 gift(250);peach(2)
 assert.deepEqual(e.cards.map(c=>[c.unit,c.amount,c.rule.title,c.end-e.now()]),[['桃',2,'投桃啦',33000],['AC币',.25,'礼物啦',9000]])
 assert.equal(e.cards[1].next,10)
 gift(9750);assert.equal(e.cards[1].rule.title,'大礼物')
 assert.equal(e.goal.getLiveSnapshot().todayRealCount,3)
 e.update({scPeach:false});peach(99)
 assert.equal(e.cards.length,1);assert.equal(e.cards[0].unit,'AC币')
 assert.equal(e.goal.getLiveSnapshot().todayRealCount,102)
 e.update({scPeach:true,scGift:false});gift(999999);peach(21)
 assert.deepEqual(e.cards.map(x=>x.amount),[21])
 e.update({enabled:false});assert.equal(e.cards.length,0)
})
test('R3 按礼物件数可指定多种礼物并计入免费礼物，切回金额不混用计数',t=>{
 const {e,gift}=make(t,{scGiftMode:'count',scGiftNames:[' 花束 ','花束','星星'],giftRules:[tier(3),tier(8)]})
 gift(9999999,200,'大花束');gift(30000,1);assert.equal(e.cards.length,0)
 gift(0,3,'星星','7',{},2)
 assert.equal(e.cards[0].amount,3);assert.equal(e.cards[0].unit,'件')
 gift(1000,5);assert.equal(e.cards[0].rule.min,8)
 assert.deepEqual(e.config.scGiftNames,['花束','星星'])
 e.update({scGiftMode:'value'})
 assert.deepEqual(e.cards,[])
 gift(5000000,10,'花束','7',{},2);assert.equal(e.cards.length,0)
 gift(3000);assert.equal(e.cards[0].amount,3)
 assert.equal(e.goal.getSnapshot().todayTotal,0)
})
test('R3 礼物详情中的件数、单价和钱包类型，拒绝异常数值',()=>{
 const base={event_type:'gift',raw:{giftDetail:{count:7,price:500,name:'夕阳'}}}
 assert.equal(parse(base).pay,3.5);assert.equal(parse(base).count,7)
 assert.equal(parse({...base,raw:{...base.raw,payWalletType:2}}).pay,0)
 for(const count of [-2,0,Infinity,2.5,1e10])assert.equal(parse({...base,raw:{count}}),undefined)
 for(const value of [-100,NaN,Infinity])assert.equal(parse({...base,raw:{value}}).pay,0)
})
test('R3 门槛以下累计限时按首笔截止，跨账号、跨来源、排练互不串账',t=>{
 const {e,gift,peach,step}=make(t,{scGiftWindow:5,scPeachWindow:10})
 gift(6000);gift(8000,1,'花束','9');peach(4)
 gift(4000,1,'花束','7',{isTest:true});assert.equal(e.cards.length,0)
 step(5000);gift(4000);assert.equal(e.cards.length,0)
 peach(6);assert.deepEqual(e.cards.map(x=>x.unit),['桃'])
 gift(6000);assert.deepEqual(e.cards.map(x=>x.unit),['AC币','桃'])
 chat.clearSamples(e);assert([...e.scTotals.keys()].every(k=>!k.startsWith('test/')))
 e.switchOwner('99');assert.equal(e.scTotals.size,0);assert.equal(e.cards.length,0)
})
test('R3 未达标累计不会无限增长，过期和切换房间时释放',t=>{
 const {e,gift,step}=make(t,{scGiftWindow:3})
 for(let i=1;i<=2040;i++)gift(100,1,'花束',String(i))
 assert.equal(e.scTotals.size,2000)
 step(4000);assert.equal(e.scTotals.size,0)
 gift(100);e.update({room:'878'});assert.equal(e.scTotals.size,0)
})
test('R3 每笔独立时低额礼物不续期，新的合格礼物按自身档位计时',t=>{
 const {e,gift,step}=make(t,{scGiftWindow:-1,giftRules:[tier(1,8),tier(2,50)]})
 gift(2000);const end=e.cards[0].end
 step(4000);gift(999);assert.equal(e.cards[0].end,end)
 gift(1000);assert.equal(e.cards[0].amount,1);assert.equal(e.cards[0].end-e.now(),8000)
 step(8000);assert.equal(e.cards.length,0)
})
test('R3 去重、屏蔽及关掉再打开不会复活旧的累计',t=>{
 const {e,gift}=make(t,{scGiftWindow:30})
 gift(6000,1,'花束','7',{messageKey:'x'});gift(6000,1,'花束','7',{messageKey:'x'})
 assert.equal(e.cards.length,0)
 e.update({blocked:['7']});gift(100000);assert.equal(e.scTotals.size,0)
 e.update({blocked:[]});gift(4000);e.update({scGift:false});e.update({scGift:true});gift(6000)
 assert.equal(e.cards.length,0)
})
test('R3 旧投桃和礼物共享的档位继续工作，单独改礼物后重启保留',t=>{
 const {e,gift,peach,root}=make(t)
 const old=migrate({common:{superChat:{rules:[{triggerValue:12,listDuration:30000,theme:{config:{text:'旧留言'},background:{backgroundColor:'linear-gradient(25deg, #123, #dfc)'}}}]}}},e.config)
 e.update(old.config);gift(12000);peach(12)
 assert.equal(e.cards.length,2);assert(e.cards.every(x=>x.rule.title==='旧留言'))
 e.update({giftRules:[tier(4,45,'礼物')],scGiftNames:['花束']})
 const restored=new Studio(root);restored.switchOwner('88')
 assert.equal(restored.config.giftRules[0].title,'礼物')
 assert.equal(restored.config.rules[0].title,'旧留言')
 assert.equal(restored.config.rules[0].color,'linear-gradient(25deg, #123, #dfc)')
 assert.deepEqual(restored.config.scGiftNames,['花束'])
})
test('R3 礼物与桃可用相同门槛，但各自内部不能重复或填写无效值',()=>{
 assert.equal(settings({rules:[tier(1)],giftRules:[tier(1)]}).giftRules.length,1)
 for(const data of [{giftRules:[tier(1),tier(1)]},{rules:[]},{scGiftNames:[' ']},{scGiftMode:'other'},{scPeachWindow:3601},{scGiftWindow:-2},{giftRules:[tier(.0001)]},{scGiftMode:'count',giftRules:[tier(.5)]},{giftRules:[tier(1,0)]}])assert.throws(()=>settings(data))
})
test('R3 按已保存的档位本机排练，重复测试不会叠加或计入真榜',t=>{
 const {e}=make(t,{rules:[tier(77)],scGiftMode:'count',scGiftNames:['花束'],giftRules:[tier(6)],showNext:true})
 chat.sample(e,'gift',0);chat.sample(e,'gift',0);chat.sample(e,'peach',0)
 assert.deepEqual(e.cards.map(x=>[x.unit,x.amount,x.test]),[['桃',77,true],['件',6,true]])
 assert.equal(e.goal.getSnapshot().todayRealCount,0);assert.equal(e.meta.history.length,0)
 e.update({scWeb:false});assert.equal(e.publicData().cards.length,0);assert.equal(e.publicData(true).cards.length,2)
 assert.throws(()=>chat.sample(e,'gift',5));assert.throws(()=>chat.sample(e,'other',0))
})
test('R3 榜单默认显示三位，可切换任意 1 至 20 位，不会丢掉原有贡献者',t=>{
 const {e,peach}=make(t)
 e.goal.startStreamSession('111')
 for(let i=1;i<=23;i++)peach(i,String(i+100))
 assert.equal(e.goal.getLiveSnapshot().config.leaderboardLimit,3)
 for(const n of [20,1,8,3,19,5,17,20]){
   e.goal.updateConfig({leaderboardLimit:n,leaderboardMode:'both',leaderboardCompact:true,leaderboardAvatars:false})
   const g=e.goal.getLiveSnapshot()
   for(const key of ['todayTop','sessionTop']){
     assert.equal(g[key].slice(0,n).length,n)
     assert.deepEqual(g[key].slice(0,n).map(x=>x.peachCount),Array.from({length:n},(_,i)=>23-i))
   }
 }
 assert.equal(e.goal.updateConfig({leaderboardLimit:500}).config.leaderboardLimit,20)
 assert.equal(e.goal.updateConfig({leaderboardLimit:-1}).config.leaderboardLimit,1)
 assert.equal(e.goal.getSnapshot().todayTotal,276)
})
test('R3 榜单、礼物规则、皮肤及迁移的原样式可备份和恢复',t=>{
 const {e,root}=make(t,{scGiftMode:'count',giftRules:[tier(3)],scGiftNames:['钻石'],skin:'star-whale',useBasicSkin:true,skinMotion:false,widgets:{1000:{widgets:[],advHtml:'原有文字'}},css:'.card {padding:3px}'})
 e.goal.updateConfig({leaderboardLimit:12,leaderboardFontSize:21,leaderboardCompact:true,leaderboardShowTotal:false})
 const file=path.join(root,'fixture.zip')
 pack(Zip,e).writeZip(file)
 const result=unpack(Zip,e,file)
 assert.equal(result.goal.leaderboardLimit,12);assert.equal(result.goal.leaderboardShowTotal,false)
 assert.equal(result.config.giftRules[0].min,3);assert.deepEqual(result.config.scGiftNames,['钻石'])
 assert.equal(result.config.widgets[1000].advHtml,'原有文字')
 assert.equal(e.publicData().visual.css,'');e.update({useBasicSkin:false});assert.match(e.publicData().visual.css,/padding/)
 assert.equal(result.config.skin,'star-whale');assert.equal(result.config.skinMotion,false)
})
test('R4 四个插画皮肤都可播放动画，各有四档样式并遵循减少动态效果偏好',t=>{
 const {e}=make(t)
 const css=fs.readFileSync(path.join(__dirname,'native/skin-art.css'),'utf8')
 const illustrated=SKIN_PACKS.filter(s=>s.illustrated)
 assert.equal(illustrated.length,4)
 assert.deepEqual(illustrated.filter(s=>s.motion).map(s=>s.id),['snowy-cabin','lucky-lamb','star-whale','hanabi-night'])
 assert.match(css,/prefers-reduced-motion:no-preference/)
 for(const s of illustrated){
   assert(css.includes('data-skin="'+s.id+'"'))
   assert.equal(rulesFrom(s.id).length,4)
   e.update({skin:s.id,local:{skin:s.id,skinMotion:false}})
   assert.equal(e.publicData(true).visual.skinMotion,false)
   assert.equal(e.publicData().skin.id,s.id)
 }
 for(const [,file] of css.matchAll(/url\('\.\/assets\/imgs\/skin\/([a-z]+\.svg)'\)/g)){
   const svg=fs.readFileSync(path.join(__dirname,'native/assets/imgs/skin',file),'utf8')
   assert.match(svg,/<svg/);assert.doesNotMatch(svg,/script|href|foreignObject/i)
 }
})
test('R3 色盘支持透明度、三位十六进制和多段渐变，保留全部原始停靠点',()=>{
 for(const raw of ['#fff','#213d4e','#1234','#6622bb80','transparent','rgba(1, 2, 3, .9)','linear-gradient(90deg, #111 0%, rgba(1, 4, 6, 0.63) 32%, #555 100%)',...rulesFrom('peach').map(r=>r.color),...SKIN_PACKS.map(s=>s.giftPillGradient)]){
   const first=paint.decodePaint(raw)
   assert(first,raw);assert.deepEqual(paint.decodePaint(paint.encodePaint(first)),first)
 }
 assert.equal(paint.decodePaint('custom-property-here'),null)
 assert.equal(paint.paintName('linear-gradient(135deg, #ff7eb3 0%, #ff758c 100%)'),'2 色渐变')
})

test('R3 从旧主题编号找回样式，零门槛与小数金额按礼物和整桃分别迁移',t=>{
 const {e,gift,peach}=make(t)
 const value={background:{backgroundColor:'linear-gradient(30deg, #551, #452)'},config:{text:'这是原来的主题'}}
 const v1={superchat:{list:[{id:76,label:'我收藏的',value}]},common:{superChat:{rules:[
  {triggerValue:0,themeID:'76',listDuration:20000},
  {triggerValue:1.5,themeID:'76',listDuration:60000}
 ]}}}
 e.update(migrate(v1,e.config).config)
 assert.deepEqual(e.config.rules.map(r=>r.min),[1,2])
 assert.deepEqual(e.config.giftRules.map(r=>r.min),[.001,1.5])
 assert(e.config.giftRules.every(r=>r.themeName==='我收藏的'&&r.title==='这是原来的主题'&&r.color===value.background.backgroundColor))
 gift(0);assert.equal(e.cards.length,0)
 gift(1);peach(1)
 assert.deepEqual(e.cards.map(x=>[x.amount,x.next,x.rule.seconds]),[[1,2,20],[.001,1.5,20]])
 gift(1499);peach(1)
 assert(e.cards.every(x=>x.rule.seconds===60&&x.next===undefined))
})
test('R3 只改外观保留累计，单独改投桃时限不清空礼物进度，已置顶卡片换色不重置倒计时',t=>{
 const {e,gift,peach,step}=make(t,{scGiftWindow:30,scPeachWindow:30,giftRules:[tier(10)],rules:[tier(10)]})
 gift(4000);peach(4)
 assert.equal(e.scTotals.size,2)
 e.update({rules:[tier(10,66,'换颜色')]})
 assert.equal(e.scTotals.size,2)
 e.update({scPeachWindow:20});assert.equal(e.scTotals.size,1)
 gift(6000);peach(6)
 assert.deepEqual(e.cards.map(x=>x.unit),['AC币'])
 const end=e.cards[0].end
 step(1000)
 e.update({giftRules:[{...tier(10,120,'新造型'),color:'#f33'},tier(20)]})
 assert.equal(e.cards[0].rule.color,'#f33');assert.equal(e.cards[0].next,20);assert.equal(e.cards[0].end,end)
 e.update({giftRules:[tier(10)],scGift:false});assert.equal(e.scTotals.size,1)
 peach(4);assert.equal(e.cards[0].unit,'桃')
})
test('R3 未识别观众不会共用一条超级聊或累计彼此的礼物',t=>{
 const {e,gift}=make(t,{scGiftWindow:60})
 for(const id of ['0','','0'])gift(7000,1,'礼物',id)
 gift(20000,1,'礼物','0')
 assert.equal(e.scTotals.size,0)
 assert.equal(e.cards.length,0)
 gift(10000,1,'礼物','5')
 assert.equal(e.cards[0].uid,'5')
})
test('R3 专属桌面模板从一代导入，即使之前选了基础皮肤仍可恢复原布局',t=>{
 const {e}=make(t,{useBasicSkin:true,local:{useBasicSkin:true}})
 const layout={1000:{widgets:[{labelEn:'nickName',value:{style:{color:'#fac'}}}]}}
 const v1={toolBox:{settingOfType:layout}}
 e.update(migrate(v1,e.config).config)
 assert.equal(e.publicData(true).visual.useBasicSkin,false)
 assert.equal(e.publicData(false).visual.useBasicSkin,true)
 assert.deepEqual(e.config.toolWidgets,layout)
})

test('R3 默认迁移跳过只含网页的旧模板，保留其他分类和主题，可选择恢复',t=>{
 const {e,root}=make(t)
 const {plan,commit,undo}=require('./native/transition.cjs')
 const {portable}=require('./native/backup.cjs')
 const file=path.join(root,'legacy')
 fs.mkdirSync(file)
 const original=JSON.stringify(e.config)
 const widgets=[{labelEn:'content',value:{style:{color:'#1a2b3c'},config:{affix:'！'}}}]
 const settingOfType={1000:{advHtml:'<b>只含网页</b>',advCss:'b{color:red}'},1005:{widgets,advHtml:'<i>旧模板</i>'}}
 const common={superChat:{rules:[{triggerValue:3,listDuration:49000,themeID:'8'}]}}
 fs.writeFileSync(path.join(file,'config.json'),JSON.stringify({common,web:{settingOfType}}))
 fs.writeFileSync(path.join(file,'superchat.json'),JSON.stringify({list:[{id:8,label:'旧渐变',value:{config:{text:'欢迎你'},background:{backgroundColor:'linear-gradient(55deg, #c08, #50c)'}}}]}))
 const args={file,mode:'directory',current:portable(e)}
 const safe=plan(args)
 assert.equal(safe.config.widgets[1000],undefined)
 assert.deepEqual(safe.config.widgets[1005],{widgets})
 assert.equal(safe.config.rules[0].themeName,'旧渐变')
 assert.equal(safe.config.rules[0].title,'欢迎你')
 assert(safe.preview.notes.some(x=>x.includes('跳过高级网页')))
 assert.equal(JSON.stringify(e.config),original)
 const trusted=plan({...args,web:true})
 assert.deepEqual(trusted.config.widgets,settingOfType)
 commit(e,safe)
 assert.equal(e.config.rules[0].seconds,49)
 undo(e)
 assert.deepEqual(JSON.parse(JSON.stringify(e.config)),JSON.parse(original))
})
test('R3 每笔独立时清空上一笔的观众留言，未达标时保留原留言',t=>{
 const {e,gift}=make(t,{scGiftWindow:-1})
 gift(10000)
 e.receive({room_id:e.room,event_type:'danmaku',user_id:'7',content:'第一笔的弹幕'})
 assert.equal(e.cards[0].content,'第一笔的弹幕')
 gift(1000);assert.equal(e.cards[0].content,'第一笔的弹幕')
 gift(10000);assert.equal(e.cards[0].content,'')
})
test('R3 离线试色页使用程序同一套四款皮肤和插画，内容不加载外部资源',()=>{
 const html=require('./scripts/preview-skins.cjs').gallery()
 assert.equal((html.match(/<section class="swatch /g)||[]).length,4)
 for(const skin of SKIN_PACKS.filter(s=>s.illustrated)){
   for(const expected of [skin.name,skin.previewBg,skin.giftPillGradient])assert(html.includes(expected))
 }
 // Eleven ornaments plus the example gift. A row clones the chat mascot.
 assert.equal((html.match(/data:image\/svg\+xml;base64/g)||[]).length,12)
 assert.equal((html.match(/class="af-mascot"/g)||[]).length,2)
 assert(html.includes('mascot.cloneNode()'))
 assert.equal((html.match(/data:image\/png;base64/g)||[]).length,4)
 for(const event of ['gift','10','66','233','520','pin'])assert(html.includes('<option value="'+event+'">'))
 assert(html.includes('window.encore.reward(row,s,'))
 assert(html.includes("connect-src 'none'"))
 assert.doesNotMatch(html,/https?:\/\/|(?:fetch|WebSocket|XMLHttpRequest)\s*\(/)
})
