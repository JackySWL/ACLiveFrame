'use strict'
// This offline page deliberately shares both of the real OBS renderers.
const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'../native')
const title='投桃与超级聊预览.html'
function gallery(){
 const {SKIN_PACKS}=require('../native/lib/skinPacks')
 const palette=[
  ['lucky-lamb','剪纸年画','#ffb07b'],['snowy-cabin','冬日水彩','#9ee4fe'],
  ['star-whale','星云幻想','#a4b5ff'],['hanabi-night','浮世版画','#ffa895'],
  ['sakura-glass','少女漫画','#ffafd6'],['cyber-neon','像素街机','#72f7fe'],
  ['cream-sweet','黏土甜点','#ffd897'],['obsidian-gold','珠宝光影','#ebcc82']
 ].map(([id,medium,accent])=>({id,medium,accent,name:SKIN_PACKS.find(s=>s.id===id).name}))
 const images={}
 for(const {id} of palette)for(const n of [10,66,233,520]){
   const src='/imgs/skin/'+id+'-'+n+'.webp'
   images[src]='data:image/webp;base64,'+fs.readFileSync(path.join(root,'assets',src)).toString('base64')
 }
 const read=name=>fs.readFileSync(path.join(root,name),'utf8')
 const css=read('peach-stories.css')+'\n'+read('encore.css').match(/@keyframes en-read[^\n]+/)[0]
 return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';img-src data:;style-src 'unsafe-inline';script-src 'unsafe-inline';base-uri 'none';form-action 'none'">
<title>投桃与超级聊 · ACLiveFrame</title><style>
*{box-sizing:border-box}
:root{font:15px/1.45 "Microsoft YaHei UI","Microsoft YaHei",sans-serif;color:#edf0fa;background:#131520;color-scheme:dark}
body{margin:0;background:radial-gradient(ellipse 56% 46% at 80% 2%,#292e48,transparent);min-height:100vh}
main{max-width:1150px;margin:0 auto;padding:24px 28px}
h1{font-size:27px;margin:1px 0;letter-spacing:1px}
header,.tools,.layout{display:flex;gap:16px;align-items:center}
header{justify-content:space-between;margin-bottom:23px;flex-wrap:wrap}
header small{color:var(--accent);font:600 11px/1.4 "Segoe UI",sans-serif;letter-spacing:.16em}
button,input{font:inherit;color:inherit;border:1px solid #464a60;background:#242739;border-radius:9px;padding:10px 13px;min-width:0}
button{cursor:pointer}button:hover{border-color:#bbc4e7}button:disabled{cursor:default}
button:focus-visible,input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.tools{gap:9px;flex-wrap:wrap}.tools label{font-size:14px;color:#dce1f3}.tools input{width:260px}
.tools button{min-width:90px;font-size:14px}
.layout{align-items:start;gap:24px}
nav{flex:none;display:grid;grid-template-columns:1fr;gap:7px;width:194px;margin-top:27px}
nav button{font-size:14px;display:flex;align-items:center;gap:8px;position:relative;padding:6px 8px;border-color:transparent;background:transparent;text-align:left}
nav button[aria-pressed=true]{color:var(--accent);border-color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,#141722)}
nav button small{display:block;font-size:12px;color:#aeb5cf;margin-top:3px}
nav img{width:45px;height:48px;object-fit:contain}
#samples{flex:1;min-width:0}
.line{display:grid;align-items:center;grid-template-columns:44px minmax(0,1fr) minmax(0,1.17fr);gap:16px}
.line+.line{border-top:1px solid #ffffff17;padding:11px 0}
.colhead{font-size:13px;color:#bcc4e0;padding:0 0 8px;letter-spacing:.06em}
.line .value{font:700 21px/1.1 "Segoe UI",sans-serif;color:var(--accent);font-variant-numeric:tabular-nums}
.value small{display:block;font:12px "Microsoft YaHei";margin-top:5px;color:#adb5cf}
.story-stage{font-size:17px;font-weight:600}
footer{margin:10px 0;color:#b4bcd5;font-size:13px;text-align:center}
[hidden]{display:none!important}
@media(max-width:975px){.layout{display:block}nav{grid-template-columns:repeat(4,1fr);width:auto;margin:0 0 20px}nav button{border-color:#343a50}main{padding:18px}.tools{gap:6px}}
@media(max-width:720px){.line{grid-template-columns:36px minmax(0,1fr);gap:10px}.line .value{grid-row:span 2;align-self:start;margin-top:9px}.colhead{display:none}nav{grid-template-columns:repeat(2,1fr);gap:5px}nav img{width:34px;height:37px}nav button{font-size:13px;gap:4px}main{padding:12px}.tools label{width:100%}.tools input{width:auto;flex:1}.story-stage{font-size:16px}h1{font-size:22px}}
${css}
</style></head>
<body><main>
<header><div><small>ACLIVEFRAME　 /　 R5.3.0</small><h1>投桃与超级聊</h1></div>
<div class="tools"><label for="word">试写留言</label><input id="word" maxlength="120" autocomplete="off" placeholder="今晚的歌声好温柔！"><button id="motion" type="button">暂停动画</button></div></header>
<div class="layout"><nav aria-label="选择皮肤"></nav><div id="samples" aria-live="polite"></div></div>
<footer>左边是投桃弹幕，右边是同款超级聊。这里只试外观，直播时按你设置的门槛触发。留言不会发送或保存。</footer>
</main>
<script>
${read("encore.js")}
const palette=${JSON.stringify(palette)},images=${JSON.stringify(images)}

const nav=document.querySelector('nav'),display=document.getElementById('samples')
const input=document.getElementById('word'),motion=document.getElementById('motion')
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const asset=src=>images[src],tiers=[10,66,233,520]
function add(parent,tag,cls,txt=''){
 const node=document.createElement(tag);node.className=cls;node.textContent=txt;parent.append(node);return node
}
let index=0,paused=false
const message=()=>input.value||input.placeholder
function select(id){
 index=id
 const s=palette[id],v={pinSkin:s,useBasicSkin:true,skinMotion:!paused&&!reduce.matches}
 document.documentElement.style.setProperty('--accent',s.accent)
 ;[...nav.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===id)))
 display.querySelectorAll('.card').forEach(node=>node.encoreResize?.disconnect())
 display.replaceChildren()
 const head=add(display,'div','line colhead')
 for(const name of ['档位','投桃弹幕','同款超级聊'])add(head,'span','',name)
 for(const [i,amount] of tiers.entries()){
   const line=add(display,'div','line')
   add(add(line,'div','value',amount),'small','','桃')
   const row=add(add(line,'div','flow story-stage'),'article','gift')
   window.encore.reward(row,s,{peach:true,count:amount},v,null,asset)
   const name=['晚风','奶糖','月亮邮差','星光汽水'][i]
   add(row,'b','nickName',name)
   add(row,'span','content','送出 主页桃子 × '+amount)
   const card=add(add(line,'div','story-stage'),'div','card')
   window.encore.storyCard(card,{peach:true,amount,name,content:message(),end:Date.now()+60000},v,null,asset)
 }
 motion.disabled=reduce.matches
 motion.textContent=reduce.matches?'系统静态模式':paused?'播放动画':'暂停动画'
 motion.setAttribute('aria-pressed',String(!v.skinMotion))
}
palette.forEach((s,i)=>{
 const b=add(nav,'button','')
 const pic=add(b,'img','')
 pic.src=asset('/imgs/skin/'+s.id+'-520.webp');pic.alt=''
 add(add(b,'span','',s.name),'small','',s.medium)
 b.onclick=()=>select(i)
})
motion.onclick=()=>{paused=!paused;select(index)}
reduce.addEventListener('change',()=>select(index))
input.oninput=()=>{for(const m of display.querySelectorAll('.en-msg'))m.textContent=message()}
select(index)
</script></body></html>`
}
module.exports={title,gallery}
