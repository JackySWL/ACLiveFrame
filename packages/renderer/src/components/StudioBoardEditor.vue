<template>
 <div class="diy-panes">
  <div class="st-box">
   <div class="diy-head"><h3>榜单展示前几位？</h3><strong class="number">前 {{c.leaderboardLimit}} 位</strong></div>
   <div class="st-row">
    <button class="diy-choice" type="button" v-for="n in [1,3,5,10,20]" :key="n" :data-rank-limit="n" :aria-pressed="c.leaderboardLimit===n" @click="c.leaderboardLimit=n">{{n}} 位</button>
   </div>
   <StudioRange label="自定义人数" v-model="c.leaderboardLimit" :min="1" :max="20" unit=" 位"/>
   <template v-if="state.audiencePeach">
   <h3>展示哪张榜？</h3>
   <div class="st-row">
    <button v-for="s in modes" :key="s.id" class="diy-choice" type="button" :data-rank-mode="s.id" :aria-pressed="c.leaderboardMode===s.id" @click="c.leaderboardMode=s.id">{{s.text}}</button>
   </div>
   <div class="st-row" v-if="c.leaderboardMode==='both'">
    每 <t-input-number v-model="c.leaderboardIntervalSec" suffix="秒" :min="5" :max="600" :decimal-places="0"/> 换一张榜
   </div>
   <div class="st-row">
    <t-checkbox v-model="c.leaderboardAvatars">头像</t-checkbox>
    <t-checkbox v-model="c.leaderboardShowTotal">总桃数</t-checkbox>
    <t-checkbox v-model="c.leaderboardCompact">紧凑排列</t-checkbox>
   </div>
   <StudioRange label="文字大小" :model-value="fontSize" :min="12" :max="36" @update:model-value="c.leaderboardFontSize=$event"/>
   <h3>选择榜单样式</h3>
   <label class="local-label"><input type="checkbox" v-model="board.followDanmakuTheme">跟随弹幕配色</label>
   <div class="board-looks">
    <button v-for="b in assets.boards" type="button" :key="b.id" :data-board-theme="b.id" :aria-pressed="!board.followDanmakuTheme&&board.backgroundColor===b.config.backgroundColor&&board.accentColor===b.config.accentColor" @click="draft.board=copyObj(b.config)"
      :style="{background:b.config.backgroundColor==='transparent'?'#3b4353':b.config.backgroundColor,color:b.config.textColor}">
      <i :style="{color:b.config.accentColor}">1</i>{{b.label}}
    </button>
   </div>
   <small v-if="board.followDanmakuTheme">点任意样式即可单独配色，或取消勾选后自行调整。</small>
   <template v-else>
    <StudioPaint label="榜单底色" v-model="board.backgroundColor" gradient transparent/>
    <StudioPaint label="名字和桃数" v-model="board.textColor" fallback="#ffffff"/>
    <StudioPaint label="名次颜色" v-model="board.accentColor"/>
    <StudioPaint label="第一名背景" v-model="board.rank1Bg" gradient transparent/>
    <details class="diy-opts"><summary>每行背景、边框、字体和阴影</summary>
     <div class="diy-column">
      <StudioPaint label="其他行背景" v-model="board.rowBg" gradient transparent/>
      <StudioPaint label="榜首边框" v-model="board.rank1Border" transparent/>
      <StudioPaint label="外边框" v-model="board.borderColor" transparent/>
      <StudioRange label="边框粗细" v-model="board.borderWidth" :min="0" :max="6"/>
      <StudioRange label="圆角大小" v-model="board.borderRadius" :min="0" :max="28"/>
      <select v-model="board.font" class="diy-select" aria-label="榜单字体">
       <option value="">跟随弹幕字体</option>
       <option v-for="f in state.obs.fonts" :key="f" :value="'/fonts/'+f">{{f.replace(/\.[^.]+$/,'')}}</option>
       <option v-if="board.font?.startsWith('/assets/')" :value="board.font">已导入字体</option>
      </select>
      <div class="st-row">文字阴影
       <button type="button" class="diy-choice" v-for="(name,shadow) in shadows" :key="shadow" :aria-pressed="board.textShadow===shadow" @click="board.textShadow=shadow">{{name}}</button>
      </div>
      <details class="diy-opts"><summary>高级阴影值</summary><t-input v-model="board.textShadow"/></details>
     </div>
    </details>
   </template>
   </template>
  </div>
  <div class="diy-column diy-live">
   <div class="st-box">
    <template v-if="state.audiencePeach">
    <div class="diy-head"><h3>榜单预览</h3>
     <div class="st-row" v-if="c.leaderboardMode==='both'">
      <button v-for="s in modes.slice(0,2)" :key="s.id" type="button" class="diy-choice" :aria-pressed="demoMode===s.id" @click="demoMode=s.id">{{s.text}}</button>
     </div>
    </div>
    <StudioPreview src="peachLeaderboard" edit :draft="preview" :board="board" :rank-example="true" :height="recommended"/>
    <p>预览用的是示例观众。真实挂件只显示收到投桃的观众，最多 {{c.leaderboardLimit}} 位。</p>
    <div class="diy-note">OBS 浏览器源建议宽 400、高 {{recommended}}。窗口过矮会自动缩小，字太小时请增加高度。</div>
    </template>
    <p v-else data-private-rank>保存后，下面的今日榜和本场榜各显示前 {{c.leaderboardLimit}} 位，只有主播后台能看到。</p>
    <div class="diy-footer">
     <span class="diy-flag" :class="{pending:dirty}">{{dirty?'有修改待保存':'已保存'}}</span>
     <t-button variant="outline" :disabled="busy||!dirty&&!previous" @click="dirty?revert():undo()">{{dirty?'撤销修改':'上次设置'}}</t-button>
     <t-button class="board-save" :loading="busy" @click="update">保存榜单</t-button>
    </div>
   </div>
   <div v-if="state.audiencePeach" class="st-box"><StudioLink simple name="投桃贡献榜" src="peachLeaderboard"/></div>
  </div>
 </div>
 <div class="st-grid">
  <div v-for="k in ['todayTop','sessionTop']" :key="k" class="st-box">
   <div class="diy-head"><h3>{{k==='todayTop'?'今日贡献榜':'本场贡献榜'}}</h3><small>实际记录 · 前 {{goal.config.leaderboardLimit}} 位</small></div>
   <p v-if="!goal[k].length">{{k==='sessionTop'&&!goal.activeSession?'开播后这里会显示本场贡献榜。':'还没有收到投桃。'}}</p>
   <div v-else class="st-list"><div v-for="(x,i) in goal[k].slice(0,goal.config.leaderboardLimit)" :key="x.key" class="st-line"><t-tag :theme="i===0?'warning':'default'">{{Number(i)+1}}</t-tag><span class="grow">{{x.nickname}}</span><b>{{x.peachCount}} 桃</b></div></div>
  </div>
 </div>
