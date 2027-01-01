'use strict'
const {spawnSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const run=(args,cwd=root)=>{
 const child=spawnSync(process.execPath,args,{cwd,stdio:'inherit',windowsHide:true})
 if(child.error)throw child.error
 if(child.status!==0)process.exit(child.status||1)
}
for(const file of ['main','preload','renderer/tsconfig.node.json'])run(['node_modules/typescript/bin/tsc','--noEmit','-p','packages/'+file])
run(['node_modules/vue-tsc/bin/vue-tsc.js','--noEmit','-p','packages/renderer/tsconfig.app.json'])
const jobs=Math.min(4,Math.max(1,Math.trunc(Number(process.env.ACL_TEST_WORKERS)||2)))
run(['--test','--test-concurrency='+jobs,'--test-reporter=tap',...fs.readdirSync(root).filter(f=>f.endsWith('.test.cjs')),'phase4-v1-check.cjs'])
run(['../../node_modules/vitest/vitest.mjs','run'],path.join(root,'packages/main'))
if(process.argv.includes('--stress'))for(const name of ['r4-long','r4-bench','r5-clock','r5-bench','r5-sustain']){
 run(['--max-old-space-size=96','--expose-gc','phase4-'+name+'.cjs'])
}
