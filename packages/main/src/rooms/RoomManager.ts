import { EventEmitter } from 'events';
import { AcfunAdapter } from '../adapter/AcfunAdapter';
import { DatabaseManager } from '../persistence/DatabaseManager';
import { DanmuSQLiteWriter } from '../persistence/DanmuSQLiteWriter';
import { RoomStatus, NormalizedEvent } from '../types';
import { ensureNormalized } from '../events/normalize';

const MAX_ROOMS = 10;

export interface RoomInfo {
  roomId: string;
  adapter: AcfunAdapter;
  status: RoomStatus;
  connectedAt?: number;
  lastEventAt?: number;
  eventCount: number;
  reconnectAttempts: number;
  priority?: number;
  label?: string;
  liveId?: string;
  streamInfo?: any;
  isManager?: number;
  lastError?: Error;
}

export class RoomManager extends EventEmitter {
  private rooms: Map<string, RoomInfo> = new Map();
  private databaseManager: DatabaseManager;
  private danmuWriter: DanmuSQLiteWriter;
  private lastPersistWarning = 0;
  private reconnectTimers: Map<string, NodeJS.Timeout> = new Map();
  private opening = new Set<RoomInfo>();
  private retrying = new Map<RoomInfo, Promise<boolean>>();
  private stopping = false;
  // 标记正在移除的房间，避免触发自动重连
  private removingRooms: Set<string> = new Set();

  constructor(eventWriter: any, databaseManager: DatabaseManager, private readonly receivePrivately?: (event: NormalizedEvent) => boolean) {
    super();
    this.databaseManager = databaseManager;
    this.danmuWriter = new DanmuSQLiteWriter(this.databaseManager.getDb());
  }

  private dispatchEvent(event: NormalizedEvent) {
    // Local history is durable. Private events never reach the general room bus,
    // overlays, plug-in subscriptions or room SSE clients.
    if (this.receivePrivately?.(event)) return;
    this.emit('event', event);
  }

  public async addRoom(roomId: string): Promise<boolean> {
    if (this.stopping || this.removingRooms.has(roomId)) return false;
    if (this.rooms.size >= MAX_ROOMS) {
      console.warn(`[RoomManager] Maximum number of rooms (${MAX_ROOMS}) reached.`);
      if (this.listenerCount('error')) this.emit('error', new Error(`Maximum number of rooms (${MAX_ROOMS}) reached`));
      return false;
    }

    if (this.rooms.has(roomId)) {
      console.warn(`[RoomManager] Room ${roomId} is already being managed.`);
      return false;
    }

    let pending: RoomInfo | undefined;
    try {
      const adapter = new AcfunAdapter({
        roomId,
        autoReconnect: false, // 由RoomManager统一管理重连
        reconnectInterval: 5000,
        maxReconnectAttempts: 0, // 禁止适配器内部自动重连
        connectionTimeout: 30000,
        heartbeatInterval: 30000,
        debug: false
      });
      const roomInfo: RoomInfo = {
        roomId,
        adapter,
        status: 'closed',
        eventCount: 0,
        reconnectAttempts: 0,
        priority: 0,
        label: ''
      };

      this.rooms.set(roomId, roomInfo);
      pending = roomInfo;
      this.opening.add(roomInfo);
      this.setupAdapterListeners(roomInfo);

      await adapter.connect();
      if (!this.isCurrent(roomInfo)) return false;
      try { roomInfo.liveId = adapter.getCurrentLiveId() || undefined; } catch {}
      try { roomInfo.streamInfo = adapter.getCurrentStreamInfo() || undefined; } catch {}
      
      console.log(`[RoomManager] Successfully added room ${roomId}`);
      this.emit('roomAdded', roomId);
      return true;
    } catch (error) {
      console.error(`[RoomManager] Failed to add room ${roomId}:`, error);
      if (pending && this.isCurrent(pending)) {
        this.cancelRetry(roomId);
        pending.adapter.removeAllListeners();
        this.rooms.delete(roomId);
        await pending.adapter.destroy().catch(() => {});
        this.emit('roomStatusChange', roomId, 'closed');
      }
      if (this.listenerCount('error')) this.emit('error', error);
      return false;
    } finally {
      if (pending) this.opening.delete(pending);
    }
  }

