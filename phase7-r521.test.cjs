'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const Zip=require('adm-zip'),{Studio,settings}=require('./native/engine.cjs')
const {portable,pack,unpack}=require('./native/backup.cjs')
const {plan,commit,manager,undo,scan}=require('./native/transition.cjs')
const {catalog,detect}=require('./native/discover.cjs')
const archive=require('./native/archive.cjs')
const builtin=path.resolve('tests/v1/public/applets')
const data=x=>Buffer.isBuffer(x)?x:Buffer.from(typeof x==='string'?x:JSON.stringify(x))
const old={common:{blackList:[{userID:112}],keywords:['测试词']}}
function fixture(t,profile=old){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'aclf-r521-')),file=path.join(root,'acfun-live-toolbox'),work=path.join(root,'v2')
 const open=()=>{const e=new Studio(work);e.switchOwner('811');return e}
 const e=open()
 const write=(name,value)=>{const f=path.join(file,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,data(value));return f}
 write('config.json',profile)
 const paths={homes:[root],archiveDirs:[[root,'桌面']]}
 const zip=(files,name='backup.zip')=>{
  const z=new Zip(),archive=path.join(root,name)
  for(const [key,value] of Object.entries(files))z.addFile(key,data(value))
  z.writeZip(archive)
  return {file:archive,mode:'zip'}
 }
 const preview=options=>plan({file,mode:'directory',current:portable(e),...options})
 const assets=()=>fs.readdirSync(path.join(e.dir,'assets'),{withFileTypes:true}).map(a=>a.name)
 t.after(()=>{if(path.dirname(root)===os.tmpdir()&&path.basename(root).startsWith('aclf-r521-'))fs.rmSync(root,{recursive:true,force:true})})
 return {root,file,e,open,write,paths,zip,preview,assets}
}
const photo={common:{...old.common,emojis:[{pattern:'桃',url:'/configFiles/images/桃.png'}]}}
test('迁移 · 只带公告时，允许覆盖也不重置会员抽奖和投票',t=>{
 const {e,preview,write}=fixture(t)
 const forms=structuredClone(e.config.forms)
 Object.assign(forms.draw,{memberScope:'min',tierId:'tier2',prize:'小礼物',follow:true})
 forms.vote.title='今晚去哪'
 e.update({forms})
 write('公告机器人.json',{period:45,content:'晚安'})
 const p=preview({overwrite:true})
 assert.equal(p.config.forms.notice.value,'晚安')
 assert.deepEqual(p.config.forms.draw,forms.draw)
 assert.deepEqual(p.config.forms.vote,forms.vote)
})
test('迁移 · 只接手一代实际填过的字段，保留二代非默认项和主播端的独立皮肤',t=>{
 const {e,preview,write}=fixture(t,{toolBox:{maxNum:51,filter:{types:[1000,1005]}}})
 e.update({local:{font:'本机字体',opacity:28,rows:25},forms:{draw:{prize:'已有奖品',memberScope:'active'}}})
 write('限时抽奖.json',{title:'一代奖品',keyword:'开开心心',countDown:3})
 const p=preview(),over=preview({overwrite:true})
 assert.equal(p.config.forms.draw.keyword,'开开心心')
 assert.equal(p.config.forms.draw.prize,'已有奖品')
 assert.equal(over.config.forms.draw.prize,'一代奖品')
 for(const v of [p,over]){
  assert.equal(v.config.forms.draw.memberScope,'active')
  assert.equal(v.config.local.rows,51)
  assert.equal(v.config.local.opacity,28)
  assert.equal(v.config.local.font,'本机字体')
 }
})
test('迁移 · 分类别补齐皮肤，保留已改弹幕样式，空模板不清空其他分类',t=>{
 const custom={widgets:[{value:{text:'改过'}}]},gift={widgets:[{value:{text:'礼物'}}]}
 const {e,preview}=fixture(t,{web:{settingOfType:{1000:{widgets:[]},1005:gift}},toolBox:{settingOfType:{}}})
 e.update({widgets:{1000:custom,1003:custom},toolWidgets:{1001:custom}})
 const p=preview(),q=preview({overwrite:true})
 assert.deepEqual(p.config.widgets[1000],custom)
 for(const v of [p,q]){
  assert.deepEqual(v.config.widgets[1005],gift)
  assert.deepEqual(v.config.widgets[1003],custom)
  assert.deepEqual(v.config.toolWidgets[1001],custom)
 }
})
test('迁移 · 只带目标和缺失文件时，不生成虚假的可合并历史',t=>{
 const {write,paths}=fixture(t)
 write('peach-goal.json',{config:{target:520}})
 write('peach-history.json',[])
 write('recordList.json','[ ]')
 assert.equal(detect(paths).rows[0].hasHistory,false)
})
test('迁移 · 自动和手动识别多层中文目录、Windows 大小写和同名不同路径的素材',t=>{
 const {preview,zip,paths}=fixture(t)
 const relative='移动备份/2026年/一代/'
 const source=zip({[relative+'CONFIG.JSON']:photo,[relative+'Images/桃.PNG']:'桃图片',[relative+'recordList.json']:[{liveID:'past'}],[relative+'selfDanmaku/config.json']:{}})
 const r=detect(paths).rows.find(x=>x.mode==='zip')
 assert(r?.hasHistory)
 const p=preview(source)
 assert.deepEqual(p.config.blocked,['112'])
 assert.deepEqual(p.media[0][1],data('桃图片'))
})
test('迁移 · 同一个 ZIP 包含两个平级账号时拒绝猜测，杜绝交叉读设置和统计',t=>{
 const {preview,zip,paths}=fixture(t)
 const source=zip({'甲/config.json':old,'乙/config.json':photo,'甲/peach-history.json':[{count:7,time:100}],'乙/recordList.json':[{liveID:'room-b'}]})
 assert(!detect(paths).rows.some(x=>x.mode==='zip'))
 assert.throws(()=>preview(source),/多份|多个/)
 assert.throws(()=>archive.decode(source.file,Zip),/多份|多个/)
})
test('迁移 · 可选的小程序文件损坏时，其他偏好仍有预览并明确提示跳过',t=>{
 const {preview,write}=fixture(t)
 write('公告机器人.json','{broken')
 const p=preview()
 assert(p.preview.notes.some(n=>/公告机器人/.test(n)))
 assert.deepEqual(p.config.blocked,['112'])
})
test('迁移 · 反复允许覆盖不再复制相同图片或重建未变的小程序',t=>{
 const {e,write,preview,assets}=fixture(t,photo)
 write('images/桃.png','图片')
 const a={overwrite:true,appsFile:builtin}
 commit(e,preview(a))
 const again=preview(a)
 assert.equal(again.preview.canApply,false)
 assert.deepEqual(again.config,e.config)
 write('images/桃.png','改过的图')
 const b=preview(a)
 assert(b.preview.canApply)
 assert.notEqual(b.config.emotes[0].value,e.config.emotes[0].value)
 commit(e,b)
 assert.equal(assets().length,2)
 undo(e)
 assert.equal(fs.readFileSync(path.join(e.dir,e.config.emotes[0].value),'utf8'),'图片')
})
test('迁移 · 本地小程序的偏好图片与内置工具共用一份，不修改组件代码',t=>{
 const {preview,write}=fixture(t)
 write('images/背景.png','背景')
 write('限时抽奖.json',{title:'福袋',backgroundImage:'/configFiles/images/背景.png'})
 const p=preview({appsFile:builtin})
 const app=p.config.applets.find(a=>a.folder==='lottery')
 assert.match(p.config.gameBg,/^\/assets\//)
 assert.equal(app.settings.backgroundImage,p.config.gameBg)
 assert.equal(p.media.length,1)
 assert.equal(app.main,fs.readFileSync(path.join(builtin,'lottery/index.vue'),'utf8').replace(/^\uFEFF/,''))
})
test('迁移 · 手选目录预览后修改抽奖、语音或配置，禁止提交旧预览',async t=>{
 const {e,file,write}=fixture(t,photo),m=manager()
 write('images/桃.png','原图')
 write('限时抽奖.json',{title:'礼物'})
 for(const [name,value] of [['限时抽奖.json',{title:'另一份礼物'}],['images/桃.png','替换后的图'],['config.json',old]]){
  const p=await m.preview(e,{file,mode:'directory'},()=>true)
  write(name,value)
  assert.throws(()=>m.apply(e,p.token),/变化|失效/)
  assert.deepEqual(e.config.blocked,[])
 }
})
test('迁移 · 磁盘拒写时素材和偏好均不残留，重开账号仍保持原设置',t=>{
 const {e,write,open,preview}=fixture(t,photo)
 e.update({words:['原词']})
 write('images/桃.png','图片')
 const original=portable(e)
 fs.mkdirSync(e.file('settings')+'.new')
 assert.throws(()=>commit(e,preview()))
 const failed=fs.readdirSync(e.dir).find(n=>n.startsWith('before-transition-failed-'))
 assert(failed)
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(e.dir,failed),'utf8')),JSON.parse(JSON.stringify({...original,owner:e.owner})))
 assert.equal(require('./native/transition.cjs').latestSnapshot(e.dir),undefined)
 assert.deepEqual(portable(e),original)
 assert.deepEqual(portable(open()),original)
 const assets=path.join(e.dir,'assets')
 assert(!fs.existsSync(assets)||!fs.readdirSync(assets).length)
})
test('迁移 · 统计被锁定时不写入本机计数、去重键和录像，解锁后可以重试',t=>{
 const {e,open}=fixture(t),now=Date.now(),before=archive.archive(e)
 fs.mkdirSync(e.file('history')+'.new')
 const source={history:[{sendTime:now,senderUserId:10,peachCount:7,dedupKey:'aa'}],records:[{liveID:'a'}]}
 assert.throws(()=>archive.merge(e,source))
 assert.deepEqual(archive.archive(e),before)
 assert.equal(e.seen.has('aa'),false)
 assert.equal(open().goal.getSnapshot().todayTotal,0)
 fs.rmdirSync(e.file('history')+'.new')
 archive.merge(e,source)
 assert.equal(open().goal.getSnapshot().todayTotal,7)
})
test('迁移 · 旧投桃记录不能被仅含日期和样式的目标文件清零，空记录不得凭空新增一天',t=>{
 const {e}=fixture(t),date=e.goal.getSnapshot().date
 archive.merge(e,{goal:{currentDate:date,config:{target:660}},history:[{time:Date.now(),count:13,uid:'9',key:'k'}]})
 assert.equal(e.goal.getSnapshot().todayTotal,13)
 assert.equal(e.goal.getSnapshot().todayTop[0].peachCount,13)
})

