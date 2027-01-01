'use strict'
// Standalone, offline swatch sheet. Keep the same drawings, animation and
// colors as the OBS page. No fonts, network calls, accounts or live data.
const fs = require('node:fs')
const path = require('node:path')
const native = path.resolve(__dirname, '../native')
const {SKIN_PACKS} = require('../native/lib/skinPacks')
const title = '四款弹幕皮肤预览.html'
const names = ['小雪', '年糕', '星光汽水', '夏夜']
const notes = ['飘雪与暖窗', '羊年 · 小羊拜年', '星鲸与流星', '灯笼与烟花']
const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function gallery(){
  const art = fs.readFileSync(path.join(native, 'skin-art.css'), 'utf8').replace(
    /url\('\.\/assets\/imgs\/skin\/([a-z]+\.svg)'\)/g,
    (_, file) => "url('data:image/svg+xml;base64,"+fs.readFileSync(path.join(native,'assets/imgs/skin',file)).toString('base64')+"')"
  )
  const illustrated=SKIN_PACKS.filter(item=>item.illustrated)
  const images={}
  for(const name of ['skin/present.svg',...[1,2,3,4].map(n=>'common/peach-tier'+n+'.png'),...illustrated.flatMap(s=>[10,66,233,520].map(n=>'skin/'+s.id+'-'+n+'.webp'))]){
    const bytes=fs.readFileSync(path.join(native,'assets/imgs',name))
    images['/imgs/'+name]='data:image/'+(name.endsWith('svg')?'svg+xml':name.endsWith('webp')?'webp':'png')+';base64,'+bytes.toString('base64')
  }
  const runtime=fs.readFileSync(path.join(native,'encore.js'),'utf8')
  const cards = illustrated.map((s, i) => {
    const data = 'data-skin="'+s.id+'" data-motion="'+(s.motion?'on':'off')+'"'
    const mascot = s.id==='snowy-cabin'||s.id==='lucky-lamb'?'<span class="af-mascot" aria-hidden="true"></span>':''
    const bubble = '<div class="af-bubble" '+data+' style="border:1px solid '+escape(s.previewBorder)+';background:'+escape(s.previewBg)+';color:'+escape(s.previewText)+'">'+mascot+'<b style="color:'+escape(s.previewNick)+'">'+names[i]+'</b><span class="message">晚上好，今天也来啦！</span></div>'
    return '<section class="swatch c'+i+'"><div class="caption"><h2>'+escape(s.name)+'</h2><span class="note">'+notes[i]+'</span><small class="'+(s.motion?'motion':'still')+'">'+(s.motion?'动态':'静态')+'</small></div><div class="stage flow">'+bubble+'</div></section>'
  }).join('\n')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>四款弹幕皮肤 · ACLiveFrame</title>
<style>
*{box-sizing:border-box}
:root{font-family:"Microsoft YaHei UI","Microsoft YaHei",sans-serif;color:#17304c;background:#edf1f8;line-height:1.5}
body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 20% 3%,#faffff 0,transparent 53%),radial-gradient(ellipse at 94% 10%,#fff4e9,transparent 62%)}
main{width:min(1080px,100%);margin:auto;padding:24px 28px 18px}
header,.brand,.caption,.actions,footer{display:flex;align-items:center;gap:12px}
header{justify-content:space-between;gap:24px;margin-bottom:20px}
.brand{font:700 13px/1.3 "Segoe UI",sans-serif;color:#3054ad;letter-spacing:.2px;gap:6px}
.brand i{width:17px;height:14px;background:#335be8;border-radius:4px;position:relative}
.brand i:before{content:"";position:absolute;left:6px;top:4px;border-left:5px solid #fff;border-top:3px solid transparent;border-bottom:3px solid transparent}
.brand i:after{content:"";position:absolute;bottom:-2px;left:3px;border-right:4px solid transparent;border-top:4px solid #335be8}
h1{font-size:clamp(22px,3.15vw,30px);margin:5px 0 0;letter-spacing:1px}
.actions{flex-wrap:wrap;gap:8px;justify-content:flex-end}
input,button,select{font:inherit;font-size:14px;border:1px solid #cbd6e7;border-radius:11px;height:42px;padding:0 13px;color:#234060;background:white}
select{font-weight:600;color:#2549af}
button{cursor:pointer;color:#2549af;font-weight:600;transition:.2s background}
button:hover{background:#ebf0ff}button:disabled{color:#59687e;cursor:default}
input{width:clamp(190px,24vw,280px)}
button:focus-visible,input:focus-visible{outline:3px solid #658aff;outline-offset:1px}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.swatch{background:#fff;border:1px solid #dde4ed;box-shadow:0 7px 16px #102e5607;border-radius:20px;padding:10px 12px 12px}
.caption{margin:0 2px 8px;gap:10px}.caption h2{margin:0;font-size:19px;letter-spacing:1px}.note,footer{color:#596d83;font-size:13px}
small{margin-left:auto;font-size:12px;letter-spacing:1px;padding:3px 9px;border-radius:8px;font-weight:600;color:#396759;background:#dff5ed}
.motion{color:#5151ae;background:#ebeaff}
.stage{display:flex;flex-direction:column;justify-content:center;gap:7px;padding:10px;border-radius:13px;background-size:cover}
.c0 .stage{background:linear-gradient(124deg,#799fc0,#c1ebfb 90%)}
.c1 .stage{background:linear-gradient(124deg,#ffe7c0,#ffab9b)}
.c2 .stage{background:radial-gradient(circle at 85% 4%,#4f6096,transparent 62%),#242c50}
.c3 .stage{background:radial-gradient(circle at 78% 4%,#8a556b,transparent 61%),#35243d}
body.dark .stage{background:#1c2230}body.light .stage{background:#f0f3f8}
${art}
.stage .af-bubble{font-size:clamp(15px,1.7vw,18px);font-weight:600}
.stage>.af-bubble:first-child{display:flex;flex-wrap:wrap;align-items:center;gap:3px 9px;min-height:60px}
${fs.readFileSync(path.join(native,'reward.css'),'utf8')}
${fs.readFileSync(path.join(native,'peach-stories.css'),'utf8')}
@keyframes en-read{0%,11%,100%{transform:none}85%,97%{transform:translateY(var(--read-end))}}
.stage{container-type:inline-size}
.stage .reward-seal{display:grid}
.stage b{font-weight:700}
.message{white-space:pre-wrap;min-width:0;overflow-wrap:anywhere}
footer{justify-content:space-between;margin:16px 2px 0;flex-wrap:wrap}
footer b{color:#2d4461}
@media(max-width:790px){header{display:block}main{padding:18px}.actions{margin-top:12px;justify-content:flex-start}.grid{grid-template-columns:1fr}input{width:min(260px,100%)}.stage{padding:11px}.card{padding:12px}.note{font-size:12px}footer{gap:2px}}
@media(prefers-reduced-motion:reduce){button{transition:none}}
@media(max-width:395px){.note{display:none}.caption h2{font-size:17px}input{width:100%}}
</style>
</head>
<body>
<main>
<header><div><div class="brand"><i></i> ACLiveFrame</div><h1>四款弹幕皮肤</h1></div>
<div class="actions">
<select id="event" aria-label="查看不同消息"><option value="gift">普通礼物</option><option value="10">投桃 · 10 桃</option><option value="66">投桃 · 66 桃</option><option value="233">投桃 · 233 桃</option><option value="520">投桃 · 520 桃</option><option value="pin">超级聊</option></select>
<input maxlength="80" aria-label="试一条弹幕" placeholder="输入一句话，看四款效果" autocomplete="off">
<button id="motion" type="button" aria-pressed="false">暂停动画</button>
<button id="bg" type="button">切换底色</button>
</div></header>
<div class="grid">${cards}</div>
<footer><b>工具箱　›　弹幕管理　›　皮肤与挂件　›　应用皮肤</b><span>本页仅供试色，输入的文字不会发送或保存。</span></footer>
</main>
<script>
const images=${JSON.stringify(images)},skins=${JSON.stringify(illustrated).replaceAll('<','\\u003c')}
${runtime}
const input=document.querySelector('input')
input.addEventListener('input',()=>{
 for(const message of document.querySelectorAll('.message'))message.textContent=input.value||'晚上好，今天也来啦！'
 for(const message of document.querySelectorAll('.pin-text'))message.textContent=input.value||'今晚这首歌真好听！'
})
const motion=document.getElementById('motion'),pref=matchMedia('(prefers-reduced-motion: reduce)')
let paused=false
function animate(){
 const stop=paused||pref.matches
 motion.disabled=pref.matches
 motion.textContent=pref.matches?'系统已减少动画':paused?'播放动画':'暂停动画'
 motion.setAttribute('aria-pressed',String(stop))
 for(const b of document.querySelectorAll('.af-bubble[data-motion]'))b.dataset.motion=stop?'off':'on'
}
motion.addEventListener('click',()=>{paused=!paused;animate()})
pref.addEventListener('change',animate)
const picker=document.getElementById('event')
function draw(){
 const type=picker.value,peach=Number(type)||0
 document.querySelectorAll('.stage').forEach((stage,index)=>{
   const s=skins[index],row=document.createElement('article')
   const previous=stage.querySelector('article')
   previous?.encoreResize?.disconnect()
   previous?.remove()
   row.dataset.skin=s.id
   row.className='af-bubble'
   row.dataset.motion='on'
   const mascot=stage.querySelector('.af-mascot')
   if(mascot)row.append(mascot.cloneNode())
   const nick=document.createElement('b')
   nick.textContent='小桃同学'
   nick.style.color=s.giftNickColor
   const text=document.createElement('span')
   if(type==='pin'){
     row.replaceChildren()
     delete row.dataset.skin
     row.classList.add('card')
     window.encore.storyCard(row,{name:'小桃同学',peach:true,amount:520,content:input.value||'今晚这首歌真好听！',end:Date.now()+60000},{pinSkin:s},null,src=>images[src])
     row.querySelector('.en-msg').classList.add('pin-text')
   }else{
     row.classList.add('gift')
     window.encore.reward(row,s,{peach:!!peach,count:peach||5,combo:3,giftIcon:'/imgs/skin/present.svg'},{},(node,src,cls)=>{
       const img=new Image();img.className=cls;img.src=images[src];node.append(img)
     },src=>images[src])
     text.className='content'
     nick.className='nickName'
     text.textContent=peach?'送出 主页桃子 × '+peach:'送出 星愿瓶 × 5'
     row.append(nick,text)
   }
   stage.append(row)
 })
 animate()
}
picker.addEventListener('change',draw)
draw()
const themes=['','dark','light']
let position=0
document.getElementById('bg').addEventListener('click',()=>document.body.className=themes[position=(position+1)%themes.length])
</script>
</body></html>`
}
module.exports = {title,gallery}
