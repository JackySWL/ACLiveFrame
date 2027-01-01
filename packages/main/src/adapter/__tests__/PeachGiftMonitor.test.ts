import { EventEmitter } from 'events';
import { createRequire } from 'node:module';
import express from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'acliveframe-vitest-ud-'));

vi.mock('electron', () => ({
  app: {
    getPath: () => mockUserDataDir,
  },
}));

import {
  PeachGiftMonitor,
  buildCookieHeader,
  buildHomepagePeachNormalizedEvent,
  extractAjaxpipeHtml,
  extractPeachCount,
  isPeachGiftText,
  isRelativeTimeText,
  parseGiftNotificationHtml,
  parseNotificationTime,
} from '../PeachGiftMonitor';
import { CsvExporter } from '../../persistence/CsvExporter';
import { DatabaseManager } from '../../persistence/DatabaseManager';
import { QueryService } from '../../persistence/QueryService';
import { RoomManager } from '../../rooms/RoomManager';
import { registerEvents } from '../../server/routes/events';
import { registerPeach } from '../../server/routes/peach';

class MockTokenManager extends EventEmitter {
  private info: any;
  private auth: boolean;

  constructor(info: any = null, auth = false) {
    super();
    this.info = info;
    this.auth = auth;
  }

  public isAuthenticated(): boolean {
    return this.auth && Boolean(this.info);
  }

  public async getTokenInfo(): Promise<any> {
    return this.info;
  }

  public getApiInstance(): any {
    return {
      user: {
        getUserInfo: async (uid: string) => ({
          success: true,
          data: { userName: `主播${uid}` },
        }),
      },
    };
  }

  public setAuth(info: any, auth = true): void {
    this.info = info;
    this.auth = auth;
    this.emit('tokenStateChanged', { isAuthenticated: this.auth, tokenInfo: this.info });
  }

  public triggerLogout(): void {
    this.info = null;
    this.auth = false;
    this.emit('logout');
  }
}

class MockConfigManager {
  private map: Record<string, any>;
  constructor(initial: Record<string, any> = {}) {
    this.map = { ...initial };
  }
  public get<T>(key: string, defaultValue?: T): T {
    return (key in this.map ? this.map[key] : defaultValue) as T;
  }
  public set<T>(key: string, value: T): void {
    this.map[key] = value;
  }
}

class MockLogManager {
  public logs: Array<{ source: string; message: string; level: string }> = [];
  public addLog(source: string, message: string, level: 'info' | 'error' | 'warn' | 'debug' = 'info'): void {
    this.logs.push({ source, message, level });
  }
  public sanitizeMessage(msg: string): string {
    return msg;
  }
}

function formatLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function startMockAcFunServer(handler: (req: http.IncomingMessage, res: http.ServerResponse) => void) {
  const server = http.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  return {
    server,
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describe('PeachGiftMonitor pure parsers and filters', () => {
  it('isPeachGiftText handles normal, banana, and tricky username cases', () => {
    expect(isPeachGiftText('张三 向你投喂了 10 个桃子')).toBe(true);
    expect(isPeachGiftText('李四 投了5个金桃')).toBe(true);
    expect(isPeachGiftText('王五 送给你桃子x3')).toBe(true);
    expect(isPeachGiftText('收到桃子打赏')).toBe(true);

    expect(isPeachGiftText('张三 投了 5 根香蕉')).toBe(false);
    expect(isPeachGiftText('你收到了来自稿件的直播香蕉收益')).toBe(false);
    expect(isPeachGiftText('动态的香蕉收益提醒')).toBe(false);
    expect(isPeachGiftText('banana gift x2')).toBe(false);
    expect(isPeachGiftText('')).toBe(false);

    // Username edge cases
    expect(isPeachGiftText('一根香蕉 向你投喂了 10 个桃子', '一根香蕉')).toBe(true);
    expect(isPeachGiftText('水蜜桃 向你的稿件投了 5 根香蕉', '水蜜桃')).toBe(false);
    expect(isPeachGiftText('水蜜桃 点赞了你的视频', '水蜜桃')).toBe(false);
  });

  it('buildCookieHeader normalizes string/object cookies and appends _did', () => {
    const header = buildCookieHeader(
      [
        'auth_key=abc123; Path=/; HttpOnly',
        { name: 'acPasstoken', value: 'tok_1' },
        { name: 'auth_key', value: 'abc999' },
        'empty=',
      ],
      'dev_xyz'
    );
    expect(header).toBe('auth_key=abc999; acPasstoken=tok_1; _did=dev_xyz');

    const withExistingDid = buildCookieHeader(['_did=orig_did; Path=/', 'k=v'], 'ignored_did');
    expect(withExistingDid).toBe('_did=orig_did; k=v');
  });

  it('extractPeachCount and isRelativeTimeText handle common formats', () => {
    expect(extractPeachCount('用户A 投喂了10个桃子')).toBe(10);
    expect(extractPeachCount('用户B 投了 5 个桃子')).toBe(5);
    expect(extractPeachCount('用户C 送出桃子x3')).toBe(3);
    expect(extractPeachCount('用户D 送出桃子 × 20')).toBe(20);
    expect(extractPeachCount('用户E 给你投喂了金桃')).toBe(1);

    expect(isRelativeTimeText('刚刚')).toBe(true);
    expect(isRelativeTimeText('15秒前')).toBe(true);
    expect(isRelativeTimeText('3分钟前')).toBe(true);
    expect(isRelativeTimeText('2小时前')).toBe(true);
    expect(isRelativeTimeText('今天 19:15')).toBe(false);
    expect(isRelativeTimeText('2026-12-08 20:10')).toBe(false);
  });

  it('parseNotificationTime handles relative and absolute date strings', () => {
    const now = new Date(2026, 11, 8, 20, 30, 0, 0).getTime();
    expect(parseNotificationTime('刚刚', now)).toBe(now);
    expect(parseNotificationTime('15秒前', now)).toBe(now - 15000);
    expect(parseNotificationTime('5分钟前', now)).toBe(now - 5 * 60 * 1000);
    expect(parseNotificationTime('2小时前', now)).toBe(now - 2 * 60 * 60 * 1000);
    expect(parseNotificationTime('今天 19:15', now)).toBe(
      new Date(2026, 11, 8, 19, 15, 0, 0).getTime()
    );
    expect(parseNotificationTime('昨天 08:05', now)).toBe(
      new Date(2026, 11, 7, 8, 5, 0, 0).getTime()
    );
    expect(parseNotificationTime('2026-12-08 18:05:30', now)).toBe(
      new Date(2026, 11, 8, 18, 5, 30, 0).getTime()
    );
    expect(parseNotificationTime('12-08 18:05', now)).toBe(
      new Date(2026, 11, 8, 18, 5, 0, 0).getTime()
    );
  });

  it('extractAjaxpipeHtml and parseGiftNotificationHtml parse peaches and filter bananas even with tricky usernames', () => {
    const html = `
      <div class="gift-list">
        <div class="gift-item" data-id="msg-banana-1">
          <img class="avatar" src="//imgs.aixifan.com/avatar1.jpg" />
          <a class="name" href="https://www.acfun.cn/u/10001">水蜜桃</a>
          <span class="desc">向你的稿件投了 5 根香蕉</span>
          <span class="time">1分钟前</span>
        </div>
        <div class="gift-item" data-id="msg-peach-1">
          <img class="avatar" src="//imgs.aixifan.com/avatar2.jpg" />
          <a class="name" href="https://www.acfun.cn/u/23456">一根香蕉</a>
          <span class="desc">在你的主页投喂了 10 个桃子</span>
          <span class="time">2026-12-08 20:10</span>
        </div>
        <div class="gift-item moment-gift">
          <span class="desc">匿名桃友 向你赠送了桃子 × 3</span>
          <span class="time">刚刚</span>
        </div>
      </div>
    `;
    const ajaxPayload = `/*<!-- fetch-stream -->*/${JSON.stringify({ html })}`;
    const extracted = extractAjaxpipeHtml(ajaxPayload);
    const now = new Date(2026, 11, 8, 20, 30, 0, 0).getTime();
    const items = parseGiftNotificationHtml(extracted, now);

    expect(items).toHaveLength(2);

    expect(items[0]).toMatchObject({
      dedupKey: 'id:msg-peach-1',
      hasStableId: true,
      isRelativeTime: false,
      senderUserId: 23456,
      senderNickname: '一根香蕉',
      senderAvatar: 'https://imgs.aixifan.com/avatar2.jpg',
      peachCount: 10,
      value: 10000,
      timeText: '2026-12-08 20:10',
    });

    expect(items[1].senderNickname).toBe('匿名桃友');
    expect(items[1].senderUserId).toBeLessThan(0);
    expect(items[1].senderUserId).not.toBe(0);
    expect(items[1].hasStableId).toBe(false);
    expect(items[1].isRelativeTime).toBe(true);
    expect(items[1].peachCount).toBe(3);
    expect(items[1].value).toBe(3000);
    expect(items[1].dedupKey.startsWith('rel:')).toBe(true);
  });
});

describe('PeachGiftMonitor live mock HTTP lifecycle', () => {
  const cleanups: Array<() => Promise<void> | void> = [];

  // Gift center sends several JSON pagelets, with separate avatar and name links.
  const stream = (html:string) => [{html:'<div class="nav"></div>'},{id:'upCollageMain',html},{js:'noop()'}]
    .map(p=>'/*<!-- fetch-stream -->*/'+JSON.stringify(p)).join('')
  const notice = (key:string, uid:number, name:string, n:number) =>
    '<div class="gift-item" data-id="'+key+'"><a href="//www.acfun.cn/u/'+uid+'"><img src="//imgs.aixifan.com/'+uid+'.jpg"></a>'+
    '<div class="info"><a href="/u/'+uid+'">\n '+name+' \n</a>'+
    '<span>访问了你的个人主页，并投了'+n+'个桃子表示鼓励，可在客户端钱包查看收益。</span><span class="time">刚刚</span></div></div>'

  it('P57 同一条分块通知中首个链接只有头像，第二个链接才是昵称',()=>{
    const body=notice('a',101,'阿青',10)+notice('b',102,'晚风',66)
    const html='<div class="gift-list">'+body+'</div>'
    const items=parseGiftNotificationHtml(extractAjaxpipeHtml(stream(html)))
    expect(items.map(i=>[i.senderUserId,i.senderNickname,i.peachCount])).toEqual([[101,'阿青',10],[102,'晚风',66]])
    expect(items[0].senderAvatar).toBe('https://imgs.aixifan.com/101.jpg')
    expect(items[1].dedupKey).toBe('id:b')
  })

  it('P58 兼容嵌套、尾部附加内容和姓名在属性内的通知，不将昵称中的数字算作投桃',()=>{
    const html='<ul><li><div class="msg-item" data-gift-id="999001"><a href="/u/201" title="233桃子"><img></a>向你投了10个桃子</div>'+
      '<div class="msg-item" data-gift-id="999001"><span data-user-id="202" data-nickname="白露"></span>投喂了66个桃子</div>'+
      '<div class="msg-item" data-gift-id="999001">小雨访问了你的个人主页，并投了233个桃子</div></li></ul>'
    for(const raw of [JSON.stringify({data:{html}}),'BigPipe.onPageletArrive('+JSON.stringify({html})+');',JSON.stringify({html})+';/* end */']){
      const items=parseGiftNotificationHtml(extractAjaxpipeHtml(raw))
      expect(items.map(i=>[i.senderNickname,i.peachCount])).toEqual([['233桃子',10],['白露',66],['小雨',233]])
      expect(items.slice(0,2).map(i=>i.senderUserId)).toEqual([201,202])
      expect(new Set(items.map(i=>i.dedupKey)).size).toBe(3)
    }
  })

  it('P59 两个同名 UID、重复抓取和未识别投桃分别进入今日榜、本场榜、超级聊及桃友会',async()=>{
    const {Studio}=createRequire(import.meta.url)('../../../../../native/engine.cjs')
    const root=fs.mkdtempSync(path.join(os.tmpdir(),'acl-peach-identity-'))
    const studio=new Studio(root)
    cleanups.push(()=>{studio.switchOwner('');fs.rmSync(root,{recursive:true,force:true})})
    studio.switchOwner('555')
    studio.update({enabled:true,scPeach:true,club:{...studio.config.club,enabled:true}})
    studio.stream('live-identity',true)
    const {m,ingest,getPage,unread}=isolatedMonitor()
    getPage.mockRestore()
    let body='<div class="gift-list"></div>'
    unread.mockImplementation(async (url:string)=>({ok:true,status:200,finalUrl:'',text:url.includes('getUnreadMess')?'{"unReadCount":{"new_gift":5}}':stream(body)}))
    ingest.mockImplementation(async e=>{studio.receive(e);return e})
    await m.pollNow()
    body='<div class="gift-list">'+notice('c',101,'阿青',10)+notice('b',102,'阿青',66)+notice('a',101,'阿青',520)+
      '<div class="gift-item" data-id="u1">热心观众投了520个桃子</div><div class="gift-item" data-id="u2">投了66个桃子</div></div>'
    expect((await m.pollNow()).newCount).toBe(5)
    expect((await m.pollNow()).newCount).toBe(0)
    expect(studio.meta.history).toHaveLength(5)
    const snap=studio.goal.getSnapshot()
    expect(snap.todayRealCount).toBe(1182)
    for(const table of [snap.todayTop,snap.sessionTop]){
      expect(table.map((x:any)=>[x.userId,x.nickname,x.peachCount])).toEqual([[101,'阿青',530],[102,'阿青',66]])
    }
    expect(studio.cards.find((x:any)=>x.uid==='101')?.amount).toBe(530)
    expect(studio.cards.find((x:any)=>x.uid==='102')?.amount).toBe(66)
    expect(new Set(studio.meta.history.map((x:any)=>x.uid)).size).toBe(4)
    expect(studio.club.member('101')).toBeTruthy()
    expect(studio.club.member('102')).toBeFalsy()
    expect(studio.club.store.active.size).toBe(1)
    studio.switchOwner('');studio.switchOwner('555')
    for(const [e] of ingest.mock.calls)studio.receive(e)
    expect(studio.goal.getSnapshot().todayRealCount).toBe(1182)
    expect(studio.goal.getSnapshot().todayTop).toEqual(snap.todayTop)
  })

  afterEach(async () => {
    for (const fn of cleanups.splice(0).reverse()) {
      await fn();
    }
  });

  function createTempPaths() {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const dbPath = path.join(os.tmpdir(), `acliveframe-peach-db-${id}.db`);
    const statePath = path.join(os.tmpdir(), `acliveframe-peach-state-${id}.json`);
    cleanups.push(() => {
      for (const f of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`, statePath]) {
        try {
          if (fs.existsSync(f)) fs.unlinkSync(f);
        } catch {}
      }
    });
    return { dbPath, statePath };
  }

  function isolatedMonitor(){
    const {statePath}=createTempPaths()
    const auth=new MockTokenManager({userID:'555',userName:'测试',cookies:['fixture=offline']},true)
    const cfg=new MockConfigManager({'peachMonitor.enabled':true})
    const ingest=vi.fn(async (e:any)=>e)
    const m=new PeachGiftMonitor({stateFilePath:statePath,tokenManager:auth as any,roomManager:{ingestExternalEvent:ingest,getAllRooms:()=>[]} as any,configManager:cfg as any,logManager:new MockLogManager() as any})
    cleanups.push(()=>m.stop())
    const getPage=vi.spyOn(m as any,'fetchGiftNotificationPageHtml').mockResolvedValue('<div class="gift-list"></div>')
    const unread=vi.spyOn(m as any,'fetchWithCookies').mockResolvedValue({ok:true,text:'{"unReadCount":{"new_gift":0}}',finalUrl:'',status:200})
    vi.spyOn(m as any,'resolveStreamerName').mockResolvedValue('测试')
    return {m,statePath,ingest,getPage,unread,auth,cfg}
  }
  const entry=(key:string)=>'<div class="gift-item" data-id="'+key+'"><a class="name" href="https://www.acfun.cn/u/9901">投桃观众</a><span>向你投喂了 6 个桃子</span><span class="time">刚刚</span></div>'
  it('P51 保存成功后才标记，未读归零后重试部分写入失败的批次',async()=>{
    const {m,statePath,ingest,getPage}=isolatedMonitor()
    await m.pollNow()
    getPage.mockResolvedValue('<div class="gift-list">'+entry('two')+entry('one')+'</div>')
    ingest.mockImplementationOnce(async e=>e).mockRejectedValueOnce(Error('磁盘忙'))
    expect((await m.pollNow()).checked).toBe(false)
    expect(JSON.parse(fs.readFileSync(statePath,'utf8')).seenKeys).toHaveLength(1)
    expect((await m.pollNow(false)).newCount).toBe(1)
    expect(ingest).toHaveBeenCalledTimes(3)
    expect(m.getStatus().totalDetectedPeaches).toBe(12)
    expect((await m.pollNow()).newCount).toBe(0)
  })
  it('P60 普通礼物 100 AC币和主页 520 桃同时触发，两种卡片各自认人，后续留言按 UID 关联',()=>{
    const {Studio}=createRequire(import.meta.url)('../../../../../native/engine.cjs')
    const root=fs.mkdtempSync(path.join(os.tmpdir(),'acl-peach-sc-'))
    const studio=new Studio(root)
    cleanups.push(()=>{studio.switchOwner('');fs.rmSync(root,{recursive:true,force:true})})
    studio.switchOwner('555')
    studio.update({enabled:true,scPeach:true,scWeb:true,scGift:true,slots:4})
    studio.receive({event_type:'gift',room_id:'555',user_id:'301',user_name:'礼物观众',ts:Date.now(),
      raw:{count:1,messageKey:'gift-301',value:100000,giftDetail:{payWalletType:1,giftID:77,giftName:'星愿瓶'}}})
    const [item]=parseGiftNotificationHtml(extractAjaxpipeHtml(stream('<div class="gift-list">'+notice('peach-302',302,'投桃观众',520)+'</div>')))
    const event=buildHomepagePeachNormalizedEvent('555',item)
    expect(event).toMatchObject({user_id:'302',user_name:'投桃观众',raw:{danmuInfo:{userInfo:{userID:302,nickname:'投桃观众'}}}})
    studio.receive(event)
    studio.receive({event_type:'danmaku',room_id:'555',user_id:'302',user_name:'投桃观众',content:'今晚加油'})
    for(const local of [false,true]){
      const {cards,lines}=studio.publicData(local,true)
      expect(cards).toHaveLength(2)
      expect(cards).toEqual(expect.arrayContaining([
        expect.objectContaining({uid:'301',name:'礼物观众',amount:100,peach:false,content:''}),
        expect.objectContaining({uid:'302',name:'投桃观众',amount:520,peach:true,content:'今晚加油'})
      ]))
      expect(lines.find((x:any)=>x.peach)?.name).toBe('投桃观众')
    }
  })

  it('P61 升级首次刷新旧的整页记录，不重复计入历史桃子，之后新通知只计一次',async()=>{
    const {m,statePath,getPage,ingest}=isolatedMonitor()
    fs.writeFileSync(statePath,JSON.stringify({userId:'555',baselineInitialized:true,seenKeys:['sha:old-escaped-page']}))
    ;(m as any).loadPersistedState()
    const old=notice('old',444,'历史用户',520)
    getPage.mockResolvedValue(old)
    expect((await m.pollNow()).newCount).toBe(0)
    expect(JSON.parse(fs.readFileSync(statePath,'utf8')).parserVersion).toBe(2)
    ;(m as any).loadPersistedState()
    getPage.mockResolvedValue(notice('new',445,'新用户',66)+old)
    expect((await m.pollNow()).newCount).toBe(1)
    expect(ingest.mock.calls[0][0]).toMatchObject({user_id:'445',user_name:'新用户',raw:{count:66}})
    expect((await m.pollNow()).newCount).toBe(0)
  })

  it('P62 头像不配错其他人的昵称，只有 UID 时分开显示，旧占位名不覆盖有效信息',()=>{
    const {parse}=createRequire(import.meta.url)('../../../../../native/engine.cjs')
    const page='<div class="gift-item"><a href="/u/400"><img></a>给你投了10个桃子<a href="/u/401">另一位</a></div>'+
      '<div class="gift-item" data-uid="402">热心ACer访问了你的个人主页，并投了66个桃子</div>'
    const rows=parseGiftNotificationHtml(page)
    expect(rows.map(row=>row.senderNickname)).toEqual(['观众 UID 400','观众 UID 402'])
    const event=buildHomepagePeachNormalizedEvent('555',rows[0])
    expect(parse({...event,user_name:'热心ACer',user_id:'-123',raw:{...event.raw,userInfo:{},danmuInfo:{userInfo:{userID:400,nickname:'清风'}}}}))
      .toMatchObject({uid:'400',name:'清风'})
  })
  it('P63 同页缺失昵称时只复用相同 UID 的名字，不因同额或相邻误归属',()=>{
    const html='<div class="gift-list"><div class="gift-item" data-uid="111">投了10个桃子</div>'+
      '<div class="gift-item" data-uid="112">投了10个桃子</div>'+notice('a',113,'隔壁',10)+notice('b',111,'233桃子',66)+'</div>'
    const page=parseGiftNotificationHtml(html)
    expect(page.map(row=>[row.senderNickname,row.peachCount])).toEqual([['233桃子',10],['观众 UID 112',10],['隔壁',10],['233桃子',66]])
  })
  const dated = (label:string,id='',uid=151,n=520,name='星河') =>
    notice(id,uid,name,n).replace('刚刚',label)
  function timedMonitor(){
    const h=isolatedMonitor()
    const base=new Date(2026,11,10,14,0,0).getTime()
    let now=base
    const clock=vi.spyOn(Date,'now').mockImplementation(()=>now)
    cleanups.push(()=>clock.mockRestore())
    const poll=async(minutes:number,body:string)=>{
      now=base+minutes*60000
      h.getPage.mockResolvedValue('<div class="gift-list">'+body+'</div>')
      const result=await h.m.pollNow()
      expect(result.checked,result.error).toBe(true)
      return result.newCount
    }
    return {...h,base,poll,reload:()=>{(h.m as any).loadPersistedState()}}
  }
  it('P64 一笔投桃跨分钟、小时、昨天、日期和重启时不重播，目标、榜、会员和超级聊只收一次',async()=>{
    const {poll,m,ingest,reload}=timedMonitor()
    const {Studio}=createRequire(import.meta.url)('../../../../../native/engine.cjs')
    const root=fs.mkdtempSync(path.join(os.tmpdir(),'acl-peach-clock-'))
    const s=new Studio(root)
    cleanups.push(()=>{s.switchOwner('');fs.rmSync(root,{recursive:true,force:true})})
    s.switchOwner('555');s.update({enabled:true,scPeach:true,club:{...s.config.club,enabled:true}})
    s.stream('time-test',true)
    ingest.mockImplementation(async e=>{s.receive(e);return e})
    await poll(0,'')
    expect(await poll(0,dated('刚刚'))).toBe(1)
    expect(s.cards[0].amount).toBe(520)
    for(const [minute,label] of [[1,'1 分钟前'],[59,'59分钟前'],[60,'1 小时前'],[65,'1 小时前'],[95,'1小时前'],[119,'1 小时前'],[121,'2 小时前'],[185,'今天 14:00']] as const){
      if(minute===95)reload()
      s.tick()
      expect(await poll(minute,dated(label)),label).toBe(0)
    }
    s.tick()
    expect(s.cards).toHaveLength(0)
    const g=s.goal.getSnapshot()
    expect([g.todayRealCount,g.todayGiftEvents,g.todayTop[0].peachCount,g.sessionTop[0].peachCount,s.club.report({}).p]).toEqual([520,1,520,520,520])
    expect(await poll(1440,dated('昨天 14:00'))).toBe(0)
    expect(await poll(2880,dated('2天前'))).toBe(0)
    expect(await poll(5760,dated('2026-12-10'))).toBe(0)
    expect(ingest).toHaveBeenCalledTimes(1)
    expect(m.getStatus().totalDetectedPeaches).toBe(520)
  })
  it('P65 每条旧通知只能抵消一行，连续两次无编号同额投桃都有独立消息号',async()=>{
    const {poll,ingest,reload}=timedMonitor()
    await poll(0,'')
    expect(await poll(0,dated('刚刚'))).toBe(1)
    expect(await poll(0.2,dated('刚刚')+dated('刚刚'))).toBe(1)
    reload()
    expect(await poll(1.3,dated('1分钟前').repeat(2))).toBe(0)
    expect(await poll(70,dated('1小时前').repeat(2))).toBe(0)
    expect(await poll(71,dated('刚刚')+dated('1小时前').repeat(2))).toBe(1)
    expect(await poll(75,dated('4分钟前')+dated('1小时前').repeat(2))).toBe(0)
    expect(new Set(ingest.mock.calls.map(([e])=>e.raw.messageKey)).size).toBe(3)
  })
  it('P66 丢失消息编号、昵称改变、页面临时空白和重启后仍认得旧投桃，两个真实编号不可合并',async()=>{
    const {poll,ingest,reload}=timedMonitor()
    await poll(0,dated('刚刚','old'))
    expect(await poll(1,'')).toBe(0)
    reload()
    expect(await poll(10,dated('10分钟前','',151,520,'星河改名'))).toBe(0)
    expect(await poll(11,dated('刚刚','b')+dated('刚刚','a')+dated('11分钟前','old'))).toBe(2)
    expect(await poll(12,dated('1分钟前','b')+dated('1分钟前','a')+dated('12分钟前'))).toBe(0)
    expect(ingest.mock.calls.map(([e])=>e.raw.messageKey)).toEqual(['id:a','id:b'])
  })
  it('P67 昨天的相同通知不重发，今天同一时间的新投桃必须入账',async()=>{
    const {poll,ingest}=timedMonitor()
    await poll(0,'')
    expect(await poll(0,dated('今天 14:00'))).toBe(1)
    expect(await poll(1440,dated('今天 14:00')+dated('昨天 14:00'))).toBe(1)
    expect(ingest.mock.calls[1][0].ts-ingest.mock.calls[0][0].ts).toBe(86400000)
    expect(await poll(2880,dated('2026-12-11')+dated('2026-12-10'))).toBe(0)
  })
  it('P68 兼容旧版只有大致时间的监听状态，补查时不重播，真实新投桃继续统计',async()=>{
    const {poll,base,reload,statePath,ingest}=timedMonitor()
    const [{contentFingerprint:fp}]=parseGiftNotificationHtml(dated('刚刚'),base)
    fs.writeFileSync(statePath,JSON.stringify({userId:'555',parserVersion:2,baselineInitialized:true,seenKeys:[],recentRelativeFingerprints:[{fp,approxTs:base}]}))
    reload()
    expect(await poll(90,dated('1 小时前'))).toBe(0)
    expect(await poll(91,dated('刚刚')+dated('1小时前'))).toBe(1)
    expect(ingest.mock.calls[0][0].ts).toBe(base+91*60000)
  })
  it('P69 同额无编号投桃写到一半失败，重试只补缺一笔，不重复计算时间变粗的旧条目',async()=>{
    const {m,ingest,poll,getPage,reload}=timedMonitor()
    await poll(0,'')
    getPage.mockResolvedValue(dated('刚刚').repeat(2))
    ingest.mockImplementationOnce(async e=>e).mockRejectedValueOnce(Error('磁盘忙'))
    expect((await m.pollNow()).checked).toBe(false)
    reload()
    expect(await poll(1,dated('1分钟前').repeat(2))).toBe(1)
    expect(await poll(61,dated('1小时前').repeat(2))).toBe(0)
    expect(m.getStatus().totalDetectedPeaches).toBe(1040)
  })
  it('P70 同一页上小时与精确时间混排且顺序变化，较粗的时间不能占用另一行唯一的匹配',async()=>{
    const {poll,ingest,reload}=timedMonitor()
    await poll(0,'')
    expect(await poll(0,dated('刚刚'))).toBe(1)
    expect(await poll(50,dated('刚刚')+dated('50分钟前'))).toBe(1)
    expect(await poll(115,dated('今天 14:50')+dated('1小时前'))).toBe(0)
    reload()
    expect(await poll(118,dated('今天 14:00')+dated('1小时前'))).toBe(0)
    expect(ingest).toHaveBeenCalledTimes(2)
  })
  it('P71 时间从相对值变成无年份日期，跨年后仍按上年归属，日期变化的新投桃照常接收',async()=>{
    const now=new Date(2027,0,1,0,15).getTime()
    expect(parseNotificationTime('12-31 23:55',now)).toBe(new Date(2026,11,31,23,55).getTime())
    expect(parseNotificationTime('12-31',now)).toBe(new Date(2026,11,31).getTime())
    const {poll}=timedMonitor()
    await poll(0,dated('刚刚'))
    const plain=dated('12-10').replace('<span class="time">12-10</span>','12-10')
    expect(await poll(1440,plain)).toBe(0)
    expect(await poll(2880,dated('12-11')+plain)).toBe(1)
  })
  it('P72 初次升级只使用一次旧版的今天哈希，重启后同一时间的下一笔不会被吞掉',async()=>{
    const {poll,base,reload,statePath}=timedMonitor()
    const [{dedupKey}]=parseGiftNotificationHtml(dated('今天 14:00'),base)
    const key=dedupKey.split(':').slice(0,2).join(':')
    fs.writeFileSync(statePath,JSON.stringify({userId:'555',parserVersion:2,baselineInitialized:true,seenKeys:[key],recentRelativeFingerprints:[]}))
    reload()
    expect(await poll(0,dated('今天 14:00'))).toBe(0)
    reload()
    expect(await poll(1440,dated('今天 14:00')+dated('昨天 14:00'))).toBe(1)
    expect(await poll(2880,dated('昨天 14:00')+dated('12-10'))).toBe(0)
  })
  it('P73 自动轮询收到新礼物提醒时只发新投桃，未读数字不变、反复刷新和补全编号都不重发',async()=>{
    const {poll,m,unread,getPage,ingest,reload}=timedMonitor()
    await poll(0,dated('刚刚'))
    await poll(80,'')
    unread.mockResolvedValue({ok:true,text:'{"unReadCount":{"new_gift":1}}',status:200,finalUrl:''})
    getPage.mockResolvedValue(dated('刚刚','',151,66)+dated('1小时前'))
    expect((await m.pollNow(false)).newCount).toBe(1)
    expect((await m.pollNow(false)).newCount).toBe(0)
    expect(await poll(81,dated('1分钟前','new',151,66)+dated('1小时前','earlier'))).toBe(0)
    reload()
    expect(await poll(165,dated('1小时前','new',151,66)+dated('2小时前','earlier'))).toBe(0)
    expect(ingest.mock.calls.map(([e])=>e.raw.count)).toEqual([66])
  })
  it('P52 同批页面重复记录只处理一次',async()=>{
    const {m,ingest,getPage}=isolatedMonitor()
    await m.pollNow()
    getPage.mockResolvedValue('<div class="gift-list">'+entry('same')+entry('same')+'</div>')
    expect((await m.pollNow()).newCount).toBe(1)
    expect(ingest).toHaveBeenCalledTimes(1)
  })
  it('P53 监听停止时丢弃仍在等待的模拟投桃',async()=>{
    const {m,ingest}=isolatedMonitor()
    const pending=m.emitTestPeach({count:5})
    m.stop()
    await expect(pending).rejects.toThrow('账号已切换')
    expect(ingest).not.toHaveBeenCalled()
  })
  it('P54 无效投桃数量不会截断成零或被放大为默认数量',async()=>{
    const {m,ingest}=isolatedMonitor()
    for(const count of [-1,0,0.4,NaN,Infinity,100000001])await expect(m.emitTestPeach({count})).rejects.toThrow('数量无效')
    expect(ingest).not.toHaveBeenCalled()
  })
  it('P55 写状态失败保留前一份基线，空闲轮询再次写入',async()=>{
    const {m,getPage,statePath}=isolatedMonitor()
    await m.pollNow()
    const first=fs.readFileSync(statePath,'utf8')
    fs.mkdirSync(statePath+'.tmp')
    try{
      getPage.mockResolvedValue('<div class="gift-list">'+entry('saved')+'</div>')
      expect((await m.pollNow()).newCount).toBe(1)
      expect(fs.readFileSync(statePath,'utf8')).toBe(first)
    }finally{fs.rmdirSync(statePath+'.tmp')}
    await m.pollNow(false)
    expect(JSON.parse(fs.readFileSync(statePath,'utf8')).seenKeys).toHaveLength(1)
  })
  it('P56 关闭监听后迟到的结果不能重建基线',async()=>{
    const {m,cfg,getPage,statePath}=isolatedMonitor()
    m.start()
    let release:(x:string)=>void=()=>{}
    getPage.mockReturnValue(new Promise<string>(r=>release=r))
    const pending=m.pollNow(false)
    await new Promise(r=>setImmediate(r))
    cfg.set('peachMonitor.enabled',false);m.reloadConfig();release(entry('late'))
    expect((await pending).checked).toBe(false);expect(fs.existsSync(statePath)).toBe(false)
  })

  it('drops delayed notification responses across a signed-in account change', async () => {
    const {statePath} = createTempPaths()
    const auth = new MockTokenManager({userID:'112',cookies:['auth_key=fixture']},true)
    const ingestExternalEvent=vi.fn()
    const monitor=new PeachGiftMonitor({
      tokenManager:auth as any, roomManager:{ingestExternalEvent} as any,
      configManager:new MockConfigManager({'peachMonitor.enabled':true}) as any,
      logManager:new MockLogManager() as any,stateFilePath:statePath
    })
    monitor.start()
    cleanups.push(()=>monitor.stop())
    let finish:(html:string)=>void=()=>{}
    const hanging=new Promise<string>(resolve=>{finish=resolve})
    const stub=vi.spyOn(monitor as any,'fetchGiftNotificationPageHtml').mockReturnValue(hanging)
    const pending=monitor.pollNow(true)
    await Promise.resolve()
    expect(stub).toHaveBeenCalledTimes(1)
    auth.setAuth({userID:'225',cookies:['auth_key=other']},true)
    finish('<p>old response</p>')
    expect((await pending).checked).toBe(false)
    expect(monitor.getStatus().userId).toBe('225')
    expect(monitor.getStatus().totalDetectedPeaches).toBe(0)
    expect(ingestExternalEvent).not.toHaveBeenCalled()
    expect(fs.existsSync(statePath)).toBe(false)
  })

  it('persists zero-peach baseline across restart and detects first new peach', async () => {
    const { dbPath, statePath } = createTempPaths();
    let newGiftCount = 0;
    let htmlBody = '<div class="gift-list"></div>';
    let detailHits = 0;

    const mock = await startMockAcFunServer((req, res) => {
      if (req.url?.startsWith('/unread')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ unReadCount: { new_gift: newGiftCount } }));
        return;
      }
      if (req.url?.startsWith('/gift')) {
        detailHits++;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(`/*<!-- fetch-stream -->*/${JSON.stringify({ html: htmlBody })}`);
        return;
      }
      res.writeHead(404);
      res.end();
    });
    cleanups.push(() => mock.close());

    const dbManager = new DatabaseManager(dbPath);
    await dbManager.initialize();
    cleanups.push(() => dbManager.close());
    const roomManager = new RoomManager(null as any, dbManager);
    cleanups.push(() => roomManager.shutdown());

    const tokenManager = new MockTokenManager(
      { userID: '70001', cookies: ['auth_key=valid; Path=/'], deviceID: 'dev1' },
      true
    );
    const configManager = new MockConfigManager({ 'peachMonitor.enabled': true });
    const logManager = new MockLogManager();

    const endpoints = {
      unreadUrl: `${mock.baseUrl}/unread`,
      giftAjaxpipeUrl: `${mock.baseUrl}/gift?ajaxpipe=1`,
      giftHtmlUrl: `${mock.baseUrl}/gift`,
    };

    const monitor1 = new PeachGiftMonitor({
      tokenManager: tokenManager as any,
      roomManager,
      configManager: configManager as any,
      logManager: logManager as any,
      stateFilePath: statePath,
      endpoints,
    });

    const r1 = await monitor1.pollNow(false);
    expect(r1).toEqual({ checked: true, newCount: 0 });
    expect(detailHits).toBe(1);
    const savedState = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    expect(savedState.baselineInitialized).toBe(true);

    // Restart with a fresh monitor instance; first new peach must be emitted, not treated as baseline
    newGiftCount = 1;
    htmlBody = `
      <div class="gift-list">
        <div class="gift-item" data-id="first-peach">
          <a class="name" href="https://www.acfun.cn/u/9901">首单桃友</a>
          <span>向你投喂了 6 个桃子</span>
          <span class="time">刚刚</span>
        </div>
      </div>
    `;
    const monitor2 = new PeachGiftMonitor({
      tokenManager: tokenManager as any,
      roomManager,
      configManager: configManager as any,
      logManager: logManager as any,
      stateFilePath: statePath,
      endpoints,
    });

    const r2 = await monitor2.pollNow(false);
    expect(r2).toEqual({ checked: true, newCount: 1 });
    expect(monitor2.getStatus().totalDetectedPeaches).toBe(6);
  });

  it('skips detail fetch when new_gift=0, filters bananas, and deduplicates relative time drift', async () => {
    const { dbPath, statePath } = createTempPaths();
    let newGiftCount = 0;
    let detailHits = 0;
    let htmlBody = `
      <div class="gift-list">
        <div class="gift-item" data-id="old-peach">
          <a class="name" href="https://www.acfun.cn/u/111">老桃友</a>
          <span>向你投喂了 2 个桃子</span>
          <span class="time">昨天 20:00</span>
        </div>
        <div class="gift-item" data-id="old-banana">
          <a class="name" href="https://www.acfun.cn/u/112">老蕉友</a>
          <span>向你的稿件投了 5 根香蕉</span>
          <span class="time">昨天 20:01</span>
        </div>
      </div>
    `;

    const mock = await startMockAcFunServer((req, res) => {
      if (req.url?.startsWith('/unread')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ unReadCount: { new_gift: newGiftCount } }));
        return;
      }
      if (req.url?.startsWith('/gift')) {
        detailHits++;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(`/*<!-- fetch-stream -->*/${JSON.stringify({ html: htmlBody })}`);
        return;
      }
      res.writeHead(404);
      res.end();
    });
    cleanups.push(() => mock.close());

    const dbManager = new DatabaseManager(dbPath);
    await dbManager.initialize();
    cleanups.push(() => dbManager.close());
    const roomManager = new RoomManager(null as any, dbManager);
    cleanups.push(() => roomManager.shutdown());
    const queryService = new QueryService(dbManager);

    const tokenManager = new MockTokenManager(
      { userID: '70002', cookies: ['auth_key=valid'], deviceID: 'dev2' },
      true
    );
    const monitor = new PeachGiftMonitor({
      tokenManager: tokenManager as any,
      roomManager,
      configManager: new MockConfigManager() as any,
      logManager: new MockLogManager() as any,
      stateFilePath: statePath,
      endpoints: {
        unreadUrl: `${mock.baseUrl}/unread`,
        giftAjaxpipeUrl: `${mock.baseUrl}/gift?ajaxpipe=1`,
        giftHtmlUrl: `${mock.baseUrl}/gift`,
      },
    });

    // Baseline poll
    expect(await monitor.pollNow(false)).toEqual({ checked: true, newCount: 0 });
    expect(detailHits).toBe(1);

    // Poll with new_gift=0 should NOT hit detail endpoint
    expect(await monitor.pollNow(false)).toEqual({ checked: true, newCount: 0 });
    expect(detailHits).toBe(1);

    // Poll with new_gift=2 (1 banana + 1 peach without data-id using "刚刚")
    newGiftCount = 2;
    htmlBody = `
      <div class="gift-list">
        <div class="gift-item">
          <a class="name" href="https://www.acfun.cn/u/222">新桃友</a>
          <span>向你投喂了 8 个桃子</span>
          <span class="time">刚刚</span>
        </div>
        <div class="gift-item">
          <a class="name" href="https://www.acfun.cn/u/223">新蕉友</a>
          <span>投了 3 根香蕉</span>
          <span class="time">刚刚</span>
        </div>
        <div class="gift-item" data-id="old-peach">
          <a class="name" href="https://www.acfun.cn/u/111">老桃友</a>
          <span>向你投喂了 2 个桃子</span>
          <span class="time">昨天 20:00</span>
        </div>
      </div>
    `;
    expect(await monitor.pollNow(false)).toEqual({ checked: true, newCount: 1 });
    expect(detailHits).toBe(2);

    // Next poll: same item time drifts from "刚刚" -> "1分钟前"; must NOT duplicate
    htmlBody = htmlBody.replace('<span class="time">刚刚</span>', '<span class="time">1分钟前</span>');
    expect(await monitor.pollNow(false)).toEqual({ checked: true, newCount: 0 });

    const q = await queryService.queryEvents({ room_id: '70002', type: 'gift' });
    expect(q.total).toBe(1);
    expect(q.items[0].user_name).toBe('新桃友');
    expect(q.items[0].content).toBe('送了8个主页桃子（价值0.8元）');

    // Simulate > 3 minutes elapsed so a genuinely new identical tip by the same user is accepted
    const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    state.recentRelativeFingerprints[0].approxTs = Date.now() - 240_000;
    fs.writeFileSync(statePath, JSON.stringify(state), 'utf8');

    const monitorRestarted = new PeachGiftMonitor({
      tokenManager: tokenManager as any,
      roomManager,
      configManager: new MockConfigManager() as any,
      logManager: new MockLogManager() as any,
      stateFilePath: statePath,
      endpoints: {
        unreadUrl: `${mock.baseUrl}/unread`,
        giftAjaxpipeUrl: `${mock.baseUrl}/gift?ajaxpipe=1`,
        giftHtmlUrl: `${mock.baseUrl}/gift`,
      },
    });
    htmlBody = `
      <div class="gift-list">
        <div class="gift-item">
          <a class="name" href="https://www.acfun.cn/u/222">新桃友</a>
          <span>向你投喂了 8 个桃子</span>
          <span class="time">刚刚</span>
        </div>
      </div>
    `;
    expect(await monitorRestarted.pollNow(false)).toEqual({ checked: true, newCount: 1 });
  });

  it('detects expired login redirect, supports unread fallback, and resets on account switch', async () => {
    const { dbPath, statePath } = createTempPaths();
    let mode: 'loginRedirect' | 'unread500WithPeach' | 'ok' = 'loginRedirect';

    const mock = await startMockAcFunServer((req, res) => {
      if (req.url === '/login') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body>请登录</body></html>');
        return;
      }
      if (req.url?.startsWith('/unread')) {
        if (mode === 'unread500WithPeach') {
          res.writeHead(500);
          res.end('error');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ unReadCount: { new_gift: 0 } }));
        return;
      }
      if (req.url?.startsWith('/gift')) {
        if (mode === 'loginRedirect') {
          res.writeHead(302, { Location: `${mock.baseUrl}/login` });
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          `/*<!-- fetch-stream -->*/${JSON.stringify({
            html: '<div class="gift-list"><div class="gift-item" data-id="fb-1"><a class="name" href="https://www.acfun.cn/u/333">兜底桃友</a><span>投喂了 4 个桃子</span><span class="time">刚刚</span></div></div>',
          })}`
        );
        return;
      }
      res.writeHead(404);
      res.end();
    });
    cleanups.push(() => mock.close());

    const dbManager = new DatabaseManager(dbPath);
    await dbManager.initialize();
    cleanups.push(() => dbManager.close());
    const roomManager = new RoomManager(null as any, dbManager);
    cleanups.push(() => roomManager.shutdown());

    const tokenManager = new MockTokenManager(
      { userID: '70003', cookies: ['auth_key=expired'] },
      true
    );
    const monitor = new PeachGiftMonitor({
      tokenManager: tokenManager as any,
      roomManager,
      configManager: new MockConfigManager() as any,
      logManager: new MockLogManager() as any,
      stateFilePath: statePath,
      endpoints: {
        unreadUrl: `${mock.baseUrl}/unread`,
        giftAjaxpipeUrl: `${mock.baseUrl}/gift?ajaxpipe=1`,
        giftHtmlUrl: `${mock.baseUrl}/gift`,
      },
      fallbackCooldownMs: 0,
    });

    // 1) Login redirect returns clear error and does NOT mark baseline initialized
    const failRes = await monitor.pollNow(false);
    expect(failRes.checked).toBe(false);
    expect(failRes.error).toContain('登录状态已失效');

    // 2) Baseline succeeds once logged in
    mode = 'ok';
    // Empty baseline first? Actually fb-1 is in htmlBody, so baseline records fb-1
    expect(await monitor.pollNow(false)).toEqual({ checked: true, newCount: 0 });

    // 3) Switch account -> resets baseline; then unread 500 fallback captures fb-1 as baseline, then emits fb-2
    tokenManager.setAuth({ userID: '70004', cookies: ['auth_key=user2'] }, true);
    mode = 'unread500WithPeach';
    // First poll for new account initializes baseline with fb-1
    expect(await monitor.pollNow(false)).toEqual({ checked: true, newCount: 0 });
    // Second poll with unread=500 triggers fallback and detects new fb-2
    // (swap response dynamically by changing html on next test step via state)
    const stateBeforeFb = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    stateBeforeFb.seenKeys = [];
    fs.writeFileSync(statePath, JSON.stringify(stateBeforeFb), 'utf8');
    const monitorFallback = new PeachGiftMonitor({
      tokenManager: tokenManager as any,
      roomManager,
      configManager: new MockConfigManager() as any,
      logManager: new MockLogManager() as any,
      stateFilePath: statePath,
      endpoints: {
        unreadUrl: `${mock.baseUrl}/unread`,
        giftAjaxpipeUrl: `${mock.baseUrl}/gift?ajaxpipe=1`,
        giftHtmlUrl: `${mock.baseUrl}/gift`,
      },
      fallbackCooldownMs: 0,
    });
    expect(await monitorFallback.pollNow(false)).toEqual({ checked: true, newCount: 1 });

    // Logout clears state when monitor is listening
    monitor.start();
    tokenManager.triggerLogout();
    expect(monitor.getStatus().userId).toBeNull();
    expect(monitor.getStatus().isAuthenticated).toBe(false);
    monitor.stop();
  });
});

describe('Express HTTP API + SQLite + Local Date + CSV Export integration', () => {
  const cleanups: Array<() => Promise<void> | void> = [];

  afterEach(async () => {
    for (const fn of cleanups.splice(0).reverse()) {
      await fn();
    }
  });

  it('serves peach-monitor endpoints, events, rooms, local dates, and CSV export', async () => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const dbPath = path.join(os.tmpdir(), `acliveframe-api-db-${id}.db`);
    const statePath = path.join(os.tmpdir(), `acliveframe-api-state-${id}.json`);
    const exportDir = path.join(os.tmpdir(), `acliveframe-api-export-${id}`);
    cleanups.push(() => {
      for (const f of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`, statePath]) {
        try {
          if (fs.existsSync(f)) fs.unlinkSync(f);
        } catch {}
      }
      try {
        if (fs.existsSync(exportDir)) fs.rmSync(exportDir, { recursive: true, force: true });
      } catch {}
    });

    const dbManager = new DatabaseManager(dbPath);
    await dbManager.initialize();
    cleanups.push(() => dbManager.close());
    const roomManager = new RoomManager(null as any, dbManager);
    cleanups.push(() => roomManager.shutdown());
    const queryService = new QueryService(dbManager);
    const csvExporter = new CsvExporter(queryService);
    csvExporter.setExportDir(exportDir);

    const tokenManager = new MockTokenManager(null, false);
    const monitor = new PeachGiftMonitor({
      tokenManager: tokenManager as any,
      roomManager,
      configManager: new MockConfigManager() as any,
      logManager: new MockLogManager() as any,
      stateFilePath: statePath,
    });

    const app = express();
    app.use(express.json());
    const context: any = {
      app,
      queryService,
      csvExporter,
      peachGiftMonitor: monitor,
      getPeachGiftMonitor: () => monitor,
    };
    registerPeach(context);
    registerEvents(context);

    const apiServer = await startMockAcFunServer(app);
    cleanups.push(() => apiServer.close());

    // 1) test-emit when logged out and no rooms -> 400 with Chinese message
    const unauthRes = await fetch(`${apiServer.baseUrl}/api/peach-monitor/test-emit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(unauthRes.status).toBe(400);
    const unauthJson: any = await unauthRes.json();
    expect(unauthJson.error).toContain('请先登录');

    // 2) Login and emit simulated peach
    tokenManager.setAuth({ userID: '998877', cookies: ['auth_key=abc'], userName: '测试主播酱' }, true);

    const statusRes = await fetch(`${apiServer.baseUrl}/api/peach-monitor/status`);
    expect(statusRes.status).toBe(200);
    const statusJson: any = await statusRes.json();
    expect(statusJson.success).toBe(true);
    expect(statusJson.data.isAuthenticated).toBe(true);

    const emitRes = await fetch(`${apiServer.baseUrl}/api/peach-monitor/test-emit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userName: '模拟桃子大佬', count: 10 }),
    });
    expect(emitRes.status).toBe(200);
    const emitJson: any = await emitRes.json();
    expect(emitJson.success).toBe(true);
    expect(emitJson.status.totalDetectedPeaches).toBe(10);

    // 3) Check /api/events/rooms
    const roomsRes = await fetch(`${apiServer.baseUrl}/api/events/rooms`);
    const roomsJson: any = await roomsRes.json();
    expect(roomsJson.rooms.some((r: any) => r.roomId === '998877' && r.streamerName === '测试主播酱')).toBe(
      true
    );

    // 4) Check /api/events/dates returns local today YYYY-MM-DD and date-filtered query works
    const todayLocal = formatLocalYmd(new Date());
    const datesRes = await fetch(`${apiServer.baseUrl}/api/events/dates?room_id=998877`);
    const datesJson: any = await datesRes.json();
    expect(datesJson.dates).toContain(todayLocal);

    const eventsRes = await fetch(
      `${apiServer.baseUrl}/api/events?room_id=998877&type=gift&from_date=${todayLocal}&to_date=${todayLocal}`
    );
    const eventsJson: any = await eventsRes.json();
    expect(eventsJson.total).toBe(1);
    expect(eventsJson.items[0]).toMatchObject({
      room_id: '998877',
      event_type: 'gift',
      user_name: '模拟桃子大佬',
      content: '送了10个主页桃子（价值1元）',
    });

    // 5) Check /api/export CSV download includes the peach gift row
    const exportRes = await fetch(`${apiServer.baseUrl}/api/export?room_id=998877&type=gift`);
    expect(exportRes.status).toBe(200);
    const csvText = await exportRes.text();
    expect(csvText).toContain('模拟桃子大佬');
    expect(csvText).toContain('送了10个主页桃子（价值1元）');
  });
});
