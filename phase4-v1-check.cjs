// Run only shared domain assertions against the current release modules.
// No v1 IPC, Electron singleton, sockets or stored profiles are started.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const orig=path.join(__dirname,'tests/v1')
const files={peachGoal:'goal',peachThemes:'peachThemes',skinPacks:'skinPacks',peachGoalLayout:'peachGoalLayout',peachLeaderboardTheme:'peachLeaderboardTheme',pinQueue:'widgetLayout',styleGetter:'widgetLayout'}
for(const spec of ['peachGoal','superChatMultiPin']){
 const file=path.join(orig,'tests/unit',spec+'.test.ts')
 const raw=fs.readFileSync(file,'utf8')
 const compiled=ts.transpileModule(raw,{fileName:file,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
 const importCurrent=id=>{
  if(id==='node:test'){
   const test=require('node:test')
   return {
    test:(name,fn)=>{if(!name.includes('SSE clients'))test.test(name,fn)},
    describe:test.describe,
    it:(name,fn)=>{if(/^(4|7|8|9|10|11|12)\. /.test(name))test.it(name,fn)}
   }
  }
  if(['assert','fs','os','path'].includes(id))return require('node:'+id)
  if(id.endsWith('/peachTier'))return {} // Both v1-specific tests are excluded above.
  const key=files[path.basename(id)]
  if(!key)throw Error(id)
  return require('./native/lib/'+key+'.js')
 }
 const directory=path.join(__dirname,'native','assets','tests','unit','run')
 const old='../../../public/styles/web.json'
 const current=path.resolve(__dirname,'native/assets/styles/web.json')
 const code=compiled.replaceAll('"'+old+'"',JSON.stringify(current)).replaceAll('"public/styles/web.json"',JSON.stringify(current))
 new Function('require','exports','__dirname',code)(importCurrent,{},directory)
}
