'use strict'
// Offline decision only. No network, signing, GitHub, or publishing operation.
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const pkg=require('../package.json'),state=require('../release-status.json')
const required=['v2-license','dependency-notices','corresponding-source','platform','media','privacy-review','plugin-review','live-tests','hardware','channel','signing-decision','rollback']
const hold=[]
if(pkg.version!==state.version||state.channel!=='public-candidate'||pkg.version.includes('-'))hold.push('版本与发行渠道不匹配')
if(state.publicationAuthorized!==true)hold.push('维护者尚未批准对外发布')
for(const name of required){
 const e=state.checks?.[name]
 if(!e||e.status!=='verified'||!e.reviewer||!/^\d{4}-\d{2}-\d{2}$/.test(e.date||'')||!/^evidence\/[\w.-]+\.md$/.test(e.file||'')||!fs.existsSync(path.join(root,e.file)))hold.push(name+' '+(e?.note||'缺少核验记录'))
}
if(require('../dependencies.json').pending.length)hold.push('缺失许可正文')
if(!process.argv[2])hold.push('缺少待检查的程序目录')
else{
 const built=JSON.parse(fs.readFileSync(path.resolve(process.argv[2],'resources/app/package.json'),'utf8'))
 if(built.displayChannel!=='public'||!require('../native/distribution.cjs').canShowPeach(built)||built.offlineSimulation)hold.push('未使用正式版显示规则或仍为离线模拟包')
 const r=require('node:child_process').spawnSync(process.execPath,[path.join(__dirname,'audit.cjs'),process.argv[2]],{stdio:'inherit',windowsHide:true})
 if(r.status!==0)hold.push('本地检查未通过')
}
console.log(hold.length?'BLOCKED · 禁止公开发布':'只读检查通过，仍需人工决定是否发布')
for(const h of hold)console.log('- '+h)
if(hold.length)process.exitCode=2
