'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {pressKey,evaluate,emptyCalculator,pretty,calcKey,drawInteger}=require('./native/lib/calculator')
const {durationText,toolText,refreshMs}=require('./native/lib/toolTime')
const {timer}=require('./native/requests.cjs')
const {Simulation}=require('./native/simulation.cjs')
const {summary,control}=require('./native/rehearsal.cjs')
const type=sequence=>Array.from(sequence).reduce(pressKey,emptyCalculator())

test('R523 full keypad follows the original precedence and signed remainder',()=>{
 for(const [input,expected] of [
  ['1+2×3=','7'],['1+2×3÷2=','4'],['15÷3×2=','10'],['17%5=','2'],
  ['−17%5=','-2'],['3×−4=','-12'],['3−−4=','7'],['−6÷−3=','2'],['3÷2%1=','0.5'],
  ['6%4×5+1=','11'],['0.1+0.2=','0.3'],['.7−.1=','0.6'],['.3%.1=','0'],
  ['1÷3×3=','1'],['4.5÷.5+2=','11'],['7.00×0=','0'],['1÷3=','0.333333333333'],
  ['9007199254740993+1=','9007199254740994'],['00000.0=','0']
 ])assert.equal(type(input).result,expected,input)
 assert.equal(pretty('-12*-2+3/4'), '−12 × −2 + 3 ÷ 4')
})
test('R523 clear, delete, operator replacement, keyboard labels, result reuse',()=>{
 for(const [input,value] of [['33←5=','35'],['4+×7=','28'],['1.2.3=','1.23'],['−.5×2=','-1'],
  ['3+2=×4=','20'],['7−9=×3=','-6'],['5+1=9=','9'],['8÷0=←4=','2'],['3+4==','7'],['5+2C7=','7']]){
  assert.equal(type(input).result,value,input)
 }
 assert.deepEqual(type('12+3=C'),emptyCalculator())
 assert.equal(type('17÷2=').expression,'17 ÷ 2')
 assert.equal(calcKey('Enter'),'=')
 assert.equal(calcKey('Backspace'),'←')
 assert.equal(calcKey('Escape'),'C')
 assert.equal(calcKey('Delete'),'C')
 for(const key of ['ArrowRight','constructor','__proto__','toString'])assert.equal(calcKey(key),'')
})
test('R523 invalid inputs are recoverable and never publish NaN or Infinity',()=>{
 for(const input of ['12÷0=','2%0=','1+=','−=']){const c=type(input);assert(c.error);assert(!c.result)}
 for(const input of ['1e2','1..2','1/0','2%0','a+3','3(2)','1 2','1+'.repeat(49),'1/1000000000000000'])assert.throws(()=>evaluate(input))
 assert.equal(type('9'.repeat(49)).input.length,48)
 assert(type('9'.repeat(49)).error)
 assert.equal(type('8+4=←8=').result,'18')
})
test('R523 deterministic inclusive generator handles zero, negatives, equal bounds and invalid ranges',()=>{
 for(const [low,high] of [[0,100],[-500,-8],[-5,6],[0,0],[10000,10000]]){
  assert.equal(drawInteger(String(low),String(high),0),low)
  assert.equal(drawInteger(String(low),String(high),1-Number.EPSILON),high)
 }
 for(const [a,b] of [['2','1'],['','0'],['-','9'],['1.2','2'],['5','1e4'],['0','9007199254740992'],['-9007199254740991','1']]){
  assert.throws(()=>drawInteger(a,b))
 }
})
test('R523 independent stopwatch and countdown keep hundredths across pause and tool changes',()=>{
 const g={}
 timer(g,{mode:'up',op:'start'},1000)
 assert.equal(toolText(g.tool,2229),'00:00:01.22')
 assert.equal(toolText(g.tool,1000+3661179),'01:01:01.17')
 assert.equal(refreshMs(g.tool),40)
 timer(g,{mode:'down',op:'start',seconds:86400},2020)
 assert.equal(toolText(g.tool,2020),'24:00:00')
 const down=g.tool
 timer(g,{mode:'up',op:'pause'},2234)
 assert.equal(g.tool,down)
 assert.equal(g.timers.up.elapsed,1234)
 timer(g,{mode:'up',op:'show'},2250)
 assert.equal(toolText(g.tool,3450),'00:00:01.23')
 assert.equal(refreshMs(g.tool),0)
 timer(g,{mode:'up',op:'resume'},4000)
 timer(g,{mode:'up',op:'start'},4567)
 assert.equal(toolText(g.tool,5010),'00:00:02.24')
 timer(g,{mode:'down',op:'reset'},5100)
 assert.equal(g.tool.label,'秒表')
 assert.equal(g.timers.down.span,86400000)
 timer(g,{mode:'down',op:'show'},5300)
 assert.equal(toolText(g.tool,5300),'00:00:00')
})
test('R523 duration validation and stopped countdown never restart on their own',()=>{
 const g={}
 for(const seconds of [0,-1,86401,30.5,Infinity,NaN,''])assert.throws(()=>timer(g,{mode:'down',op:'start',seconds},1))
 assert.throws(()=>timer(g,{mode:'side',op:'start'},1))
 assert.throws(()=>timer(g,{mode:'up',op:'toggle'},1))
 assert.deepEqual(g,{})
 timer(g,{mode:'down',op:'start',seconds:5},2000)
 assert.equal(toolText(g.tool,1999),'00:00:05')
 assert.equal(toolText(g.tool,6001),'00:00:01')
 assert.equal(toolText(g.tool,7012),'00:00:00')
 timer(g,{mode:'down',op:'pause'},8000)
 timer(g,{mode:'down',op:'resume'},8200)
 assert.equal(g.tool.timer.started,0)
 timer(g,{mode:'down',op:'reset'},8300)
 assert.equal(g.tool.timer.span,5000)
 timer(g,{mode:'down',op:'start'},8400)
 assert.equal(toolText(g.tool,8400),'00:00:05')
 assert.equal(durationText(3661),'01:01:01')
 assert.equal(toolText({value:'clock'},new Date(2026,11,30,8,1,2).getTime()),'08:01:02')
})
test('R523 simulation freeze, clear and reshow do not modify the stopwatch',()=>{
 const r=new Simulation('manual')
 control(r,'timer',{mode:'up',op:'start'})
 r.step(437)
 r.action('pause')
 const snap=summary(r).games
 assert.equal(toolText(snap.tool,Date.now()+5000),'00:00:00.43')
 assert.equal(refreshMs(snap.tool),0)
 r.action('resume')
 control(r,'tool',{clear:true})
 r.step(505);r.demo()
 assert.equal(summary(r).games.tool,null)
 control(r,'timer',{mode:'up',op:'show'})
 control(r,'timer',{mode:'up',op:'pause'})
 assert.equal(toolText(summary(r).games.tool,Date.now()),'00:00:00.94')
 const label=pretty('1+'.repeat(22)+'5')
 control(r,'tool',{label,value:'27'})
 assert.equal(summary(r).games.tool.label,label)
})
