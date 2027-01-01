'use strict'
// Use the real transpiled live store with plain state and offline inputs.
// V8 heap numbers include the compiler. Compare the same process after warm-up.
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const base=path.resolve(process.argv[2]||'.'),filename=path.join(base,'packages/renderer/src/stores/live.ts')
const source=fs.readFileSync(filename,'utf8').replace(/^import .*$/gm,'').replace('return { liveId, isLive','return {messageIdsByRoom,liveId, isLive')
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}})
const context={exports:{},getCurrentScope:()=>undefined,URL,AbortSignal,setInterval,clearInterval,console:{...console,log(){}},window:{addEventListener(){},removeEventListener(){},electronApi:{on(){}}},defineStore:(_,f)=>f,ref:value=>({value}),reactive:x=>x,computed:f=>({get value(){return f()}}),watch(){},useAccountStore:()=>({userInfo:null})}
vm.runInNewContext(js.outputText,context)
const store=context.exports.useLiveStore();store.stopPolling();store.stopGlobalWatchingListPolling()
const stats=[]
let i=0
for(const n of [10000,100000,250000]){
 for(;i<n;i++)store.appendRoomMessage('123',{id:'123:comment:35:1797560000000:'+i,type:'comment',nickname:'测试',content:'模拟弹幕'+i,time:i})
 global.gc()
 const rows=store.getRoomMessages('123')
 assert.equal(rows.length,50);assert.equal(rows.at(-1).time,n-1)
 stats.push({messages:n,rows:rows.length,index:store.messageIdsByRoom['123'].size,heapMiB:+(process.memoryUsage().heapUsed/1048576).toFixed(2)})
}
console.log(JSON.stringify(stats))