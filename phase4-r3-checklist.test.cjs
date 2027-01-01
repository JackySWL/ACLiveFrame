const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {Window}=require('happy-dom')
const source=fs.readFileSync(process.argv[2]||'./tests/checklist.html','utf8'), key='aclive-phase4-r3-review'
const boot=(progress)=>{
 const w=new Window({url:'https://local.invalid/',settings:{disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableJavaScriptEvaluation:true,disableIframePageLoading:true,disableComputedStyleRendering:true}})
 if(progress)w.localStorage.setItem(key,progress)
 const d=w.document
 d.write(source)
 const $=x=>d.getElementById(x)
 const save=[]
 w.Option=function(label,value){const o=d.createElement('option');o.value=value;o.textContent=label;return o}
 w.HTMLAnchorElement.prototype.click=function(){save.push([this.href,this.download])}
 w.confirm=()=>true
 w.eval(d.scripts[d.scripts.length-1].textContent)
 const list=()=>Array.from(d.querySelectorAll('article'))
 const change=(s,v)=>{s.value=v;s.onchange()}
 return {w,d,$,save,list,change}
}
;(async()=>{
 const a=boot(),{$,w,d,list,change}=a
 assert.equal(list().length,28)
 assert.equal(new Set(list().map(el=>el.querySelector('b').innerText)).size,28)
 assert($('count').textContent.includes('待核对 28'))
 change($('phase'),'登录后')
 assert.equal(list().length,3)
 change(list()[0].querySelector('select'),'通过')
 assert.equal($('progress').value,1)
 change($('filter'),'待核对')
 assert.equal(list().length,2)
 change($('phase'),'')
 assert.equal(list().length,27)
 change(list()[0].querySelector('select'),'暂缓')
 assert.equal($('progress').value,1)
 const str=w.localStorage.getItem(key), data=JSON.parse(str)
 assert.deepEqual(data,{version:key,marks:{1:'通过',16:'暂缓'}})
 $('export').onclick()
 assert.equal(a.save.length,1)
 assert(a.save[0][1].endsWith('.json'))
 const b=boot(str)
 assert.equal(b.$('progress').value,1)
 assert.equal(b.list().length,28)
 const load=async obj=>b.$('picker').onchange({target:{files:[{size:200,text:async()=>JSON.stringify(obj)}]}})
 await load({version:key,marks:{5:'异常',40:'通过',16:'通过'}})
 assert.equal(b.$('progress').value,2)
 assert(b.$('count').textContent.includes('异常 1'))
 await load({version:key,marks:{6:'invalid'}})
 assert.equal(b.$('progress').value,2)
 assert(b.$('notice').textContent.includes('已保留'))
 await load(data)
 assert.equal(b.$('progress').value,1)
 console.log('PASS 28 rows, filters, counts, reload, export click, valid import, invalid import, rollback')
 w.close();b.w.close()
})().catch(e=>{console.error(e);process.exitCode=1})