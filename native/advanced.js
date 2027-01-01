'use strict'
let app
window.addEventListener('message',event=>{
 if(event.source!==parent||!event.data?.danmaku)return
 const {danmaku,template,css,room,visual}=event.data
 const {getters,testers}=legacyHelpers(danmaku,room,visual)
 const root=document.querySelector('#root')
 if(app)app.unmount()
 document.querySelector('#css').textContent=css||''
 const report=()=>{root.textContent='模板错误 · '+danmaku.data.content}
 try{
  app=Vue.createApp({data:()=>({danmaku}),methods:{...window._,...getters,...testers,dateFormat:window.dateFormat},template})
  app.config.errorHandler=report
  app.mount(root)
 }catch{report()}
})
new ResizeObserver(()=>parent.postMessage({height:document.querySelector('#root').getBoundingClientRect().height},'*')).observe(document.querySelector('#root'))