  public async removeRoom(roomId: string): Promise<boolean> {
    const roomInfo = this.rooms.get(roomId);
    if (!roomInfo || this.removingRooms.has(roomId)) {
      console.warn(`[RoomManager] Room ${roomId} not found.`);
      return false;
    }

    try {
      // 标记房间正在移除，防止后续状态变更触发重连
      this.removingRooms.add(roomId);

      // 清除重连定时器
      this.cancelRetry(roomId);

      // 先移除监听器，避免 disconnect 引发的 'closed' 事件触发重连流程
      try {
        roomInfo.adapter.removeAllListeners();
      } catch {}

      // 断开连接并销毁适配器
      await roomInfo.adapter.destroy();
      
      // 从管理器中移除
      this.rooms.delete(roomId);
      
      console.log(`[RoomManager] Successfully removed room ${roomId}`);
      this.emit('roomRemoved', roomId);
      // 完成移除，清除标记
      this.removingRooms.delete(roomId);
      return true;
    } catch (error) {
      console.error(`[RoomManager] Failed to remove room ${roomId}:`, error);
      if (this.listenerCount('error')) this.emit('error', error);
      // 发生错误也尝试清除标记，避免卡住状态
      this.removingRooms.delete(roomId);
      return false;
    }
  }

  public getRoomInfo(roomId: string): RoomInfo | undefined {
    return this.rooms.get(roomId);
  }

