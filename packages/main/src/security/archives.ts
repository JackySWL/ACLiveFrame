import * as fs from 'node:fs'
import * as path from 'node:path'

export function relativeMember(name:string,allowDir=false){
 if(typeof name!=='string'||name.length>450||/[:\x00-\x1f*?"<>|]/.test(name))throw Error('无效插件文件名')
 const parts=name.replace(/\\/g,'/').replace(/^(?:\.\/)+/,'').replace(/\/$/,'').split('/')
 if(allowDir&&parts.length===1&&['','.'].includes(parts[0])&&!/^[\\/]/.test(name))return '.'
 for(const segment of parts)if(!segment||/[. ]$/.test(segment)||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(segment))throw Error('插件内容必须位于其专属目录')
 return parts.join('/')
}
export async function extractSafe(file:string,target:string){
 if(fs.statSync(file).size>128*1024*1024)throw Error('插件包过大')
 const seen=new Set<string>();let total=0,count=0
 function size(n:number){
   total+=n
   if(!Number.isSafeInteger(n)||n<0||++count>8000||total>256*1024*1024)throw Error('插件解压大小或数量超限')
 }
 function member(name:string,dir:boolean){
   const rel=relativeMember(name,dir),key=rel.toLowerCase()
   if(seen.has(key))throw Error('插件存在重复文件')
   seen.add(key)
   return path.join(target,rel)
 }
 const ext=path.extname(file).toLowerCase()
 if(ext==='.zip'){
   const z=await (await import('unzipper')).Open.file(file)
   for(const f of z.files){
     const dir=f.type==='Directory'
     size(f.uncompressedSize)
     const to=member(f.path,dir)
     if(dir){await fs.promises.mkdir(to,{recursive:true});continue}
     await fs.promises.mkdir(path.dirname(to),{recursive:true})
     const out=await fs.promises.open(to,'wx')
     try{
       let n=0
       for await (const buf of f.stream() as any){
         n+=buf.length
         if(n>f.uncompressedSize)throw Error('插件文件长度异常')
         await out.writeFile(buf)
       }
       if(n!==f.uncompressedSize)throw Error('插件不完整')
     }finally{await out.close()}
   }
 }else if(ext==='.gz'||ext==='.tar'){
   const tar=await import('tar')
   let invalid=false
   await tar.extract({file,cwd:target,strict:true,noChmod:true,preservePaths:false,filter:(name,entry)=>{
     if(invalid)return false
     try{
       const e=entry as {type:string,size:number}
       if(!['Directory','File','OldFile'].includes(e.type))throw Error()
       size(e.size);member(name,e.type==='Directory')
       return true
     }catch{invalid=true;return false}
   }})
   if(invalid)throw Error('插件不允许链接、重复路径或超限内容')
 }else throw Error('仅支持 ZIP、TAR 或 TAR.GZ 插件')
}
