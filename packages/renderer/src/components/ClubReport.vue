<template>
<div class="pc-stack" data-club-report>
  <div class="pc-actions pc-report-bar">
    <div class="pc-flex">
      <template v-if="!demo">
        <button type="button" class="diy-choice" @click="month=priorMonth(month)" :disabled="month<='2000-01'">上月</button>
        <input type="month" min="2000-01" :max="current" data-report-month :value="month" aria-label="统计月份" @change="chooseMonth"/>
        <button type="button" class="diy-choice" :disabled="month===current" @click="month=current">本月</button>
      </template>
      <t-tag v-if="demo" theme="warning" variant="light">虚构示例 · 2027 年 1 月</t-tag>
      <small>{{demo?'不会记入你的账本或发到 OBS':'按北京时间 · 仅本机已收到的记录'}}</small>
    </div>
    <div class="pc-flex">
      <t-button v-if="state.owner" data-report-demo variant="outline" @click="demo=!demo">{{demo?'返回我的月报':'看示例'}}</t-button>
      <t-button variant="outline" :loading="loading" @click="reload()">刷新</t-button>
      <t-button v-if="report?.total" variant="outline" data-club-export @click="exportRows">导出筛选名单</t-button>
    </div>
  </div>
  <div v-if="dirty" class="pc-callout pending">{{demo?'示例按没有保存的设置试算。':'真实月报使用生效中的规则。请先保存修改，再补记或展示谢幕。'}}</div>
  <div v-if="failed" class="pc-problem" role="alert">月报暂时无法读取，记录没有被清空。请点刷新重试。</div>
  <details v-if="!demo&&month===current&&clubNotes.length" class="st-box designer-more" data-club-activity>
    <summary>最近的会员动态 · {{clubNotes.length}} 条</summary>
    <p>只在主播端显示，保留最近 80 条。关闭工具箱或切换账号、房间后清空。</p>
    <div class="st-list"><div v-for="(item,i) in clubNotes" :key="i" class="st-line"><small>{{chinaDate(item.at).slice(11)}}</small>{{item.body}}</div></div>
  </details>
  <div v-if="!demo&&month===current&&state.club.here" class="pc-stack">
    <details class="st-box designer-more" data-history>
      <summary>月中才启用？补记本机已有的投桃和礼物</summary>
      <p>先检查本机记录，确认后补记本月漏掉的应援。不会补发庆祝和欢迎，也无法找回本机没收到的消息。</p>
      <div class="pc-flex"><t-button data-history-preview :disabled="dirty||busy" variant="outline" @click="historyPreview">检查本月记录</t-button>
      <span v-if="pending" data-history-info>可补 {{pending.users}} 人的 {{pending.total}} 笔，共 {{pending.p}} 桃和 {{pending.g/1000}} AC币，跳过 {{pending.skipped}} 笔</span>
      <t-button v-if="pending?.total" :disabled="busy||dirty" data-history-merge @click="merge">确认补记</t-button></div>
      <p v-if="pending?.limited">本机投桃明细只保留最近 2,000 笔，较早记录可能不完整。</p>
      <p v-if="pending?.peachesOnly">暂时只能查到投桃。要一起核对礼物，请稍后再试。</p>
      <p v-if="pending?.legacy">旧版记录可能缺少当时的匿名标记。补记后建议谢幕只展示人数。</p>
    </details>
  </div>
  <details v-if="!demo&&state.owner" class="st-box designer-more" data-book>
    <summary>换电脑或备份会员记录</summary>
    <p>会员记录只保存在这台电脑。备份含昵称、UID、投桃、礼物数额、每月规则和历史徽章，请私下保管。换机先在「直播偏好与备份」导入设置与素材，再用原主播账号恢复记录。</p>
    <div class="pc-flex">
      <t-button data-book-save :disabled="busy||dirty||!report" variant="outline" @click="saveBook('')">备份所有月份</t-button>
      <t-button :disabled="busy||dirty||!report?.supporters" variant="outline" @click="saveBook(month)">只备份所选月</t-button>
      <t-button data-book-choose :disabled="busy||dirty" variant="outline" @click="chooseBook">选择备份并预览</t-button>
    </div>
    <p>请下播后恢复自己的 .peachbook 文件。只合并缺少的记录，不会替换现有设置或主动启用桃友会。</p>
    <div class="pc-callout" v-if="book" data-book-preview>
      {{book.from===book.to?book.from:book.from+' 至 '+book.to}}　可合并 {{book.users}} 人的 {{book.total}} 笔，跳过 {{book.skipped}} 笔
      <span v-if="book.badges">。文件中有 {{book.badges}} 枚历史自定义徽章</span>
      <div class="pc-flex"><t-button v-if="book.total" data-book-merge :disabled="busy||dirty" @click="mergeBook">确认恢复</t-button>
      <button type="button" class="pc-link" @click="cancelBook">关闭预览</button></div>
    </div>
  </details>
  <section v-if="!report&&!loading&&!failed" class="st-box">
    <h3>还没有本机记录</h3><p>启用桃友会后，在自己的房间收到真实投桃或有价值的礼物，就能看到本月的应援名单。想先看效果，可以点「看示例」。</p>
  </section>
  <template v-if="report">
    <div class="pc-metrics">
      <div v-for="tile in metrics" :key="tile[0]"><small>{{tile[0]}}</small><b>{{tile[1]}}</b></div>
    </div>
    <div class="pc-breakdown pc-flex">
      <span v-for="tier in report.tiers" :key="tier.id"><ClubMark :icon="tier.icon" :size="31"/>{{tier.name}}<b>{{tier.count}} 人</b></span>
      <small>按当月最高档去重</small>
    </div>
    <div class="pc-note" data-club-cohorts>本机首次达标 {{report.newcomers}} 人　连续达标 {{report.repeat}} 人　中断后回归 {{report.returning}} 人
      <span v-if="!demo&&report.partial">　·　历史不全。本机从 {{chinaDate(report.since)}} 开始记账，更早的数据取决于已补记的记录。</span>
    </div>
    <section v-if="report.earned" class="st-box pc-finale">
      <div class="pc-actions"><strong>月末谢幕</strong>
        <div class="pc-flex"><label><input type="checkbox" v-model="named" :disabled="report.earned>1000" data-names/>显示昵称</label>
          <t-button variant="outline" data-thanks-preview :disabled="busy||!canPreview" @click="previewThanks">预览谢幕</t-button>
          <t-button v-if="show&&!demo" data-thanks-send :disabled="busy||!canPreview" @click="display">在 OBS 展示 {{show.duration/1000}} 秒</t-button>
        </div>
      </div>
      <p v-if="!canPreview">启用桃友会并开启「OBS 弹幕画面」，保存后回到自己的房间即可预览。</p>
      <p v-else-if="!show">默认只展示人数和桃花。预览后再确认，不会发公屏消息。{{report.earned>1000?'超过一千人时只展示人数。':''}}</p>
      <div v-if="show" class="pc-finale-preview" :style="{backgroundImage:'url(&quot;'+moon+'&quot;)'}" data-thanks>
        <span>{{show.month.replace('-',' 年 ')}} 月 · 桃友会{{demo?' · 示例':''}}</span>
        <b>桃花为你而开</b>
        <span>谢谢 {{show.count}} 位桃友，一起点亮了 {{show.count}} 朵花</span>
        <div v-if="show.names.length">{{show.names.slice((sheet-1)*8,sheet*8).join('　')}}</div>
      </div>
      <div class="pc-actions" v-if="show">
        <small>{{show.names.length?'只展示以上允许的昵称，每 4 秒换一页。':'仅人数和桃花。'}}{{demo?'示例只能在此预览。':'不会展示 UID、等级和金额。'}}</small>
        <div class="pc-flex" v-if="show.names.length>8"><button class="pc-link" type="button" :disabled="sheet===1" @click="sheet--">上一页</button>{{sheet}} / {{Math.ceil(show.names.length/8)}}<button class="pc-link" type="button" :disabled="sheet*8>=show.names.length" @click="sheet++">下一页</button></div>
      </div>
    </section>
    <section class="st-box">
      <div class="pc-actions">
        <div class="pc-flex">
          <button v-for="(label,key) in tabs" type="button" :key="key" class="diy-choice" :data-report-tab="key" :aria-pressed="tab===key" @click="tab=key">{{label}}</button>
        </div>
        <input type="search" v-model.trim="name" aria-label="搜索观众" placeholder="昵称或 UID" data-club-search maxlength="48"/>
      </div>
      <p>达标看这个月，权益看{{atNow?'现在':'月末'}}。上月达标的人可能仍在有效期内。点「明细」核对时间和贡献。</p>
      <div class="pc-table">
        <div class="pc-tr pc-th"><span>观众</span><span>桃 / AC币</span><span>当月达标</span><span>{{atNow?'有效等级':'月末等级'}} / 到期时间</span><span>操作</span></div>
        <template v-for="row in report.rows" :key="row.uid">
          <div class="pc-tr" :data-club-uid="row.uid">
            <div><strong>{{row.name}}</strong><small>UID {{row.uid}}</small></div>
            <span>{{row.p}} / {{row.g/1000}}</span>
            <div>{{row.earned?.name||'未达标'}}<small v-if="row.streak">连续 {{row.streak}} 个月</small></div>
            <div><span v-if="row.active" class="pc-flex"><ClubMark :icon="row.active.icon" :size="28"/>{{row.active.name}}</span><span v-else>—</span><small v-if="row.end">{{chinaDate(row.end)}}</small></div>
            <div class="pc-row-actions"><button type="button" class="pc-link" :aria-expanded="selected===row.uid" @click="toggle(row)">{{selected===row.uid?'收起':'明细'}}</button>
              <button v-if="cardAllowed&&row.card" data-open-card type="button" class="pc-link" @click="toggle(row,true)">纪念签</button>
            </div>
          </div>
          <div v-if="selected===row.uid&&detail" class="pc-detail">
            <ClubCard v-if="cardAllowed&&row.card&&row.earned" :row="row" :first="detail.first" :month="report.month" :demo="demo" :key="row.uid"/>
            <div v-if="row.after">当前档位到期后，仍可享受{{row.after.name}}至 {{chinaDate(row.after.end)}}。</div>
            <div v-for="award in detail.awards" :key="award.month+'-'+award.rank">{{award.reason}} · {{award.name}} · {{chinaDate(award.start)}} 至 {{chinaDate(award.end)}}（北京时间）</div>
            <div class="pc-callout">{{nextStep(row)}}</div>
            <strong>当月应援 · {{detail.total}} 笔</strong>
            <small v-for="(event,i) in detail.events" :key="i">{{chinaDate(event.at)}}　{{event.p?event.p+' 桃':event.label+'　'+event.g/1000+' AC币'}}　{{event.origin==='local'?'本机补记':''}}</small>
            <div v-if="detail.total>30" class="pc-flex"><button type="button" class="pc-link" :disabled="detailPage<=1" @click="loadDetail(row,detailPage-1)">上一页</button>{{detailPage}} / {{Math.ceil(detail.total/30)}}<button type="button" class="pc-link" :disabled="detailPage*30>=detail.total" @click="loadDetail(row,detailPage+1)">下一页</button></div>
          </div>
        </template>
        <p v-if="!report.total">{{name?'没有找到这位观众，试试搜索 UID。':'这个范围内还没有记录。'}}</p>
      </div>
      <div class="pc-actions"><small>共 {{report.total}} 人</small>
        <div class="pc-flex" v-if="report.total>report.limit">
          <button type="button" class="diy-choice" :disabled="page<=1" @click="page--">上一页</button>{{page}} / {{Math.ceil(report.total/report.limit)}}<button type="button" class="diy-choice" :disabled="page*report.limit>=report.total" @click="page++">下一页</button>
        </div>
      </div>
    </section>
  </template>
