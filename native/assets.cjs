const fs=require('node:fs'),path=require('node:path')
async function pick(kind,win,electron,engine,valid){
 const filter=kind==='image'?['png','jpg','jpeg','webp','gif']:kind==='font'?['ttf','otf','woff','woff2']:['mp3','wav','ogg']
 const {canceled,filePaths}=await electron.dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'本地素材',extensions:filter}]})
 if(canceled||!valid())return
 const f=filePaths[0],ext=path.extname(f).toLowerCase().slice(1)
 if(!filter.includes(ext)||fs.statSync(f).size>24*1024*1024)throw Error('请选择小于 24 MB 的素材')
 const file=require('node:crypto').randomUUID()+'.'+ext
 fs.mkdirSync(path.join(engine.dir,'assets'),{recursive:true})
 fs.copyFileSync(f,path.join(engine.dir,'assets',file))
 return '/assets/'+file
}
function serve(url,engine,done,req,res){
 if(!/^\/assets\/[\da-f-]{36}\.(png|jpg|jpeg|webp|gif|ttf|otf|woff2?|mp3|wav|ogg)$/.test(url))return done(404)
 const f=path.join(engine.dir,url)
 const ext=url.split('.').pop()
 const type={mp3:'audio/mpeg',ogg:'audio/ogg',wav:'audio/wav',ttf:'font/ttf',otf:'font/otf',woff:'font/woff',woff2:'font/woff2',jpg:'image/jpeg'}[ext]||'image/'+ext
 const stat=fs.statSync(f,{throwIfNoEntry:false})
 if(!stat?.isFile()||stat.size>24*1024*1024)return done(404)
 if(!res)return done(200,fs.readFileSync(f),type)
 const size=stat.size,range=req.headers.range
 let start=0,end=size-1
 res.setHeader('Accept-Ranges','bytes')
 if(range){
  const match=/^bytes=(\d*)-(\d*)$/.exec(range)
  if(match?.[1]){start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]))}
  else if(match?.[2])start=Math.max(0,size-Number(match[2]))
  else start=size
  if(start>end){res.setHeader('Content-Range','bytes */'+size);return done(416)}
  res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)
 }
 res.writeHead(range?206:200,{'Content-Type':type,'Content-Length':end-start+1})
 if(!size)return res.end()
 const stream=fs.createReadStream(f,{start,end})
 res.once('close',()=>stream.destroy())
 stream.on('error',()=>res.destroy())
 stream.pipe(res)
}
module.exports={pick,serve}
