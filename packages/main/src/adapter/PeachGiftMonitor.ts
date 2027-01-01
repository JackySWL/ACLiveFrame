import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { app } from 'electron';

import type { ConfigManager } from '../config/ConfigManager';
import type { LogManager } from '../logging/LogManager';
import type { RoomManager } from '../rooms/RoomManager';
import type { ExtendedTokenInfo, TokenManager } from '../server/TokenManager';
import type { NormalizedEvent } from '../types';

export interface ParsedPeachGift {
  dedupKey: string;
  hasStableId: boolean;
  isRelativeTime: boolean;
  contentFingerprint: string;
  senderUserId: number;
  senderNickname: string;
  unidentified?: boolean;
  senderAvatar: string;
  peachCount: number;
  value: number;
  sendTime: number;
  notificationTime?: number;
  timeText: string;
  rawText: string;
}

export interface PeachMonitorStatus {
  enabled: boolean;
  running: boolean;
  pollIntervalSec: number;
  isAuthenticated: boolean;
  userId: string | null;
  lastPollAt: number | null;
  lastUnreadGiftCount: number;
  totalDetectedPeaches: number;
  lastError: string | null;
}

export interface PeachGiftMonitorEndpoints {
  unreadUrl?: string;
  giftAjaxpipeUrl?: string;
  giftHtmlUrl?: string;
}

export interface PeachGiftMonitorOptions {
  tokenManager: TokenManager;
  roomManager: RoomManager;
  configManager: ConfigManager;
  logManager: LogManager;
  stateFilePath?: string;
  endpoints?: PeachGiftMonitorEndpoints;
  fallbackCooldownMs?: number;
}

const DEFAULT_ENABLED = true;
const DEFAULT_POLL_INTERVAL_SEC = 5;
const MIN_POLL_INTERVAL_SEC = 3;
const MAX_POLL_INTERVAL_SEC = 60;
const MAX_SEEN_KEYS = 500;
const MAX_RELATIVE_FINGERPRINTS = MAX_SEEN_KEYS;
const CLOCK_GRACE_MS = 10_000;
const DEFAULT_FALLBACK_COOLDOWN_MS = 15000;
const REQUEST_TIMEOUT_MS = 10000;

const DEFAULT_UNREAD_URL = 'https://member.acfun.cn/common/api/getUnreadMess';
const DEFAULT_GIFT_AJAXPIPE_URL =
  'https://message.acfun.cn/gift?quickViewId=upCollageMain&reqID=2&ajaxpipe=1';
const DEFAULT_GIFT_HTML_URL = 'https://message.acfun.cn/gift';
const CHROME_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const EXPLICIT_PEACH_GIFT_RE =
  /(?:投喂|打赏|赠送|送出|送给你|投了|投桃|收到|获得)[^，。,.]{0,20}(?:金)?桃(?:子)?|(?:金)?桃(?:子)?\s*(?:[xX×*]\s*\d+|收益|打赏)|\d+\s*[个颗枚份]?\s*(?:金)?桃(?:子)?/i;
const BANANA_KEYWORDS_RE = /(香蕉|金香蕉|投蕉|banana)/i;
const COOKIE_ATTR_NAMES = new Set([
  'path',
  'domain',
  'expires',
  'max-age',
  'httponly',
  'secure',
  'samesite',
  'priority',
]);

