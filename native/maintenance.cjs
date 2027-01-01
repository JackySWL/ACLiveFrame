'use strict'
const fs=require('node:fs'),path=require('node:path')
const asset=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpe?g|webp|gif|ttf|otf|woff2?|mp3|wav|ogg)$/i
function inventory(engine,draft){
 if(engine.error?.includes('读取'))throw Error('请先修复无法读取的配置')
 const referenced=new Set()
 const scan=body=>{
  for(const m of body.matchAll(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:png|jpe?g|webp|gif|ttf|otf|woff2?|mp3|wav|ogg)/ig))referenced.add(m[0].toLowerCase())
 }
 scan(JSON.stringify(engine.config));scan(JSON.stringify(draft||{}))
 if(fs.existsSync(engine.dir))for(const f of fs.readdirSync(engine.dir,{withFileTypes:true})){
  if(f.isFile()&&!f.name.startsWith('before-import-')&&/^(?:before-|settings\.json|last-good\.json|applet-)/.test(f.name))scan(fs.readFileSync(path.join(engine.dir,f.name),'utf8'))
 }
 if(engine.club&&engine.owner&&(engine.club.store||fs.existsSync(engine.club.file))){
  // A retired badge may still belong to a current member or a past report.
  try{
   for(const r of engine.club.open().sql('SELECT json FROM rules').iterate())scan(r.json)
  }catch{throw Error('无法核对桃友会历史徽章，已暂停清理素材')}
 }
 function list(dir){
   if(!fs.existsSync(dir))return []
   if(fs.lstatSync(dir).isSymbolicLink())throw Error('请使用普通的素材目录')
   return fs.readdirSync(dir,{withFileTypes:true}).filter(e=>e.isFile()&&asset.test(e.name)).map(e=>e.name)
 }
 const src=path.join(engine.dir,'assets'),bin=path.join(engine.dir,'unused-assets')
 const unused=list(src).filter(f=>!referenced.has(f.toLowerCase()))
 return {src,bin,unused,stored:list(bin)}
}
function run(engine,cmd,draft){
 const {src,bin,unused,stored}=inventory(engine,draft)
 if(cmd==='scan')return {count:unused.length,bytes:unused.reduce((n,f)=>n+fs.statSync(path.join(src,f)).size,0),stored:stored.length}
 if(!['collect','restore'].includes(cmd))throw Error('请选择清理或恢复')
 const restore=cmd==='restore',from=restore?bin:src,to=restore?src:bin,files=restore?stored:unused
 fs.mkdirSync(to,{recursive:true})
 let count=0
 for(const f of files){
   const dest=path.join(to,f)
   if(fs.existsSync(dest))continue
   fs.renameSync(path.join(from,f),dest);count++
 }
 return (restore?'已恢复 ':'已移入可恢复目录 ')+count+' 个素材'
}
module.exports={run}

