'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const os=require('node:os'),fs=require('node:fs'),path=require('node:path')
const {Studio}=require('./native/engine.cjs')
const {request}=require('./native/requests.cjs')
const {mediaController}=require('./native/music-client.cjs')
function setup(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'acl-music-'))
 const e=new Studio(root)
 e.switchOwner('1098')
 e.config.songCooldown=0
 e.game('accept',{enabled:true})
 t.after(()=>{e.songDesk.close();e.club?.close();fs.rmSync(root,{recursive:true,force:true})})
 const dir=path.join(root,'静音素材')
 const place=name=>{
  const file=path.join(dir,name)
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,Buffer.alloc(16))
  return file
 }
 const dialog={showOpenDialog:async()=>({filePaths:[dir],canceled:false})}
 const exec=(op,fields={})=>e.songDesk.local.command({op,...fields},dialog,null,()=>true)
 const scan=(...names)=>{names.forEach(place);return exec('choose')}
 const library=()=>e.songDesk.library()
 return {e,dir,scan,library,exec,place}
}
test('R525 扫描后现有个人曲库和两个模式的等待队列都有音频关联，个人曲库按需导入',async t=>{
 const {e,scan,exec,library,dir}=setup(t)
 e.songDesk.command('manual',{title:'逐月',artist:'小桃'})
 e.game('addSong',{title:'逐月'})
 const music=e.games.songs[0]
 e.game('songMode',{mode:'sing'})
 e.game('addSong',{title:'逐月 · 小桃'})
 const sing=e.games.songs[0]
 await scan('小桃 - 逐月.flac','伴奏/小桃 - 逐月.wav','冬夜.mp3','冬夜 (伴奏).ogg')
 const list=library()
 assert.equal(list.length,1)
 for(const o of [list[0],music,sing]){
  assert.ok(o.localSong&&o.localBacking&&o.localSong!==o.localBacking)
  assert.equal(o.localBacking,sing.localBacking)
 }
 const result=await exec('import')
 assert.equal(result.added,1)
 assert.equal((await exec('import')).added,0)
 assert.deepEqual(library().map(x=>x.fresh),[false,true])
 const file=await exec('play',{songId:sing.id,id:sing.localBacking,kind:'backing'})
 assert.equal(require('node:url').fileURLToPath(file),path.join(dir,'伴奏','小桃 - 逐月.wav'))
 assert(!JSON.stringify(e.games).includes('静音素材'))
 await exec('clear')
 assert.equal(library().length,2);assert(fs.existsSync(path.join(dir,'冬夜.mp3')))
 for(const row of [music,sing])assert.ok(!row.localSong&&!row.localBacking)
})
test('R525 曲库的唯一歌手可以区分同名曲，有多个版本时手选，不暴露根目录',async t=>{
 const {e,scan,dir}=setup(t)
 e.songDesk.command('manual',{title:'春',artist:'小桃'})
 const {tracks}=await scan('小桃 - 春.mp3','小夏 - 春.mp3','甲/盛夏.ogg','乙/盛夏.ogg')
 e.game('addSong',{title:'春'})
 assert.equal(e.games.songs[0].localSong,tracks.find(x=>x.artist==='小桃').id)
 e.songDesk.command('manual',{title:'春',artist:'小夏'})
 assert(!e.games.songs[0].localSong)
 e.game('addSong',{title:'盛夏'})
 const row=e.games.songs.find(s=>s.title==='盛夏')
 assert(!row.localSong)
 const options=tracks.filter(x=>x.title==='盛夏')
 assert.equal(new Set(options.map(x=>x.hint)).size,2)
 assert(!JSON.stringify(options).includes(dir))
 for(const t of options){
  e.game('addSong',{title:'伪造歌名',localChoice:t.id})
  assert.equal(e.games.songs.length,2)
  assert.equal(row.localSong,t.id)
 }
 assert.throws(()=>e.game('addSong',{localChoice:'bad-id'}))
})
test('R525 文件和队列标识相互校验，已跳过、已移动、切换账号后不允许再播放',async t=>{
 const {e,scan,dir,exec}=setup(t)
 await scan('甲.wav','乙.wav','甲 (伴奏).wav')
 e.game('addSong',{title:'甲'})
 const s=e.games.songs[0]
 const info={id:s.localSong,songId:s.id,kind:'song'}
 await assert.rejects(exec('play',{...info,kind:'backing'}))
 await assert.rejects(exec('play',{...info,songId:'不存在'}))
 assert.throws(()=>e.game('song',{id:s.id,op:'播放',localId:s.localBacking,kind:'song'}))
 const local=e.songDesk.local
 e.switchOwner('2099')
 assert.equal((await exec('summary')).count,0)
 await assert.rejects(local.command({...info,op:'play'},null,null,()=>false))
 e.switchOwner('1098')
 assert.equal((await exec('summary')).count,3)
 assert.match(await exec('play',info),/^file:\/\/\//)
 fs.renameSync(path.join(dir,'甲.wav'),path.join(dir,'甲-改名.wav'))
 await assert.rejects(exec('play',info),/移动/)
 e.game('song',{id:s.id,op:'跳过'})
 await assert.rejects(exec('play',info),/状态/)
})
test('R525 游客点歌优先使用本地原唱，跳过在线接口，丢失文件不扣券',async t=>{
 const {e,scan,dir}=setup(t)
 await scan('春光.wav','夏天.mp3')
 Object.assign(e.config,{songAuto:true,songApi:'https://example.invalid',songPrice:3})
 e.credits.set('25',9)
 const signals=[],calls=[]
 e.signal=(type)=>signals.push(type)
 const send=q=>request(e,{uid:'25',name:'测试'},['','点歌',q],(...args)=>{calls.push(args);throw Error('no network')})
 await send('春光')
 assert.ok(e.games.songs[0].localSong)
 assert.equal(e.credits.get('25'),6)
 assert.ok(signals.includes('autoplay'))
 fs.unlinkSync(path.join(dir,'夏天.mp3'))
 await send('夏天')
 assert.equal(e.credits.get('25'),6)
 assert.deepEqual(calls,[]);assert.equal(e.games.songs.length,1)
 assert.match(e.games.result,/未扣/)
})
test('R525 选择文件夹过程中取消、切换用户或解除关联，旧扫描不会覆盖新状态',async t=>{
 const {e,scan,exec,dir}=setup(t)
 await scan('测试.wav')
 const local=e.songDesk.local
 await local.command({op:'choose'},{showOpenDialog:async()=>({canceled:true})},null,()=>true)
 assert.equal((await exec('summary')).count,1)
 let finish
 const before=local.command({op:'choose'},{showOpenDialog:()=>new Promise(r=>{finish=r})},null,()=>true)
 await exec('clear')
 finish({filePaths:[dir]})
 await assert.rejects(before)
 assert.equal((await exec('summary')).count,0)
})
test('R525 只允许显式检测过且支持该操作的播放器，不接管其他会话',async()=>{
 const calls=[],allowed=()=>true
 const ctl=mediaController(async(op,key)=>{
  calls.push([op,key])
  return {players:{browser:{play:true},qq:{play:true,token:'no'},netease:{pause:true}},accepted:op!=='detect'}
 })
 const run=(op,client='qq',epoch=2)=>ctl({op,client,epoch},allowed)
 await assert.rejects(run('play'))
 const {players}=await run('detect')
 assert.deepEqual(Object.keys(players).sort(),['netease','qq'])
 assert.ok(!('token' in players.qq))
 await assert.rejects(run('play','browser'));await assert.rejects(run('next'))
 await assert.rejects(run('play','qq',3))
 await assert.rejects(ctl({op:'pause',client:'netease',epoch:2},()=>false))
 assert.equal((await run('play')).accepted,true)
 assert.equal((await run('pause','netease')).accepted,true)
 assert.deepEqual(calls,[['detect',''],['play','qq'],['pause','netease']])
})
test('R525 媒体检测并发防抖，失效回包不能控制播放器',async()=>{
 let resolve
 const ctl=mediaController(()=>new Promise(r=>{resolve=r}))
 let valid=true
 const first=ctl({op:'detect',epoch:1},()=>valid)
 await assert.rejects(ctl({op:'detect',epoch:1},()=>true),/连接/)
 valid=false
 resolve({players:{qq:{play:true}}})
 assert.equal(await first,undefined)
 await assert.rejects(ctl({op:'play',client:'qq',epoch:1},()=>true),/检测/)
})

test('R525 同名不同歌手在队列里选版本，不改点歌人，不另加一行或自动播放',async t=>{
 const {e,exec,scan}=setup(t)
 await scan('小桃 - 北风.wav','小夏 - 北风.wav','小夏 - 北风 (伴奏).wav','别的歌.mp3')
 Object.assign(e.config,{songApi:'https://example.invalid',songAuto:true})
 let external=0,autoplay=0
 e.signal=k=>{if(k==='autoplay')autoplay++}
 await request(e,{uid:'22',name:'桃子'},['','点歌','北风'],async()=>{external++;return []})
 const song=e.games.songs[0]
 assert(song.localAmbiguous&&!song.localSong)
 const versions=await exec('versions',{songId:song.id})
 assert.equal(versions.length,3)
 const other=(await exec('summary')).tracks.find(x=>x.title==='别的歌')
 assert.throws(()=>e.game('localVersion',{songId:song.id,id:other.id}))
 const pick=versions.find(x=>x.artist==='小夏'&&x.kind==='song')
 e.game('localVersion',{songId:song.id,id:pick.id})
 assert.equal(song.localSong,pick.id);assert(song.localBacking&&!song.localAmbiguous)
 assert.deepEqual(song.uids,['22'])
 assert.equal(e.games.songs.length,1)
 assert.equal(external+autoplay,0)
 assert(!e.games.playing)
 e.game('song',{id:song.id,op:'播放'})
 assert.throws(()=>e.game('localVersion',{songId:song.id,id:pick.id}))
})
test('R525 同名的原唱与伴奏如果署名不同，不能把两个版本凑在一起',async t=>{
 const {e,scan}=setup(t)
 await scan('小桃 - 心愿.wav','小夏 - 心愿 (伴奏).wav')
 e.game('addSong',{title:'心愿'})
 assert(e.games.songs[0].localAmbiguous)
 assert(!e.games.songs[0].localSong&&!e.games.songs[0].localBacking)
 e.game('addSong',{title:'心愿 · 小桃'})
 assert(e.games.songs[1].localSong&&!e.games.songs[1].localBacking)
})
