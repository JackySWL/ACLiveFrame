'use strict'
// The only communication path to the trusted page is a small message protocol.
// No host IPC, platform credentials, Node APIs or arbitrary network modules.
;(async function(){
 const root=document.getElementById('root')
 const spec=JSON.parse(document.getElementById('src').textContent)
 const {getters,testers}=legacyHelpers()
 const listeners=new Set(),handlers=new Map(),requests=new Map(),store=Vue.reactive({})
 let settings=spec.settings||{},state={},serial=0
 const emit=(type,value)=>parent.postMessage({applet:true,type,value},'*')
 function request(type,value){
  const id=String(++serial)
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{requests.delete(id);reject(Error('等待宿主响应超时'))},30000)
    requests.set(id,data=>{clearTimeout(timer);if(data.error)reject(Error(data.error));else resolve(data.value)})
    emit('request',{id,type,value})
  })
 }
 const fire=(event,data)=>{for(const cb of handlers.get(event)||[])cb(data)}
 const id=spec.name+(spec.panel?'':'-obs')
 const bus={
  id,registered:false,register:async()=>{},checkRegister:()=>bus.registered,
  on(event,fn){if(!handlers.has(event))handlers.set(event,new Set());handlers.get(event).add(fn);return ()=>bus.off(event,fn)},
  once(event,fn){const stop=bus.on(event,x=>{stop();fn(x)})},
  off(event,fn){if(fn)handlers.get(event)?.delete(fn);else handlers.delete(event)},
  emit:fire,wsEmit(event,data={},to=''){emit('relay',{to,event,data})}
 }
 const dispatch=(listener,values)=>{
   const entries=listener.keys.filter(k=>Object.hasOwn(values,k))
   if(entries.length)listener.fn(Object.fromEntries(entries.map(k=>[k,values[k]])))
 }
 const register=(keys,fn)=>{
  if(!Array.isArray(keys)||typeof fn!=='function')return
  const l={keys,fn};listeners.add(l);dispatch(l,state)
  return ()=>listeners.delete(l)
 }
 window.addEventListener('message',e=>{
   if(e.source!==parent)return
   const m=e.data||{}
   if(m.answer){const cb=requests.get(m.answer.id);requests.delete(m.answer.id);cb?.(m.answer);return}
   if(m.relay){fire(m.relay.event,m.relay.data);return}
   if(m.connected!==undefined){bus.registered=m.connected;if(m.connected)fire('registered');return}
   if(!Array.isArray(m.changedDanmaku))return
   state=m;Object.assign(store,m)
   for(const l of listeners)dispatch(l,m)
 })
 const lib=window['vue3-sfc-loader']
 const blobTypes={png:'image/png',gif:'image/gif',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',woff:'font/woff',otf:'font/otf',ogg:'audio/ogg',woff2:'font/woff2',ttf:'font/ttf',mp3:'audio/mpeg',wav:'audio/wav'}
 const prefix='applets/'+spec.folder+'/'
 const relative=url=>{
  const file=String(url).split(/[?#]/,1)[0].replace(/^\.?\//,'')
  return spec.folder&&file.startsWith(prefix)?file.slice(prefix.length):file
 }
 const asset=key=>{
  const f=relative(key)
  if(!Object.hasOwn(spec.files,f))return ''
  const type=blobTypes[f.split('.').at(-1).toLowerCase()]
  return type?'data:'+type+';base64,'+spec.files[f]:spec.files[f]
 }
 function cssText(source){
  const imported=new Set()
  let remaining=12000000
  function resolveAsset(ref,dir){
   if(/^(?:[a-z]+:|\/\/|#)/i.test(ref))return ''
   const parts=(ref.startsWith('/')?[]:dir.split('/').filter(Boolean))
   for(const p of ref.split(/[?#]/,1)[0].split('/')){
    if(!p||p==='.')continue
    if(p==='..'){if(!parts.length)return '';parts.pop()}
    else parts.push(p)
   }
   return relative(parts.join('/'))
  }
  function expand(css,dir,depth){
   if(depth>8)throw Error('样式嵌套过深')
   return css.replace(/@charset\s+(?:"[^"]+"|'[^']+')\s*;/gi,'')
    .replace(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)['"]?\s*\)?\s*;/gi,(_,ref)=>{
     const key=resolveAsset(ref,dir)
     if(!key||!key.endsWith('.css')||imported.has(key)||!Object.hasOwn(spec.files,key))return ''
     imported.add(key)
     return expand(spec.files[key],key.split('/').slice(0,-1).join('/'),depth+1)
    })
    .replace(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi,(match,ref)=>{
     const key=resolveAsset(ref.trim(),dir)
     if(!key||!Object.hasOwn(spec.files,key))return match
     const data=asset(key)
     if(!data.startsWith('data:'))return match
     remaining-=data.length
     if(remaining<0)throw Error('样式内嵌素材过大')
     return 'url("'+data+'")'
    })
  }
  return expand(source,'',0)
 }
 const entry=spec.panel?'index.vue':'obs.vue'
 const opts={moduleCache:{vue:Vue,lodash:_, 'element-plus':ElementPlus, 'date-fns':{format:dateFormat}},
   async getFile(url){
     const f=relative(url)
     if(f===entry){
       // The original remote iframe is handled by the isolated official preview.
       if(spec.panel&&/name\s*:\s*["']danmakuFlowOfficial["']/.test(spec.code))return spec.code.replace(/<iframe\b[^>]*\/>/i,'<p>请在插件管理的「官方弹幕」页安全预览，以下设置仍可使用。</p>')
       return spec.code
     }
     if(!Object.hasOwn(spec.files,f))throw Error('目录中找不到 '+f)
     return spec.files[f]
   },
   addStyle(css){
    const el=document.createElement('style')
    el.textContent=cssText(css)
    document.head.append(el)
   }}
 const component=await lib.loadModule('/'+entry,opts)
 const app=Vue.createApp(component)
 app.config.errorHandler=err=>{root.textContent='小程序执行异常 · '+String(err.message||err).slice(0,120)}
 app.use(ElementPlus)
 const methods={
   s_lodash:_,s_danmakuGetters:getters,s_danmakuTesters:testers,s_registerClient:register,s_wsevent:bus,
   s_loadSettings:async()=>structuredClone(settings),
   s_saveSettings:value=>{
    const data=JSON.parse(JSON.stringify(value))
    const pending=request('settings',data).then(ok=>{
     if(ok===false)return false
     settings=data
     return true
    })
    // V1 watchers can omit await. Keep errors observable to callers which do await.
    pending.catch(err=>console.warn('小程序偏好未保存',err.message))
    return pending
   },
   s_apis:{loginSession:()=>{},getGiftList:()=>request('gifts')},
   s_system:{copyText:text=>request('copy',String(text)),sendChat:d=>request('chat',String(d?.data?.content||d?.content||d||''))},
   s_asset:asset,obsLink:spec.obsLink,dirPath:spec.folder?'/'+prefix:'/',configurations:spec.configurations
 }
 Object.assign(app.config.globalProperties,methods,{$store:{state:store}})
 app.mount(root)
 root.dataset.mounted='true'
 emit('ready',{id})
})().catch(error=>{
 document.getElementById('root').textContent='小程序加载失败 · '+String(error.message||error).slice(0,180)
})
