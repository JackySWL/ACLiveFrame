'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const lock=require('../package-lock.json').packages, pkg=require('../package.json')
const notices=new Map(),rows=[]
for(const [key,entry] of Object.entries(lock)){
 if(!key||entry.link||!key.includes('node_modules/'))continue
 const f=path.join(key,'package.json'),present=fs.existsSync(f)
 const name=entry.name||key.split('node_modules/').pop(),version=entry.version,id=name+'@'+version
 const files=present?fs.readdirSync(key,{withFileTypes:true}).filter(d=>d.isFile()&&/^(licen[sc]e|notice|copying)([.-].*)?$/i.test(d.name)).map(d=>d.name).sort():[]
 let excerpt=''
 const supplemental=({'lodash-unified@1.0.3':'LICENSES/lodash-unified.txt','vue-cropper@1.1.4':'LICENSES/vue-cropper.txt','webworkify-webpack@2.1.5':'LICENSES/webworkify-webpack.txt','wujie@2.1.1':'LICENSES/wujie.txt','wujie-vue3@2.1.1':'LICENSES/wujie.txt','type-fest@3.13.1':'LICENSES/type-fest.txt','@esbuild/win32-x64@0.28.2':'node_modules/esbuild/LICENSE.md','@rolldown/binding-win32-x64-msvc@1.5.1':'node_modules/rolldown/LICENSE'})[id]
 if(supplemental)excerpt=fs.readFileSync(supplemental,'utf8')
 if(present){
  const actual=JSON.parse(fs.readFileSync(f,'utf8'))
  if(actual.version!==version||actual.name!==name)throw Error('不匹配 '+key)
  if(!files.length){
   const doc=fs.readdirSync(key).find(n=>/^readme(?:\.md)?$/i.test(n))
   if(doc){
     const t=fs.readFileSync(path.join(key,doc),'utf8')
     const m=t.match(/(?:^|\n)#+\s*Licen[sc]e[^\n]*\n([\s\S]{1,3400})$/i)
     if(m&&/copyright/i.test(m[1]))excerpt=m[1]
     const full=t.match(/^Copyright .{1,240}\r?\n[\s\S]{0,220}Permission is hereby granted[\s\S]{0,2100}SOFTWARE\./im)
     if(full)excerpt=full[0].replace(/&lt;/g,'<').replace(/&gt;/g,'>')
   }
  }
 }
 rows.push({name,version,location:key,group:entry.dev?'build-or-bundle':'runtime',installed:present,license:entry.license||'NOASSERTION',licenseFiles:files,supplemental,readmeNotice:!!excerpt&&!supplemental,url:entry.resolved,integrity:entry.integrity})
 if(present&&!notices.has(id))notices.set(id,[id,entry.license||'NOASSERTION',...files.map(d=>fs.readFileSync(path.join(key,d),'utf8')),excerpt].join('\n').trim())
}
for(const key of ['vendor/acfunlive-http-api','vendor/vue3-sfc-loader']){
 const info=JSON.parse(fs.readFileSync(key+(key.endsWith('loader')?'/origin.json':'/package.json'),'utf8'))
 const text=fs.readFileSync(key+'/LICENSE','utf8'),id=info.name+'@'+info.version
 notices.set(id,id+'\n'+text)
 rows.push({name:info.name,version:info.version,location:key,group:'vendor',installed:true,license:info.license,licenseFiles:['LICENSE'],sha256:info.sha256})
}
const noticeReviews=require('../LICENSES/sources.json').filter(x=>x.review).map(x=>{
 const row=rows.find(r=>r.name===x.name&&r.version===x.version)
 if(!row||!row.supplemental||row.license!==x.license||row.integrity!==x.integrity||crypto.createHash('sha256').update(fs.readFileSync(row.supplemental)).digest('hex')!==x.supplementSHA256)throw Error('Review supplemental notice: '+x.name)
 return {name:x.name,version:x.version,review:x.review}
})
const pending=rows.filter(x=>x.installed&&!x.licenseFiles.length&&!x.readmeNotice&&!x.supplemental).map(x=>x.location)
fs.writeFileSync('dependencies.json',JSON.stringify({name:pkg.name,version:pkg.version,lockSHA256:crypto.createHash('sha256').update(fs.readFileSync('package-lock.json')).digest('hex'),pending,noticeReviews,packages:rows},null,2)+'\n')
fs.writeFileSync('THIRD-PARTY.txt','ACLiveFrame '+pkg.version+' | dependencies and build tools | see dependencies.json for pending notices and noticeReviews\n\n'+[...notices.values()].sort().join('\n\n--------------------\n\n')+'\n')
console.log('Notices',notices.size,'entries',rows.length,'pending',pending.length)