</template>
<script setup lang="ts">
import {computed,ref} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {goal,state,assets,act,cfg,copyObj} from '../stores/studio'
import {useStudioDraft} from '../stores/studioDraft'
import StudioRange from './StudioRange.vue'
import StudioPaint from './StudioPaint.vue'
import StudioPreview from './StudioPreview.vue'
import StudioLink from './StudioLink.vue'
const modes=[{id:'today',text:'今日'},{id:'session',text:'本场'},{id:'both',text:'轮流展示'}]
const shadows={'none':'关闭','0 1px 2px rgba(0,0,0,.45)':'柔和','0 2px 4px rgba(0,0,0,.9)':'明显'}
const demoMode=ref('today')
function read(){
 const current=state.value.config.board||{}
 const board={...assets.value.boards[0].config,...current,followDanmakuTheme:current.followDanmakuTheme??!Object.keys(current).length}
 return {board:copyObj(board),config:Object.fromEntries(Object.entries(goal.value.config).filter(([k])=>k.startsWith('leaderboard')))}
}
const {draft,busy,dirty,previous,commit,revert,undo}=useStudioDraft(read,async({board,config})=>{
 const ok=await act('goal',{value:config,board})
 if(ok)cfg.value.board=copyObj(state.value.config.board)
 return !!ok
})
const c=computed(()=>draft.value.config),board=computed(()=>draft.value.board)
const fontSize=computed(()=>c.value.leaderboardFontSize||(c.value.leaderboardCompact?16:Math.min(36,Math.max(12,state.value.config.fontSize))))
const recommended=computed(()=>{
 const per=Math.ceil(fontSize.value*1.6)+(c.value.leaderboardCompact?8:19)
 return Math.max(132,Math.ceil((62+fontSize.value*1.5+c.value.leaderboardLimit*per)/10)*10)
})
const preview=computed(()=>({...c.value,leaderboardMode:c.value.leaderboardMode==='both'?demoMode.value:c.value.leaderboardMode}))
function update(){
 if(c.value.leaderboardMode==='both'&&!(c.value.leaderboardIntervalSec>=5&&c.value.leaderboardIntervalSec<=600)){
  MessagePlugin.warning('轮换间隔请填写 5 到 600 秒');return
 }
 return commit('榜单已更新，无需重新添加挂件')
}
</script>
<style scoped>
.number{color:var(--td-brand-color);font-size:17px;font-weight:600;font-variant-numeric:tabular-nums}
.local-label{display:flex;align-items:center;gap:8px;cursor:pointer}
.local-label input{margin:0;width:15px;height:15px;accent-color:var(--td-brand-color)}
.board-looks{display:grid;gap:9px;grid-template-columns:repeat(2,minmax(0,1fr))}
.board-looks button{cursor:pointer;display:flex;align-items:center;gap:8px;font:inherit;font-weight:600;padding:9px 12px;border:1px solid #8893a555;border-radius:8px}
.board-looks i{font-style:normal;font-weight:700;font-size:17px}
.board-looks button:hover,.board-looks button[aria-pressed=true]{outline:2px solid var(--td-brand-color);outline-offset:1px}
</style>
