import { defineStore } from 'pinia';
import { ref, computed, watch, onScopeDispose } from 'vue';
import type { RoomStatusEventPayload } from '../types/events';
import { GlobalPopup } from '../services/globalPopup';
import { reportReadonlyUpdate } from '../utils/readonlyReporter';

// 定义我们自己的房间状态类型
export type RoomStatus = 'connected' | 'connecting' | 'disconnected' | 'error' | 'closed';

// 定义房间接口，不直接扩展LiveRoomInfo以避免类型冲突
export interface Room {
  id: string;
  liveId: string;
  liverUID: string;
  title: string;
  coverUrl: string;
  onlineCount: number;
  status: RoomStatus; // 使用我们自己的状态类型
  likeCount: number;
  startTime: number;
  connectedAt?: number | null;
  lastEventAt?: number | null;
  streamer: {
    userId: string;
    userName: string;
    avatar: string;
    level: number;
  };
  category: string;
  subCategory: string;
  name: string;
  uperName: string;
  avatar?: string;
  isLive: boolean;
  viewerCount: number;
  lastUpdate: Date;
  url: string;
  // 扩展字段
  priority?: number;
  label?: string;
  autoConnect?: boolean;
  notifyOnLiveStart?: boolean;
  streamInfo?: any;
  myManagerState?: number;
}

export interface RoomStats {
  totalRooms: number;
  liveRooms: number;
  totalViewers: number;
  lastUpdateTime: Date;
}

