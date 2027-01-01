'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {LocalMusic}=require('./native/local-music.cjs')
const none={folder:'',count:0,tracks:[]}
function library(t){
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ac-local-song-'))
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true,maxRetries:3}))
 const folder=path.join(temp,'本机歌曲'),dir=path.join(temp,'accounts','a')
 fs.mkdirSync(folder)
 const engine={dir,version:3}
 const make=(name,root=folder)=>{
  const f=path.join(root,name)
  fs.mkdirSync(path.dirname(f),{recursive:true})
  fs.writeFileSync(f,Buffer.alloc(0))
  return f
 }
 return {temp,folder,dir,engine,make,index:path.join(dir,'local-music.json'),music:new LocalMusic(engine)}
}
test('本地音乐 · 文件名、扩展名、伴奏、目录归类和不泄露路径',async t=>{
 const {music,make,folder}=library(t)
 const files=[
  [make('小桃 - 星河 (伴奏).MP3'),'星河','小桃','backing'],
  [make('小桃 - 星河（原唱）.wav'),'星河','小桃','song'],
  [make('月出【纯音乐】.ogg'),'月出','','backing'],
  [make('伴奏/小桃 - 你的夏天.m4a'),'你的夏天','小桃','backing'],
  [make('回忆/漫 步.FlAc'),'漫 步','','song'],
  [make('小山 - 旋律_伴奏版.wav'),'旋律','小山','backing'],
  [make('纯音乐/白云（原唱）.mp3'),'白云','','song'],
  [make('Apple - One - Instrumental.mp3'),'One','Apple','backing'],
  [make('白昼 (Live).mp3'),'白昼 (Live)','','song']
 ]
 for(const f of ['略过.aac','不支持.mp4','忽略.mp3.exe','忽略.txt','歌词.lrc'])make(f)
 assert.equal(music.count,0)
 assert.equal(music.revision,0)
 const summary=await music.scan(folder)
 assert.equal(summary.count,files.length)
 assert.equal(music.count,files.length)
 assert.equal(music.revision,1)
 assert.equal(summary.folder,'本机歌曲')
 assert(!JSON.stringify(summary).includes(path.dirname(folder)))
 for(const [file,title,artist,kind] of files){
  const hit=music.match(title,artist,kind)
  assert(hit,title)
  assert.deepEqual(hit,{title,artist,kind,id:hit.id})
  assert.equal(music.resolve(hit.id),file)
  assert(summary.tracks.some(x=>x.id===hit.id))
 }
 assert.equal(music.match('  Ｏｎｅ ','aPpLe','backing').title,'One')
 assert.equal(music.match('漫   步').artist,'')
 assert.equal(music.match('星河｜小桃').kind,'song')
 assert.equal(music.match('星河 · 小桃','','backing').kind,'backing')
 assert.equal(music.match('月出'),null)
 assert.equal(music.match('白昼'),null)
 assert.equal(music.match('白昼 (Live)','','unknown'),null)
 summary.tracks[0].title='被修改'
 assert(!music.summary().tracks.some(x=>x.title==='被修改'))
})
test('本地音乐 · 同名、同歌手多版本均不猜测，按 ID 可手动选择',async t=>{
 const {music,make,folder}=library(t)
 const exact=make('甲 - 小夜灯.mp3')
 make('乙 - 小夜灯.wav')
 make('甲 - 小夜灯 (伴奏).wav')
 await music.scan(folder)
 assert.equal(music.match('小夜灯'),null)
 assert.equal(music.match('小夜灯','丙'),null)
 const original=music.match('小夜灯','甲')
 assert.equal(music.resolve(original.id),exact)
 assert.equal(music.match('小夜灯','','backing').artist,'甲')
 make('新专辑/甲 - 小夜灯.flac')
 await music.scan(folder)
 assert.equal(music.match('小夜灯','甲'),null)
 assert.equal(music.resolve(original.id),exact)
 assert.equal(music.match('小夜灯','乙').kind,'song')
 assert.equal(music.match('小夜灯','乙','backing'),null)
})
test('本地音乐 · 所选根目录识别、唯一无歌手兜底、空目录不会覆盖',async t=>{
 const {music,engine,folder,make,index}=library(t)
 const root=path.join(folder,'伴奏')
 make('伴奏/晚风.wav')
 make('伴奏/原唱/晚风.mp3')
 make('伴奏/小满 - 青山.m4a')
 make('伴奏/冰糖.ogg')
 make('伴奏/阿美 - 冰糖.mp3')
 make('伴奏/春水.ogg')
 make('伴奏/春水.mp3')
 const before=await music.scan(root)
 for(const local of [music,new LocalMusic(engine)]){
  assert.equal(local.match('晚风','小满','backing').kind,'backing')
  assert.equal(local.match('晚风','小满','song').kind,'song')
  assert.equal(local.match('青山','阿美','backing'),null)
  assert.equal(local.match('青山','小满','backing').artist,'小满')
  assert.equal(local.match('冰糖','小满','backing'),null)
  assert.equal(local.match('冰糖','阿美','backing').artist,'阿美')
  assert.equal(local.match('春水','小满','backing'),null)
 }
 const contents=fs.readFileSync(index)
 const empty=path.join(folder,'空目录')
 fs.mkdirSync(empty)
 await assert.rejects(music.scan(empty),/没有支持的音乐/)
 assert.deepEqual(music.summary(),before)
 assert.deepEqual(fs.readFileSync(index),contents)
 assert.equal(music.revision,1)
})
test('本地音乐 · 索引跨启动持久、账号隔离、失效检测和清空保留原文件',async t=>{
 const {music,engine,make,folder,index,dir}=library(t)
 const file=make('一颗糖.mp3')
 const stored=await music.scan(folder)
 const next=new LocalMusic(engine)
 assert.deepEqual(next.summary(),stored)
 const id=next.match('一颗糖').id
 assert.equal(next.resolve(id),file)
 const other={dir:dir+'-other',version:4}
 assert.deepEqual(new LocalMusic(other).summary(),none)
 fs.truncateSync(file,1)
 assert.throws(()=>next.resolve(id),/重新扫描/)
 await next.scan(folder)
 assert.notEqual(next.match('一颗糖').id,id)
 assert.throws(()=>next.resolve(id))
 Object.assign(engine,other)
 assert.equal(next.count,0)
 assert.deepEqual(next.summary(),none)
 assert.equal(next.match('一颗糖'),null)
 assert.throws(()=>next.resolve(id))
 next.clear()
 assert(fs.existsSync(index))
 const restored=new LocalMusic({dir,version:5})
 assert.equal(restored.count,1)
 assert.deepEqual(restored.clear(),none)
 assert(!fs.existsSync(index))
 assert(fs.existsSync(file))
 assert.deepEqual(new LocalMusic({dir}).summary(),none)
})
test('本地音乐 · 拒绝路径穿越、伪造索引与任意 ID',async t=>{
 const {music,engine,folder,make,index}=library(t)
 make('白云.mp3')
 const ok=await music.scan(folder)
 for(const value of ['.',path.parse(folder).root,folder+path.sep+'..'+path.sep+path.basename(folder),'file:///tmp/abc','//computer/music','\\\\server\\music']){
  await assert.rejects(music.scan(value),/本机/)
  assert.deepEqual(music.summary(),ok)
 }
 for(const id of ['../白云.mp3',folder,'',{},null])assert.throws(()=>music.resolve(id))
 const data=JSON.parse(fs.readFileSync(index,'utf8'))
 for(const value of ['../a.mp3','C:/x/file.mp3','a.mp3:secret.mp3','/a.mp3','bad\\file.mp3','x.txt']){
  data.files[0].rel=value
  fs.writeFileSync(index,JSON.stringify(data))
  assert.deepEqual(new LocalMusic(engine).summary(),none)
 }
 fs.writeFileSync(index,'{')
 assert.deepEqual(new LocalMusic(engine).summary(),none)
 assert.equal(fs.readFileSync(index,'utf8'),'{')
})
test('本地音乐 · 跳过硬链接和目录链接，播放前复查已替换的目录',async t=>{
 const {music,folder,make,temp}=library(t)
 const outside=make('other/未选择.mp3',temp)
 const target=path.dirname(outside)
 make('专辑/未选择.mp3')
 fs.linkSync(outside,path.join(folder,'不可选.mp3'))
 fs.symlinkSync(target,path.join(folder,'快捷方式'),'junction')
 const result=await music.scan(folder)
 assert.equal(result.count,1)
 const hit=music.match('未选择')
 assert(hit)
 await assert.rejects(music.scan(path.join(folder,'快捷方式')),/本机/)
 fs.renameSync(path.join(folder,'专辑'),path.join(folder,'已移动'))
 fs.symlinkSync(target,path.join(folder,'专辑'),'junction')
 assert.throws(()=>music.resolve(hit.id),/重新扫描/)
})
test('本地音乐 · 模拟房间无目录不访问磁盘，扫描中切账号或取消不覆盖原索引',async t=>{
 const {music,make,engine,index,folder}=library(t)
 make('晚霞.mp3')
 const saved=await music.scan(folder),before=fs.readFileSync(index)
 for(const m of [new LocalMusic({}),new LocalMusic({...engine,simulation:true})]){
  assert.deepEqual(m.summary(),none)
  assert.equal(m.match('晚霞'),null)
  assert.throws(()=>m.resolve(saved.tracks[0].id),/模拟/)
  await assert.rejects(m.scan(folder),/取消/)
  assert.deepEqual(m.clear(),none)
 }
 make('早晨.ogg')
 let valid=true
 const op=music.scan(folder,()=>valid)
 valid=false
 await assert.rejects(op,/取消/)
 assert.deepEqual(music.summary(),saved)
 const op2=music.scan(folder)
 engine.version++
 await assert.rejects(op2,/取消/)
 assert.deepEqual(fs.readFileSync(index),before)
 assert.equal(music.revision,1)
})
test('本地音乐 · 深目录限额与并发清空不残留半份索引',async t=>{
 const {music,make,index,folder}=library(t)
 make('星海.flac')
 await music.scan(folder)
 make('下层/'.repeat(13)+'太深了.mp3')
 await assert.rejects(music.scan(folder),/太大/)
 assert.equal(music.count,1)
 const run=music.scan(folder)
 music.clear()
 await assert.rejects(run,/取消|太大/)
 assert.equal(music.count,0)
 assert(!fs.existsSync(index))
})