</div>
</template>
<script setup lang="ts">
import {computed,ref,shallowRef,watch,onBeforeUnmount} from 'vue'
import {MessagePlugin} from 'tdesign-vue-next'
import {state,act,refresh,ask,clubNotes} from '../stores/studio'
import {chinaDate,priorMonth,progress,type ClubPrefs} from '../../../../native/model/club'
import {moon} from '../utils/clubArt'
import ClubMark from './ClubMark.vue'
import ClubCard from './ClubCard.vue'
const props=defineProps<{prefs:ClubPrefs,dirty:boolean}>()
const current=computed<string>(()=>state.value?.club?.month)
const month=ref(current.value),demo=ref(!state.value.owner),page=ref(1),name=ref(''),tab=ref('supporters')
const report=shallowRef<any>(),pending=shallowRef<any>(),detail=shallowRef<any>(),show=shallowRef<any>()
const book=shallowRef<any>()
const selected=ref(''),detailPage=ref(1),named=ref(false),sheet=ref(1)
const loading=ref(false),failed=ref(false),busy=ref(false)
const atNow=computed(()=>report.value?.month===report.value?.current)
const cardAllowed=computed(()=>demo.value?props.prefs.cards:state.value?.config?.club?.cards)
const canPreview=computed(()=>demo.value||(!props.dirty&&state.value?.club?.here&&state.value?.config?.club?.web))
const tabs=computed(()=>({supporters:'全部应援',members:'当月达标',active:atNow.value?'当前有效':'月末有效'}))
const metrics=computed(()=>{
 const r=report.value
 return [['应援人数',r.supporters],['当月达标',r.earned],[atNow.value?'当前有效':'月末有效',r.active],['连续达标',r.repeat],['累计投桃',r.p],['礼物 / AC币',r.g/1000]]
})
function chooseMonth(e:Event){
 const input=e.target as HTMLInputElement
 if(input.value&&input.validity.valid&&input.value<=current.value)month.value=input.value
 else input.value=month.value
}
let seq=0,detailsId=0,context=0,dead=false,timer:ReturnType<typeof setTimeout>|undefined,period:ReturnType<typeof setTimeout>|undefined
function args(){return {month:month.value,demo:demo.value,...demo.value?{prefs:props.prefs}:{}}}
function criteria(){return {...args(),op:'report',page:page.value,tab:tab.value,name:name.value}}
function closeDetail(){selected.value='';detail.value=null;detailsId++}
function nextStep(row:any){
 const v=report.value,tier=v.tiers[row.rank]
 const gap=tier?progress(v.mode,tier,row.p,row.g).gap:''
 const status=tier?'距'+tier.name+'还差 '+gap+'。':'已达到当月最高档。'
 const note=row.rank?' 同一个月同一档只发一次，继续应援可冲更高档。':''
 return status+(atNow.value&&tier?note:row.rank?' 同月同档的应援不会重复延期。':'')
}
async function reload(silent=false){
 const req=++seq
 clearTimeout(timer);clearTimeout(period);period=undefined
 if(!silent)loading.value=true
 const data=await act('club',criteria())
 if(dead||seq!==req)return
 loading.value=false
 failed.value=data===undefined
 if(failed.value)return
 if(data&&!data.rows.length&&page.value>1){page.value=1;return}
 report.value=data
 if(selected.value){
   const row=data?.rows.find((r:any)=>r.uid===selected.value)
   if(!row)closeDetail()
   else if(silent)void loadDetail(row,detailPage.value)
 }
}
function query(wait=0){
 clearTimeout(timer);seq++;closeDetail()
 timer=setTimeout(()=>reload(),wait)
}
watch([month,demo],()=>{
 context++;show.value=null;pending.value=null;cancelBook();named.value=false;name.value='';tab.value='supporters';report.value=null;page.value=1;query()
})
watch([tab,name],([,n],[,prior])=>{page.value=1;query(n===prior?0:200)})
watch(page,()=>query())
watch(current,(v,prior)=>{if(v&&month.value===prior)month.value=v})
watch(()=>state.value?.club?.version,()=>{
 if(!demo.value&&month.value===current.value&&!period&&!failed.value){
  period=setTimeout(()=>{period=undefined;if(!dead&&!loading.value)void reload(true)},1500)
 }
})
watch(()=>props.dirty,()=>{show.value=null;pending.value=null;if(demo.value)query()})
watch(named,()=>{show.value=null;sheet.value=1})
onBeforeUnmount(()=>{dead=true;context++;seq++;detailsId++;clearTimeout(timer);clearTimeout(period)})
void reload()
function toggle(row:any,card=false){
 if(selected.value===row.uid&&detail.value){if(!card)closeDetail();return}
 closeDetail();selected.value=row.uid;void loadDetail(row,1)
}
async function loadDetail(row:any,n:number){
 const ticket=++detailsId
 const data=await act('club',{...args(),op:'detail',uid:row.uid,page:n})
 if(ticket!==detailsId||dead||selected.value!==row.uid)return
 if(data){detail.value=data;detailPage.value=n}else closeDetail()
}
async function saveBook(m:string){
 busy.value=true
 const result=await act('club',{op:'bookSave',month:m})
 busy.value=false
 if(result&&!dead)MessagePlugin.success(result)
}
async function chooseBook(){
 busy.value=true;book.value=null
 const k=context
 const info=await act('club',{op:'bookChoose'})
 if(k===context)book.value=info
 busy.value=false
}
function cancelBook(){
 if(!book.value)return
 book.value=null
 void act('club',{op:'bookCancel'})
}
function mergeBook(){
 const entry=book.value
 if(!entry||demo.value||props.dirty)return
 ask('确认这是你自己保存的文件？将合并 '+entry.total+' 笔应援，按当月规则重新计算相关会员。',async()=>{
  if(dead||book.value!==entry||demo.value||props.dirty)return
  busy.value=true
  const done=await act('club',{op:'bookMerge',token:entry.token,confirm:true},'result')
  book.value=null;show.value=null;pending.value=null;busy.value=false
  if(done){await refresh(false);if(!dead)await reload(true)}
 })
}
async function historyPreview(){
 busy.value=true;pending.value=null
 const k=context
 const info=await act('club',{op:'previewHistory'})
 if(k===context)pending.value=info
 busy.value=false
}
function merge(){
 const s=pending.value
 if(!s||demo.value||props.dirty)return
 ask('补记这 '+s.total+' 笔本月应援？会按原始时间重新计算相关会员的档位和到期日。不会向直播间发送消息。',async()=>{
   if(dead||s!==pending.value||demo.value||props.dirty)return
   busy.value=true
   const ok=await act('club',{op:'mergeHistory',token:s.token,confirm:true},'result')
   pending.value=null;show.value=null;busy.value=false
   if(ok){await refresh(false);if(!dead)await reload(true)}
 })
}
async function previewThanks(){
 if(!canPreview.value||busy.value)return
 const rev=context,want=named.value
 busy.value=true
 const result=demo.value?await act('club',{...args(),op:'report',tab:'members',export:true}):
     await act('club',{op:'previewThanks',month:month.value,showNames:want})
 if(context===rev&&want===named.value&&canPreview.value){
  sheet.value=1
  show.value=demo.value&&result?{month:result.month,count:result.earned,names:want?result.rows.map((r:any)=>r.name):[]}:result
 }
 busy.value=false
}
function display(){
 const s=show.value
 if(!s?.token||demo.value||!canPreview.value)return
 ask('在本机 OBS 弹幕挂件展示 '+s.month+' 谢幕 '+s.duration/1000+' 秒？'+(s.names.length?'会公开上方预览名单的昵称。':'只展示人数和桃花。')+'不会开始推流。',async()=>{
  if(dead||demo.value||show.value!==s||!canPreview.value)return
  busy.value=true
  const ok=await act('club',{op:'thanks',token:s.token,confirm:true})
  show.value=null;busy.value=false
  if(ok)await refresh(false)
 })
}
async function exportRows(){
 const id=context
 const data=await act('club',{...criteria(),page:1,export:true})
 if(!data||dead||id!==context)return
 if(!data.total){MessagePlugin.warning('当前没有可导出的观众');return}
 const rows=[['北京时间','UID','昵称','投桃数','礼物 AC币','当月最高称号','连续达标月数','有效称号','到期时间']]
 for(const r of data.rows)rows.push([data.month,r.uid,r.name,r.p,r.g/1000,r.earned?.name||'',r.streak,r.active?.name||'',r.end?chinaDate(r.end):''])
 const cell=(v:unknown)=>{
  let s=String(v).replace(/[\u0000-\u001f]/g,' ')
  if(/^\s*[=+@\-＝＋＠－]/.test(s))s="'"+s
  return '"'+s.replaceAll('"','""')+'"'
 }
 const csv=rows.map(r=>r.map(cell).join(',')).join('\r\n')
 const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
 const a=document.createElement('a')
 a.download=(demo.value?'示例-':'')+'桃友会-'+data.month+'.csv';a.href=url;a.click()
 setTimeout(()=>URL.revokeObjectURL(url),5000)
}
</script>
