'use strict'
const fs=require('node:fs'),path=require('node:path')
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
function gallery(){
 const skins=require('../native/lib/skinPacks.js').SKIN_PACKS.filter(s=>s.encore)
 const sheet=read('native/encore.css').replace(/url\('\.\/(assets\/imgs\/skin\/en-[\w-]+\.(webp|svg))'\)/g,(_,file,type)=>{
  const b=fs.readFileSync(path.join(__dirname,'..','native',file)).toString('base64')
  return 'url("data:image/'+(type==='webp'?'webp':'svg+xml')+';base64,'+b+'")'
 })
 if(skins.length!==3||sheet.includes('./assets/'))throw Error('Missing skin assets')
 return read('scripts/encore-look.html').replace('/*sheet*/',()=>sheet)
   .replace('/*runtime*/',()=>read('native/encore.js')).replace('/*skins*/',()=>JSON.stringify(skins).replaceAll('<','\\u003c'))
}
const title='星糖三重奏-动态预览.html'
if(require.main===module)fs.writeFileSync(path.resolve(process.argv[2]||title),gallery())
module.exports={title,gallery}
