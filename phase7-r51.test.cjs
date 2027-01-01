'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {Studio,settings,types}=require('./native/engine.cjs')
const {migrate}=require('./native/services.cjs')
const {fields}=require('./native/parity.cjs')
const {cleanClub,clubDefaults,memberWelcome,welcomeSample,welcomeLineProblem,ruleKey,checkWelcome}=require('./native/lib/club')
const {displayChannel,canShowPeach,isPeachEvent}=require('./native/distribution.cjs')
const split=(gift,peach,filter=true)=>({visible:gift?['gift','danmaku']:['danmaku'],showPeach:peach,filter})
const owner='123123'
function rehearsal(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ac-r51-')),messages=[]
 const s=new Studio(dir,(type,body)=>messages.push({type,body}))
 s.switchOwner(owner)
 let n=0
 t.after(()=>{s.club.close();s.goal.retryWrite(true);fs.rmSync(dir,{recursive:true,force:true,maxRetries:4})})
 const event=(raw,id='91',kind='gift',name='小满')=>s.receive({event_type:kind,room_id:owner,user_id:id,user_name:name,ts:Date.now(),raw:{messageKey:'event-'+ ++n,...raw}})
 const gift=(id,price=66)=>event({count:1,value:price*1000,giftDetail:{giftID:45,giftName:'玫瑰',payWalletType:1}},id)
 const peach=(id,count=520,key)=>event({count,peachSource:'homepage_gift_message',...(key?{messageKey:key}:{})},id)
 const enter=(id,name)=>event({},id,'enter',name)
 return {dir,s,messages,gift,peach,enter}
}
test('R5.1 built-in welcome presets are preserved and custom words use one substitution pass',()=>{
 const old=cleanClub({phrase:'fun'})
 const [a,b]=old.tiers
 assert.equal(memberWelcome(old,a,'小满',1),'桃友 小满 来串门啦！')
 const custom=cleanClub({...old,customWelcome:true,welcomeMessage:'欢迎【昵称】！',welcomeOverrides:[{id:b.id,text:'【昵称】 · 【等级】第【连续月数】月'}]})
 assert.equal(memberWelcome(custom,b,'小满',3),'小满 · 桃侠第3月')
 assert.equal(memberWelcome(custom,a,'【等级】',1),'欢迎【等级】！')
 assert.equal(memberWelcome(custom,b,'\u202e \n',0),'观众 · 桃侠第1月')
 assert.equal(ruleKey(old),ruleKey(custom))
 const changed=cleanClub({...custom,tiers:custom.tiers.map(t=>t===custom.tiers[1]?{...t,name:'花神'}:t)})
 assert.equal(memberWelcome(changed,changed.tiers[1],'小满',5),'小满 · 花神第5月')
 const removed=cleanClub({...custom,tiers:custom.tiers.slice(0,1)})
 assert.deepEqual(removed.welcomeOverrides,[])
})
test('R5.1 validate empty, controls, overlong text and duplicate overrides without breaking Unicode',()=>{
 for(const v of ['',null,34,{},'\u2068反向','a\nb','\ud800','\u200b','🐑'.repeat(61)]){
  assert(welcomeLineProblem(v))
  assert.throws(()=>cleanClub({customWelcome:true,welcomeMessage:v}))
 }
 assert.equal(welcomeLineProblem('🐑'.repeat(60)),'')
 const o={id:'spring',text:'欢迎回家'}
 assert.throws(()=>cleanClub({welcomeOverrides:[o,o]}))
 assert.throws(()=>cleanClub({welcomeOverrides:[null]}))
 assert.throws(()=>cleanClub({customWelcome:true,welcomeOverrides:[{...o,text:' '}]}),/桃友/)
 const c=cleanClub({customWelcome:true,welcomeMessage:'【昵称】'.repeat(15)})
 const long=memberWelcome(c,c.tiers[0],'👩‍🚀'.repeat(10),1)
 assert.equal(long,'👩‍🚀'.repeat(95)+'…')
 assert.equal(checkWelcome({...c,welcome:'off',welcomeMessage:''}),'')
 assert.equal(cleanClub({customWelcome:false,welcomeMessage:''}).welcomeMessage,welcomeSample)
})
test('R5.1 read-time repair keeps tiers and settings, rejecting corrupt edits on save',()=>{
 const old=clubDefaults()
 old.enabled=true;old.tiers[0].name='小桃花';old.tiers[0].p=123
 const broken={club:{...old,customWelcome:true,welcomeMessage:'\u2028'},showPeach:false}
 assert.throws(()=>settings(broken))
 const c=settings(broken,{fromDisk:true})
 assert.equal(c.club.tiers[0].name,'小桃花');assert.equal(c.club.tiers[0].p,123)
 assert(c.club.enabled&&!c.club.customWelcome&&!c.showPeach)
})
test('R5.1 custom welcome survives account reload, respects opt-out and keeps personal copy out of the ledger export',t=>{
 const {s,messages,peach,enter}=rehearsal(t)
 s.update({club:{...s.config.club,enabled:true,welcome:'each',customWelcome:true,welcomeMessage:'通用问候【昵称】',welcomeOverrides:[{id:'valor',text:'花间专用【等级】【昵称】'}]}})
 peach('91',1314);peach('92',520)
 const encoded=require('./native/club-transfer.cjs').encode(s).buffer.toString('utf8')
 assert.doesNotMatch(encoded,/花间专用|通用问候|welcomeMessage|welcomeOverrides/)
 s.switchOwner('124124');assert(!s.config.club.customWelcome);s.switchOwner(owner)
 enter('91','小满');enter('92','立夏')
 const welcomes=()=>messages.filter(e=>e.type==='clubHost'&&e.body.kind==='welcome').map(e=>e.body.body)
 assert.deepEqual(welcomes(),['花间专用桃侠小满','通用问候立夏'])
 assert.deepEqual(s.publicData().club.banners.map(x=>x.body),welcomes())
 s.update({club:{...s.config.club,welcome:'off'}})
 enter('91');assert.equal(welcomes().length,2)
})
test('R5.1 both switches default on; v1, old R5 and portable settings keep previous visibility per destination',()=>{
 const c=settings({})
 assert(c.showPeach&&c.visible.includes('gift'));assert(fields.includes('showPeach'));assert(!('peach' in types))
 for(const gift of [false,true]){
  const legacy={visible:gift?['gift']:[],local:{visible:gift?[]:['gift']}}
  const read=settings(legacy)
  assert.equal(read.showPeach,gift);assert.equal(read.local.showPeach,!gift)
  const older=migrate({format:'aclive-native-1',config:legacy},{...c,showPeach:!gift}).config
  assert.equal(older.showPeach,gift)
  const v1=settings(migrate({web:{filter:{types:gift?[1005]:[1000]}},toolBox:{filter:{types:gift?[1000]:['1005']}}},c).config)
  assert.equal(v1.showPeach,gift);assert.equal(v1.local.showPeach,!gift)
  const custom=settings({...split(!gift,gift),local:split(gift,!gift)})
  assert.equal(custom.showPeach,gift);assert.equal(custom.local.showPeach,!gift)
 }
})
test('R5.1 display matrix on both ends remains independent with global filtering on or off',t=>{
 const {s}=rehearsal(t)
 for(let i=0;i<64;i++){
  const [g,p,lg,lp,wf,lf]=[1,2,4,8,16,32].map(n=>!!(i&n))
  s.update({...split(g,p,wf),local:split(lg,lp,lf),enabled:false})
  s.lines=[];s.localLines=[]
  s.rehearse('gift');s.rehearse('peach')
  for(const [local,gift,peach] of [[false,g,p],[true,lg,lp]]){
   const rows=s.displayLines(local)
   assert.deepEqual(rows.map(x=>x.peach),[...(gift?[false]:[]),...(peach?[true]:[])],'case '+i+' local='+local)
  }
 }
 assert.equal(s.goal.getLiveSnapshot().todayRealCount,0)
 s.switchOwner('');s.switchOwner(owner)
 assert.equal(s.config.local.showPeach,true)
})
test('R5.1 hiding messages leaves accounting, membership, ordinary gift cards and dedup intact',t=>{
 const {s,peach,gift,messages}=rehearsal(t)
 s.update({...split(true,false),local:split(false,true),club:{...s.config.club,enabled:true,cheer:true}})
 const visible=[];s.onVisible=x=>visible.push(x.peach)
 peach('91',520,'same');peach('91',520,'same');gift('92',66)
 assert.equal(s.meta.history.length,1);assert.equal(s.goal.getLiveSnapshot().todayRealCount,520)
 assert.equal(s.club.member('91').tier.id,'spring')
 assert(messages.some(x=>x.type==='clubHost'&&x.body.kind==='cheer'))
 assert.equal(s.publicData().club,undefined)
 assert.deepEqual(visible,[false]);assert.deepEqual(s.lines.map(x=>x.peach),[false])
 assert.deepEqual(s.localLines.map(x=>x.peach),[true]);assert.equal(s.cards.length,2)
 s.update({...split(false,true),local:split(true,false)})
 assert.equal(s.lines.length,0);assert.equal(s.localLines.length,0)
 peach('93',10);gift('94');assert.deepEqual(visible,[false,true])
 assert.deepEqual(s.localLines.map(x=>x.peach),[false])
 assert.equal(s.goal.getLiveSnapshot().todayRealCount,530)
})
test('R530 公开版和内测版支持同样的投桃，旧版和未知渠道不自动改变，设置导入不能覆盖发行模式',()=>{
 const status=require('./release-status.json'),pkg=require('./package.json')
 assert.equal(displayChannel(pkg,status,[]),'public')
 assert.equal(displayChannel(pkg,status,['--public-preview']),'public')
 assert.equal(displayChannel(pkg,{...status,publicationAuthorized:false},['--internal']),'internal')
 if(status.publicationAuthorized)assert.throws(()=>displayChannel(pkg,status,['--internal']))
 assert.throws(()=>displayChannel(pkg,status,['--internal','--public-preview']))
 assert.throws(()=>displayChannel(pkg,{...status,publicationAuthorized:true},['--internal']))
 assert.equal(displayChannel(pkg,status,['--public']),'public')
 assert.equal(displayChannel(pkg,status,['--host-only']),'host-only')
 assert.throws(()=>displayChannel(pkg,status,['--host-only','--public']))
 for(const displayChannel of ['public','internal'])assert(canShowPeach({...pkg,displayChannel}))
 for(const p of [{},{...pkg,displayChannel:'host-only'},{...pkg,version:'2.10.2-internal.1',displayChannel:'public'},{...pkg,displayChannel:'future'},{...pkg,displayChannel:'internal',version:'3.0.0'},{...pkg,private:false}])assert(!canShowPeach(p,status))
 assert.equal(settings({audiencePeach:true,displayChannel:'internal'}).audiencePeach,undefined)
 assert.equal(settings({audiencePeach:true,displayChannel:'internal'}).displayChannel,undefined)
 for(const raw of [{giftDetail:{giftID:999001}},{giftName:'主页桃子'},{peachSource:'homepage_gift_message'}])assert(isPeachEvent({event_type:'gift',raw}))
 assert(!isPeachEvent({event_type:'danmaku',content:'投桃',raw:{giftID:999001}}))
 assert(!isPeachEvent({event_type:'gift',raw:{giftDetail:{giftID:123,giftName:'桃花'}}}))
})

