import { defineStore } from 'pinia'
import { ref, computed, watch, onScopeDispose } from 'vue'
import { useAccountStore } from './account'
import { reportReadonlyUpdate } from '../utils/readonlyReporter'

import {streamTarget} from '../utils/streamAddress'

export const useStreamStore = defineStore('stream', () => {
  const rtmpUrl = ref<string>('')
  const streamKey = ref<string>('')
  const expiresAt = ref<number | null>(null)
  const lastFetched = ref<number | null>(null)

  const expired=ref(false)
  let expiry:ReturnType<typeof setTimeout>|undefined,revision=0
  let task:Promise<void>|undefined
  function scheduleExpiry(){
    clearTimeout(expiry)
    const left=(expiresAt.value||0)-Date.now()
    expired.value=left<=0
    if(left>0)expiry=setTimeout(scheduleExpiry,Math.min(2147483647,left))
  }
  onScopeDispose(()=>{revision++;clearTimeout(expiry)})
  const isExpired=computed(()=>expired.value)
  const hasValid = computed(() => !!rtmpUrl.value && !!streamKey.value && !isExpired.value)

  async function setStreamInfo(info: { rtmpUrl?: string; streamKey?: string; expiresAt?: number }) {
    revision++;task=undefined
    if (typeof info.rtmpUrl === 'string') rtmpUrl.value = info.rtmpUrl
    if (typeof info.streamKey === 'string') streamKey.value = info.streamKey
    if (typeof info.expiresAt === 'number'&&Number.isFinite(info.expiresAt)) {
      expiresAt.value = info.expiresAt
    } else {
      expiresAt.value = Date.now() + 60 * 60 * 1000
    }
    lastFetched.value = Date.now()
    scheduleExpiry()
  }

  watch(()=>useAccountStore().userInfo?.userID,()=>{
    clearTimeout(expiry);expired.value=false;revision++;task=undefined
    rtmpUrl.value='';streamKey.value='';expiresAt.value=null;lastFetched.value=null
    void syncReadonlyStore()
  },{flush:'sync'})
  function refresh(force?:boolean){
    if(task)return task
    if(!useAccountStore().userInfo?.userID||(!force&&hasValid.value&&Number(expiresAt.value)>Date.now()))return Promise.resolve()
    const pending=load(revision).finally(()=>{if(task===pending)task=undefined})
    task=pending
    return pending
  }
  async function load(ticket:number) {
    const owner = useAccountStore().userInfo?.userID

    let target: ReturnType<typeof streamTarget> = null
    try {
      const api = (window as any).electronApi?.http
      const result = await api.get('/api/acfun/live/stream-settings')
      if (ticket !== revision) return
      if (result?.success) target = streamTarget(result.data)
      if (!target && owner) {
        const info = await api.get('/api/acfun/live/user-info', { userID: owner })
        if (ticket !== revision) return
        const id = info?.data?.liveID || info?.data?.liveId
        if (info?.success && id) {
          const fallback = await api.get('/api/acfun/live/stream-url', { liveId: id })
          if (fallback?.success) target = streamTarget(fallback.data)
        }
      }
    } catch { return }
    if (!target || ticket !== revision || !owner || owner !== useAccountStore().userInfo?.userID) return
    await setStreamInfo({ rtmpUrl: target.server, streamKey: target.key, expiresAt: Date.now() + 60 * 60 * 1000 })
    await syncReadonlyStore()
  }

  async function syncReadonlyStore() {
    reportReadonlyUpdate({
      stream: {
        configured: !!rtmpUrl.value&&!!streamKey.value,
        expiresAt: expiresAt.value
      }
    })
  }

  return { rtmpUrl, streamKey, expiresAt, lastFetched, isExpired, hasValid, setStreamInfo, refresh, syncReadonlyStore }
})