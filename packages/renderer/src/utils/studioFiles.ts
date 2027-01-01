// Only keep file paths below the folder selected by the user. No absolute paths.
export async function readStudioFolder(list:File[],applet=false){
 const result:Record<string,string>=Object.create(null)
 const supported=/\.(html?|css|js|mjs|json|txt|svg|woff2?|ttf|otf|png|jpe?g|webp|gif|mp3|wav|ogg)$/i
 let size=0
 for(const f of list){
  const key=f.webkitRelativePath.split('/').slice(1).join('/')
  if(!key||key.split('/').some(k=>!k||k.startsWith('.')||k==='node_modules')||!supported.test(key)&&!(applet&&/\.(vue|ts)$/i.test(key)))continue
  size+=f.size
  if(size>8000000||f.size>4000000||Object.keys(result).length>=500)throw Error('目录最多 500 个文件、8 MB，单文件不超过 4 MB')
  if(/[\\:?*"<>\x00-\x1f#%]/.test(key))throw Error('不支持的文件名 '+key)
  if(/\.(woff2?|ttf|otf|png|jpe?g|webp|gif|mp3|wav|ogg)$/i.test(key)){
   const bytes=new Uint8Array(await f.arrayBuffer())
   let s=''
   for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384))
   result[key]=btoa(s)
  }else result[key]=await f.text()
 }
 return result
}