  public getAllRooms(): RoomInfo[] {
    return Array.from(this.rooms.values());
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public getConnectedRoomCount(): number {
    return Array.from(this.rooms.values()).filter(room => room.status === 'open').length;
  }

  private isCurrent(info: RoomInfo): boolean {
    return !this.stopping && !this.removingRooms.has(info.roomId) &&
      this.rooms.get(info.roomId) === info && !info.adapter.isDestroyed();
  }

  private cancelRetry(id: string): void {
    const timer = this.reconnectTimers.get(id);
    if (timer) clearTimeout(timer);
    this.reconnectTimers.delete(id);
  }

  public reconnectRoom(roomId: string): Promise<boolean> {
    const info = this.rooms.get(roomId);
    if (!info || !this.isCurrent(info) || this.opening.has(info)) return Promise.resolve(false);
    const previous = this.retrying.get(info);
    if (previous) return previous;
    this.cancelRetry(roomId);
    // reconnect() intentionally closes its old socket. Reserve the slot before
    // that close fires, otherwise it can queue yet another reconnect forever.
    const task = Promise.resolve().then(async () => {
      if (!this.isCurrent(info)) return false;
      try {
        await info.adapter.reconnect();
        return this.isCurrent(info) && info.status === 'open';
      } catch {
        return false;
      }
    }).finally(() => {
      this.retrying.delete(info);
      if (this.isCurrent(info) && info.status !== 'open') this.handleRoomDisconnection(info);
    });
    this.retrying.set(info, task);
    return task;
  }

  public setRoomPriority(roomId: string, priority: number): boolean {
    const roomInfo = this.rooms.get(roomId);
    if (!roomInfo) return false;
    roomInfo.priority = priority;
    this.emit('roomPriorityChange', roomId, priority);
    return true;
  }

  public setRoomLabel(roomId: string, label: string): boolean {
    const roomInfo = this.rooms.get(roomId);
    if (!roomInfo) return false;
    roomInfo.label = label;
    this.emit('roomLabelChange', roomId, label);
    return true;
  }

  public async disconnectAllRooms(): Promise<void> {
    const disconnectPromises = Array.from(this.rooms.keys()).map(roomId => 
      this.removeRoom(roomId)
    );
    
    await Promise.allSettled(disconnectPromises);
    console.log('[RoomManager] All rooms disconnected');
  }

  private setupAdapterListeners(roomInfo: RoomInfo): void {
    const { adapter, roomId } = roomInfo;

    adapter.on('statusChange', (status: RoomStatus) => {
      // 如果房间已被标记移除或不在管理器中，忽略状态变更
      if (!this.isCurrent(roomInfo)) {
        return;
      }

      roomInfo.status = status;
      
      if (status === 'open') {
        this.cancelRetry(roomId);
        roomInfo.lastError = undefined;
        roomInfo.connectedAt = Date.now();
        roomInfo.reconnectAttempts = 0;
        console.log(`[RoomManager] Room ${roomId} connected successfully`);
      } else if (status === 'error' || status === 'closed') {
        this.handleRoomDisconnection(roomInfo);
      }

      if (status === 'closed' || status === 'error') {
        roomInfo.liveId = undefined;
        roomInfo.streamInfo = undefined;
        roomInfo.isManager = undefined;
      } else if (status === 'open') {
        roomInfo.liveId = adapter.getCurrentLiveId() || undefined;
        roomInfo.streamInfo = adapter.getCurrentStreamInfo() || undefined;
      }
      this.emit('roomStatusChange', roomId, status);
      if (process.env.ACFRAME_DEBUG_LOGS === '1') {
        try { console.log('[Room] status roomId=' + String(roomId) + ' status=' + String(status)); } catch {}
      }
    });

    try {
      adapter.on('streamInfoReady', () => {
        if (!this.isCurrent(roomInfo)) return;
        try { roomInfo.streamInfo = roomInfo.adapter.getCurrentStreamInfo() || roomInfo.streamInfo; } catch {}
        try { roomInfo.liveId = roomInfo.adapter.getCurrentLiveId() || roomInfo.liveId; } catch {}
        this.emit('roomStatusChange', roomId, roomInfo.status);
      });
    } catch {}

    adapter.on('event', async (event: NormalizedEvent) => {
      if (!this.isCurrent(roomInfo)) return;
      roomInfo.eventCount++;
      roomInfo.lastEventAt = Date.now();

      // 统一标准化并补全房间ID与时间戳
      const enriched: NormalizedEvent = ensureNormalized({
        ...event,
        room_id: roomId,
        ts: event.ts || Date.now()
      });

      // try {
      //   // console.info('[Room] unified type=' + String(enriched.event_type) + ' room=' + String(roomId) + ' user=' + String(enriched.user_name || '') + '(' + String(enriched.user_id || '') + ')' + ' content="' + String(enriched.content || '') + '" ts=' + String(enriched.ts));
      // } catch {}

      const eventLiveId = roomInfo.liveId || roomInfo.adapter.getCurrentLiveId();
      if (eventLiveId) enriched.live_id = String(eventLiveId);
      if (enriched.event_type === 'end') {
        roomInfo.liveId = undefined;
        try { await roomInfo.adapter.disconnect(); } catch {}
      }

      if (enriched.event_type === 'managerState') {
        try {
          const stRaw = (enriched as any)?.raw;
          const st = Number((stRaw as any)?.state ?? (stRaw as any)?.data?.state ?? NaN);
          if (Number.isFinite(st)) {
            roomInfo.isManager = st;
            this.emit('roomStatusChange', roomId, roomInfo.status);
          }
        } catch {}
      }

      

      if (process.env.ACFRAME_DEBUG_LOGS === '1') {
        try { console.log('[Room] enqueue roomId=' + String(roomId) + ' type=' + String(enriched.event_type) + ' ts=' + String(enriched.ts)); } catch {}
      }
      if (eventLiveId || enriched.event_type === 'enter' || enriched.event_type === 'follow') {
        void this.danmuWriter.handleNormalized(String(eventLiveId || roomId), enriched, roomId).catch((err: Error) => {
          if(Date.now()-this.lastPersistWarning < 10000) return;
          this.lastPersistWarning=Date.now();
          console.warn('[RoomManager] 写入直播历史失败', err.message);
        });
      }
      this.dispatchEvent(enriched);
    });

    adapter.on('error', (error: Error) => {
      console.error(`[RoomManager] Error in room ${roomId}:`, error);
      roomInfo.lastError = error;
      this.emit('roomError', roomId, error);
    });
  }

  private handleRoomDisconnection(roomInfo: RoomInfo): void {
    const { roomId } = roomInfo;
    // 如果房间已被移除或适配器已销毁，直接返回，避免误重连
    if (!this.isCurrent(roomInfo) || this.opening.has(roomInfo) || this.retrying.has(roomInfo)) {
      return;
    }
    
    // 清除之前的重连定时器
    if (this.reconnectTimers.has(roomId)) return;

    // 实现指数退避重连策略
    const baseDelay = 1000; // 1秒
    const maxDelay = 300000; // 5分钟
    const maxAttempts = 10;

    if (roomInfo.reconnectAttempts >= maxAttempts) {
      console.error(`[RoomManager] Room ${roomId} exceeded maximum reconnection attempts (${maxAttempts})`);
      this.emit('roomReconnectFailed', roomId);
      return;
    }

    let delay = Math.min(
      baseDelay * Math.pow(2, roomInfo.reconnectAttempts),
      maxDelay
    );

    // 如果是熔断器错误，等待熔断器复位（至少65秒）
    if (roomInfo.lastError && roomInfo.lastError.message && roomInfo.lastError.message.includes('Circuit breaker is open')) {
      console.log(`[RoomManager] Circuit breaker detected for room ${roomId}, waiting for reset...`);
      delay = Math.max(delay, 65000);
    }

    console.log(`[RoomManager] Scheduling reconnection for room ${roomId} in ${delay}ms (attempt ${roomInfo.reconnectAttempts + 1})`);

    const timer = setTimeout(() => {
      if (this.reconnectTimers.get(roomId) !== timer) return;
      this.reconnectTimers.delete(roomId);
      if (!this.isCurrent(roomInfo) || roomInfo.status === 'open') return;
      roomInfo.reconnectAttempts++;
      void this.reconnectRoom(roomId);
    }, delay);

    this.reconnectTimers.set(roomId, timer);
  }

  public async ingestExternalEvent(
    event: NormalizedEvent,
    options?: { liveId?: string; streamerName?: string }
  ): Promise<NormalizedEvent> {
    const enriched: NormalizedEvent = ensureNormalized({
      ...event,
      ts: event.ts || Date.now()
    });

    const roomId = String(enriched.room_id || '');
    const roomInfo = this.rooms.get(roomId);
    if (roomInfo) {
      roomInfo.eventCount++;
      roomInfo.lastEventAt = Date.now();
    }

    let liveId = String(
      options?.liveId ||
      roomInfo?.liveId ||
      roomInfo?.adapter?.getCurrentLiveId() ||
      ''
    ).trim();

    if (!liveId) {
      const now = new Date();
      const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      liveId = `homepage-peach-${roomId}-${ymd}`;
    }

    const streamerName = String(options?.streamerName || roomInfo?.label || `主播 ${roomId}`).trim();
    try {
      const db = this.databaseManager.getDb();
      await new Promise<void>((resolve) => {
        db.run(
          `INSERT OR IGNORE INTO rooms_meta (live_id, room_id, streamer_name, streamer_user_id, title, created_at)
           VALUES (?, ?, ?, ?, '主页投桃记录', datetime('now', 'localtime'))`,
          [liveId, roomId, streamerName, roomId],
          () => resolve()
        );
      });
    } catch {}

    enriched.live_id = liveId;

    await this.danmuWriter.handleNormalized(liveId, enriched, roomId);
    this.dispatchEvent(enriched);
    return enriched;
  }

  public async shutdown(): Promise<void> {
    this.stopping = true;
    console.log('[RoomManager] Shutting down...');
    
    // 清除所有重连定时器
    for (const timer of this.reconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.reconnectTimers.clear();

    // 断开所有房间连接
    await this.disconnectAllRooms();
    
    // 移除所有监听器
    this.removeAllListeners();
    
    console.log('[RoomManager] Shutdown complete');
  }
}
