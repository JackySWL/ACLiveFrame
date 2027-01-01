import { reactive, watch } from 'vue'
import { state } from './studio'
import { emptyCalculator } from '../../../../native/model/calculator'

export type ToolId = 'calc'|'up'|'down'|'random'|'clock'
function fresh(games:any) {
  const timer=games.timers?.down
  return reactive({
    tool: 'random' as ToolId,
    calc: emptyCalculator(),
    low: '0', high: '100', random: '',
    duration: timer ? timer.span/1000 : 60
  })
}

// These drafts only live inside this window. Keep the host's work when entering
// a rehearsal and discard the practice sheet as soon as the rehearsal ends.
let regular:ReturnType<typeof fresh>|undefined, lab:typeof regular
watch([()=>state.value?.version,()=>state.value?.epoch],()=>{ regular=lab=undefined },{flush:'sync'})
watch(()=>state.value?.rehearsal?.id,()=>{lab=undefined},{flush:'sync'})
export function useToolSession() {
  const s=state.value
  return s.rehearsal ? (lab??=fresh(s.rehearsal.games)) : (regular??=fresh(s.games))
}
