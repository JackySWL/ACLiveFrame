// Package only the local dependencies used by the compatibility boundary.
const fs=require('node:fs'),path=require('node:path')
const es=require('esbuild')
const dir='node_modules/',out='native/lib/'
const legal=new Map()
function license(root){
 if(legal.has(root)||!fs.existsSync(root))return
 const name=fs.readdirSync(root).find(n=>/^licen[cs]e(\.md|\.txt)?$/i.test(n))
 if(name)legal.set(root,fs.readFileSync(path.join(root,name),'utf8'))
}
function bundle(file,contents,platform='browser'){
 const result=es.buildSync({stdin:{contents,resolveDir:__dirname},bundle:true,platform,target:platform==='node'?'node24':'chrome110',
  minify:true,metafile:true,outfile:out+file,legalComments:'inline',external:platform==='node'?['bufferutil','utf-8-validate']:[]})
 for(const f of Object.keys(result.metafile.inputs)){
  const dir=f.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)/)?.[1]
  if(dir)license(dir)
 }
}
const loader='vendor/vue3-sfc-loader'
const vueFile=loader+'/dist/vue3-sfc-loader.js'
if(require('crypto').createHash('sha256').update(fs.readFileSync(vueFile)).digest('hex')!==require('./vendor/vue3-sfc-loader/origin.json').sha256)throw Error('Vue loader mismatch')
license(loader)
fs.copyFileSync(vueFile,out+'sfc.js')
license('node_modules/vue')
bundle('signal.cjs',"module.exports=require('socket.io').Server",'node')
bundle('dates.js',"window.dateFormat=require('date-fns/format').format")
for(const [name,file] of Object.entries({'element.js':'element-plus/dist/index.full.min.js','element.css':'element-plus/dist/index.css','io-client.js':'socket.io-client/dist/socket.io.min.js'})){
 license(dir+file.split('/')[0])
 fs.copyFileSync(dir+file,out+name)
}
fs.writeFileSync(out+'COMPAT-LICENSES.txt',[...legal].map(([dir,text])=>dir.split('node_modules/').at(-1)+'\n'+text).join('\n\n'))

