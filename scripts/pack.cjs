'use strict'
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
process.chdir(root)
const dest=path.resolve(process.argv[2]||'../ACLiveFrame-Phase6-R1-Internal-Win64')
const app=path.join(dest,'resources','app')
const update=process.argv.includes('--refresh')
const pkg=require('../package.json')
const displayChannel=require('../native/distribution.cjs').displayChannel(pkg,require('../release-status.json'),process.argv.slice(3))
const lock=require('../package-lock.json').packages
function copy(from,to){
 const info=fs.lstatSync(from)
 if(info.isSymbolicLink())throw Error('Unexpected link: '+from)
 if(info.isDirectory()){
  fs.mkdirSync(to,{recursive:true})
  for(const file of fs.readdirSync(from)){
   if(['.git','.vite','node_modules'].includes(file)||/\.(tsbuildinfo|map|log)$/i.test(file))continue
   copy(path.join(from,file),path.join(to,file))
  }
 }else{
  fs.mkdirSync(path.dirname(to),{recursive:true})
  fs.copyFileSync(from,to)
 }
}
if(!update){
 if(fs.existsSync(dest))throw Error('Choose a new output directory')
 fs.mkdirSync(dest,{recursive:true})
 const dist='node_modules/electron/dist'
 for(const f of fs.readdirSync(dist)){
   if(f==='resources')continue
   copy(path.join(dist,f),path.join(dest,f==='electron.exe'?'ACLiveFrame.exe':f==='LICENSE'?'LICENSE.electron.txt':f))
 }
 fs.mkdirSync(app,{recursive:true})
 for(const [key,item] of Object.entries(lock)){
   if(!key.startsWith('node_modules/')||item.dev||key.startsWith('node_modules/@app/'))continue
   if(!fs.existsSync(key)){if(item.optional)continue;throw Error('Missing runtime module '+key)}
   copy(item.link?item.resolved:key,path.join(app,key))
 }
}else if(require(path.join(app,'package.json')).version!==pkg.version)throw Error('Incompatible output')
for(const f of ['packages/entry-point.mjs','native-smoke.cjs','packages/main/dist','packages/renderer/dist','packages/preload/dist','native','THIRD-PARTY.txt'])copy(f,path.join(app,f))
copy('packages/main/src/plugins/worker',path.join(app,'node_modules/@app/main/src/plugins/worker'))
fs.writeFileSync(path.join(app,'node_modules/@app/main/package.json'),JSON.stringify({name:'@app/main',type:'commonjs'}))
const {name,version,author,description,main,type,dependencies}=pkg
fs.writeFileSync(path.join(app,'package.json'),JSON.stringify({name,version,author,description,main,type,private:true,displayChannel,dependencies,...(process.argv.includes('--simulation')?{offlineSimulation:true}:{})},null,2))
copy('LICENSES',path.join(dest,'licenses','supplemental'))
for(const doc of ['LICENSE','NOTICE.md','PRIVACY.md','SECURITY.md','CHANGELOG.md','使用与回退.md','THIRD-PARTY.txt','dependencies.json','release-status.json'])copy(doc,path.join(dest,doc))
for(const file of ['vendor/acfunlive-http-api/LICENSE','vendor/vue3-sfc-loader/LICENSE','vendor/vue3-sfc-loader/origin.json','native/LICENCES_CN','native/lib/COMPAT-LICENSES.txt'])copy(file,path.join(dest,'licenses',file))
if(process.argv.includes('--simulation'))copy('第七阶段说明.txt',path.join(dest,'第七阶段说明.txt'))
else{
 const encore=require('./encore-preview.cjs')
 fs.writeFileSync(path.join(dest,encore.title),encore.gallery())
 const {title,gallery}=require('./preview-skins.cjs')
 fs.writeFileSync(path.join(dest,title),gallery())
 const stories=require('./story-gallery.cjs')
 fs.writeFileSync(path.join(dest,stories.title),stories.gallery())
 copy('主播迁移指南.md',path.join(dest,'主播迁移指南.md'))
 copy('新手试用指南.txt',path.join(dest,'新手试用指南.txt'))
 copy('桃友会使用指南.md',path.join(dest,'桃友会使用指南.md'))
 const help=fs.readFileSync('桃友会使用指南.md','utf8').split(/\r?\n/)
  .filter(line=>!/^\|[ :\-|]+\|$/.test(line))
  .map(line=>line.replace(/^#+ /,'').replace(/\*\*/g,'').replace(/^\| (.*) \|$/,'$1').replace(/ \| /g,'　·　'))
 fs.writeFileSync(path.join(dest,'桃友会使用指南.txt'),'\uFEFF'+help.join('\r\n'))
}
console.log('Packed',version,dest)
