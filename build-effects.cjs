// Compile only the supplied display backgrounds. No old client or account component is shipped.
const fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module')
const fromVue=createRequire(path.resolve('packages/renderer/package.json'))
const {parse,compileStyle}=fromVue('vue/compiler-sfc'),Vue=fromVue('vue/dist/vue.cjs.prod.js')
const {renderToString}=fromVue('vue/server-renderer')
const sass=require('effects-sass')
const root=path.resolve('resources/effects')
async function main(){
 const all={},labels={}
 for(const file of fs.readdirSync(root).filter(f=>f.endsWith('.vue'))){
  const name=path.basename(file,'.vue'),id='data-v-sc-'+name.toLowerCase()
  const {descriptor,errors}=parse(fs.readFileSync(path.join(root,file),'utf8'))
  if(errors.length)throw errors[0]
  const css=descriptor.styles.map(s=>{
   const source=sass.compileString(s.content,{logger:sass.Logger.silent}).css
   const sc=compileStyle({id,filename:file,scoped:true,source})
   if(sc.errors.length)throw sc.errors[0]
   return sc.code.replace(/\[data-v-sc-[\w-]+\]/g,'').replace(/\[data-v-sc-[\w-]+\]/g,'')
  }).join('\n')
  const html=await renderToString(Vue.createSSRApp({__scopeId:id,template:descriptor.template.content}))
  labels[name]=descriptor.script?.content.match(/cname:\s*["']([^'"]+)/)?.[1]||name
  all[name]={html,css}
 }
 fs.mkdirSync('native/lib',{recursive:true})
 fs.writeFileSync('native/lib/effects.json',JSON.stringify(all))
 fs.writeFileSync('native/lib/labels.json',JSON.stringify(labels))
 fs.copyFileSync('node_modules/lodash/lodash.min.js','native/lib/lodash.min.js')
 fs.copyFileSync('node_modules/lodash/LICENSE','native/lib/LODASH-LICENSE')
 fs.copyFileSync(fromVue.resolve('vue/dist/vue.global.prod.js'),'native/lib/vue.global.prod.js')
 console.log(Object.keys(all).length+' super chat effects')
}
main().catch(e=>{console.error(e);process.exitCode=1})
