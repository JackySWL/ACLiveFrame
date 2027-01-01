'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {Simulation}=require('./native/simulation.cjs'),{SimulationHost}=require('./native/simulation-host.cjs')
const {Studio,settings}=require('./native/engine.cjs')
const {visuals,control,summary}=require('./native/rehearsal.cjs')
const pack=require('./native/emote-pack.cjs')
const gif=Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==','base64')
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'acl-522-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const engine=new Studio(dir),r=new Simulation('manual')
 r.integrated=true
 visuals(r,engine)
 return {dir,engine,r}
}
test('R522 stable OBS URL survives end, abort, repeated sessions and stale commands',async t=>{
 const {engine}=fixture(t)
 const web=require('./native/outputs.cjs').outputs(engine,()=>{},0)
 t.after(()=>web.close())
 assert(await web.ready)
 const host=new SimulationHost({guard(){},visuals:r=>visuals(r,engine),attach:r=>web.rehearse(r),notify(){}})
 t.after(()=>host.close())
 const before=JSON.stringify(engine.meta)
 for(const op of ['end','abort']){
  const {room,feeds}=await host.command({op:'start',preset:'normal',demo:true})
  assert.equal(feeds.find(x=>x.key==='tools').url,web.status.base+'/obs/tools')
  assert.equal(room.peaches,66)
  await assert.rejects(host.command({op:'inject',id:'old',kind:'draw'}))
  assert(await (await fetch(web.status.base+'/api/client-version')).ok)
  await host.command({op,id:room.id})
  assert.equal(host.web,null)
  assert.equal(JSON.stringify(engine.meta),before)
  assert.equal(engine.games.draw,null)
  assert.equal(engine.lines.length,0)
  assert.equal(engine.goal.getLiveSnapshot().todayTotal,0)
  assert.equal((await fetch(web.status.base+'/obs/interaction')).status,200)
 }
})
test('R522 no start during live or OBS command and no attachment on error',async()=>{
 let attached=false
 const lab=new SimulationHost({guard(){throw Error('请先下播')},attach(){attached=true}})
 await assert.rejects(lab.open('normal',true),/下播/)
 assert.equal(attached,false)
 assert.equal(lab.room,null)
})
test('R522 saved skin, emote, goal and superchat settings travel one way, personal history and keys stay out',t=>{
 const {r,engine}=fixture(t)
 engine.update({skin:'lucky-lamb',emotes:[{key:'#牛',value:'🐂'}],scGift:false,words:['private'],obsUrl:'ws://127.0.0.1:4543'})
 engine.goal.updateConfig({target:1234})
 visuals(r,engine)
 const v=r.studio
 assert.equal(v.config.skin,'lucky-lamb')
 assert.equal(r.snapshot().target,1234)
 assert.equal(v.config.scGift,false)
 assert.equal(v.config.emotes[0].scale,48)
 assert.deepEqual(v.config.words,[])
 assert.notEqual(v.config.obsUrl,engine.config.obsUrl)
 v.config.emotes[0].value='x'
 assert.equal(engine.config.emotes[0].value,'🐂')
 assert.equal(settings({emotes:[{key:'#a',value:'x',scale:32}]}).emotes[0].scale,32)
})
test('R522 manual and gift votes, third option, clock and no public commands',t=>{
 const {r}=fixture(t)
 control(r,'vote',{options:['A','B','C'],gift:'星光',unique:true,seconds:2})
 r.inject('vote',{answer:3,position:0});r.inject('vote',{answer:1,position:0})
 assert.deepEqual(r.snapshot().vote.options.map(x=>x.votes),[0,0,1])
 r.step();r.step()
 assert.equal(r.snapshot().vote.active,false)
 control(r,'clearVote')
 assert.equal(r.snapshot().vote,null)
 for(const op of ['notice','feedback','clubEncore','send'])assert.throws(()=>control(r,op))
})
test('R522 custom keyword, follow and gift-only draws, simulated member gates, no duplicate entries',t=>{
 const {r}=fixture(t)
 for(const opts of [{keyword:'小羊来啦'},{gift:'星光'},{follow:true},{keyword:'a',memberScope:'active'},{keyword:'b',memberScope:'min',tierId:r.studio.config.club.tiers[1].id}]){
   control(r,'draw',{...opts,count:1,seconds:2})
   for(let i=0;i<10;i++){r.inject('draw',{position:i});r.inject('draw',{position:i})}
   const n=r.snapshot().draw.total
   assert(opts.memberScope?n>0&&n<10:n===10)
   r.step();r.step()
   assert.equal(r.snapshot().draw.winners.length,1)
 }
})
test('R522 tools hold the chosen output and simulated time survives pause, reset and expiry',t=>{
 const {r}=fixture(t)
 control(r,'tool',{label:'随机数',value:'88'})
 r.step();r.demo();assert.equal(summary(r).games.tool.value,'88')
 control(r,'timer',{mode:'down',op:'start',seconds:3})
 r.step();r.action('pause');r.step()
 assert.equal(summary(r).games.tool.timer.elapsed,1000)
 assert.throws(()=>control(r,'tool',{value:4}))
 r.action('resume');r.step();r.step()
 assert.equal(summary(r).games.tool.timer.elapsed,3000)
 control(r,'timer',{mode:'up',op:'start'})
 r.step()
 control(r,'timer',{mode:'up',op:'pause'})
 assert.equal(summary(r).games.tool.timer.elapsed,1000)
 control(r,'timer',{mode:'up',op:'reset'})
 assert.equal(summary(r).games.tool.timer.elapsed,0)
})
test('R522 only emotes travel in the ZIP. GIF bytes, tags, emoji and dimensions survive import',async t=>{
 const {engine,dir}=fixture(t)
 const [image]=pack.store(dir,[{bytes:gif,ext:'gif'}])
 const rows=[{value:image,key:'#牛',scale:64},{key:'🐑',value:'羊',scale:48}]
 const file=path.join(dir,'test.zip')
 fs.writeFileSync(file,pack.build(dir,rows))
 const z=new (require('adm-zip'))(file)
 assert.deepEqual(z.getEntries().map(x=>x.entryName).sort(),['emotes.json','images/0.gif'])
 const data=pack.parse(file)
 assert.deepEqual(data.files[0].bytes,gif)
 assert.equal(data.emotes[0].scale,64)
 assert.deepEqual(data.emotes[1],rows[1])
 const pick={showOpenDialog:async()=>({filePaths:[file]})}
 await assert.rejects(pack.command(engine,{op:'import',count:499},pick,null,()=>true),/500/)
 assert.equal(await pack.command(engine,{op:'import',count:0},pick,null,()=>false),undefined)
})
test('R522 invalid image, path escape and missing pack files are rejected before writing',t=>{
 const {dir}=fixture(t)
 assert.throws(()=>pack.store(dir,[{bytes:gif,ext:'png'}]))
 assert.throws(()=>pack.store(dir,[{bytes:gif,ext:'../file.gif'}]))
 assert.deepEqual(fs.readdirSync(path.join(dir,'assets')),[])
 for(const f of ['../bad.gif','images/1.gif']){
   const z=new (require('adm-zip'))(),file=path.join(dir,'bad.zip')
   z.addFile('emotes.json',Buffer.from(JSON.stringify({format:'aclive-emotes-1',rows:[{key:'#a',file:f}]})))
   z.writeZip(file)
   assert.throws(()=>pack.parse(file))
 }
})

