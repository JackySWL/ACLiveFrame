'use strict'
const types={html:'text/html',htm:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',json:'application/json',svg:'image/svg+xml',txt:'text/plain',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',otf:'font/otf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg'}
const ext=f=>f.split('.').at(-1).toLowerCase()
const binary=f=>/^(woff2?|ttf|otf|png|jpe?g|gif|webp|mp3|wav|ogg)$/.test(ext(f))
function valid(f,applet=false){
 if(!f||f.length>240||/[\\:?*"<>\x00-\x1f#%]/.test(f)||f.split('/').some(k=>!k||k.startsWith('.')||k==='__proto__'))return false
 return Object.hasOwn(types,ext(f))||applet&&['vue','ts'].includes(ext(f))
}
function files(object,applet=false){
 const out=Object.create(null)
 for(const [name,body] of Object.entries(object||{})){
   if(!valid(name,applet)||typeof body!=='string'||binary(name)&&!/^[a-zA-Z0-9+/]*={0,2}$/.test(body))throw Error('不支持的文件名或内容 '+name.slice(0,100))
   out[name]=body
 }
 if(Object.keys(out).length>500)throw Error('单个网页或小程序最多支持 500 个文件')
 return out
}
const prefix='/configFiles/selfDanmaku/'
function serve(name,cfg,res,base,done){
 if(!valid(name))return done(404)
 const page=/^html?$/.test(ext(name))
 const body=page?(name==='index.html'?cfg.html:cfg.customPages[name]):cfg.customFiles[name]
 if(typeof body!=='string')return done(404)
 const scope=base+prefix
 res.setHeader('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' "+scope+"; style-src 'unsafe-inline' "+scope+"; font-src data: "+scope+"; img-src data: https: http:; media-src data: "+scope+"; connect-src "+scope+"; base-uri 'none'; form-action 'none'; frame-ancestors 'self' file: http://localhost:* http://127.0.0.1:*")
 res.setHeader('Referrer-Policy','no-referrer')
 if(!page)res.setHeader('Access-Control-Allow-Origin','null')
 const bytes=binary(name)?Buffer.from(body,'base64'):body||(page?'<p style="color:white">请先在弹幕管理中保存自定义网页</p>':'')
 return done(200,bytes,types[ext(name)]+(binary(name)?'':'; charset=utf-8'))
}
function readOld(entries,cfg){
 const assets={},pages={}
 for(const f of entries){
  const match=f.entryName.replaceAll('\\','/').match(/(?:^|\/)selfDanmaku\/(.+)$/i)
  if(!match||!valid(match[1]))continue
  if(f.header.size>4e6)throw Error('旧网页素材超过单文件上限')
  const name=match[1],body=f.getData().toString(binary(name)?'base64':'utf8')
  if(name==='index.html')cfg.html=body
  else if(/\.html?$/i.test(name))pages[name]=body
  else assets[name]=body
 }
 if(Object.keys(assets).length)cfg.customFiles={...cfg.customFiles,...assets}
 if(Object.keys(pages).length)cfg.customPages={...cfg.customPages,...pages}
}
module.exports={valid,files,serve,readOld,prefix}