test('迁移 · 在三份文件的最后一次替换失败时，回滚已替换文件、计数和已复制的图片',t=>{
 const {e,open,write,preview}=fixture(t,photo)
 e.update({words:['保留']});e.goal.updateConfig({target:888})
 write('images/桃.png','新图');write('peach-goal.json',{config:{target:1200}})
 archive.merge(e,{records:[{liveID:'old'}]})
 const historyBackups=()=>fs.readdirSync(e.dir).filter(n=>n.startsWith('before-import-'))
 const snapshots=historyBackups()
 const before=portable(e),prior=archive.archive(e),prepared=preview({overwrite:true})
 const original=fs.renameSync
 let attempted=false
 fs.renameSync=(a,b)=>{
  if(b===e.file('peach-goal')&&a.endsWith('-peach-goal.json.stage')){
   attempted=true
   throw Object.assign(Error('模拟磁盘忙'),{code:'EBUSY'})
  }
  return original(a,b)
 }
 try{assert.throws(()=>commit(e,prepared,{history:[{time:Date.now(),name:'甲',count:5,key:'only-once'}]}),/保留/)}
 finally{fs.renameSync=original}
 assert(attempted)
 assert.deepEqual(historyBackups(),snapshots)
 for(const studio of [e,open()]){
  assert.deepEqual(portable(studio),before)
  assert.deepEqual(studio.meta.records,prior.records)
  assert.equal(studio.goal.getSnapshot().todayTotal,0)
  assert.equal(studio.seen.has('only-once'),false)
 }
 assert.deepEqual(fs.readdirSync(path.join(e.dir,'assets')),[])
 assert(!fs.readdirSync(e.dir).some(x=>x.startsWith('.import-')))
})
test('迁移 · 模拟断电重开，只撤销未完成批次，保留同账号上次有效文件',t=>{
 const {e,open}=fixture(t)
 e.update({words:['保留']})
 const id='773da035-0c4d-416a-b316-4e6d3ca07068'
 const flag=e.file('.import-pending')
 fs.copyFileSync(e.file('settings'),path.join(e.dir,'.import-'+id+'-settings.json'))
 fs.writeFileSync(e.file('settings'),data({words:['半完成']}))
 fs.writeFileSync(e.file('history'),data({records:[{liveId:'half'}]}))
 fs.writeFileSync(flag,data({id,original:[['settings.json',true],['history.json',false]]}))
 const reopened=open()
 assert.deepEqual(reopened.config.words,['保留'])
 assert.equal(reopened.meta.records.length,0)
 assert(!fs.existsSync(flag));assert(!fs.existsSync(e.file('history')))
 assert.deepEqual(open().config.words,['保留'])
})

