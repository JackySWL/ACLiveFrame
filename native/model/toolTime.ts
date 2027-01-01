// This file is shared by the Electron page and the browser source.
export type ToolTimer = { mode:'up'|'down', span:number, elapsed:number, started:number, reset?:boolean }
export type ToolOutput = { label?:string, timer?:ToolTimer, until?:number, value?:string }
const pad = (part:number) => String(part).padStart(2,'0')
export function durationText(seconds:number) {
  return [Math.floor(seconds/3600), Math.floor(seconds/60)%60, seconds%60].map(pad).join(':')
}
export function elapsed(t:ToolTimer, at:number) {
  return t.elapsed + (t.started ? Math.max(0,at-t.started) : 0)
}
export function toolText(tool:ToolOutput, at:number) {
  const t=tool.timer
  if (t) {
    const ms=elapsed(t,at)
    if(t.mode==='up') return durationText(Math.floor(ms/1000))+'.'+pad(Math.floor(ms/10)%100)
    return durationText(t.reset ? 0 : Math.max(0,Math.ceil((t.span-ms)/1000)))
  }
  if(tool.until) return Math.max(0,Math.ceil((tool.until-at)/1000))+' 秒'
  if(tool.value==='clock') {
    const d=new Date(at)
    return [d.getHours(),d.getMinutes(),d.getSeconds()].map(pad).join(':')
  }
  return tool.value || ''
}
export function refreshMs(tool?:ToolOutput|null) {
  if(tool?.timer?.started) return tool.timer.mode==='up' ? 40 : 200
  return tool?.value==='clock'||tool?.until ? 200 : 0
}
