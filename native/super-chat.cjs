'use strict'
const {randomUUID}=require('node:crypto')
const {design}=require('./parity.cjs')
const {buildPeachPresetRules}=require('./lib/peachThemes')
const captions=new Set(buildPeachPresetRules().map(x=>x.theme.config.text))
const text=(v,n)=>String(v??'').trim().slice(0,n)
const rounded=value=>Math.round(value*1000)/1000

// R2 had one common table. Until a separate table is saved, keep both
// sources working with that table, including imported v1 messages.
const defaults={
  scPeach:true,scGift:true,scGiftMode:'value',scGiftNames:[],giftRules:[],
  scPeachWindow:0,scGiftWindow:0
}
function normalizeTable(rows,label,fractional){
  if(!Array.isArray(rows)||!rows.length||rows.length>30)throw Error(label+'请保留 1 至 30 个档位')
  const table=rows.map(x=>{
    const min=Number(x?.min),seconds=Number(x?.seconds)
    if(!Number.isFinite(min)||min<(fractional?0.001:1)||min>1e7||
       (fractional?rounded(min)!==min:!Number.isInteger(min)))throw Error(label+(fractional?'金额应大于 0，最多 3 位小数':'数量请填写正整数')+'，上限 1000 万')
    if(!Number.isFinite(seconds)||seconds<1||seconds>86400)throw Error(label+'置顶时间应为 1 至 86400 秒')
    const theme=design(x.theme||{background:{backgroundColor:x.color}})
    const color=text(x.color||theme.background.backgroundColor,600)
    const title=text(x.title??theme.config.text,250)
    theme.background.backgroundColor=color
    theme.config.text=title
    return {themeName:text(x.themeName,70),min,seconds,color,title,theme}
  }).sort((a,b)=>a.min-b.min)
  if(new Set(table.map(x=>x.min)).size!==table.length)throw Error(label+'各档门槛不能重复')
  return table
}
function validate(c){
  if(!['value','count'].includes(c.scGiftMode))throw Error('请选择按礼物价值或件数触发')
  for(const k of ['scPeachWindow','scGiftWindow']){
    if(!Number.isInteger(c[k])||c[k]<-1||c[k]>3600)throw Error('累计时间请设为 1 至 3600 秒')
  }
  if(!Array.isArray(c.scGiftNames)||c.scGiftNames.length>100||
     c.scGiftNames.some(n=>typeof n!=='string'||!n.trim()||n.trim().length>55))throw Error('请核对指定礼物名称，最多选 100 种')
  c.scGiftNames=[...new Set(c.scGiftNames.map(n=>n.trim()))]
  // Older tables may contain fractional AC values. An integer number of
  // peaches still has to reach that exact threshold, just as before.
  c.rules=normalizeTable(c.rules,'投桃',true)
  if(!Array.isArray(c.giftRules))throw Error('请核对礼物档位')
  if(c.giftRules.length)c.giftRules=normalizeTable(c.giftRules,'礼物',c.scGiftMode==='value')
}
function renderRule(rule,unit,amount){
  let title=rule.title
  if(captions.has(title)){
    title=unit==='桃'?title.replace(/^送出 \d+ 个桃子/,'送出 '+amount+' 个桃子'):
      unit==='件'?'赠送礼物，共 '+amount+' 件':'赠送礼物，累计价值 '+amount+' AC币'
  }else if(!title)title='谢谢你的支持！'
  return title===rule.title?rule:{...rule,title}
}
const tableFor=(c,peach)=>peach||!c.giftRules.length?c.rules:c.giftRules
const sourceEnabled=(c,peach)=>c.enabled&&(peach?c.scPeach:c.scGift)
function nextTier(rules,peach,amount){
  const value=rules.find(r=>r.min>amount)?.min
  return value&&peach?Math.ceil(value):value
}
function reconcile(engine,previous,c){
  const changed=(...keys)=>keys.some(k=>JSON.stringify(previous[k])!==JSON.stringify(c[k]))
  const giftChanged=changed('scGiftMode','scGiftNames')
  engine.cards=engine.cards.filter(x=>sourceEnabled(c,x.peach)&&(x.peach||!giftChanged)&&!c.blocked.includes(x.uid))
  // Restyling one source must not erase an in-progress gift/peach tally.
  const resetAll=changed('enabled','blocked','words')
  for(const peach of [false,true]){
    const rows=tableFor(c,peach),prior=tableFor(previous,peach)
    const reset=resetAll||(peach?changed('scPeach','scPeachWindow'):giftChanged||changed('scGift','scGiftWindow'))||rows[0].min!==prior[0].min
    if(reset)for(const key of engine.scTotals.keys()){
      const isPeach=key.startsWith('room/桃/')||key.startsWith('test/桃/')
      if(isPeach===peach)engine.scTotals.delete(key)
    }
    if(JSON.stringify(rows)===JSON.stringify(prior))continue
    for(const card of engine.cards)if(card.peach===peach){
      const r=rows.findLast(x=>x.min<=card.amount)
      if(r)card.rule=renderRule(r,card.unit,card.amount)
      card.next=nextTier(rows,peach,card.amount)
    }
  }
}
function clearSamples(engine){
  for(const key of engine.scTotals.keys())if(key.startsWith('test/'))engine.scTotals.delete(key)
}
// -1 means one transaction, 0 preserves R2's active-pin accumulation.
// Positive values allow a viewer to reach the first threshold over a fixed
// window starting with the first qualifying gift. Only amounts are retained.
function receive(engine,x,now){
  const c=engine.config
  if(!sourceEnabled(c,x.peach)||!x.peach&&c.scGiftNames.length&&!c.scGiftNames.includes(x.giftName))return
  const unit=x.peach?'桃':c.scGiftMode==='count'?'件':'AC币'
  const value=unit==='件'?x.count:x.pay
  if(!Number.isFinite(value)||value<=0)return
  const rules=tableFor(c,x.peach),seconds=x.peach?c.scPeachWindow:c.scGiftWindow
  const same=engine.cards.find(s=>s.uid===x.uid&&s.test===x.test&&s.peach===x.peach)
  let amount=rounded((seconds>=0&&same?same.amount:0)+value)
  if(seconds>0&&!same){
    const key=(x.test?'test/':'room/')+unit+'/'+x.uid
    const totals=engine.scTotals,record=totals.get(key)
    const valid=record&&now>=record.start&&now<record.start+seconds*1000
    if(valid)amount=rounded(amount+record.amount)
    totals.delete(key)
    if(amount<rules[0].min){
      if(totals.size>=2000)totals.delete(totals.keys().next().value)
      const start=valid?record.start:now
      totals.set(key,{start,amount,until:start+seconds*1000})
      return
    }
  }
  const rule=rules.findLast(r=>r.min<=amount)
  if(!rule)return
  // In single-transaction mode a new qualifying gift replaces the previous
  // one from the same user without inheriting a longer time or a higher tier.
  const card={id:same?.id||randomUUID(),uid:x.uid,name:x.name,avatar:x.avatar,amount,unit,
    peach:x.peach,test:x.test,content:seconds>=0&&same?same.content:'',
    end:Math.max(seconds>=0&&same?same.end:0,now+rule.seconds*1000),
    next:nextTier(rules,x.peach,amount),rule:renderRule(rule,unit,amount)}
  if(same)Object.assign(same,card)
  else engine.cards.unshift(card)
  if(engine.cards.length>100)engine.cards.length=100
}
function sample(engine,source,index){
  if(!['gift','peach'].includes(source)||!Number.isSafeInteger(index))throw Error('请选择排练档位')
  const peach=source==='peach',c=engine.config
  const tier=tableFor(c,peach)[index]
  if(!tier||!sourceEnabled(c,peach))throw Error('请先保存并启用这一档')
  const count=peach||c.scGiftMode==='count'?Math.ceil(tier.min):1
  const raw={count,isTest:true,messageKey:'test:'+randomUUID()}
  if(peach)raw.peachSource='homepage_gift_message'
  else{
    raw.value=c.scGiftMode==='value'?Math.round(tier.min*1000):0
    raw.giftDetail={giftName:c.scGiftNames[0]||'排练礼物',payWalletType:c.scGiftMode==='value'?1:2}
  }
  const id='demo-sc-'+source+'-'+index
  engine.cards=engine.cards.filter(x=>!x.test||x.uid!==id)
  engine.receive({event_type:'gift',room_id:engine.room,user_id:id,user_name:'排练观众',raw})
  if(!engine.cards.some(x=>x.uid===id&&x.test))throw Error('没有产生置顶，请检查屏蔽名单和关键词')
}
module.exports={defaults,validate,receive,sample,clearSamples,reconcile}
