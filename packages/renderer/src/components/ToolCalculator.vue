<template>
 <div class="calculator" ref="root" tabindex="-1" data-calculator @keydown="keyboard">
  <div class="display">
   <div class="equation" ref="equation" data-expression>{{formula}}</div>
   <output class="answer" :class="{fit:answer.length>12}" :style="answerStyle" data-answer>{{answer}}</output>
  </div>
  <div class="keypad">
   <button v-for="k in keys" type="button" :key="k" :data-calc-key="k"
     :aria-label="titles[k]||k" :title="titles[k]||k"
     :class="{digit:/^\d$|\./.test(k),zero:k==='0',equals:k==='=',quiet:k==='C'||k==='←'}"
     @click="pointer(k,$event)">{{k}}<small v-if="k==='%'">取余</small></button>
  </div>
  <div class="caption">
   <span v-if="sheet.calc.error" class="calc-issue" role="alert">{{sheet.calc.error}}</span>
   <span v-else>支持键盘输入，回车计算，Esc 清零。</span>
   <button v-if="sheet.calc.result" type="button" class="text-link" @click="commit">再显示到挂件</button>
  </div>
 </div>
</template>
<script setup lang="ts">
import {computed,ref,watch,onMounted,onBeforeUnmount} from 'vue'
import {pressKey,pretty,calcKey} from '../../../../native/model/calculator'
import type {useToolSession} from '../stores/toolSession'
const props=defineProps<{sheet:ReturnType<typeof useToolSession>}>()
const emit=defineEmits<{publish:[label:string,value:string]}>()
const root=ref<HTMLElement>(), equation=ref<HTMLElement>()
const keys=['C','←','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','0','.','=']
const titles:Record<string,string>={C:'清零','←':'退一位','%':'取余，例如 17 % 5 等于 2','÷':'除','×':'乘','−':'减','+':'加','.':'小数点','=':'计算'}
const formula=computed(()=>props.sheet.calc.result ? props.sheet.calc.expression+' =' : pretty(props.sheet.calc.input)||'输入算式')
const answer=computed(()=>{
 const c=props.sheet.calc
 if(c.result)return pretty(c.result)
 // The main readout shows the operand being typed. No partial value is published.
 return pretty(c.input.match(/(?:^|[+\-*/%])(-?\d+\.?\d*)$/)?.[1]|| (/^-$|[+*/%\-]-$/.test(c.input)?'−':'0'))
})
const answerStyle=computed(()=>({fontSize:'clamp(19px, '+Math.min(12,144/answer.value.length)+'cqi, 44px)'}))
watch(formula,()=>{if(equation.value)equation.value.scrollLeft=equation.value.scrollWidth},{flush:'post'})
function commit(){
 const {expression,result}=props.sheet.calc
 if(result)emit('publish',expression,result)
}
function input(k:string){
 props.sheet.calc=pressKey(props.sheet.calc,k)
 if(k==='=')commit()
}
function pointer(k:string,e:MouseEvent){
 if(e.detail)root.value?.focus({preventScroll:true})
 input(k)
}
function keyboard(e:KeyboardEvent){
 const target=e.target as HTMLElement
 if(root.value?.closest('[inert]')||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||
    target.closest?.('input,textarea,select,[contenteditable=true],dialog,[role=dialog]')||
    Array.from(document.querySelectorAll<HTMLElement>('dialog[open],.t-dialog__wrap')).some(d=>d.offsetWidth&&getComputedStyle(d).visibility==='visible'))return
 if(e.key==='Enter'&&target.closest?.('button,a'))return
 const k=calcKey(e.key)
 if(!k)return
 e.preventDefault()
 if(!e.repeat||k==='←')input(k)
}
function pageKey(e:KeyboardEvent){
 // Never intercept typing in the OBS appearance fields, prompts, or another tab.
 if(e.target===document.body||e.target===document.documentElement||e.target===(document.querySelector('[data-tool=calc]')))keyboard(e)
}
onMounted(()=>{
 root.value?.focus({preventScroll:true})
 window.addEventListener('keydown',pageKey)
})
onBeforeUnmount(()=>window.removeEventListener('keydown',pageKey))
</script>
<style scoped>
.calculator{display:grid;gap:11px;outline:none;min-width:0;container-type:inline-size}
.display{padding:10px 16px 12px;border-radius:12px;background:linear-gradient(118deg,#162841,#213d65);color:white;text-align:right;font-variant-numeric:tabular-nums}
.equation{white-space:nowrap;overflow:auto;scrollbar-width:thin;line-height:22px;min-height:22px;color:#c6dbff;font-size:15px}
.answer{display:block;line-height:1.2;min-height:48px;align-content:center;font-weight:600;letter-spacing:.01em}
.answer.fit{overflow-wrap:anywhere}
.keypad{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.keypad button{display:flex;justify-content:center;align-items:center;padding:0;min-width:0;white-space:nowrap;cursor:pointer;height:clamp(40px,11.8cqi,51px);border:0;border-radius:9px;font:600 21px/1 "Segoe UI",sans-serif;background:var(--key-accent);color:var(--tool-accent);transition:background-color .12s}
.keypad .quiet{color:var(--td-text-color-primary);background:var(--td-bg-color-component)}
.keypad .digit{background:var(--td-bg-color-secondarycontainer);color:var(--td-text-color-primary)}
.keypad button:hover{background:var(--key-hover)}
.keypad button:active{transform:translateY(1px);box-shadow:inset 0 0 0 2px var(--tool-accent)}
.keypad .zero{grid-column:span 2}
.keypad button.equals{line-height:1;background:#1455ce;color:#fff;font-size:26px}
.keypad button.equals:hover{background:#1148b1}
.keypad small{white-space:nowrap;font:500 12px 'Microsoft YaHei',sans-serif;color:inherit;margin-left:4px}
.caption{display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;font-size:12px;color:var(--td-text-color-secondary)}
.calc-issue{color:var(--tool-danger);font-size:14px}
.text-link{cursor:pointer;border:0;background:none;color:var(--tool-accent);font:inherit;padding:0}
button:focus-visible{outline:2px solid var(--tool-accent);outline-offset:2px}
@container(max-width:290px){.keypad small{display:none}}
</style>
