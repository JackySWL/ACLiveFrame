'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm')
const {settings,parse,types,SKIN_PACKS}=require('./native/engine.cjs')
const {Window}=require('happy-dom')
const tierFile='/assets/1577ee8f-ea65-4619-b3e4-1e5236079c03.webp'
const gift=count=>parse({event_type:'gift',raw:{count,giftDetail:{name:'普通礼物',pngPic:'https://example.invalid/gift.png'}}})
const peach=count=>parse({event_type:'gift',raw:{count,messageKey:'fixture-'+count,peachSource:'homepage_gift_message'}})

test('投桃外观 · 升级默认、无效输入、档位隔离和两端显示开关',()=>{
 const base={mode:'skin',motion:true,icons:{}}
 for(const value of [undefined,null,[],{mode:'remote',icons:{10:'file:///secret',66:'https://example.invalid/p',233:'../bad.png',520:tierFile+'.html',521:tierFile}}]){
  assert.deepEqual(settings({peachLook:value}).peachLook,base)
 }
 const c=settings({peachLook:{mode:'custom',motion:false,icons:{520:tierFile,233:tierFile.replace('.webp','.wav')}},showPeach:false,local:{showPeach:true}})
 assert.deepEqual(c.peachLook,{mode:'custom',motion:false,icons:{520:tierFile}})
 const {showsKind}=require('./native/parity.cjs')
 assert(!showsKind(c,peach(520)))
 assert(showsKind(c.local,peach(520)))
 assert(showsKind(c,gift(520)))
})

function renderer(t){
 const w=new Window({url:'http://127.0.0.1/obs/danmaku?draft=1&preview=1',settings:{enableImageFileLoading:false,disableJavaScriptEvaluation:true,disableJavaScriptFileLoading:true,disableCSSFileLoading:true}})
 t.after(()=>w.happyDOM.close())
 const doc=w.document
 doc.body.innerHTML='<main id="stage"></main>'
 w.widgetLayout=require('./native/lib/widgetLayout.js')
 const ctx=vm.createContext({window:w,document:doc,location:w.location,URLSearchParams})
 for(const filename of ['native/decor.js','native/encore.js','native/overlay.js'])vm.runInContext(fs.readFileSync(filename,'utf8'),ctx,{filename})
 return (skin,look,lines,widgets=null)=>{
  ctx.messages({visual:{useBasicSkin:!widgets,peachLook:look,bg:'#111111',opacity:90,nameLimit:16},skin,types,widgets,lines})
  return [...doc.querySelectorAll('article')]
 }
}
test('投桃外观 · 在 11 套皮肤逐档渲染 3 种模式，普通礼物始终用原图',t=>{
 const draw=renderer(t)
 const rows=[peach(10),peach(66),peach(519),peach(520),gift(520)]
 assert.equal(SKIN_PACKS.length,11)
 for(const skin of SKIN_PACKS)for(const mode of ['skin','classic','custom']){
  const r=draw(skin,{mode,icons:{520:tierFile}},rows)
  assert.equal(r.length,5)
  for(const [i,n] of [10,66,233,520].entries()){
   const row=r[i]
   assert.equal(row.dataset.tier,String(n))
   assert.equal(row.dataset.peachMotion,'on')
   assert.equal(row.querySelectorAll('.peach-edge').length,1)
   assert(row.textContent.includes(String(rows[i].count)))
   if(skin.encore&&mode==='skin'){
    assert(row.querySelector('.en-symbol'))
    assert(!row.querySelector('.en-symbol img'))
    assert.equal(row.dataset.peachOverride,undefined)
   }else{
    const img=row.querySelector(skin.encore?'.en-symbol img.en-peach-icon':'img.peach-icon')
    const fallback='/imgs/common/peach-tier'+(i+1)+'.png'
    if(mode==='skin'){
      const path='/imgs/skin/'+skin.id+'-'+n+'.webp'
      assert.equal(img.getAttribute('src'),path)
      assert.equal(row.dataset.story,skin.id)
      assert.equal(row.dataset.grade,String(n))
      assert.equal(fs.readFileSync('native/assets'+path).toString('ascii',8,12),'WEBP')
      img.onerror()
      assert.equal(row.querySelector('img.peach-icon').getAttribute('src'),fallback)
    }else assert.equal(img.getAttribute('src'),mode==='custom'&&n===520?tierFile:fallback)
    if(mode==='custom'&&n===520){img.onerror();assert.equal(img.getAttribute('src'),fallback)}
   }
  }
  assert.equal(r[4].dataset.tier,undefined)
  assert.equal(r[4].querySelector('img').getAttribute('src'),rows[4].giftIcon)
  assert.equal(r[4].querySelector('.peach-edge'),null)
 }
})
test('同款超级聊 · 八款四档及边界、实际数量、个人图片、普通礼物与自定义卡片分离',t=>{
 const w=new Window({url:'http://127.0.0.1/obs/superChat',settings:{enableImageFileLoading:false,disableJavaScriptEvaluation:true}})
 t.after(()=>w.happyDOM.close())
 const doc=w.document
 vm.runInNewContext(fs.readFileSync('native/encore.js','utf8'),{window:w,document:doc})
 const assets=new Set()
 for(const pinSkin of SKIN_PACKS.filter(s=>!s.encore)){
   const titles=new Set()
   const show=(amount,peach=true,peachLook={mode:'skin'})=>{
     const box=doc.createElement('div')
     const x={name:'晚风',peach,unit:peach?'桃':'件',amount,end:Date.now()+60000,content:'<b>晚安</b>\n明天见！'}
     assert(w.encore.storyCard(box,x,{pinSkin,peachLook,skinMotion:false}))
     assert.equal(box.dataset.motion,'off')
     assert.equal(box.querySelector('.en-msg').textContent,x.content)
     assert.equal(box.querySelector('.en-msg').children.length,0)
     assert.equal(box.querySelector('.pin-author strong').textContent,amount+' '+x.unit)
     return box
   }
   for(const [amount,n] of [[1,10],[10,10],[65,10],[66,66],[232,66],[233,233],[519,233],[520,520],[1314,520]]){
     const box=show(amount)
     const src=box.querySelector('.story-art img').getAttribute('src')
     assert.equal(src,'/imgs/skin/'+pinSkin.id+'-'+n+'.webp')
     assets.add(src)
     titles.add(box.querySelector('.story-name').textContent)
   }
   assert.equal(titles.size,4)
   assert.equal(show(520,true,{mode:'classic'}).querySelector('img').getAttribute('src'),'/imgs/common/peach-tier4.png')
   assert.equal(show(520,true,{mode:'custom',icons:{520:tierFile}}).querySelector('img').getAttribute('src'),tierFile)
   assert.equal(show(520,false).querySelector('.story-art'),null)
 }
 assert.equal(assets.size,32)
 assert.equal(w.encore.storyCard(doc.createElement('div'),{},{}),false)
})
test('投桃外观 · 低动态与迁移组件保留原布局',t=>{
 const draw=renderer(t),look={mode:'custom',icons:{520:tierFile},motion:false}
 for(const skin of SKIN_PACKS){
  const [row]=draw(skin,look,[peach(520)])
  assert.equal(row.dataset.peachMotion,undefined)
  assert.equal(row.dataset.motion,'off')
 }
 const [p,g]=draw(SKIN_PACKS[0],look,[peach(520),gift(520)],{1005:{widgets:[{labelEn:'giftBlock',value:{config:{type:'picture'},style:{width:45,height:45}}}]}})
 assert.equal(p.querySelector('.giftBlock img').getAttribute('src'),tierFile)
 assert.equal(g.querySelector('.giftBlock img').getAttribute('src'),gift(520).giftIcon)
 assert.equal(p.querySelector('.peach-edge'),null)
})
test('投桃外观 · 本机素材校验、跨机器 ZIP 导入重新关联',t=>{
 const Zip=require('adm-zip'),backup=require('./native/backup.cjs')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aclive-peach-look-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const {store}=require('./native/emote-pack.cjs')
 const bytes=fs.readFileSync('native/assets/imgs/common/peach-tier4.png')
 assert.throws(()=>store(dir,[{ext:'gif',bytes}]))
 const [src]=store(dir,[{ext:'png',bytes}])
 const engine={dir,config:settings({peachLook:{mode:'custom',icons:{233:src,520:src}}}),goal:{getLiveSnapshot:()=>({config:{}})}}
 const archive=path.join(dir,'test.zip')
 backup.pack(Zip,engine).writeZip(archive)
 const saved=backup.prepare(Zip,engine,archive)
 assert.equal(saved.media.length,1)
 assert.deepEqual(saved.media[0][1],bytes)
 assert.deepEqual(saved.config.peachLook.icons,{233:'/assets/'+saved.media[0][0],520:'/assets/'+saved.media[0][0]})
 assert.notEqual(saved.config.peachLook.icons[520],src)
})

