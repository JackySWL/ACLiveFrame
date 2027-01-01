<template>
 <section data-song-steps class="st-box guide" aria-label="点歌与歌回新手指引">
  <div class="st-head">
   <h3>{{sing?'我自己唱':'播放音乐'}} · 看图试一遍</h3>
   <t-button data-song-guide-close variant="outline" @click="$emit('close')">收起指引</t-button>
  </div>
  <div class="steps">
   <article data-song-example="files">
    <h4><i>1</i>{{lab?'试着加首歌':sing?'先选伴奏（可跳过）':'先选音乐文件夹'}}</h4>
    <div class="example mint">
     <SongPicture :kind="lab?'mic':'folder'"/>
     <div class="file">{{lab?'月亮来信':sing?'小桃 - 月亮来信 (伴奏).mp3':'小桃 - 月亮来信.mp3'}}</div>
     <b>{{lab?'加入队列':'个人曲库 → 选音乐文件夹'}}</b>
    </div>
   </article>
   <article data-song-example="request">
    <h4><i>2</i>打开接收，试试点歌</h4>
    <div class="example">
     <div class="toggle"><b>接受观众点歌</b><span></span></div>
     <div class="message"><SongPicture kind="chat"/><b>{{keyword}}@月亮来信</b></div>
     <small>{{lab?'上方输入歌名，点「模拟点歌」':'观众发这条弹幕就能排队'}}</small>
    </div>
   </article>
   <article data-song-example="play">
    <h4><i>3</i>在队列点「{{sing?(lab?'开唱':'伴奏开唱'):(lab?'模拟播放':'播放')}}」</h4>
    <div class="example lilac">
     <div class="message"><SongPicture :kind="sing?'mic':'disc'"/><b>月亮来信</b></div>
     <div class="sequence"><b>{{sing?(lab?'开唱':'伴奏开唱'):(lab?'模拟播放':'播放')}}</b> → <b>{{sing?'已唱':'已播完'}}</b></div>
     <small>{{lab?'模拟只排歌，不会出声':sing?'不用伴奏？点「清唱」或「开唱」':'找不到音频？复制歌名去音乐软件搜'}}</small>
    </div>
   </article>
  </div>
  <details>
   <summary>怎么把歌名放进 OBS？</summary>
   <div class="sequence obs"><b>展开「OBS 显示歌名和歌词」→ 复制链接</b> → <b>OBS 来源 ＋</b> → <b>浏览器</b> → <b>粘贴到 URL</b></div>
  </details>
 </section>
</template>
<script setup lang="ts">
import SongPicture from './SongPicture.vue'
defineProps<{keyword:string,sing:boolean,lab:boolean}>()
defineEmits<{close:[]}>()
</script>
<style scoped>
.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(205px,100%),1fr));gap:14px}
h4{font-size:15px;display:flex;align-items:center;gap:7px;margin:0 0 10px}
h4 i{font:600 13px/22px sans-serif;border-radius:50%;background:var(--td-brand-color);color:white;text-align:center;width:22px}
.example{display:flex;flex-direction:column;justify-content:center;align-items:center;padding:12px 9px;gap:9px;min-height:170px;color:#244576;background:#eef5ff;border-radius:12px;text-align:center;overflow-wrap:anywhere}
.example small{color:inherit;line-height:1.5}
.mint{background:#e4f7f4;color:#116761}
.lilac{background:#f3effe;color:#5b3692}
.file,.message,.toggle{border-radius:8px;padding:7px 10px;background:white;box-shadow:0 2px 4px #233a520e;max-width:100%}
.message,.toggle,.sequence{display:flex;justify-content:center;align-items:center;gap:8px}
.message svg{width:44px}
.toggle span{width:33px;padding:3px;background:#196cdf;border-radius:14px;display:flex;justify-content:flex-end}
.toggle span:after{content:"";width:13px;height:13px;background:white;border-radius:50%}
.sequence{flex-wrap:wrap}
.sequence b{background:#6547c3;color:white;padding:6px 11px;border-radius:6px}
.obs{margin:10px 0}
.obs b{background:var(--td-brand-color-light);color:var(--td-brand-color)}
summary{cursor:pointer;color:var(--td-brand-color)}
</style>
