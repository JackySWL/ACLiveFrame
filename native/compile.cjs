const fs=require('node:fs'), path=require('node:path'), ts=require('typescript')
const out=path.join(__dirname,'lib')
fs.mkdirSync(out,{recursive:true})
for(const file of fs.readdirSync(path.join(__dirname,'model')).filter(f=>f.endsWith('.ts'))){
 const result=ts.transpileModule(fs.readFileSync(path.join(__dirname,'model',file),'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}})
 if(result.diagnostics?.length) throw new Error(result.diagnostics[0].messageText)
 fs.writeFileSync(path.join(out,file.replace(/ts$/,'js')),result.outputText)
}