function normalizeWhitespace(input: string): string {
  return String(input || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeUrl(url: string): string {
  const s = String(url || '').trim();
  if (!s) return '';
  if (s.startsWith('//')) return `https:${s}`;
  return s;
}

function computeDeterministicNegativeUid(nickname: string): number {
  const digest = crypto.createHash('sha256').update(String(nickname || 'unknown')).digest();
  const num = digest.readUInt32BE(0);
  return -(100000 + (num % 900000000));
}

function isLoginRedirectUrl(targetUrl: string): boolean {
  return /\/login(?:[/?#]|$)|id\.app\.acfun\.cn|passport/i.test(String(targetUrl || ''));
}

export function buildCookieHeader(cookies: unknown, deviceID?: string): string {
  const map = new Map<string, string>();

  const addPair = (rawName: string, rawValue: string) => {
    const name = rawName.trim();
    const val = rawValue.trim();
    if (!name || !val) return;
    if (COOKIE_ATTR_NAMES.has(name.toLowerCase())) return;
    map.set(name, val);
  };

  if (Array.isArray(cookies)) {
    for (const item of cookies) {
      if (typeof item === 'string') {
        const firstPart = item.split(';')[0]?.trim() || '';
        const eqIdx = firstPart.indexOf('=');
        if (eqIdx > 0) {
          addPair(firstPart.slice(0, eqIdx), firstPart.slice(eqIdx + 1));
        }
      } else if (item && typeof item === 'object') {
        const name = String((item as any).name ?? '');
        const val = String((item as any).value ?? '');
        addPair(name, val);
      }
    }
  } else if (typeof cookies === 'string' && cookies.trim()) {
    for (const part of cookies.split(';')) {
      const trimmed = part.trim();
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx > 0) {
        addPair(trimmed.slice(0, eqIdx), trimmed.slice(eqIdx + 1));
      }
    }
  }

  const did = typeof deviceID === 'string' ? deviceID.trim() : '';
  if (did && !map.has('_did')) {
    map.set('_did', did);
  }

  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

export function isRelativeTimeText(timeText: string): boolean {
  const s = normalizeWhitespace(timeText);
  if (!s) return false;
  return /^(刚刚|\d+\s*(?:秒前|分钟前|小时前|天前))$/.test(s);
}

export function isPeachGiftText(text: string, senderNickname?: string): boolean {
  let actionText = normalizeWhitespace(text);
  if (!actionText) return false;

  const nick = normalizeWhitespace(senderNickname || '');
  if (nick) {
    actionText = actionText.replace(
      new RegExp(`^${escapeRegExp(nick)}\\s*[:：]?\\s*`),
      ''
    );
  }

  if (EXPLICIT_PEACH_GIFT_RE.test(actionText)) {
    return true;
  }
  if (BANANA_KEYWORDS_RE.test(actionText)) {
    return false;
  }
  return false;
}

export function extractPeachCount(text: string): number {
  const s = normalizeWhitespace(text);
  if (!s) return 1;

  const patterns: RegExp[] = [
    /(\d+)\s*[个颗枚份]?\s*(?:金)?桃(?:子)?/i,
    /(?:金)?桃(?:子)?\s*[xX×*]\s*(\d+)/i,
    /(?:投喂|打赏|赠送|送出|送给你|投了|投桃)\D{0,6}(\d+)\s*[个颗枚份]?/i,
  ];

  for (const re of patterns) {
    const m = s.match(re);
    if (m && m[1]) {
      const n = Number.parseInt(m[1], 10);
      if (Number.isFinite(n) && n > 0) {
        return n;
      }
    }
  }
  return 1;
}

export function parseNotificationTime(timeText: string, nowMs: number = Date.now()): number {
  const s = normalizeWhitespace(timeText);
  if (!s) return nowMs;

  if (/^刚刚/.test(s)) {
    return nowMs;
  }

  const secAgo = s.match(/(\d+)\s*秒前/);
  if (secAgo) {
    return nowMs - Number.parseInt(secAgo[1], 10) * 1000;
  }

  const minAgo = s.match(/(\d+)\s*分钟前/);
  if (minAgo) {
    return nowMs - Number.parseInt(minAgo[1], 10) * 60 * 1000;
  }

  const hourAgo = s.match(/(\d+)\s*小时前/);
  if (hourAgo) {
    return nowMs - Number.parseInt(hourAgo[1], 10) * 60 * 60 * 1000;
  }

  const dayAgo = s.match(/(\d+)\s*天前/);
  if (dayAgo) return nowMs - Number(dayAgo[1]) * 86_400_000;

  const nowDate = new Date(nowMs);

  const todayMatch = s.match(/今天\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (todayMatch) {
    const d = new Date(
      nowDate.getFullYear(),
      nowDate.getMonth(),
      nowDate.getDate(),
      Number.parseInt(todayMatch[1], 10),
      Number.parseInt(todayMatch[2], 10),
      todayMatch[3] ? Number.parseInt(todayMatch[3], 10) : 0,
      0
    );
    return Number.isNaN(d.getTime()) ? nowMs : d.getTime();
  }

  const yesterdayMatch = s.match(/昨天\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (yesterdayMatch) {
    const d = new Date(
      nowDate.getFullYear(),
      nowDate.getMonth(),
      nowDate.getDate() - 1,
      Number.parseInt(yesterdayMatch[1], 10),
      Number.parseInt(yesterdayMatch[2], 10),
      yesterdayMatch[3] ? Number.parseInt(yesterdayMatch[3], 10) : 0,
      0
    );
    return Number.isNaN(d.getTime()) ? nowMs : d.getTime();
  }

  const stamp = s.match(/^(?:(\d{4})[-/.])?(\d{1,2})[-/.](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (stamp) {
    const [, year, month, day, h = '0', m = '0', sec = '0'] = stamp;
    const d = new Date(Number(year || nowDate.getFullYear()), +month - 1, +day, +h, +m, +sec);
    // In January the previous December can still appear on the first page.
    if (!year && d.getTime() > nowMs + 86_400_000) d.setFullYear(d.getFullYear() - 1);
    return Number.isNaN(d.getTime()) ? nowMs : d.getTime();
  }

  return nowMs;
}

export function extractAjaxpipeHtml(rawBody: string): string {
  const raw = String(rawBody || '').trim();
  if (!raw) return '';

  // A gift page may contain several independent fetch-stream JSON values.
  // Feeding their escaped markup to the DOM breaks href, class and message IDs.
  const fragments: string[] = [];
  const main: string[] = [];
  for (const chunk of raw.split(/\/\*<!--\s*fetch-stream\s*-->\*\//i)) {
    const body = chunk.trim().replace(/;+\s*$/, '');
    if (!body) continue;
    const pagelet = body.match(/^(?:[\w$.]+\.)?onPageletArrive\s*\(([\s\S]*)\)$/);
    const data = pagelet ? pagelet[1].trim() : body;
    if (data.startsWith('<') && !/onPageletArrive\s*\(/.test(data)) {
      fragments.push(data);
      continue;
    }
    try {
      const parsed = JSON.parse(data);
      const html = [parsed?.html, parsed?.data?.html, parsed?.data, parsed]
        .find(value => typeof value === 'string' && value.trim());
      if (html) {
        fragments.push(html);
        if (parsed?.id === 'upCollageMain') main.push(html);
      }
    } catch {
      // Some wrappers add a script suffix. Decode complete strings only, never execute scripts.
      const before = fragments.length;
      for (const match of data.matchAll(/"html"\s*:\s*("(?:\\.|[^"\\])*")/g)) {
        try { fragments.push(JSON.parse(match[1])); } catch {}
      }
      if (fragments.length === before && data.startsWith('<')) fragments.push(data);
    }
  }
  return (main.length ? main : fragments).join('\n');
}

function collectNotificationElements(doc: any): any[] {
  // A single generic li/item may enclose several independent notifications.
  const rows = '.gift-item,.message-item,.moment-gift,.msg-item,.notice-item,.feed-item,[data-msg-id],[data-message-id]';
  const generic = '.list-item,li,.item';
  const lists = doc.querySelectorAll('.gift-list,.message-list,.notice-list');
  const list = lists.length === 1 ? lists[0] : doc.body;
  const matched = Array.from(list.querySelectorAll(rows + ',' + generic)) as any[];
  const items = matched.filter(el => {
    if (el.parentElement?.closest(rows)) return false;
    if (el.matches(rows)) return true;
    if (el.querySelector(rows)) return false;
    const parent = el.parentElement?.closest(generic);
    return !parent || !!parent.querySelector(rows);
  });
  if (items.length) return items;
  const children = Array.from(list.children) as any[];
  if (list === doc.body && children.length === 1 && children[0].children.length &&
      !children[0].querySelector(':scope > a[href],:scope > .name,:scope > .desc')) {
    return Array.from(children[0].children);
  }
  return children;
}

function validUid(value: string | null | undefined): number | null {
  const s = String(value || '').trim();
  return /^\d+$/.test(s) && Number.isSafeInteger(Number(s)) && Number(s)>0 ? Number(s) : null;
}

function senderLabel(value: string | null | undefined): string {
  const name = normalizeWhitespace(value || '');
  return name.length <= 70 && !/^(?:热心(?:ACer|观众)|匿名(?:用户|观众)?|未识别观众|有人|系统|通知|用户头像|头像|个人主页|查看主页|点击查看主页|向你|给你|收到|你收到了?|你的主页|观众)$/i.test(name)
    ? name : '';
}

function senderFromText(text: string): string {
  const action = /^(?:访问了你的(?:个人)?主页|在你(?:的)?(?:个人)?主页|向你|给你|投喂了?|投了|打赏了?|送出了?|赠送了?|送给你|收到了?|你收到了?)/;
  const cleaned = normalizeWhitespace(text.replace(/\\+[nrt]/g, ' '));
  const from = cleaned.match(/^(?:你)?收到(?:了)?来自\s*(.{1,70}?)\s*(?:的(?:投桃|打赏|\d+)|送给你|送出的?|赠送的?)/);
  if (from) return senderLabel(from[1]);
  if (action.test(cleaned)) return '';
  const match = cleaned.match(/^(.{1,70}?)\s*(?:访问了你的(?:个人)?主页|在你(?:的)?(?:个人)?主页|向你|给你|投喂了?|投了|打赏了?|送出了?|赠送了?|送给你)/);
  return senderLabel(match?.[1].replace(/^用户[:：\s]+/, '').replace(/[:：，,]\s*$/, ''));
}

function extractSender(el:any, text:string) {
  const attrs = (node:any) => validUid(node?.getAttribute('data-uid')) ||
    validUid(node?.getAttribute('data-user-id')) || validUid(node?.getAttribute('data-userid'));
  const label = (node:any) => senderLabel(node?.getAttribute('data-nickname')) ||
    senderLabel(node?.getAttribute('data-user-name')) || senderLabel(node?.getAttribute('data-username'));
  const anchors = (Array.from(el.querySelectorAll('a[href]')) as any[]).map(a => {
    const href = a.getAttribute('href') || '';
    const match = href.match(/\/u\/(\d+)(?:[/?#]|$)/i) || href.match(/[?&](?:userId|uid)=(\d+)(?:[&#]|$)/i);
    return {a, uid:validUid(match?.[1])};
  }).filter(link => link.uid);
  const sender = el.querySelector('[data-sender-id],[data-sender-uid]');
  const explicit = validUid(el.getAttribute('data-sender-id')) || validUid(el.getAttribute('data-sender-uid')) ||
    validUid(sender?.getAttribute('data-sender-id')) || validUid(sender?.getAttribute('data-sender-uid'));
  const uid = explicit || anchors[0]?.uid || attrs(el) ||
    attrs(el.querySelector('[data-uid],[data-user-id],[data-userid]')) ||
    validUid(text.match(/^UID\s*[:：]?\s*(\d+)\b/i)?.[1]);
  // The avatar often comes first. Never pair it with another user's name.
  const links = anchors.filter(link => link.uid === uid).map(link => link.a);
  const matching = (node:any) => {
    const parent = node.closest('a[href]');
    if (anchors.some(link => link.a===parent && link.uid!==uid)) return false;
    const id = attrs(node);
    return !id || id===uid;
  };
  const fields = (Array.from(el.querySelectorAll('.name,.nickname,.nick-name,.user-name,.username,.userName,.nickName,[data-nickname],[data-user-name],[data-username]')) as any[]).filter(matching);
  const name = links.map(a => senderLabel(a.textContent)).find(Boolean) ||
    senderLabel(el.getAttribute('data-sender-name')) || (matching(el) ? label(el) : '') ||
    fields.map(n => label(n) || senderLabel(n.textContent)).find(Boolean) ||
    (anchors.every(link => link.uid === uid) ? senderFromText(text) : '') ||
    links.map(a => label(a) || senderLabel(a.getAttribute('title')) || senderLabel(a.querySelector('img')?.getAttribute('alt'))).find(Boolean) || '';
  const images = [...links.map(a => a.querySelector('img')),el.querySelector('img.avatar,.avatar img'),el.querySelector('img')];
  const avatar = images.filter(img => img && matching(img))
    .map(img => normalizeUrl(img.getAttribute('data-src') || img.getAttribute('src') || ''))
    .find(url => /^https?:\/\//i.test(url) && !/avatarFrame|giftCenter|\/cms\/|emoji|peach|banana|badge|medal/i.test(url)) || '';
  return {uid, name, avatar};
}

function extractTimeText(el: any, rawText: string): string {
  const timeEl = el.querySelector?.('.time, span.time, time, .date');
  const elText = normalizeWhitespace(timeEl?.textContent || '');
  if (elText) return elText;

  const patterns = [
    /(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\s+\d{1,2}:\d{2}(?::\d{2})?)/,
    /(\d{1,2}[-/.]\d{1,2}\s+\d{1,2}:\d{2}(?::\d{2})?)/,
    /((?:今天|昨天)\s*\d{1,2}:\d{2}(?::\d{2})?)/,
    /(\d+\s*(?:秒前|分钟前|小时前|天前))/,
    /(刚刚)/,
    /((?:\d{4}[-/.])?\d{1,2}[-/.]\d{1,2})$/,
  ];
  for (const re of patterns) {
    const m = rawText.match(re);
    if (m && m[1]) return m[1];
  }
  return '';
}

function stripTimeFromRawText(rawText: string, timeText: string): string {
  if (!timeText) return rawText;
  const pos = rawText.lastIndexOf(timeText);
  return pos < 0 ? rawText : normalizeWhitespace(rawText.slice(0,pos)+' '+rawText.slice(pos+timeText.length));
}

function analyzeGiftNotificationHtml(
  html: string,
  nowMs: number = Date.now()
): { items: ParsedPeachGift[]; nonEmptyItemCount: number; nonPeachCount: number } {
  const cleanHtml = String(html || '').trim();
  if (!cleanHtml) {
    return { items: [], nonEmptyItemCount: 0, nonPeachCount: 0 };
  }

  // The notification parser is only needed for nonempty HTML, never on an idle startup.
  const { Window } = require('happy-dom') as typeof import('happy-dom');
  const win = new Window({ url: 'https://message.acfun.cn/gift', settings: {
    disableJavaScriptEvaluation:true,disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableIframePageLoading:true
  } });
  try {
    const doc = win.document;
    doc.body.innerHTML = cleanHtml;
    const elements = collectNotificationElements(doc);
    const items: ParsedPeachGift[] = [];
    const seenSendTimes = new Set<number>();
    let nonEmptyItemCount = 0;
    let nonPeachCount = 0;

    for (const el of elements) {
      const rawText = normalizeWhitespace(el?.textContent || '');
      if (!rawText) continue;
      nonEmptyItemCount++;

      const timeText = extractTimeText(el, rawText);
      const coreTextWithoutTime = stripTimeFromRawText(rawText, timeText);
      const {uid:parsedUid, name, avatar:senderAvatar} = extractSender(el, coreTextWithoutTime);
      const action = name && coreTextWithoutTime.startsWith(name)
        ? coreTextWithoutTime.slice(name.length).trim() : coreTextWithoutTime;
      if (!isPeachGiftText(action)) {
        nonPeachCount++;
        continue;
      }

      const unidentified = !parsedUid && !name;
      const senderNickname = name || (parsedUid ? `观众 UID ${parsedUid}` : '未识别观众');
      const isRelativeTime = isRelativeTimeText(timeText);
      const notificationTime = parseNotificationTime(timeText, nowMs);
      let sendTime = notificationTime;
      while (seenSendTimes.has(sendTime)) {
        sendTime += 1;
      }
      seenSendTimes.add(sendTime);

      const peachCount = extractPeachCount(action);
      const value = peachCount * 1000;

      const elementId =
        normalizeWhitespace(
          el.getAttribute?.('data-msg-id') ||
            el.getAttribute?.('data-message-id') ||
            el.getAttribute?.('data-id') ||
            el.getAttribute?.('id') ||
            ''
        ) || '';

      const contentFingerprint = crypto
        .createHash('sha256')
        .update(`${parsedUid ?? senderNickname}|${peachCount}|${coreTextWithoutTime}`)
        .digest('hex')
        .slice(0, 24);

      const hasStableId = Boolean(elementId);
      const baseKey = hasStableId
        ? `id:${elementId}`
        : !isRelativeTime
          ? `sha:${crypto
              .createHash('sha256')
              .update(`${parsedUid ?? senderNickname}|${peachCount}|${timeText}|${coreTextWithoutTime}`)
              .digest('hex')
              .slice(0, 24)}`
          : `rel:${contentFingerprint}:${Math.floor(sendTime / 60000)}`;
      // "今天 14:00" can describe a different transaction on each calendar day.
      const dedupKey = !hasStableId && /^(今天|昨天|\d{1,2}[-/.])/.test(timeText)
        ? baseKey + ':' + Math.floor(sendTime / 60000) : baseKey;

      // data-gift-id is the product, not a transaction or an account.
      // A missing identity must never become a shared user across transactions.
      const senderUserId = parsedUid || computeDeterministicNegativeUid(unidentified ? 'unknown:'+dedupKey : name);
      items.push({
        unidentified,
        dedupKey,
        hasStableId,
        isRelativeTime,
        contentFingerprint,
        senderUserId,
        senderNickname,
        senderAvatar,
        peachCount,
        value,
        sendTime,
        notificationTime,
        timeText,
        rawText,
      });
    }

    // A repeated gift from the same account may omit its name. Reuse only
    // a verified match on this page, never another gift's position or amount.
    const names = new Map<number,string>();
    for (const item of items) {
      if (item.senderUserId>0 && item.senderNickname !== '观众 UID '+item.senderUserId && !names.has(item.senderUserId)) {
        names.set(item.senderUserId,item.senderNickname);
      }
    }
    for (const item of items) {
      if (item.senderNickname === '观众 UID '+item.senderUserId) {
        item.senderNickname = names.get(item.senderUserId) || item.senderNickname;
      }
    }
    return { items, nonEmptyItemCount, nonPeachCount };
  } finally {
    try {
      win.close();
    } catch {}
  }
}

export function parseGiftNotificationHtml(
  html: string,
  nowMs: number = Date.now()
): ParsedPeachGift[] {
  return analyzeGiftNotificationHtml(html, nowMs).items;
}

export function buildHomepagePeachNormalizedEvent(
  liverUid: string,
  item: ParsedPeachGift
): NormalizedEvent {
  const userInfo = {
    userID: item.senderUserId,
    nickname: item.senderNickname,
    avatar: item.senderAvatar,
    medal: { uperID: 0, userID: 0, clubName: '', level: 0 },
    managerType: 0,
  };

  return {
    ts: item.sendTime,
    received_at: Date.now(),
    room_id: String(liverUid),
    source: 'acfun',
    event_type: 'gift',
    user_id: String(item.senderUserId),
    user_name: item.senderNickname,
    content: `送了${item.peachCount}个主页桃子（价值${item.value / 10000}元）`,
    raw: {
      actionType: 'gift',
      danmuInfo: {
        sendTime: item.sendTime,
        userInfo,
      },
      userId: item.senderUserId,
      username: item.senderNickname,
      userInfo,
      count: item.peachCount,
      combo: 1,
      value: item.value,
      giftDetail: {
        giftID: 999001,
        giftName: '主页桃子',
        price: 1000,
        payWalletType: 1,
        canCombo: false,
        canDraw: false,
        pngPic: '',
      },
      peachSource: 'homepage_gift_message',
      ...(item.unidentified ? {anonymousUser:true} : {}),
      rawMessageText: item.rawText,
      messageKey: item.dedupKey,
    },
  };
}

// One receipt per transaction. Keep the old fp/approxTs fields readable on upgrade.
interface PeachReceipt {
  fp: string;
  approxTs: number;
  from: number;
  to: number;
  key?: string;
  account?: string;
  nickname?: string;
}

function notificationReceipt(item: ParsedPeachGift): PeachReceipt {
  const t = item.notificationTime ?? item.sendTime;
  const label = item.timeText;
  // “1 小时前” describes the entire preceding hour. The apparent time moves
  // at each poll even when the notification remains exactly the same.
  let from = 0, to = t + CLOCK_GRACE_MS;
  if (item.isRelativeTime) {
    const resolution = /天前$/.test(label) ? 86_400_000 : /小时前$/.test(label) ? 3_600_000
      : /秒前$/.test(label) ? 1000 : 60_000;
    from = t - resolution - CLOCK_GRACE_MS;
  } else if (/\d{1,2}:\d{2}/.test(label)) {
    from = t;
    to = t + (/:\d{2}:\d{2}/.test(label) ? 1000 : 60_000) - 1;
  } else if (/^(?:\d{4}[-/.])?\d{1,2}[-/.]\d{1,2}$/.test(label)) {
    const next = new Date(t);
    from = t;
    to = next.setHours(24,0,0,0) - 1;
  }
  const hash = (s: string) => crypto.createHash('sha256').update(s + '|' + item.peachCount).digest('hex').slice(0,24);
  return {
    fp: item.contentFingerprint, approxTs: t, from, to, key: item.dedupKey,
    account: item.senderUserId > 0 ? hash(String(item.senderUserId)) : undefined,
    nickname: item.unidentified ? undefined : hash(item.senderNickname),
  };
}

function restoreReceipt(entry: PeachReceipt): PeachReceipt {
  const { fp } = entry;
  const approxTs = Number(entry.approxTs);
  if (!(Number.isFinite(entry.from) && Number.isFinite(entry.to) &&
      entry.from <= approxTs && approxTs <= entry.to)) {
    // Older states stored just one estimate, possibly from a whole-hour label.
    return { fp, approxTs, from: approxTs - 3_600_000 - CLOCK_GRACE_MS, to: approxTs + CLOCK_GRACE_MS };
  }
  return {
    fp, approxTs, from: entry.from, to: entry.to,
    key: typeof entry.key === 'string' ? entry.key : undefined,
    account: typeof entry.account === 'string' ? entry.account : undefined,
    nickname: typeof entry.nickname === 'string' ? entry.nickname : undefined,
  };
}

function sameDonorAndCount(a: PeachReceipt, b: PeachReceipt): boolean {
  if (a.account && b.account) return a.account === b.account;
  return a.fp === b.fp || Boolean(a.nickname && a.nickname === b.nickname);
}

interface PersistedState {
  parserVersion: number;
  userId: string;
  baselineInitialized: boolean;
  seenKeys: string[];
  recentRelativeFingerprints: PeachReceipt[];
  recentStableFingerprints?: PeachReceipt[];
}

export class PeachGiftMonitor {
  private readonly tokenManager: TokenManager;
  private readonly roomManager: RoomManager;
  private readonly configManager: ConfigManager;
  private readonly logManager: LogManager;
  private readonly stateFilePath: string;
  private readonly unreadUrl: string;
  private readonly giftAjaxpipeUrl: string;
  private readonly giftHtmlUrl: string;
  private readonly fallbackCooldownMs: number;

  private enabled: boolean = DEFAULT_ENABLED;
  private pollIntervalSec: number = DEFAULT_POLL_INTERVAL_SEC;
  private running: boolean = false;
  private inFlight: boolean = false;
  private timer: NodeJS.Timeout | null = null;
  private isBaselineInitialized: boolean = false;
  private activeUserId: string | null = null;
  private seenKeys: string[] = [];
  private seenKeySet: Set<string> = new Set();
  private receipts: PeachReceipt[] = [];

  private lastPollAt: number | null = null;
  private lastUnreadGiftCount: number = 0;
  private totalDetectedPeaches: number = 0;
  private lastError: string | null = null;
  private lastFallbackFetchAt: number = 0;

  private authGeneration = 0;
  private activeFetch?:AbortController;
  private retryDetail=false;
  private stateDirty=false;
  private invalidatePoll(){
    this.authGeneration++;
    this.activeFetch?.abort();
  }
  private tokenStateHandler = (state?: {isAuthenticated:boolean}) => {
    if (state?.isAuthenticated === false) { this.logoutHandler(); return; }
    this.invalidatePoll();
    this.handleAuthChanged().catch(() => {});
  };
  private loginSuccessHandler = () => {
    this.invalidatePoll();
    this.handleAuthChanged().catch(() => {});
  };
  private logoutHandler = () => {
    this.invalidatePoll();
    this.totalDetectedPeaches = 0;
    this.lastPollAt = null;
    this.lastFallbackFetchAt = 0;
    this.retryDetail=false;this.stateDirty=false;
    this.activeUserId = null;
    this.isBaselineInitialized = false;
    this.seenKeys = [];
    this.seenKeySet.clear();
    this.receipts = [];
    this.lastUnreadGiftCount = 0;
    this.lastError = null;
  };

  constructor(options: PeachGiftMonitorOptions) {
    this.tokenManager = options.tokenManager;
    this.roomManager = options.roomManager;
    this.configManager = options.configManager;
    this.logManager = options.logManager;

    this.unreadUrl = options.endpoints?.unreadUrl || DEFAULT_UNREAD_URL;
    this.giftAjaxpipeUrl = options.endpoints?.giftAjaxpipeUrl || DEFAULT_GIFT_AJAXPIPE_URL;
    this.giftHtmlUrl = options.endpoints?.giftHtmlUrl || DEFAULT_GIFT_HTML_URL;
    this.fallbackCooldownMs =
      typeof options.fallbackCooldownMs === 'number' && options.fallbackCooldownMs >= 0
        ? options.fallbackCooldownMs
        : DEFAULT_FALLBACK_COOLDOWN_MS;

    if (options.stateFilePath) {
      this.stateFilePath = options.stateFilePath;
    } else {
      let baseDir = os.tmpdir();
      try {
        baseDir = app.getPath('userData');
      } catch {}
      this.stateFilePath = path.join(baseDir, 'peach-monitor-state.json');
    }

    this.readConfig();
    this.loadPersistedState();
  }

  private readConfig(): void {
    const rawEnabled = this.configManager.get<boolean>('peachMonitor.enabled', DEFAULT_ENABLED);
    this.enabled = rawEnabled !== false;

    const rawSec = Number(
      this.configManager.get<number>('peachMonitor.pollIntervalSec', DEFAULT_POLL_INTERVAL_SEC)
    );
    if (Number.isFinite(rawSec)) {
      this.pollIntervalSec = Math.max(
        MIN_POLL_INTERVAL_SEC,
        Math.min(MAX_POLL_INTERVAL_SEC, Math.round(rawSec))
      );
    } else {
      this.pollIntervalSec = DEFAULT_POLL_INTERVAL_SEC;
    }
  }

  private loadPersistedState(): void {
    try {
      if (!fs.existsSync(this.stateFilePath)) return;
      const raw = fs.readFileSync(this.stateFilePath, 'utf8');
      const parsed = JSON.parse(raw.replace(/^\uFEFF/,'') || '{}') as Partial<PersistedState>;
      if (parsed && typeof parsed.userId === 'string' && parsed.userId) {
        this.activeUserId = parsed.userId;
        const keys = Array.isArray(parsed.seenKeys)
          ? [...new Set(parsed.seenKeys.filter(k=>typeof k==='string'&&k))].slice(-MAX_SEEN_KEYS)
          : [];
        this.seenKeys = keys;
        this.seenKeySet = new Set(keys);

        const rels = [
          ...(Array.isArray(parsed.recentRelativeFingerprints) ? parsed.recentRelativeFingerprints : []),
          ...(Array.isArray(parsed.recentStableFingerprints) ? parsed.recentStableFingerprints : []),
        ].filter(r => r && typeof r.fp === 'string' && Number.isFinite(Number(r.approxTs)))
          .map(restoreReceipt)
          .filter(r => !r.key?.startsWith('id:') || this.seenKeySet.has(r.key))
          .sort((a,b) => a.approxTs - b.approxTs)
          .slice(-MAX_RELATIVE_FINGERPRINTS);
        this.receipts = rels;

        // A legacy key may represent a whole escaped page. On upgrade seed the
        // new row keys once instead of billing the visible history a second time.
        this.isBaselineInitialized = keys.length || rels.length
          ? parsed.parserVersion === 2 : Boolean(parsed.baselineInitialized);
      }
    } catch {
      // Ignore corrupt state file
    }
  }

  private savePersistedState(): void {
    try {
      const dir = path.dirname(this.stateFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const payload: PersistedState = {
        parserVersion: 2,
        userId: String(this.activeUserId || ''),
        baselineInitialized: this.isBaselineInitialized,
        seenKeys: this.seenKeys.slice(-MAX_SEEN_KEYS),
        recentRelativeFingerprints: this.receipts.filter(r => !r.key?.startsWith('id:')),
        recentStableFingerprints: this.receipts.filter(r => r.key?.startsWith('id:')),
      };
      const tmp=this.stateFilePath+'.tmp';
      fs.writeFileSync(tmp,JSON.stringify(payload),'utf8');
      fs.renameSync(tmp,this.stateFilePath);
      this.stateDirty=false;
    } catch (err) {
      this.stateDirty=true;
      this.logManager.addLog(
        'PeachGiftMonitor',
        `保存监听状态失败: ${err instanceof Error ? err.message : String(err)}`,
        'warn'
      );
    }
  }

  private addSeenKey(key: string): void {
    if (!key || this.seenKeySet.has(key)) return;
    this.seenKeySet.add(key);
    this.seenKeys.push(key);
    if (this.seenKeys.length > MAX_SEEN_KEYS) {
      const removed = this.seenKeys.splice(0, this.seenKeys.length - MAX_SEEN_KEYS);
      for (const r of removed) {
        this.seenKeySet.delete(r);
      }
    }
  }

  private remember(receipt: PeachReceipt): void {
    if (receipt.key && !receipt.key.startsWith('rel:')) this.addSeenKey(receipt.key);
    this.receipts.push(receipt);
    if (this.receipts.length > MAX_RELATIVE_FINGERPRINTS) this.receipts.shift();
    this.stateDirty = true;
  }

  private reconcilePage(items: ParsedPeachGift[]): { item: ParsedPeachGift; receipt: PeachReceipt }[] {
    if (!items.length) return [];
    // Only compare with previous polls. Within one page two identical rows
    // without a transaction ID can be two separate tips, even in one second.
    const prior = this.receipts.slice();
    const used = new Set<PeachReceipt>();
    const reserved = new Set(this.seenKeys);
    const legacy = new Set(this.seenKeys);
    const byId = new Map<string, PeachReceipt>();
    for (const old of prior) {
      if (!old.key) continue;
      reserved.add(old.key);
      legacy.delete(old.key);
      if (old.key.startsWith('id:')) byId.set(old.key, old);
    }

    // Reserve exact IDs first so a row without an ID cannot consume their match.
    const ids = new Set<string>();
    const rows = [];
    for (const item of [...items].reverse()) {
      if (item.hasStableId) {
        const id = item.dedupKey;
        if (ids.has(id)) continue;
        ids.add(id);
        const old = byId.get(id);
        if (old) {
          used.add(old);
          continue;
        }
        if (this.seenKeySet.has(id)) {
          this.remember(notificationReceipt(item));
          continue;
        }
      }
      rows.push({ item, receipt: notificationReceipt(item) });
    }

    // Match earliest-ending intervals first. A coarse "1 小时前" may overlap
    // two old tips while a precise time on the same page can only match one.
    // Keep the original (oldest-first) order when actually emitting new tips.
    const matched = new Set<PeachReceipt>();
    const byDeadline = [...rows].sort((a,b) => a.receipt.to - b.receipt.to ||
      b.receipt.from - a.receipt.from || Number(a.item.hasStableId) - Number(b.item.hasStableId));
    for (const row of byDeadline) {
      const { item, receipt } = row;
      let match: PeachReceipt | undefined;
      for (const old of prior) {
        if (used.has(old) || (item.hasStableId && old.key?.startsWith('id:'))) continue;
        if (old.to < receipt.from || receipt.to < old.from || !sameDonorAndCount(old, receipt)) continue;
        if (!match || old.to < match.to || (old.to === match.to && old.from > match.from)) match = old;
      }
      if (match) {
        used.add(match);
        matched.add(receipt);
        // Intersect observations. Never slide an old tip forward on each poll.
        match.from = Math.max(match.from, receipt.from);
        match.to = Math.min(match.to, receipt.to);
        match.approxTs = Math.min(match.to, Math.max(match.from, match.approxTs));
        match.account ??= receipt.account;
        match.nickname ??= receipt.nickname;
        if (item.hasStableId || !match.key) {
          match.key = item.dedupKey;
          reserved.add(item.dedupKey);
          if (!item.isRelativeTime || item.hasStableId) this.addSeenKey(item.dedupKey);
          this.stateDirty = true;
        }
      }
    }
    const fresh = [];
    for (const row of rows) {
      const { item, receipt } = row;
      if (matched.has(receipt)) continue;
      const base = item.dedupKey;
      // Older versions persisted absolute timestamps as hashes without a receipt.
      const oldKey = legacy.has(base) ? base : base.replace(/^(sha:[a-f0-9]+):\d+$/, '$1');
      if (legacy.delete(oldKey)) {
        if (oldKey !== base) {
          // Retire the undated "今天" alias once tied to an actual day.
          this.seenKeySet.delete(oldKey);
          this.seenKeys = this.seenKeys.filter(key => key !== oldKey);
        }
        this.remember(receipt);
        reserved.add(base);
        continue;
      }
      let sequence = 1;
      while (reserved.has(item.dedupKey)) item.dedupKey = base + ':' + (++sequence);
      reserved.add(item.dedupKey);
      receipt.key = item.dedupKey;
      if (item.unidentified && sequence > 1) {
        item.senderUserId = computeDeterministicNegativeUid('unknown:' + item.dedupKey);
      }
      fresh.push(row);
    }
    return fresh;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.readConfig();

    this.tokenManager.on('tokenStateChanged', this.tokenStateHandler);
    this.tokenManager.on('loginSuccess', this.loginSuccessHandler);
    this.tokenManager.on('logout', this.logoutHandler);

    this.logManager.addLog(
      'PeachGiftMonitor',
      `主页投桃监听启动 (enabled=${this.enabled}, interval=${this.pollIntervalSec}s)`,
      'info'
    );

    if (this.enabled) {
      this.scheduleNext(1000);
    }
  }

  public stop(): void {
    if(this.stateDirty&&this.activeUserId)this.savePersistedState();
    this.invalidatePoll();
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.tokenManager.off('tokenStateChanged', this.tokenStateHandler);
    this.tokenManager.off('loginSuccess', this.loginSuccessHandler);
    this.tokenManager.off('logout', this.logoutHandler);
  }

  public reloadConfig(): void {
    const prevEnabled = this.enabled;
    this.readConfig();
    if(prevEnabled&&!this.enabled)this.invalidatePoll();
    this.logManager.addLog(
      'PeachGiftMonitor',
      `配置已刷新 (enabled=${this.enabled}, interval=${this.pollIntervalSec}s)`,
      'info'
    );

    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.running) return;

    if (this.enabled) {
      this.scheduleNext(prevEnabled ? this.pollIntervalSec * 1000 : 500);
    }
  }

  private async handleAuthChanged(): Promise<void> {
    if (!this.running || !this.enabled) return;
    const generation=this.authGeneration;
    const tokenInfo = await this.tokenManager.getTokenInfo();
    if(generation!==this.authGeneration||!this.running||!this.enabled)return;
    const uid = tokenInfo?.userID ? String(tokenInfo.userID) : null;
    if (uid && uid !== this.activeUserId) {
      this.totalDetectedPeaches = 0;
      this.lastUnreadGiftCount = 0;
      this.lastPollAt = null;
      this.lastError = null;
      this.isBaselineInitialized = false;
      this.seenKeys = [];
      this.seenKeySet.clear();
      this.receipts = [];
      this.retryDetail=false;this.stateDirty=false;this.lastFallbackFetchAt=0;
      this.activeUserId = uid;
    }
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.scheduleNext(500);
  }

  private scheduleNext(delayMs: number): void {
    if (!this.running || !this.enabled) return;
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      const generation=this.authGeneration;
      this.pollNow(false)
        .catch(() => {})
        .finally(() => {
          if (this.running && this.enabled && generation===this.authGeneration && !this.timer) {
            this.scheduleNext(this.pollIntervalSec * 1000);
          }
        });
    }, delayMs);
  }

  private async fetchWithCookies(
    url: string,
    method: 'GET' | 'POST',
    cookieHeader: string,
    extraHeaders: Record<string, string> = {},
    body?: string
  ): Promise<{ ok: boolean; status: number; text: string; finalUrl: string; location: string }> {
    const controller = new AbortController();
    this.activeFetch=controller;
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const headers: Record<string, string> = {
        Cookie: cookieHeader,
        'User-Agent': CHROME_USER_AGENT,
        Referer: 'https://www.acfun.cn/',
        Origin: 'https://www.acfun.cn',
        ...extraHeaders,
      };
      const resp = await fetch(url, {
        method,
        headers,
        body: method === 'POST' ? body ?? '' : undefined,
        signal: controller.signal,
      });
      const text = await resp.text();
      return {
        ok: resp.ok,
        status: resp.status,
        text,
        finalUrl: resp.url || url,
        location: resp.headers.get('location') || '',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/redirect/i.test(msg)) {
        throw new Error('AcFun 登录状态已失效，请重新扫码登录');
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
      if(this.activeFetch===controller)this.activeFetch=undefined;
    }
  }

  private async fetchGiftNotificationPageHtml(cookieHeader: string): Promise<string> {
    const ajaxRes = await this.fetchWithCookies(this.giftAjaxpipeUrl, 'GET', cookieHeader, {
      Origin: 'https://message.acfun.cn',
      Referer: 'https://message.acfun.cn/gift',
      Accept: 'application/json, text/plain, */*',
    });
    if (
      ajaxRes.status === 401 ||
      ajaxRes.status === 403 ||
      isLoginRedirectUrl(ajaxRes.finalUrl) ||
      isLoginRedirectUrl(ajaxRes.location)
    ) {
      throw new Error('AcFun 登录状态已失效，请重新扫码登录');
    }
    if (ajaxRes.ok && ajaxRes.text) {
      const extracted = extractAjaxpipeHtml(ajaxRes.text);
      if (extracted) return extracted;
    }

    const htmlRes = await this.fetchWithCookies(this.giftHtmlUrl, 'GET', cookieHeader, {
      Referer: 'https://www.acfun.cn/',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    });
    if (
      htmlRes.status === 401 ||
      htmlRes.status === 403 ||
      isLoginRedirectUrl(htmlRes.finalUrl) ||
      isLoginRedirectUrl(htmlRes.location)
    ) {
      throw new Error('AcFun 登录状态已失效，请重新扫码登录');
    }
    if (!htmlRes.ok) {
      throw new Error(`HTTP ${htmlRes.status} fetching gift notifications`);
    }
    return extractAjaxpipeHtml(htmlRes.text);
  }

  private async resolveStreamerName(
    userId: string,
    tokenInfo?: ExtendedTokenInfo | null
  ): Promise<string> {
    const room = this.roomManager.getRoomInfo(String(userId));
    const roomStreamer = (room as any)?.streamInfo?.userName || (room as any)?.label;
    if (typeof roomStreamer === 'string' && roomStreamer.trim()) {
      return roomStreamer.trim();
    }

    const tokenName = (tokenInfo as any)?.userName || (tokenInfo as any)?.nickname;
    if (typeof tokenName === 'string' && tokenName.trim()) {
      return tokenName.trim();
    }

    try {
      const api: any = this.tokenManager.getApiInstance();
      const res = await api?.user?.getUserInfo?.(String(userId));
      const fetchedName = res?.data?.userName || res?.data?.nickname || res?.data?.profile?.name;
      if (typeof fetchedName === 'string' && fetchedName.trim()) {
        return fetchedName.trim();
      }
    } catch {}

    return `主播 ${userId}`;
  }

  public async pollNow(
    forceFetch: boolean = true
  ): Promise<{ checked: boolean; newCount: number; error?: string }> {
    if (this.inFlight) {
      return { checked: false, newCount: 0, error: 'Poll already in progress' };
    }
    if (!forceFetch && !this.enabled) {
      return { checked: false, newCount: 0 };
    }

    this.inFlight = true;
    const generation = this.authGeneration;
    const stale = () => generation !== this.authGeneration;
    const skipped = { checked: false, newCount: 0 };
    try {
      const tokenInfo = await this.tokenManager.getTokenInfo();
      if (stale()) return skipped;
      const isAuth = this.tokenManager.isAuthenticated();
      const cookieHeader = buildCookieHeader(tokenInfo?.cookies, tokenInfo?.deviceID);
      const userId = tokenInfo?.userID ? String(tokenInfo.userID) : '';

      if (!isAuth || !userId || !cookieHeader) {
        this.lastPollAt = Date.now();
        return { checked: false, newCount: 0, error: '未登录 AcFun 账号或缺少 Cookie' };
      }

      if (this.activeUserId !== userId) {
        this.totalDetectedPeaches = 0;
        this.lastUnreadGiftCount = 0;
        this.retryDetail=false;this.stateDirty=false;this.lastFallbackFetchAt=0;
        this.activeUserId = userId;
        this.isBaselineInitialized = false;
        this.seenKeys = [];
        this.seenKeySet.clear();
        this.receipts = [];
      }

      this.lastPollAt = Date.now();

      if (!this.isBaselineInitialized) {
        const html = await this.fetchGiftNotificationPageHtml(cookieHeader);
        if (stale()) return skipped;
        const analysis = analyzeGiftNotificationHtml(html, Date.now());
        for (const { receipt } of this.reconcilePage(analysis.items)) {
          this.remember(receipt);
        }
        this.isBaselineInitialized = true;
        this.savePersistedState();
        this.lastError = null;
        this.logManager.addLog(
          'PeachGiftMonitor',
          `初始化基线完成，已记录 ${analysis.items.length} 条历史投桃（过滤 ${analysis.nonPeachCount} 条非桃子消息）`,
          'info'
        );
        return { checked: true, newCount: 0 };
      }

      if(this.stateDirty)this.savePersistedState();
      let shouldFetchDetail = forceFetch||this.retryDetail;
      let newGiftCount = 0;
      let unreadFailed = false;

      try {
        const unreadRes = await this.fetchWithCookies(
          this.unreadUrl,
          'POST',
          cookieHeader,
          {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json, text/plain, */*',
          },
          ''
        );
        if (stale()) return skipped;
        if (unreadRes.status === 401 || unreadRes.status === 403 || isLoginRedirectUrl(unreadRes.finalUrl)) {
          throw new Error('AcFun 登录状态已失效，请重新扫码登录');
        }
        if (unreadRes.ok) {
          const parsed = JSON.parse(unreadRes.text || '{}');
          if (parsed && parsed.unReadCount && parsed.unReadCount.new_gift !== undefined) {
            const reported=Number(parsed.unReadCount.new_gift);
            if(!Number.isSafeInteger(reported)||reported<0)unreadFailed=true;
            newGiftCount=unreadFailed?0:reported;
            this.lastUnreadGiftCount = newGiftCount;
            if (newGiftCount > 0) {
              shouldFetchDetail = true;
            }
          } else {
            unreadFailed = true;
          }
        } else {
          unreadFailed = true;
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('登录状态已失效')) {
          throw err;
        }
        unreadFailed = true;
      }

      if (stale()) return skipped;
      if (!shouldFetchDetail && unreadFailed) {
        const now = Date.now();
        if (now - this.lastFallbackFetchAt >= this.fallbackCooldownMs) {
          shouldFetchDetail = true;
          this.lastFallbackFetchAt = now;
        }
      }

      if (!shouldFetchDetail) {
        this.lastError = null;
        return { checked: true, newCount: 0 };
      }

      this.retryDetail=true;
      const html = await this.fetchGiftNotificationPageHtml(cookieHeader);
      if (stale()) return skipped;
      const analysis = analyzeGiftNotificationHtml(html, Date.now());

      if (
        newGiftCount > 0 &&
        analysis.items.length === 0 &&
        analysis.nonPeachCount === 0 &&
        html.trim().length > 0
      ) {
        this.logManager.addLog(
          'PeachGiftMonitor',
          `检测到 ${newGiftCount} 条未读礼物通知但未解析出桃子记录，页面长度 ${html.length}`,
          'warn'
        );
      }

      const newItems = this.reconcilePage(analysis.items);
      if (newItems.length === 0) {
        if (this.stateDirty) this.savePersistedState();
        this.retryDetail=false;
        this.lastError = null;
        return { checked: true, newCount: 0 };
      }

      const streamerName = await this.resolveStreamerName(userId, tokenInfo);

      let accepted=0;
      for (const { item, receipt } of newItems) {
        if (stale()) return skipped;
        const event = buildHomepagePeachNormalizedEvent(userId, item);
        await this.roomManager.ingestExternalEvent(event, { streamerName });
        if (stale()) return skipped;
        this.remember(receipt);
        accepted++;
        this.totalDetectedPeaches += item.peachCount;
        this.logManager.addLog(
          'PeachGiftMonitor',
          item.unidentified ? '投桃通知缺少有效 UID 和昵称，仅计入总数' :
            `收到主页投桃 ${item.peachCount} 个桃子（${item.senderUserId>0?'按 UID':'仅昵称'}）`,
          item.unidentified ? 'warn' : 'info'
        );
      }

      this.savePersistedState();
      this.lastError = null;
      this.retryDetail=false;
      return { checked: true, newCount: accepted };
    } catch (err) {
      if (stale()) return skipped;
      if(this.stateDirty)this.savePersistedState();
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      this.logManager.addLog('PeachGiftMonitor', `轮询主页投桃失败: ${msg}`, 'warn');
      return { checked: false, newCount: 0, error: msg };
    } finally {
      this.inFlight = false;
    }
  }

  public async emitTestPeach(params?: { userName?: string; count?: number }): Promise<NormalizedEvent> {
    const generation=this.authGeneration;
    const tokenInfo = await this.tokenManager.getTokenInfo();
    if(generation!==this.authGeneration)throw Error('账号已切换');
    const rooms = this.roomManager.getAllRooms();
    const targetRoomId =
      (tokenInfo?.userID && String(tokenInfo.userID).trim()) ||
      (rooms.length > 0 && rooms[0]?.roomId ? String(rooms[0].roomId) : '');

    if (!targetRoomId) {
      throw new Error('请先登录 AcFun 账号后再测试');
    }

    const userName = String(params?.userName || '测试观众').trim() || '测试观众';
    const rawCount = Number(params?.count);
    const count=params?.count==null?10:rawCount;
    if(!Number.isSafeInteger(count)||count<1||count>1e8)throw Error('模拟投桃数量无效');
    const now = Date.now();

    const item: ParsedPeachGift = {
      dedupKey: `test:${now}:${Math.random().toString(36).slice(2, 8)}`,
      hasStableId: true,
      isRelativeTime: false,
      contentFingerprint: `test:${now}`,
      senderUserId: computeDeterministicNegativeUid(userName),
      senderNickname: userName,
      senderAvatar: '',
      peachCount: count,
      value: count * 1000,
      sendTime: now,
      timeText: '刚刚',
      rawText: `${userName} 向你的主页投喂了 ${count} 个桃子（模拟测试）`,
    };

    const streamerName = await this.resolveStreamerName(targetRoomId, tokenInfo);
    if(generation!==this.authGeneration)throw Error('账号已切换');
    const event = buildHomepagePeachNormalizedEvent(targetRoomId, item);
    const persisted = await this.roomManager.ingestExternalEvent(event, { streamerName });
    if(generation!==this.authGeneration)throw Error('账号已切换');
    this.totalDetectedPeaches += count;
    this.logManager.addLog(
      'PeachGiftMonitor',
      `已发送模拟主页投桃事件: ${userName} x${count} (room=${targetRoomId})`,
      'info'
    );
    return persisted;
  }

  public getStatus(): PeachMonitorStatus {
    return {
      enabled: this.enabled,
      running: this.running,
      pollIntervalSec: this.pollIntervalSec,
      isAuthenticated: this.tokenManager.isAuthenticated(),
      userId: this.activeUserId,
      lastPollAt: this.lastPollAt,
      lastUnreadGiftCount: this.lastUnreadGiftCount,
      totalDetectedPeaches: this.totalDetectedPeaches,
      lastError: this.lastError,
    };
  }
}