test('迁移 · 合并开关和来源绑定，取消预览或临时进入直播状态时两部分均不落盘',async t=>{
 const {e,file,write}=fixture(t),m=manager()
 write('recordList.json',[{liveID:'test-A'}])
 const pick=()=>m.preview(e,{mode:'directory',file},()=>true)
 let r=await pick()
 assert(r.hasHistory)
 const merging=m.applyWithHistory(e,r.token,()=>{})
 m.clear()
 await assert.rejects(merging,/失效/)
 r=await pick()
 let times=0
 await assert.rejects(m.applyWithHistory(e,r.token,()=>{if(++times===2)throw Error('请先下播')}),/下播/)
 assert.equal(times,2)
 assert.equal(e.meta.records.length,0)
 assert.equal(e.config.blocked.length,0)
 r=await pick()
 await m.applyWithHistory(e,r.token,()=>{})
 assert.equal(e.meta.records[0].liveId,'test-A')
 assert.deepEqual(e.config.blocked,['112'])
 await assert.rejects(m.applyWithHistory(e,r.token,()=>{}),/失效/)
})
test('迁移 · 自动、手动、系统备份三条路径对同一旧 ZIP 给出相同的偏好和素材',async t=>{
 const {preview,zip,e}=fixture(t)
 const f=zip({'一代/config.json':photo,'一代/images/桃.png':'桃子','一代/applets/限时抽奖.json':{keyword:'幸运',title:'礼物',countDown:2},'一代/peach-goal.json':{config:{target:1980}}})
 const v=preview({...f,overwrite:true,web:true}),current=portable(e)
 const auto=await scan({...f,automatic:true,overwrite:true,web:true,current})
 const system=await scan({file:f.file,mode:'restoreZip',current})
 for(const x of [auto,system]){
  // Worker messaging rebuilds null-prototype dictionaries as ordinary objects.
  assert.equal(JSON.stringify(x.config),JSON.stringify(v.config))
  assert.deepEqual(settings(x.config),v.config)
  assert.deepEqual(x.goal,v.goal)
  assert.equal(x.config.forms.draw.seconds,120)
  assert.equal(x.media.length,1)
  assert.equal(x.media[0][0],v.media[0][0])
 }
 assert(!fs.existsSync(path.join(e.dir,'assets')))
})
test('迁移 · 换电脑后 ZIP 恢复只读同一备份的 assets 子目录，不拿同名图片顶替',async t=>{
 const {e,zip}=fixture(t),id='ba43521a-88c4-4baf-bc64-22b9f5b76aa0.png'
 const input={...portable(e),config:{...e.config,background:'/assets/'+id}}
 const f=zip({'config.json':input,['extra/'+id]:'错误图片'})
 await assert.rejects(scan({file:f.file,mode:'restoreZip',current:portable(e)}),/不完整/)
 const valid=zip({'config.json':input,['extra/'+id]:'错误图片',['assets/'+id]:'正确图片'},'有素材.zip')
 const p=await scan({file:valid.file,mode:'restoreZip',current:portable(e)})
 assert.equal(p.media.length,1)
 assert.equal(Buffer.from(p.media[0][1]).toString(),'正确图片')
 assert(!fs.existsSync(path.join(e.dir,'assets')))
 commit(e,p)
 assert.equal(fs.readFileSync(path.join(e.dir,e.config.background),'utf8'),'正确图片')
})
test('迁移 · 强制覆盖也不能让导入失败的快照抢走最近一次成功迁移的恢复入口',t=>{
 const {e,write,preview}=fixture(t)
 const original=portable(e)
 commit(e,preview())
 write('config.json',{common:{keywords:['再次导入']}})
 fs.mkdirSync(e.file('settings')+'.new')
 assert.throws(()=>commit(e,preview({overwrite:true})))
 fs.rmdirSync(e.file('settings')+'.new')
 undo(e)
 assert.deepEqual(portable(e),original)
})
test('迁移 · 旧 JSON 的手动输入与界面一致，零音量、关闭过滤、空词和损坏名单条目不影响其他偏好',async t=>{
 const {e}=fixture(t)
 const input={toolBox:{robotSetting:{volume:0,ignoreOwner:false},filter:{open:false,types:[1000]}},
  common:{keywords:[null,{key:'无效'},'重复','重复',{keyword:'另一个'}],emojis:[null,{pattern:'甲',url:'内置'}],blackList:[null,{uid:481},'不合法']}}
 const p=await scan({mode:'restoreJson',json:input,current:portable(e)})
 assert.equal(p.config.volume,0);assert.equal(p.config.ignoreSelf,false);assert.equal(p.config.local.filter,false)
 assert.equal(p.config.local.showPeach,false)
 assert.deepEqual(p.config.words,['重复','另一个'])
 assert.deepEqual(p.config.blocked,['481'])
 assert.equal(p.config.emotes.length,1)
 assert.equal(p.config.voiceMode,e.config.voiceMode)
})
test('迁移 · 多个本地素材和未使用的大文件不拖累只合并统计的流程',async t=>{
 const {file,write,preview}=fixture(t,photo)
 const large=write('images/旧缓存.gif',Buffer.from('image'))
 fs.truncateSync(large,26*1024*1024)
 write('images/桃.png',Buffer.from('picture'))
 write('peach-history.json',[{sendTime:Date.now(),peachCount:5,dedupKey:'saved'}])
 const raw=await scan({mode:'statistics',selected:{file,mode:'directory'}})
 assert.equal(raw.history.length,1)
 const p=preview()
 assert.equal(p.media.length,1)
})
test('迁移 · 不恢复一代的测试投桃，历史合并不补发桃友会身份或欢迎语',t=>{
 const {e,open}=fixture(t)
 const when=Date.now(),row={sendTime:when,senderUserId:811,peachCount:520}
 const previous=archive.archive(e)
 archive.merge(e,{history:[{...row,dedupKey:'test:1'},{...row,dedupKey:'test-no-prefix',isTest:true}]})
 assert.deepEqual(archive.archive(e),previous)
 archive.merge(e,{history:[{...row,dedupKey:'paid-once'}]})
 const again=open()
 assert.equal(again.goal.getLiveSnapshot().todayTotal,520)
 again.receive({event_type:'gift',room_id:'811',user_id:'811',ts:when,raw:{peachSource:'homepage_gift_message',count:520,messageKey:'paid-once'}})
 assert.equal(again.goal.getLiveSnapshot().todayTotal,520)
 assert.equal(again.meta.history.length,1)
 assert.equal(again.config.club.enabled,false)
 assert.equal(again.cards.length,0)
 assert.equal(again.lines.length,0)
})
test('迁移 · 已有目标和礼物开关不随偏好覆盖，主账号统计与另一个账号及游客隔离',async t=>{
 const {e,write,preview}=fixture(t,{...old,web:{filter:{types:[1000]}},toolBox:{filter:{types:[1000,1005]}}})
 e.goal.updateConfig({target:1980})
 write('peach-goal.json',{config:{target:1314,showPercent:false}})
 const p=preview()
 assert.equal(p.goal.showPercent,false)
 assert.equal(p.goal.target,undefined)
 commit(e,p)
 assert(!e.config.showPeach)
 assert(e.config.local.showPeach)
 e.switchOwner('900')
 assert.equal(e.config.blocked.length,0);assert.throws(()=>undo(e),/暂无/)
 e.switchOwner('')
 assert.equal(e.config.blocked.length,0);assert.throws(()=>undo(e),/暂无/)
 e.switchOwner('811')
 assert.equal(e.goal.getLiveSnapshot().config.target,1980)
 assert.deepEqual(e.config.blocked,['112'])
 undo(e)
 assert.equal(e.config.blocked.length,0)
})


