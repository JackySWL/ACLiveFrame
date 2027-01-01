// Rebuild the v2 shell and its local overlay resources with the workspace toolchain.
const path=require('node:path'),{spawnSync}=require('node:child_process')
const root=__dirname
function node(file,args,cwd=root){
 const child=spawnSync(process.execPath,[path.join(root,file),...args],{cwd,windowsHide:true,stdio:'inherit'})
 if(child.error)throw child.error
 if(child.status!==0)process.exit(child.status||1)
}
node('scripts/notices.cjs',[])
node('native/compile.cjs',[])
node('build-effects.cjs',[])
node('build-compat.cjs',[])
for(const moduleName of ['preload','main','renderer']){
 const args=['build','--configLoader','bundle']
 if(moduleName==='renderer')args.push('--base','./')
 node('node_modules/vite/bin/vite.js',args,path.join(root,'packages',moduleName))
}
