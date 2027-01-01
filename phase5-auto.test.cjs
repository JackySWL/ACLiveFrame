'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const Zip=require('adm-zip')
const {detect,locations,catalog}=require('./native/discover.cjs')
const {scan,manager}=require('./native/transition.cjs')
const {Studio}=require('./native/engine.cjs')
function setup(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'aclf-find-'))
 t.after(()=>{if(path.dirname(root)===path.resolve(os.tmpdir())&&path.basename(root).startsWith('aclf-find-'))fs.rmSync(root,{force:true,recursive:true})})
 const desktop=path.join(root,'desktop'),profile=path.join(root,'acfun-live-toolbox')
 const installed=path.join(root,'old'),app=path.join(installed,'resources','app')
 const paths={homes:[root,root],installs:[installed],archiveDirs:[[desktop,'桌面']]}
 function write(f,v){
  fs.mkdirSync(path.dirname(f),{recursive:true})
  fs.writeFileSync(f,typeof v==='string'?v:JSON.stringify(v))
 }
 function zip(name,config=old){
  const item=new Zip()
  item.addFile('config.json',Buffer.from(JSON.stringify(config)))
  item.addFile('recordList.json',Buffer.from('[{"liveID":"old123"}]'))
  item.writeZip(path.join(desktop,name))
 }
 const old={common:{keywords:['test'],blackList:['99']},token:'never-copy-me'}
 write(path.join(profile,'config.json'),old)
 write(path.join(profile,'recordList.json'),[{liveID:'offline'}])
 write(path.join(app,'package.json'),{name:'acfunlive-toolbox',version:'1.6.37'})
 write(path.join(app,'applets','vote','index.vue'),'<template>ok</template>')
 write(path.join(app,'applets','vote','config.json'),{name:'弹幕投票'})
 write(path.join(profile,'弹幕投票.json'),{title:'直播互动'})
 fs.mkdirSync(desktop)
 return {root,desktop,profile,paths,zip,write,app,installed,old,engine:new Studio(path.join(root,'studio'))}
}
test('A01 default v1 profile wins over more recent backups and duplicates are removed',async t=>{
 const x=setup(t);x.zip('backup (2).zip');x.zip('backup.zip')
 const found=await scan({mode:'detect',locations:x.paths})
 assert.equal(found.rows.length,3);assert.equal(found.rows[0].mode,'directory')
 assert.equal(found.rows[0].hasHistory,true);assert.equal(found.programs[0].appCount,1)
 assert(!JSON.stringify(found).includes('never-copy-me'))
})
test('A02 no whole-drive recursion, unrelated or broken archives and v2 settings ignored',t=>{
 const x=setup(t)
 x.zip('backup (3).zip',{app:'different'});x.zip('backup.zip',{format:'aclive-native-1',config:x.old})
 x.zip('private.zip');x.write(path.join(x.desktop,'backup (4).zip'),'not zip')
 x.write(path.join(x.profile,'config.json'),{})
 x.write(path.join(x.root,'deep','acfun-live-toolbox','config.json'),x.old)
 assert.deepEqual(detect(x.paths).rows,[])
})
test('A03 auto preview leaves the current account untouched, optional app paste restores named settings together',async t=>{
 const x=setup(t),found=detect(x.paths),c=catalog(x.engine,found),m=manager()
 const src=c.resolve(found.rows[0].id)
 const p=await m.preview(x.engine,{...src,automatic:true,appsFile:c.resolve(found.programs[0].id,'programs').file},()=>true)
 assert.equal(x.engine.config.applets.length,0)
 m.apply(x.engine,p.token)
 assert.equal(x.engine.config.applets[0].settings.title,'直播互动')
 assert.deepEqual(x.engine.config.blocked,['99'])
 assert(!JSON.stringify(x.engine.config).includes('never-copy-me'))
 assert.deepEqual(x.engine.meta.records,[])
 m.undo(x.engine);assert.deepEqual(x.engine.config.blocked,[])
})
test('A04 reject fabricated selection and changed account, profile or room',t=>{
 const x=setup(t),found=detect(x.paths),key=found.rows[0].id
 const c=catalog(x.engine,found)
 assert.throws(()=>c.resolve(x.profile),/失效/)
 assert.throws(()=>c.resolve(key,'programs'),/失效/)
 x.engine.update({room:'876'});assert.throws(()=>c.resolve(key),/失效/)
 const other=catalog(x.engine,found)
 x.engine.switchOwner(111);assert.throws(()=>other.resolve(key),/失效/)
 const latest=catalog(x.engine,found)
 x.write(path.join(x.profile,'config.json'),{...x.old,test:true})
 assert.throws(()=>latest.resolve(key),/变化/)
})
test('A05 desktop shortcut resolves a custom v1 installation without launching it',t=>{
 const x=setup(t)
 x.write(path.join(x.desktop,'ACFUN直播工具箱.lnk'),'fixture')
 const app={getPath:key=>key==='desktop'?x.desktop:x.root}
 const a=locations({app,shell:{readShortcutLink:()=>({target:path.join(x.installed,'ACFUN直播工具箱.exe')})}})
 assert(a.installs.includes(x.installed))
 const b=locations({app,shell:{readShortcutLink:()=>({target:path.join(x.installed,'unknown.exe')})}})
 assert(!b.installs.includes(x.installed))
})
test('A06 picked directory and desktop ZIP can supply history separately without a file picker',async t=>{
 const x=setup(t);x.zip('backup.zip')
 const found=detect(x.paths)
 for(const source of found.rows){
  const data=await scan({mode:'statistics',selected:source})
  assert.equal(data.records[0].liveID,source.mode==='zip'?'old123':'offline')
  require('./native/archive.cjs').merge(x.engine,data)
  require('./native/archive.cjs').merge(x.engine,data)
 }
 assert.equal(x.engine.meta.records.length,2)
})
test('A07 require a v1 installation manifest before offering applets or the in-app backup',t=>{
 const x=setup(t)
 x.zip('backup.zip')
 fs.copyFileSync(path.join(x.desktop,'backup.zip'),path.join(x.app,'backup.zip'))
 assert.equal(detect(x.paths).rows.length,3)
 x.write(path.join(x.app,'package.json'),{name:'ACLiveFrame',version:'2.10.1'})
 const r=detect(x.paths)
 assert.equal(r.rows.length,2);assert.equal(r.programs.length,0)
})

test('R2 · 自动预览后原文件变化时禁止提交，重新预览才允许更新',async t=>{
 const x=setup(t),m=manager()
 const pick=async()=>{
  const found=detect(x.paths),c=catalog(x.engine,found),id=found.rows[0].id
  return m.preview(x.engine,{...c.resolve(id),automatic:true},()=>!!c.resolve(id))
 }
 const one=await pick()
 assert(one.expiresAt>Date.now())
 x.write(path.join(x.profile,'config.json'),{common:{blackList:['222','333'],keywords:['changed']}})
 assert.throws(()=>m.apply(x.engine,one.token),/有变化/)
 assert.deepEqual(x.engine.config.blocked,[])
 const two=await pick()
 m.apply(x.engine,two.token)
 assert.deepEqual(x.engine.config.blocked,['222','333'])
 assert.throws(()=>m.apply(x.engine,two.token),/失效/)
})
test('R2 · 离开迁移页面取消在途工作，迟到的预览不能再次生效',async t=>{
 const x=setup(t),m=manager()
 const request=m.preview(x.engine,{file:x.profile,mode:'directory',automatic:true},()=>true)
 m.clear()
 await assert.rejects(request,/重新预览/)
 assert.deepEqual(x.engine.config.blocked,[])
})
