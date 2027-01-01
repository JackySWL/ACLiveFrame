'use strict'
const http=require('node:http'),path=require('node:path'),fs=require('node:fs')
const {types}=require('./engine.cjs')
const {audiencePeach,peachPanel}=require('./distribution.cjs')
const site=require('./site.cjs')
const skinArt=fs.readFileSync(path.join(__dirname,'skin-art.css'),'utf8').replaceAll('./assets/imgs/skin/','/imgs/skin/')+'\n'+fs.readFileSync(path.join(__dirname,'club-art.css'),'utf8')
const encoreCSS=fs.readFileSync(path.join(__dirname,'encore.css'),'utf8').replaceAll('./assets/imgs/skin/','/imgs/skin/')+'\n'+['reward.css','peach-stories.css'].map(file=>fs.readFileSync(path.join(__dirname,file),'utf8')).join('\n')
const routes=['danmaku','peachGoal','peachLeaderboard','applets','interaction','danmakuSelf','superChat','tools']
// Legacy /events subscribers still receive the full state. Built-in sources opt into smaller frames.
function selectFrame(state,kind){
 if(!routes.includes(kind))return state
 const {epoch,room,visual,metrics}=state
 const base={epoch,room,visual,metrics,...(state.rehearsal?{rehearsal:true}:{})}
 switch(kind){
  case 'danmaku':return {...base,skin:state.skin,widgets:state.widgets,types:state.types,lines:state.lines,cards:state.cards,capsules:state.capsules,...(state.club?{club:state.club}:{})}
  case 'danmakuSelf':return {...base,lines:state.lines,applets:state.applets,context:state.context,types:state.types,topUsers:state.topUsers}
  case 'superChat':return {...base,cards:state.cards,capsules:state.capsules}
  case 'peachGoal':return {...base,goal:state.goal}
  case 'peachLeaderboard':return {...base,goal:state.goal,widgets:state.widgets}
  case 'applets':return {...base,playing:state.playing,lyrics:state.lyrics,songs:state.songs}
  case 'tools':return {...base,tool:state.tool}
  case 'interaction':return {...base,draw:state.draw,vote:state.vote}
 }
}
function outputs(engine,onChange,port=1299,context=()=>({port}),simulation=false){
 const bootId=require('node:crypto').randomUUID()
 let settled
 const ready=new Promise(r=>{settled=r})
 const clients=new Set()
 const root=path.join(__dirname,'assets')
 const status={previewKey:require('node:crypto').randomUUID(),base:'',error:'',fonts:fs.readdirSync(path.join(root,'fonts')).filter(f=>/\.(ttf|woff2?|otf)$/i.test(f))}
 const builtins=new Map()
 for(const folder of ['common','emojis','gif','skin','club']){
  const dir=path.join(root,'imgs',folder)
  if(!fs.existsSync(dir))continue
  const mime={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',svg:'image/svg+xml',webp:'image/webp'}
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
   const ext=entry.name.split('.').at(-1).toLowerCase()
   if(entry.isFile()&&Object.hasOwn(mime,ext))builtins.set('/imgs/'+folder+'/'+entry.name,mime[ext])
  }
 }
 const hostname='127.0.0.1'
 const original=engine
 let rehearsal=null
 function data(local=false,engine=rehearsal?.studio||original){
   const state=engine.publicData(local,true)
   state.widgets=state.visual.useBasicSkin?null:local&&engine.config.toolWidgets||engine.config.widgets
   if(local)state.metrics={...engine.metrics,startedAt:engine.room===engine.owner?state.goal?.activeSession?.startedAt||0:0}
   state.epoch=engine.roomEpoch
   if(rehearsal){
     state.rehearsal=true
     state.epoch='sim:'+rehearsal.id
     state.context={port,liveID:'simulation',socket:0}
   }else state.context=context()
   state.types=types
   state.topUsers=engine.topUsers
   state.tool=rehearsal?require('./rehearsal.cjs').shifted(engine.games,engine).tool:engine.games.tool
   state.applets=engine.config.applets.map(({name,id,liveOnly,revision})=>({name,id,liveOnly,revision}))
   return state
 }
 function heartbeat(sub){
   if(sub.peer){
     if(sub.peer.readyState!==1)return
     if(!sub.alive){sub.peer.terminate();return}
     sub.alive=false
     sub.peer.ping()
   }else sub.write(': keep-alive\n\n')
   sub.sentAt=Date.now()
 }
 function send(res,payload){
   if(res.destroyed||res.writableEnded)return
   if(res.peer){
     if(res.peer.readyState!==1)return
     if(res.peer.bufferedAmount>1024*1024){res.peer.terminate();return}
   }
   if(res.writableLength>1024*1024){res.destroy();return}
   if(res.writableNeedDrain){res.needsUpdate=true;return}
   res.needsUpdate=false
   if(res.kind && res.last===payload){
     if(Date.now()-res.sentAt>15000)heartbeat(res)
     return
   }
   if(res.kind)res.last=payload
   res.sentAt=Date.now()
   if(res.peer)res.peer.send(payload)
   else res.write('data: '+payload+'\n\n')
 }
 function dispatch(targets){
   const frames=new Map(),states=[]
   for(const res of targets){
    const i=res.local?1:0,key=i+':'+(res.goalOnly?'goal':res.kind)
    if(!frames.has(key)){
     const state=states[i]??=data(res.local)
     frames.set(key,JSON.stringify(res.goalOnly?state.goal:selectFrame(state,res.kind)))
    }
    send(res,frames.get(key))
   }
 }
 const server=http.createServer((req,res)=>{
   function done(code,value='',type='text/plain; charset=utf-8'){res.writeHead(code,{'Content-Type':type});res.end(value)}
   try{
    const host=req.headers.host,local=['localhost:'+port,hostname+':'+port]
    const localMedia=req.headers.origin==='null'||req.headers['sec-fetch-site']==='cross-site'
    const media=localMedia&&['image','audio','font'].includes(req.headers['sec-fetch-dest'])&&(req.url.startsWith('/assets/')||req.url.startsWith('/fonts/')||builtins.has(req.url.split('?')[0]))
    const request=new URL(req.url,status.base)
    const staticFile=request.pathname.startsWith(site.prefix)&&(req.headers.origin==='null'||!req.headers.origin&&['style','script','image','audio','font'].includes(req.headers['sec-fetch-dest']))
    const preview=request.searchParams.get('preview')===status.previewKey&&routes.some(x=>request.pathname==='/obs/'+x)
    if(!local.includes(host)||req.method!=='GET'||(!staticFile&&!preview&&!media&&((req.headers.origin&&req.headers.origin!=='http://'+host)||['cross-site','same-site'].includes(req.headers['sec-fetch-site']))))return done(403)
    const url=decodeURIComponent(request.pathname)
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'self' ws://127.0.0.1:* ws://localhost:"+port+" http://127.0.0.1:*; style-src 'unsafe-inline'; font-src 'self'; img-src 'self' data: https: http:; frame-src 'self'; base-uri 'none'; frame-ancestors 'none'")
    // Query flags (including desktop and preview) do not authorize private sources.
    if(!audiencePeach){
     if(/^\/api\/peach-(?:goal|leaderboard)(?:\/|$)/.test(url)||url==='/events'&&peachPanel(request.searchParams.get('source')))return done(404)
     if(url.startsWith('/obs/')&&peachPanel(url.slice(5)))return done(200,'<!doctype html><meta charset="utf-8"><style>html,body{background:transparent}</style>','text/html; charset=utf-8')
    }
    if(simulation){
     if(url.startsWith('/assets/')||['/advanced','/widget','/custom','/io-client.js'].includes(url))return done(404)
     res.setHeader('Content-Security-Policy',String(res.getHeader('Content-Security-Policy'))
       .replace('img-src \'self\' data: https: http:',"img-src 'self' data:")
       .replace(/connect-src [^;]+/,"connect-src 'self' ws://"+host))
    }
    if(preview)res.setHeader('Content-Security-Policy',String(res.getHeader('Content-Security-Policy')).replace("frame-ancestors 'none'","frame-ancestors file: http://localhost:* http://127.0.0.1:*"))
    if(url.startsWith(site.prefix))return site.serve(url.slice(site.prefix.length),rehearsal?.studio.config||engine.config,res,'http://'+host,done)
    if(url==='/events.js'||url==='/io-client.js')return done(200,fs.readFileSync(path.join(__dirname,url==='/events.js'?'events.js':'lib/io-client.js')),'text/javascript; charset=utf-8')
    if(url==='/api/client-version')return done(200,JSON.stringify({bootId}),'application/json')
    if(url==='/configFiles/config.json')return done(200,JSON.stringify({general:{port,socket:context().socket}}),'application/json')
    if(['/events','/api/peach-goal/events','/api/peach-leaderboard/events'].includes(url)){
     if(clients.size>=40)return done(503)
     res.local=request.searchParams.has('desktop');res.goalOnly=url!=='/events'
     const source=request.searchParams.get('source')
     res.kind=!res.goalOnly&&routes.includes(source)?source:''
     res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Connection':'keep-alive'})
     res.on('drain',()=>{if(res.needsUpdate&&clients.has(res))dispatch([res])})
     res.once('error',()=>res.destroy())
     res.once('close',()=>unsubscribe(res))
     subscribe(res);return
    }
    if(['/api/peach-goal','/api/peach-leaderboard'].includes(url))return done(200,JSON.stringify(data().goal),'application/json')
    if(url==='/obs/applets/'||url==='/obs/applets'&&request.searchParams.has('name')){
      const name=request.searchParams.get('name'),app=engine.config.applets.find(x=>x.name===name||x.folder===name)
      res.writeHead(302,{Location:app?'/obs/danmakuSelf?applet='+app.id:'/obs/applets'});return res.end()
    }
    if(routes.some(s=>url==='/obs/'+s)){
     const page=fs.readFileSync(path.join(__dirname,'overlay.html'),'utf8')
       .replace('/* skin-art */',()=>['/obs/danmaku','/obs/superChat'].includes(url)?skinArt+encoreCSS:'')
       .replace('<!-- encore -->',['/obs/danmaku','/obs/superChat'].includes(url)?'<script src="/encore.js"></script>':'')
       .replace('<!-- tool clock -->',url==='/obs/tools'?'<script src="/tool-time.js"></script>':'')
     const badge='<style>#stage{padding-top:26px}#stage>iframe{width:100%;height:calc(100vh - 32px)}</style><aside id="lab-badge" style="position:fixed;right:6px;top:2px;z-index:2147483647;background:#063e40;color:white;border-radius:4px;padding:2px 6px;font:12px sans-serif;pointer-events:none">离线模拟</aside>'
     return done(200,simulation?page.replace('</body>',badge+'</body>'):page,'text/html; charset=utf-8')
    }
    if(url==='/effects.js')return done(200,'window.scEffects='+fs.readFileSync(path.join(__dirname,'lib/effects.json'),'utf8')+';','text/javascript; charset=utf-8')
    if(url==='/encore.js')return done(200,fs.readFileSync(path.join(__dirname,'encore.js')),'text/javascript; charset=utf-8')
    if(url==='/decor.js')return done(200,fs.readFileSync(path.join(__dirname,'decor.js')),'text/javascript; charset=utf-8')
    if(url==='/widget'){
     const app=engine.config.applets.find(x=>x.id===request.searchParams.get('id'))
     const source=request.searchParams.has('panel')?app?.main:app?.obs
     if(!source)return done(404)
     res.setHeader('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; img-src data: http://"+host+"/assets/ http://"+host+"/imgs/; style-src 'unsafe-inline'; font-src data: http://"+host+"/fonts/ http://"+host+"/assets/; base-uri 'none'; form-action 'none'; frame-ancestors 'self' file: http://localhost:* http://127.0.0.1:*")
     const panel=request.searchParams.has('panel')
     const spec={panel,code:source,name:app.name,folder:app.folder,settings:app.settings,files:app.files,obsLink:app.obs?'http://'+host+'/obs/danmakuSelf?applet='+app.id:'',configurations:{name:app.name,configurations:{liveOnly:app.liveOnly,multiple:app.multiple}}}
     const code=['lib/vue.global.prod.js','lib/lodash.min.js','lib/dates.js','lib/element.js','lib/sfc.js','helpers.js','applet.js'].map(f=>fs.readFileSync(path.join(__dirname,f),'utf8').replace(/<\/script/gi,'<\\/script')).join('\n;\n')
     return done(200,'<!doctype html><meta charset="utf-8"><style>'+fs.readFileSync(path.join(__dirname,"lib/element.css"),"utf8")+'</style><style>body{margin:0;color:white;font:16px sans-serif}</style><style id="css"></style><div id="root"></div><script type="application/json" id="src">'+JSON.stringify(spec).replace(/</g,'\\u003c')+'</script><script>'+code+'</script>','text/html; charset=utf-8')
    }
    if(url==='/advanced'){
      res.setHeader('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; img-src data: https: http:; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; frame-ancestors 'self' file: http://localhost:* http://127.0.0.1:*")
      const code=['lib/vue.global.prod.js','lib/lodash.min.js','lib/dates.js','helpers.js','advanced.js'].map(f=>fs.readFileSync(path.join(__dirname,f),'utf8').replace(/<\/script/gi,'<\\/script')).join('\n;\n')
      return done(200,'<!doctype html><meta charset="utf-8"><style>body{margin:0;color:white;overflow:hidden}</style><style id="css"></style><div id="root"></div><script>'+code+'</script>','text/html; charset=utf-8')
    }
    if(url==='/tool-time.js')return done(200,'window.toolTime={};(function(exports){'+fs.readFileSync(path.join(__dirname,'lib/toolTime.js'),'utf8')+'})(window.toolTime);','text/javascript; charset=utf-8')
    if(url==='/widget-layout.js')return done(200,'window.widgetLayout={};(function(exports){'+fs.readFileSync(path.join(__dirname,'lib/widgetLayout.js'),'utf8')+'})(window.widgetLayout);','text/javascript; charset=utf-8')
    if(url==='/board-theme.js')return done(200,'window.boardTheme={};(function(exports){'+fs.readFileSync(path.join(__dirname,'lib/peachLeaderboardTheme.js'),'utf8')+'})(window.boardTheme);','text/javascript; charset=utf-8')
    if(url==='/goal-layout.js')return done(200,'window.goalLayout={};(function(exports){'+fs.readFileSync(path.join(__dirname,'lib/peachGoalLayout.js'),'utf8')+'})(window.goalLayout);','text/javascript; charset=utf-8')
    if(url==='/overlay.js')return done(200,fs.readFileSync(path.join(__dirname,'overlay.js')),'text/javascript; charset=utf-8')
    if(media&&req.headers.origin==='null'&&req.headers['sec-fetch-dest']==='font')res.setHeader('Access-Control-Allow-Origin','null')
    if(url.startsWith('/assets/'))return require('./assets.cjs').serve(url,engine,done,req,res)
    if(url==='/custom')return site.serve(request.searchParams.get('file')||'index.html',engine.config,res,'http://'+host,done)
    if(builtins.has(url))return done(200,fs.readFileSync(path.join(root,url)),builtins.get(url))
    if(status.fonts.some(f=>url==='/fonts/'+f))return done(200,fs.readFileSync(path.join(root,url)),'font/'+url.split('.').at(-1))
    done(404)
   }catch{if(!res.headersSent)done(400);else res.end()}
 })
 // OBS browser sources share an HTTP connection pool. A separate socket for
 // each built-in feed leaves HTTP slots free for images, fonts and iframes.
 // Keep EventSource at /events for existing clients. This socket is one-way.
 let feeds
 server.on('upgrade',(req,socket,head)=>{
   const deny=()=>socket.destroy()
   const host=req.headers.host
   if(req.method!=='GET'||req.socket.remoteAddress!==hostname||
     !(host===hostname+':'+port||host==='localhost:'+port)||
     req.headers.origin!=='http://'+host||clients.size>=40)return deny()
   try{
    const request=new URL(req.url,status.base)
    const kind=request.searchParams.get('source')
    if(!audiencePeach&&peachPanel(kind))return deny()
    if(request.pathname!=='/obs-feed'||!routes.includes(kind)||request.host!==host)return deny()
    feeds??=new (require('ws').WebSocketServer)({noServer:true,clientTracking:false,perMessageDeflate:false,maxPayload:128})
    feeds.handleUpgrade(req,socket,head,peer=>{
     const sub={peer,kind,local:request.searchParams.has('desktop'),alive:true}
     peer.on('message',()=>peer.terminate())
     peer.on('error',()=>peer.terminate())
     peer.on('pong',()=>{sub.alive=true})
     peer.once('close',()=>unsubscribe(sub))
     subscribe(sub)
    })
   }catch{deny()}
 })
 function subscribe(sub){
   clients.add(sub)
   if(!pulse)pulse=setInterval(onPulse,1000)
   dispatch([sub])
 }
 function unsubscribe(sub){
   sub.last=null;clients.delete(sub)
   if(!clients.size){clearInterval(pulse);pulse=undefined;clearTimeout(timer);timer=null}
 }
 function resetFeeds(){
   for(const sub of [...clients]){
    unsubscribe(sub)
    if(sub.peer)sub.peer.close(1001)
    else sub.end()
   }
 }
 server.on('error',e=>{status.error=e.code==='EADDRINUSE'?'端口已被占用，请先退出旧版或在设置中更换端口':e.code;status.base='';settled(false);onChange()})
 server.listen(port,hostname,()=>{port=server.address().port;status.base='http://'+hostname+':'+port;settled(true);onChange()})
 let timer
 function emit(){
   if(!clients.size||timer)return
   timer=setTimeout(()=>{timer=null;dispatch(clients)},80)
 }
 let pulse,lastContext=''
 function onPulse(){
   if(!clients.size||timer)return
   const update=[]
   let selfChanged
   const now=Date.now()
   for(const res of clients){
     if(!res.kind){update.push(res);continue}
     if(res.kind==='danmakuSelf'){
       if(selfChanged===undefined){
         const key=JSON.stringify(context())
         selfChanged=key!==lastContext;lastContext=key
       }
       if(selfChanged){update.push(res);continue}
     }
     if(res.needsUpdate&&!res.writableNeedDrain){update.push(res);continue}
     if(!res.destroyed&&!res.writableEnded&&!res.writableNeedDrain&&now-res.sentAt>=15000){
       heartbeat(res)
     }
   }
   if(update.length)dispatch(update)
 }
 function rehearse(room){
   if(!status.base||status.error)throw Error('挂件服务未就绪，请先检查 OBS 浏览器来源的本机端口')
   if(rehearsal)throw Error('已有模拟正在运行')
   rehearsal=room
   emit()
   // A borrowed feed never closes the production listener.
   return {status,emit,close(){if(rehearsal===room){rehearsal=null;emit()}}}
 }
 return {status,ready,emit,rehearse,reconnect:resetFeeds,close(){clearInterval(pulse);clearTimeout(timer);resetFeeds();feeds?.close();server.close();server.closeAllConnections?.()}}
}
module.exports={outputs,routes,selectFrame}