test('投桃外观 · 合并跨档、模拟与公开渠道隔离',t=>{
 const {append}=require('./native/parity.cjs')
 const lines=[],cfg=settings({combineGift:true,peachLook:{mode:'custom',icons:{520:tierFile}}})
 for(const [i,n] of [233,287].entries())append(cfg,lines,{...peach(n),uid:'32',at:1000+i*500},'123')
 assert.equal(lines.length,1)
 assert.equal(lines[0].count,520)
 assert.equal(lines[0].giftIcon,'/imgs/common/peach-tier4.png')
 // Evaluate both build policies without changing this checkout's release flags
 // or the global module cache in this process.
 const load=require('node:module').createRequire(require.resolve('./native/engine.cjs'))
 function moduleWith(name,id,fixture){
  const mod={exports:{}}
  const source=fs.readFileSync(load.resolve(name),'utf8')
  vm.compileFunction(source,['module','require'])(mod,key=>key===id?fixture:load(key))
  return mod.exports
 }
 for(const channel of ['public','internal']){
  const policy=moduleWith('./distribution.cjs','../package.json',{private:true,name:'ACLiveFrame',version:'1.2.3-internal.1',displayChannel:channel})
  const {Studio}=moduleWith('./engine.cjs','./distribution.cjs',policy)
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aclive-look-policy-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const engine=new Studio(dir),studio=new Studio(dir)
  engine.config=cfg
  const mock={studio}
  require('./native/rehearsal.cjs').visuals(mock,engine)
  assert.deepEqual(studio.config.peachLook,cfg.peachLook)
  assert.notEqual(studio.config.peachLook,cfg.peachLook)
  studio.lines=studio.localLines=[...lines,gift(520)]
  assert.equal(studio.displayLines(true).length,2)
  for(const local of [true,false]){
   const frame=studio.publicData(local,true)
   assert.equal(frame.lines.length,channel==='public'?1:2)
   assert.deepEqual(frame.visual.peachLook,channel==='public'?undefined:cfg.peachLook)
   if(channel==='public')assert(!JSON.stringify(frame).includes(tierFile))
  }
 }
})