test('迁移 · 保留二代已有表情，补齐不同名表情和歌单，重导不重复',t=>{
 const {e,write,preview}=fixture(t,{common:{emojis:[{pattern:'猫',url:'一代猫'},{pattern:'羊',url:'/configFiles/images/羊(2).png'}]}})
 e.update({emotes:[{key:'猫',value:'二代猫'}],playlist:[{title:'原来',id:'1'}]})
 write('images/羊(2).png','新图')
 write('弹幕点歌台.json',{songList:[{name:'保留本机',id:1},{id:2,name:'第二首'}]})
 const p=preview()
 assert.deepEqual(p.config.playlist.map(x=>x.title),['原来','第二首'])
 assert.deepEqual(p.config.emotes.map(x=>x.key),['猫','羊'])
 assert.equal(p.config.emotes[0].value,'二代猫')
 assert.match(p.config.emotes[1].value,/^\/assets\//)
 commit(e,p)
 assert.equal(preview().preview.canApply,false)
})
test('迁移 · 漏选可信网页后补选，未改动的同一模板可以补回网页，无需打开全局覆盖',t=>{
 const style={widgets:[{value:{color:'#000'}}],advHtml:'<b>测试</b>',advCss:'b{font-size:12px}'}
 const {e,preview}=fixture(t,{web:{settingOfType:{1000:style}}})
 commit(e,preview())
 assert(!e.config.widgets[1000].advHtml)
 const p=preview({web:true})
 assert.equal(p.config.widgets[1000].advHtml,style.advHtml)
 assert(p.preview.canApply)
})
test('迁移 · 单条损坏的超级聊不妨碍其余合法门槛、名单和样式',t=>{
 const {preview}=fixture(t,{common:{...old.common,superChat:{enable:true,rules:[
  null,{triggerValue:5,listDuration:30000},{triggerValue:5,listDuration:60000},{triggerValue:-3,listDuration:0}
 ]}}})
 const p=preview()
 assert.deepEqual(p.config.blocked,['112'])
 assert.deepEqual(p.config.rules.map(x=>[x.min,x.seconds]),[[5,30]])
 assert(p.preview.notes.some(n=>n.includes('超级聊')))
})

test('场次 · 单独追加录像不打断直播，不重写投桃进度，混合统计仍等下播',t=>{
 const {e}=fixture(t)
 e.stream('active',true,'模拟进行中')
 e.goal.setTodayTotal(41)
 const before=e.goal.exportArchive(),stat=fs.statSync(e.file('peach-goal'),{bigint:true})
 const result=archive.merge(e,{records:[null,{liveID:'active'},{liveID:'past'},{liveId:'past'}]})
 assert.match(result,/已合并 1 条录像/)
 assert.equal(e.meta.records.length,2)
 assert.equal(e.meta.records[0].liveId,'active')
 assert.deepEqual(e.goal.exportArchive(),before)
 assert.equal(fs.statSync(e.file('peach-goal'),{bigint:true}).mtimeNs,stat.mtimeNs)
 assert.throws(()=>archive.merge(e,{history:[{count:9,time:Date.now()}],records:[{liveId:'invalid'}]}),/下播/)
 assert.equal(e.meta.records.length,2)
 assert.equal(e.goal.getLiveSnapshot().todayTotal,41)
 e.stream('active',false)
})
test('统计 · 老记录很多时，保留本机历史、限制明细长度并报告实际跳过数量',t=>{
 const {e,open}=fixture(t)
 const day=new Date();day.setHours(0,1,0,0)
 const now=day.getTime()
 const rows=Array.from({length:2400},(_,i)=>({key:'historic-'+i,time:now-i,uid:'91',count:1}))
 archive.merge(e,{history:[{key:'local-keep',time:now-3000,uid:'92',count:10}]})
 const result=archive.merge(e,{history:rows,records:Array.from({length:1010},(_,i)=>({liveId:'v-'+i}))})
 assert.match(result,/上限/)
 const again=open()
 for(const studio of [e,again]){
  assert.equal(studio.meta.history.length,2000)
  assert.equal(studio.meta.records.length,1000)
  assert(studio.meta.history.some(x=>x.key==='local-keep'))
  assert(studio.seen.has('local-keep'))
  assert.equal(studio.goal.getLiveSnapshot().todayTotal,10)
 }
 archive.merge(again,{history:rows})
 assert.equal(again.meta.history.length,2000)
 assert.equal(again.goal.getLiveSnapshot().todayTotal,10)
})

test('统计 · 解压后仅有录像时只显示确实新增的内容',t=>{
 const {e}=fixture(t)
 const source={history:[],records:[{liveId:'zip-only-record'}]}
 assert.equal(archive.merge(e,source),'已合并 1 条录像')
 assert.equal(archive.merge(e,source),'没有需要新增的统计或录像')
})

test('迁移 · 没来得及写入恢复清单就意外退出，再打开不被残留临时文件卡住',t=>{
 const {e,open,preview}=fixture(t)
 e.update({words:['原资料']})
 const abandoned=[e.file('settings')+'.new',e.file('history')+'.new',e.file('peach-goal')+'.tmp']
 for(const name of abandoned)fs.writeFileSync(name,'{"未写完":')
 const reopened=open()
 commit(reopened,preview(),{history:[{key:'one',time:Date.now(),count:27}]})
 const next=open()
 assert(next.config.words.includes('测试词'))
 assert(next.config.words.includes('原资料'))
 assert.equal(next.goal.getLiveSnapshot().todayTotal,27)
 assert.equal(next.meta.history.length,1)
 for(const name of abandoned)assert.equal(fs.readFileSync(name,'utf8'),'{"未写完":')
 assert.equal(fs.readdirSync(next.dir).filter(n=>n.startsWith('.import-')).length,0)
})

test('迁移 · 上一批未完成时，撤回仍指向最后一次成功导入前的设置',t=>{
 const {e,open,preview}=fixture(t)
 e.update({words:['第一个版本']})
 const first=portable(e)
 const ok=commit(e,preview())
 const prior=portable(e)
 const id='87f1a23f-6caa-4b00-a6b2-1e042da676bb',at=Date.now()+5000
 const saved=path.join(e.dir,'.import-'+id+'-settings.json')
 fs.copyFileSync(e.file('settings'),saved)
 fs.writeFileSync(e.file('settings'),data({words:['不完整的版本']}))
 fs.writeFileSync(e.file('settings')+'.new','原来的草稿')
 fs.writeFileSync(path.join(e.dir,'before-transition-'+at+'-'+id+'.json'),data({...prior,owner:e.owner}))
 fs.writeFileSync(e.file('.import-pending'),data({v:2,id,undoAt:at,original:[['settings.json',true]]}))
 const again=open()
 assert.deepEqual(portable(again),prior)
 assert.equal(require('./native/transition.cjs').latestSnapshot(e.dir),ok)
 assert.equal(fs.readFileSync(e.file('settings')+'.new','utf8'),'原来的草稿')
 undo(again)
 assert.deepEqual(portable(open()),first)
})

test('迁移 · 重开混合完成的批次，已替换的回退，尚在临时文件中的不覆盖原资料',t=>{
 const {e,open}=fixture(t)
 e.update({words:['上次的设置']})
 archive.merge(e,{records:[{liveId:'still-here'}]})
 const id='3763b418-6ac2-45c9-8cde-c846b82120a6'
 const saved=name=>path.join(e.dir,'.import-'+id+'-'+name+'.json')
 for(const name of ['settings','history'])fs.copyFileSync(e.file(name),saved(name))
 fs.writeFileSync(e.file('settings'),data({words:['半完成']}))
 fs.writeFileSync(saved('history')+'.stage',data({records:[]}))
 // If a staged file has never been promoted, a recovery copy is not needed.
 fs.unlinkSync(saved('history'))
 fs.writeFileSync(e.file('.import-pending'),data({v:2,id,original:[['settings.json',true],['history.json',true]]}))
 const reopened=open()
 assert.deepEqual(reopened.config.words,['上次的设置'])
 assert.equal(reopened.meta.records[0].liveId,'still-here')
 assert(!reopened.blockedFiles.size)
 assert(!fs.readdirSync(e.dir).some(n=>n.startsWith('.import-')))
})