export const useRoomStore = defineStore('room', () => {
  // 状态
  const rooms = ref<Room[]>([]);
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  const autoRefresh = ref(true);
  const refreshInterval = ref(30000); // 30秒
  const isRefreshing = ref(false);
  let hasStartupNotified = false;

  // 计算属性
  const liveRooms = computed(() => rooms.value.filter(room => room.isLive));
  const offlineRooms = computed(() => rooms.value.filter(room => !room.isLive));
  const totalViewers = computed(() => 
    liveRooms.value.reduce((sum, room) => sum + room.viewerCount, 0)
  );
  
  const stats = computed<RoomStats>(() => ({
    totalRooms: rooms.value.length,
    liveRooms: liveRooms.value.length,
    totalViewers: totalViewers.value,
    lastUpdateTime: new Date(),
  }));

  // 变更订阅：房间列表发生变化时，调用统一只读上报
  watch(rooms, () => {
    try {
      reportReadonlyUpdate({
        rooms: {
          list: rooms.value,
          liveRoomsCount: liveRooms.value.length,
          totalViewers: totalViewers.value,
        }
      });
    } catch {}
  }, { deep: true });

  // 动作
  const connecting=new Set<string>();
  // A successful auto-connect, or an explicit disconnect, lasts for this
  // broadcast. A late status lookup must never undo a manual disconnect.
  const autoSessions=new Map<string,{live:string; next:number; failures:number}>();
  function holdSession(room:Room){
    autoSessions.set(room.id,{live:room.liveId,next:Infinity,failures:0});
  }
  let roomLoad:Promise<void>|undefined, refreshing:Promise<void>|undefined;
  let initialized=false,disposed=false;
  const revisions=new Map<string,number>();
  const bump=(id:string)=>revisions.set(id,(revisions.get(id)||0)+1);
  function loadRooms(){
    if(!roomLoad)roomLoad=readRooms().finally(()=>{roomLoad=undefined});
    return roomLoad;
  }
  async function readRooms(){
    if(!window.electronApi?.room)return;
    isLoading.value=true;error.value=null;
    try{
      if(!initialized){rooms.value=readRoomsFromStorage();initialized=true;}
      const result=await window.electronApi.room.list();
      if(disposed)return;
      if('error' in result)throw Error(result.error);
      const known=new Set(rooms.value.map(r=>r.id));
      for(const info of result.rooms||[]){
        const id=String(info.roomId);
        if(!/^[1-9]\d*$/.test(id)||!Number.isSafeInteger(+id)||known.has(id))continue;
        known.add(id);
        const item=newRoomRecord(id);
        item.status=mapToRoomStatus(info.status);
        rooms.value.push(item);
      }
      await refreshRoomStatus();
    }catch(err){error.value=err instanceof Error?err.message:'加载房间列表失败'}
    finally{isLoading.value=false}
  }
  function refreshRoomStatus(){
    if(!refreshing)refreshing=refreshAll().finally(()=>{refreshing=undefined});
    return refreshing;
  }
  // Limit concurrent remote lookups. Match the object actually requested, not its current position.
  async function refreshAll(){
    if(!window.electronApi?.room || !rooms.value.length)return;
    const list=rooms.value.slice(),startup=!hasStartupNotified;
    isRefreshing.value=true;
    let cursor=0;
    try{
      const worker=async()=>{
        while(cursor<list.length){
          const room=list[cursor++];
          if(getRoomById(room.id)!==room)continue;
          await refreshOne(room,startup);
        }
      };
      await Promise.all(Array.from({length:Math.min(4,list.length)},worker));
      if(disposed)return;
      hasStartupNotified=true;
      saveRoomsToStorage();
    }catch(err){error.value=err instanceof Error?err.message:'刷新房间状态失败'}
    finally{isRefreshing.value=false}
  }
  async function refreshOne(room:Room,startup:boolean){
    const id=room.id,token=revisions.get(id);
    const [dt,st]=await Promise.allSettled([
      window.electronApi?.room.details(id),window.electronApi?.room.status(id)
    ]);
    if(disposed || getRoomById(id)!==room || revisions.get(id)!==token)return;
    if(st.status==='fulfilled' && st.value){
      const result=st.value as any;
      if(result.stale||result.code==='not_found')room.status='disconnected';
      else if(typeof result.status==='string'){
        room.status=mapToRoomStatus(result.status);
        if(room.status==='connected'){
          if(typeof result.isManager==='number')room.myManagerState=result.isManager;
          if(result.streamInfo)room.streamInfo=result.streamInfo;
        }
      }
    }
    const response:any=dt.status==='fulfilled'?dt.value:null;
    if(!response?.success || !response.data)return;
    const d=response.data;
    if(d.roomId!=null && String(d.roomId)!==id)return;
    if(d.stale){
      if(!room.streamer.userName)room.streamer.userName=d.streamer?.userName||'';
      return;
    }
    const before=room.isLive;
    if(typeof d.isLive==='boolean')room.isLive=d.isLive;
    if(!room.isLive){
      room.liveId='';
      room.myManagerState=undefined;
      room.streamInfo=undefined;
    }
    else if(d.liveId)room.liveId=String(d.liveId);
    if(typeof d.title==='string')room.title=d.title;
    if(typeof d.coverUrl==='string')room.coverUrl=d.coverUrl;
    if(Number.isFinite(d.viewerCount))room.viewerCount=room.onlineCount=Math.max(0,d.viewerCount);
    if(Number.isFinite(d.likeCount))room.likeCount=Math.max(0,d.likeCount);
    if(Number.isFinite(d.startTime))room.startTime=d.startTime;
    const user=d.streamer;
    if(user?.userName)room.streamer.userName=user.userName;
    if(user?.avatar)room.streamer.avatar=user.avatar;
    if(Number.isFinite(user?.level))room.streamer.level=user.level;
    if(!room.isLive || d.isLive!==true)return;
    if((startup||!before)&&room.notifyOnLiveStart){
      let self=0;
      try{self=Number(JSON.parse(localStorage.getItem('userInfo')||'{}').userID)||0}catch{}
      if(String(self)!==room.liverUID)emitLiveStartNotification(room,self);
    }
    if(room.autoConnect && st.status==='fulfilled' && st.value && !(st.value as any).stale &&
        (['closed','disconnected'].includes((st.value as any).status)||(st.value as any).code==='not_found')){
      await connectOnce(room);
    }
  }
  async function connectOnce(room:Room){
    const id=room.id;
    if(disposed||!room.autoConnect||connecting.has(id)||getRoomById(id)!==room||room.status==='connected'||room.status==='connecting')return;
    const last=autoSessions.get(id);
    const same=last && (!room.liveId || !last.live || last.live===room.liveId);
    if(same && Date.now()<last.next)return;
    const attempt={live:room.liveId,next:Infinity,failures:same?last.failures:0};
    autoSessions.set(id,attempt);
    connecting.add(id);
    const token=revisions.get(id);
    room.status='connecting';
    let ok=false;
    try{
      const r=await window.electronApi?.room.connect(id);
      ok=!!r?.success || (r as any)?.code==='already_connected';
      if(disposed||getRoomById(id)!==room||token!==revisions.get(id))return;
      room.status=ok?'connected':'error';
      if(room.status==='error')error.value=(r as any)?.error||'连接采集失败';
    }catch{if(getRoomById(id)===room&&token===revisions.get(id))room.status='error';}
    finally{
      connecting.delete(id);
      if(!ok && autoSessions.get(id)===attempt){
        attempt.next=Date.now()+Math.min(300000,15000*2**Math.min(attempt.failures++,5));
      }
    }
  }

  // Called only after a confirmed start, including a recovered platform reply.
  async function collectStartedRoom(id:string,live:string){
    const room=getRoomById(id);
    if(!room||!live||disposed)return;
    updateRoomSettings(id,{isLive:true,liveId:live,priority:0});
    if(room.autoConnect)await connectOnce(room);
  }

  function emitLiveStartNotification(r: Room, myUid: number) {
    try {
      const content = `主播 ${r.streamer?.userName || r.uperName || r.title || r.id} 已开播`;
      GlobalPopup.toast(content, { contextId: 'live-start', durationMs: 3000 });
    } catch {}
  }

  function newRoomRecord(roomId:string):Room{
      const roomStatus: RoomStatus = 'disconnected';
      const connectedAt = Date.now();
      const eventCount = 0;
      const lastEventAt = Date.now();
      const isLive = false;
      
      const newRoom: Room = {
        id: roomId,
        liveId: '',
        liverUID: String(roomId),
        title: `直播间 ${roomId}`,
        coverUrl: '',
        onlineCount: 0,
        status: roomStatus,
        likeCount: 0,
        startTime: connectedAt,
        connectedAt: null,
        lastEventAt: lastEventAt,
        streamer: {
          userId: String(roomId),
          userName: `主播${roomId}`,
          avatar: '',
          level: 1
        },
        category: '游戏',
        subCategory: '其他游戏',
        name: `直播间 ${roomId}`,
        uperName: `主播${roomId}`,
        avatar: '',
        isLive: isLive,
        viewerCount: eventCount,
        lastUpdate: new Date(lastEventAt),
        url: 'https://live.acfun.cn/live/'+roomId,
        priority: 5,
        label: '',
        autoConnect: false
      };
      
      return newRoom;
  }
  async function addRoom(input:string,autoConnect=false):Promise<Room|undefined>{
    const match=/^(?:https?:\/\/live\.acfun\.cn\/live\/)?([1-9]\d*)\/?(?:[?#].*)?$/i.exec(input.trim());
    if(!match||!Number.isSafeInteger(+match[1])){error.value='房间 ID 或链接无效';return}
    const id=match[1],existing=getRoomById(id);
    if(existing)return existing;
    const initial=newRoomRecord(id);
    initial.autoConnect=autoConnect===true;
    rooms.value.push(initial);
    const added=getRoomById(id)!;
    saveRoomsToStorage();
    try{
      await refreshOne(added,false);
      if(getRoomById(id)!==added)return;
    }catch{error.value='房间已保存，暂时无法刷新信息'}
    if(getRoomById(id)!==added)return;
    saveRoomsToStorage();
    return added;
  }

  async function removeOne(roomId:string,save=true){
    const room=getRoomById(roomId);
    if(!room)return;
    bump(roomId);
    try{
      const res=await window.electronApi?.room.disconnect(roomId);
      if(res&&!res.success&&(res as any).code!=='not_found'&&!res.error?.includes('房间未连接'))throw Error(res.error||'断开采集失败');
      if(room!==getRoomById(roomId))return;
      rooms.value.splice(rooms.value.indexOf(room),1);
      revisions.delete(roomId);
      autoSessions.delete(roomId);
      if(save)saveRoomsToStorage();
    }catch(e){
      error.value=e instanceof Error?e.message:'断开采集失败';
      throw e;
    }
  }

  async function removeRoom(roomId:string){return removeOne(roomId)}
  async function clearAllRooms(){
    const snapshot=rooms.value.slice();
    let cursor=0,failed=false;
    const worker=async()=>{
      while(!disposed&&cursor<snapshot.length){
        const target=snapshot[cursor++];
        if(target!==getRoomById(target.id))continue;
        try{await removeOne(target.id,false)}catch{failed=true}
      }
    };
    await Promise.all(Array.from({length:Math.min(4,snapshot.length)},worker));
    saveRoomsToStorage();
    if(failed)error.value='部分房间未能断开，已保留在列表中';
  }

  let lastSaved:string|undefined,activityTimer:ReturnType<typeof setTimeout>|undefined;
  function saveRoomsToStorage(){
    if(activityTimer){clearTimeout(activityTimer);activityTimer=undefined}
    try{
      const data=JSON.stringify(rooms.value, (key,value)=>key==='myManagerState'||key==='streamInfo'?undefined:value);
      if(data===lastSaved)return;
      localStorage.setItem('monitoredRooms',data);
      lastSaved=data;
    }catch{error.value='房间列表保存失败，请检查本地存储空间'}
  }

  function readRoomsFromStorage(): Room[] {
    try {
      const raw = localStorage.getItem('monitoredRooms');
      if (!raw) return [];
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      const count=(n:unknown)=>Number.isFinite(Number(n))?Math.max(0,Math.trunc(Number(n))):0;
      const ids=new Set<string>();
      const mapped: Room[] = list.filter(r=>{
        const id=String(r?.id||'');
        if(!/^[1-9]\d*$/.test(id)||!Number.isSafeInteger(+id)||ids.has(id))return false;
        ids.add(id);return true;
      }).map((r: any) => ({
        id: String(r.id || ''),
        liveId: '',
        liverUID: String(r.liverUID || String(r.id || '')),
        title: typeof r.title === 'string' ? r.title : `直播间 ${r.id || ''}`,
        coverUrl: typeof r.coverUrl === 'string' ? r.coverUrl : '',
        onlineCount: count(r.onlineCount),
        status: 'disconnected',
        likeCount: count(r.likeCount),
        startTime: Number(r.startTime || Date.now()),
        connectedAt: typeof r.connectedAt === 'number' ? r.connectedAt : null,
        lastEventAt: typeof r.lastEventAt === 'number' ? r.lastEventAt : null,
        streamer: {
          userId: String(r?.streamer?.userId || String(r.id || '')),
          userName: typeof r?.streamer?.userName === 'string' ? r.streamer.userName : `主播${r.id || ''}`,
          avatar: typeof r?.streamer?.avatar === 'string' ? r.streamer.avatar : '',
          level: Number(r?.streamer?.level || 1)
        },
        category: typeof r.category === 'string' ? r.category : '游戏',
        subCategory: typeof r.subCategory === 'string' ? r.subCategory : '其他游戏',
        name: typeof r.name === 'string' ? r.name : `直播间 ${r.id || ''}`,
        uperName: typeof r.uperName === 'string' ? r.uperName : `主播${r.id || ''}`,
        avatar: typeof r.avatar === 'string' ? r.avatar : '',
        isLive: false,
        viewerCount: count(r.viewerCount),
        lastUpdate: new Date(typeof r.lastUpdate === 'string' ? r.lastUpdate : (r.lastEventAt || Date.now())),
        url: typeof r.url === 'string' ? r.url : (r.liveId ? `https://live.acfun.cn/live/${r.liveId}` : ''),
        priority: Number.isFinite(Number(r.priority??5))?Number(r.priority??5):5,
        label: typeof r.label === 'string' ? r.label : '',
        autoConnect: r.autoConnect===true,
        notifyOnLiveStart: r.notifyOnLiveStart===true,
        streamInfo: undefined,
        myManagerState: undefined
      })) as Room[];
      // 归一化：主播相关ID一致，清除错误的liveId
      const normalized = mapped.map(x => {
        const id = String(x.id || '');
        if (String(x.liverUID || '') !== id) x.liverUID = id;
        if (String(x.streamer.userId || '') !== id) x.streamer.userId = id;
        if (!x.liveId || String(x.liveId) === id) {
          x.liveId = '';

        }
        x.url='https://live.acfun.cn/live/'+id;
        return x;
      });

      return normalized;
    } catch (e) {
      console.warn('Failed to read rooms from storage:', e);
      return [];
    }
  }

  function getRoomById(roomId: string): Room | undefined {
    return rooms.value.find(room => room.id === roomId);
  }

  async function setPriority(roomId: string, priority: number) {
    try {
      const st = await window.electronApi?.room.status(roomId);
      let connected = false;
      if (st && 'status' in st && typeof (st as any).status === 'string') {
        connected = !(st as any).stale && ['connected','open'].includes(String((st as any).status).toLowerCase());
      }
      if (connected) {
        const result = await window.electronApi?.room.setPriority(roomId, priority);
        if (!result.success) {
          throw new Error(result.error || '设置优先级失败');
        }
      }
      const room = rooms.value.find(r => r.id === roomId);
      if (room) {
        room.priority = priority;
        saveRoomsToStorage();
      }
    } catch (err) {
      try { console.warn('Set room priority deferred:', err instanceof Error ? err.message : String(err)); } catch {}
    }
  }

  async function setLabel(roomId: string, label: string) {
    try {
      // 使用真实的preload API设置房间标签
      const result = await window.electronApi?.room.setLabel(roomId, label);
      
      if (!result.success) {
        throw new Error(result.error || '设置标签失败');
      }
      
      const room = rooms.value.find(r => r.id === roomId);
      if (room) {
        room.label = label;
        saveRoomsToStorage();
      }
    } catch (err) {
      console.error('Failed to set room label:', err);
      throw err;
    }
  }

  function updateRoomSettings(roomId: string, settings: Partial<Room>) {
    const liveKey = typeof settings.liveId === 'string' ? settings.liveId : undefined;
    const index = rooms.value.findIndex(room => room.id === roomId);
    if (index >= 0) {
      if((liveKey!==undefined&&rooms.value[index].liveId!==liveKey)||(
        typeof settings.isLive==='boolean'&&rooms.value[index].isLive!==settings.isLive))bump(roomId);
      if(settings.autoConnect!==undefined&&settings.autoConnect!==rooms.value[index].autoConnect){
        autoSessions.delete(roomId);
        bump(roomId);
      }
      Object.assign(rooms.value[index],settings,{id:roomId});
      saveRoomsToStorage();
    }
  }

  function setMyManagerState(roomId: string, state: number) {
    const index = rooms.value.findIndex(room => room.id === roomId);
    if (index >= 0) {
      if(!Number.isFinite(state)||rooms.value[index].myManagerState===state)return;
      rooms.value[index].myManagerState=state;
    }
  }

  // 状态映射函数
  function mapToRoomStatus(status: string): RoomStatus {
    switch (status) {
      case 'connected':
      case 'open':
        return 'connected';
      case 'connecting':
      case 'reconnecting':
      case 'connecting...':
        return 'connecting';
      case 'disconnected':
      case 'closed':
        return 'disconnected';
      case 'error':
        return 'error';
      default:
        return 'disconnected';
    }
  }

  // 更新房间状态
  function updateRoomStatus(roomId: string, status: string) {
    const room = rooms.value.find(r => r.id === roomId);
    if (room) {
      bump(roomId);
      room.status = mapToRoomStatus(status);
      if(room.status==='disconnected'||room.status==='connected')holdSession(room);
      saveRoomsToStorage();
    }
  }

  // 在收到新弹幕/事件时，更新房间的最后活动时间
  function touchRoomActivity(roomId: string, ts?: number) {
    const index = rooms.value.findIndex(r => r.id === roomId);
    if (index < 0) return;
    const t=typeof ts==='number'&&Number.isFinite(ts)?ts:Date.now();
    const item=rooms.value[index];
    if(disposed||!Number.isFinite(new Date(t).getTime())||(item.lastEventAt&&t<=item.lastEventAt))return;
    item.lastEventAt=t;item.lastUpdate=new Date(t);
    if(!activityTimer)activityTimer=setTimeout(saveRoomsToStorage,3000);
  }

    // 自动刷新功能
  let refreshTimer: NodeJS.Timeout | null = null;

  function startAutoRefresh() {
    if (refreshTimer) {
      clearInterval(refreshTimer);
    }
    
    if (!disposed && autoRefresh.value && refreshInterval.value > 0) {
      refreshTimer = setInterval(() => {
        refreshRoomStatus();
      }, refreshInterval.value);
    }
  }

  function stopAutoRefresh() {
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
  }

  function setAutoRefresh(enabled: boolean, interval?: number) {
    autoRefresh.value = enabled;
    if (interval !== undefined) {
      refreshInterval.value = Number.isFinite(interval)?Math.min(86400000,Math.max(1000,Math.trunc(interval))):30000;
    }
    
    if (enabled) {
      startAutoRefresh();
    } else {
      stopAutoRefresh();
    }
  }

  // 初始化
  const statusListener=async (msg: RoomStatusEventPayload) => {
          if(disposed)return;
          try {
            const rid = String((msg && (msg.roomId || msg.room_id)) || '');
            const st = String((msg && msg.status) || '');
            const liveKey = String((msg && msg.liveId) || '');
            const si = (msg as any)?.streamInfo || null;
            const isManager = (msg as any)?.isManager;
            if (!rid || !st) return;
            const r=getRoomById(rid);
            if(!r)return;
            bump(rid);
            const token=revisions.get(rid);
            r.status=mapToRoomStatus(st);
            if(liveKey)r.liveId=liveKey;
            if(si)r.streamInfo=si;
            if(typeof isManager==='number'&&Number.isFinite(isManager))r.myManagerState=isManager;
            if(r.status==='connected'){r.isLive=true;holdSession(r)}
            // Disconnecting a collector does not mean the broadcaster has stopped.
            r.lastUpdate=new Date();
            saveRoomsToStorage();
            if(r.status==='connected'&&!liveKey){
              const d=await window.electronApi?.room.details(rid);
              if(disposed||token!==revisions.get(rid)||r!==getRoomById(rid))return;
              if(d?.success&&d.data?.liveId&&!(d.data as any).stale)updateRoomSettings(rid,{liveId:String(d.data.liveId)});
            }
          } catch {}
  };
  const ipc=(window as any).electronApi;
  ipc?.on?.('room.status',statusListener);
  onScopeDispose(()=>{
    disposed=true;
    stopAutoRefresh();
    if(activityTimer)saveRoomsToStorage();
    ipc?.off?.('room.status',statusListener);
  });
  void loadRooms().then(()=>{hasStartupNotified=true;if(autoRefresh.value&&!disposed)startAutoRefresh()});

  return {
    // 状态
    rooms,
    isLoading,
    error,
    autoRefresh,
    refreshInterval,
    
    // 计算属性
    liveRooms,
    offlineRooms,
    totalViewers,
    stats,
    
    // 动作
    loadRooms,
    refreshRoomStatus,
    refreshRooms: refreshRoomStatus, // 别名
    addRoom,
    collectStartedRoom,
    removeRoom,
    clearAllRooms,
    getRoomById,
    updateRoomSettings,
    setMyManagerState,
    updateRoomStatus,
    touchRoomActivity,
    setPriority,
    setLabel,
    setAutoRefresh,
    startAutoRefresh,
    stopAutoRefresh,
  };
});
