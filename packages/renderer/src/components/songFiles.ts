import {computed,ref,watch,type ComputedRef} from 'vue'

/** Keep long libraries and request histories out of the live scrolling DOM. */
export function songPages<T>(items:ComputedRef<T[]>,size=30){
 const page=ref(1)
 const pages=computed(()=>Math.max(1,Math.ceil(items.value.length/size)))
 watch(pages,n=>{if(page.value>n)page.value=n})
 const visible=computed(()=>items.value.slice((page.value-1)*size,page.value*size))
 return {page,pages,visible}
}

export function downloadSongFile(name:string,body:string){
 const url=URL.createObjectURL(new Blob(['\uFEFF',body],{type:name.endsWith('.csv')?'text/csv;charset=utf-8':'text/plain;charset=utf-8'}))
 const link=document.createElement('a')
 link.href=url
 link.download=name
 link.click()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}

export function csvRow(values:string[]){
 return values.map(value=>{
  const clean=String(value??'').replace(/[\r\n\t]+/g,' ')
  const prefix=/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(clean)?"'":''
  return '"'+prefix+clean.replace(/"/g,'""')+'"'
 }).join(',')
}

export async function readSongFile(file:File){
 if(!/\.txt$/i.test(file.name))throw Error('请选择 .txt 文本文件。可以先下载下方模板，用记事本编辑。')
 if(!file.size)throw Error('文件是空的，请先填入歌名。')
 if(file.size>1024*1024)throw Error('文件超过 1 MB，请分成几份再导入。')
 const bytes=await file.arrayBuffer()
 let text:string
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
 catch{
  try{text=new TextDecoder('gb18030',{fatal:true}).decode(bytes)}
  catch{throw Error('文字编码无法识别。请用记事本打开文件，另存为 UTF-8 格式再试。')}
 }
 if(!text.trim())throw Error('没有读到歌名，请每行填写一首。')
 if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text))throw Error('文件含有特殊字符。请用记事本另存为 UTF-8 的纯文本。')
 return text
}
