/*
  统一只读仓库增量上报模块（渲染进程）
  - 各个 Pinia store 在检测到变更时调用 reportReadonlyUpdate
  - 模块内部进行轻量聚合与节流，统一 POST 到 /api/renderer/readonly-store
  - 做最小敏感字段清理（token/accessToken/refreshToken）
*/
import { getApiBase } from './hosting';

export type ReadonlySlice = Record<string, any>;

type Reporter = {
  update: (slice: ReadonlySlice) => void;
  init: (snapshot: ReadonlySlice) => void;
  setIsMain: (flag: boolean) => void;
  getIsMain: () => boolean;
};

// Keep credentials out of both the IPC-adjacent HTTP endpoint and plugin subscriptions.
const sensitive=/^(?:token|accessToken|refreshToken|serviceToken|securityKey|cookies?|password|apiSecret|streamKey|rtmpUrl|streamPushAddress|streamName|authorization)$/i;
const createReporter = (): Reporter => {
  let isMain=true, timer:number|undefined;
  let next:ReadonlySlice=Object.create(null);
  let active:AbortController|undefined;
  let initPending=false;
  const enabled=()=>isMain&&!!(window as any).electronApi&&!/^#\/plugins\/[^/]+\/(?:window|overlay)(?:[/?#]|$)/.test(window.location.hash);
  function schedule(){
    if(active||timer!==undefined||!enabled()||!Object.keys(next).length)return;
    timer=window.setTimeout(flush,initPending?0:500);
  }
  async function flush(){
    timer=undefined;
    const payload=next,type=initPending?'readonly-store-init':'readonly-store-update';
    next=Object.create(null);initPending=false;
    if(!enabled())return;
    const current=new AbortController();
    active=current;
    const timeout=window.setTimeout(()=>current.abort(),8000);
    try{
      const body=JSON.stringify({type,payload},(k,v)=>sensitive.test(k)?undefined:v);
      const url=new URL('/api/renderer/readonly-store',getApiBase());
      await fetch(url.toString(),{method:'POST',headers:{'Content-Type':'application/json'},body,signal:current.signal});
    }catch{
      // Transient diagnostics should not cause a rejected promise or a retry loop.
    }finally{
      window.clearTimeout(timeout);
      if(active===current)active=undefined;
      schedule();
    }
  }
  function enqueue(slice:ReadonlySlice,init:boolean){
    if(!enabled())return;
    for(const k of Object.keys(slice)){
      if(k==='plugin'||sensitive.test(k))continue;
      next[k]={...next[k],...slice[k]};
    }
    if(init&&!initPending){
      initPending=true;
      if(timer!==undefined){window.clearTimeout(timer);timer=undefined}
    }
    schedule();
  }
  return {
    update:slice=>enqueue(slice,false),
    init:snapshot=>enqueue(snapshot,true),
    setIsMain(flag:boolean){
      isMain=flag;
      if(!flag){
        if(timer!==undefined)window.clearTimeout(timer);
        timer=undefined;next=Object.create(null);initPending=false;
        active?.abort();
      }
    },
    getIsMain:()=>isMain
  };
};

const globalKey = '__readonlyReporter__';
const ensureSingleton = (): Reporter => {
  const w = window as any;
  if (!w[globalKey]) {
    w[globalKey] = createReporter();
  }
  return w[globalKey] as Reporter;
};

export const reportReadonlyUpdate = (slice: ReadonlySlice): void => {
  ensureSingleton().update(slice);
};

export const reportReadonlyInit = (snapshot: ReadonlySlice): void => {
  ensureSingleton().init(snapshot);
};

export const setReadonlyIsMain = (flag: boolean): void => {
  ensureSingleton().setIsMain(flag);
};

export const isReadonlyMain = (): boolean => {
  try {
    return ensureSingleton().getIsMain();
  } catch {
    return true;
  }
};