test('R522 custom club icons reject incorrect formats, invalid sizes and account changes before writing',async t=>{
 const {engine,dir}=fixture(t)
 const {pickIcon,saveIcon}=require('./native/club-tools.cjs')
 const file=path.join(dir,'bad.png')
 const bridge={dialog:{showOpenDialog:async()=>({canceled:false,filePaths:[file]})}}
 fs.writeFileSync(file,gif)
 await assert.rejects(pickIcon(engine,bridge,null,()=>true),/格式不符/)
 fs.writeFileSync(file,Buffer.alloc(2097153))
 await assert.rejects(pickIcon(engine,bridge,null,()=>true),/2 MB/)
 assert.equal(await pickIcon(engine,bridge,null,()=>false),'')
 const test=Buffer.alloc(40)
 Buffer.from('89504e470d0a1a0a0000000d49484452','hex').copy(test)
 test.writeUInt32BE(129,16);test.writeUInt32BE(32,20)
 const url='data:image/png;base64,'+test.toString('base64')
 assert.throws(()=>saveIcon(engine,bridge,url,()=>true),/图标无法读取/)
 assert.throws(()=>saveIcon(engine,bridge,'data:image/png;base64,abc',()=>true),/图标无法读取/)
 assert.equal(saveIcon(engine,bridge,url,()=>false),'')
})
