import fs from "fs";
import path from "path";

export type PeachLeaderboardMode = "both" | "today" | "session";

export interface PeachGoalConfig {
	target: number;
	title: string;
	barColor: string;
	bgColor: string;
	textColor: string;
	showPercent: boolean;
	showIcon: boolean;
	leaderboardMode: PeachLeaderboardMode;
	leaderboardIntervalSec: number;
	leaderboardLimit: number;
	leaderboardAvatars: boolean;
	leaderboardShowTotal: boolean;
	leaderboardFontSize: number;
	leaderboardCompact: boolean;
}

export interface PeachDailyRecord {
	date: string;
	realCount: number;
	manualOffset: number;
	total: number;
	target: number;
	giftEvents: number;
	updatedAt: number;
}

export interface PeachStreamSession {
	id: string;
	liveId: string;
	startedAt: number;
	endedAt: number | null;
	date: string;
	peachCount: number;
	giftEvents: number;
	targetAtStart: number;
	status: "live" | "ended";
}

export interface PeachContributorInput {
	userId?: number;
	nickname?: string;
	avatar?: string;
}

export interface PeachContributorRecord {
	key: string;
	userId: number;
	nickname: string;
	avatar: string;
	peachCount: number;
	giftEvents: number;
	lastSendTime: number;
}

export interface PeachGoalState {
	recentKeys?: string[];
	version: number;
	currentDate: string;
	todayRealCount: number;
	todayManualOffset: number;
	todayGiftEvents: number;
	config: PeachGoalConfig;
	dailyHistory: PeachDailyRecord[];
	activeSession: PeachStreamSession | null;
	streamHistory: PeachStreamSession[];
	todayContributors: Record<string, PeachContributorRecord>;
	sessionContributors: Record<string, PeachContributorRecord>;
	updatedAt: number;
}

export interface PeachGoalSnapshot {
	date: string;
	todayTotal: number;
	todayRealCount: number;
	todayManualOffset: number;
	todayGiftEvents: number;
	target: number;
	progressPercent: number;
	reached: boolean;
	config: PeachGoalConfig;
	activeSession: PeachStreamSession | null;
	dailyHistory: PeachDailyRecord[];
	streamHistory: PeachStreamSession[];
	todayTop: PeachContributorRecord[];
	sessionTop: PeachContributorRecord[];
	updatedAt: number;
}

export interface SseRequestLike {
	on(event: string, listener: () => void): void;
}

export interface SseResponseLike {
	writableEnded?: boolean;
	setHeader(name: string, value: string): void;
	flushHeaders?: () => void;
	write(chunk: string): boolean | void;
	end(): void;
	on(event: string, listener: () => void): void;
}

export interface BrowserWindowLike {
	isDestroyed(): boolean;
	webContents: {
		send(channel: string, payload: unknown): void;
	};
}

export interface PeachGoalCoreOptions {
	memoryOnly?: boolean;
	dataFilePath?: string;
	historyFilePath?: string;
	now?: () => number;
	onUpdate?: (snapshot: PeachGoalSnapshot) => void;
}

export const DEFAULT_CONFIG: PeachGoalConfig = {
	target: 520,
	title: "今日投桃目标",
	barColor: "#ff6b81",
	bgColor: "rgba(20, 24, 34, 0.72)",
	textColor: "#ffffff",
	showPercent: true,
	showIcon: true,
	leaderboardMode: "both",
	leaderboardIntervalSec: 60,
	leaderboardLimit: 3,
	leaderboardAvatars: true,
	leaderboardShowTotal: true,
	leaderboardFontSize: 0,
	leaderboardCompact: false
};

const MAX_DAILY_HISTORY = 365;
const MAX_STREAM_HISTORY = 200;
const MAX_LEADERBOARD_SIZE = 20;
const STALE_SESSION_MS = 12 * 3600 * 1000;

function missingSender(name:string):boolean {
	return !name || /^(?:热心(?:ACer|观众)|未识别观众|匿名(?:观众|用户)?)$/i.test(name);
}

function normalizeContributorInput(
	input?: PeachContributorInput
): { key: string; userId: number; nickname: string; avatar: string } | null {
	if (!input || typeof input !== "object") {
		return null;
	}
	const rawUid = Number(input.userId);
	const userId = Number.isFinite(rawUid) && rawUid > 0 ? Math.floor(rawUid) : 0;
	const rawNick = typeof input.nickname === "string" ? input.nickname.trim() : "";
	const rawAvatar = typeof input.avatar === "string" ? input.avatar.trim() : "";
	if (userId <= 0 && missingSender(rawNick)) {
		return null;
	}
	return {
		key: userId > 0 ? String(userId) : `name:${rawNick}`,
		userId,
		nickname: missingSender(rawNick) ? `观众 UID ${userId}` : rawNick,
		avatar: rawAvatar
	};
}

function upsertContributorRecord(
	map: Record<string, PeachContributorRecord>,
	contributor: { key: string; userId: number; nickname: string; avatar: string },
	count: number,
	ts: number
): void {
	const existing = map[contributor.key];
	if (existing) {
		existing.peachCount += count;
		existing.giftEvents += 1;
		if (contributor.userId > 0 && existing.userId <= 0) {
			existing.userId = contributor.userId;
		}
		if (
			contributor.nickname &&
			(contributor.nickname !== `观众 UID ${contributor.userId}` || missingSender(existing.nickname))
		) {
			existing.nickname = contributor.nickname;
		} else if (!existing.nickname) {
			existing.nickname = contributor.nickname || "热心ACer";
		}
		if (contributor.avatar) {
			existing.avatar = contributor.avatar;
		}
		if (ts > existing.lastSendTime) {
			existing.lastSendTime = ts;
		}
		return;
	}
	map[contributor.key] = {
		key: contributor.key,
		userId: contributor.userId,
		nickname: contributor.nickname,
		avatar: contributor.avatar,
		peachCount: count,
		giftEvents: 1,
		lastSendTime: ts
	};
}

function sanitizeContributorMap(
	raw: unknown,
	fallbackTs: number
): Record<string, PeachContributorRecord> {
	const result: Record<string, PeachContributorRecord> = {};
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		return result;
	}
	const source = raw as Record<string, any>;
	const keys = Object.keys(source);
	for (let i = 0; i < keys.length; i++) {
		const k = keys[i];
		const entry = source[k];
		if (!entry || typeof entry !== "object") {
			continue;
		}
		const peachCount = Number(entry.peachCount);
		if (!Number.isSafeInteger(peachCount) || peachCount <= 0) continue;
		const giftEvents = Math.max(1, Math.floor(Number(entry.giftEvents) || 0));
		const userId = Math.max(0, Math.floor(Number(entry.userId) || 0));
		const nickname =
			typeof entry.nickname === "string" && entry.nickname.trim()
				? entry.nickname.trim()
				: "热心ACer";
		const avatar = typeof entry.avatar === "string" ? entry.avatar.trim() : "";
		const lastSendTime = Number(entry.lastSendTime) || fallbackTs;
		const key =
			typeof entry.key === "string" && entry.key.trim()
				? entry.key.trim()
				: k;
		result[key] = {
			key,
			userId,
			nickname,
			avatar,
			peachCount,
			giftEvents,
			lastSendTime
		};
	}
	return result;
}

function rankTopContributors(
	map: Record<string, PeachContributorRecord>,
	limit: number = MAX_LEADERBOARD_SIZE
): PeachContributorRecord[] {
	// Keep the original totals and history. Legacy placeholders without a UID
	// describe an unknown number of viewers and cannot be ranked as one person.
	const list = Object.values(map).filter(row => row.userId > 0 || !missingSender(row.nickname))
		.map(row => missingSender(row.nickname) ? {...row,nickname:`观众 UID ${row.userId}`} : row);
	list.sort((a, b) => {
		if (b.peachCount !== a.peachCount) {
			return b.peachCount - a.peachCount;
		}
		if (a.lastSendTime !== b.lastSendTime) {
			return a.lastSendTime - b.lastSendTime;
		}
		return a.key > b.key ? 1 : a.key < b.key ? -1 : 0;
	});
	return list.slice(0, limit).map(item => Object.assign({}, item));
}

export function extractLiveIdPayload(raw: unknown): string {
	if (typeof raw === "string") {
		const trimmed = raw.trim();
		if (!trimmed) {
			return "";
		}
		try {
			const parsed = JSON.parse(trimmed);
			if (parsed && typeof parsed === "object") {
				const val = (parsed as Record<string, unknown>).liveId;
				return typeof val === "string" ? val.trim() : "";
			}
			if (typeof parsed === "string" || typeof parsed === "number") {
				return String(parsed).trim();
			}
		} catch (err) {
			return trimmed;
		}
		return "";
	}
	if (raw && typeof raw === "object") {
		const val = (raw as Record<string, unknown>).liveId;
		return typeof val === "string" ? val.trim() : "";
	}
	return "";
}

export function extractTotalPayload(raw: unknown): number {
	if (typeof raw === "number") {
		return raw;
	}
	if (typeof raw === "string") {
		const trimmed = raw.trim();
		if (!trimmed) {
			return 0;
		}
		try {
			const parsed = JSON.parse(trimmed);
			if (parsed && typeof parsed === "object") {
				return Number((parsed as Record<string, unknown>).total);
			}
			return Number(parsed);
		} catch (err) {
			return Number(trimmed);
		}
	}
	if (raw && typeof raw === "object") {
		return Number((raw as Record<string, unknown>).total);
	}
	return 0;
}

function validDay(s: unknown): s is string {
 if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const t=Date.parse(s+"T00:00:00Z");
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s;
}
export function formatLocalDate(timestamp?: number): string {
	const date = new Date(typeof timestamp === "number" ? timestamp : Date.now());
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

function resolveDefaultDataDir():string {return path.join(process.cwd(),"studio-data");}

function sanitizeLeaderboardMode(
	raw: unknown,
	fallback: PeachLeaderboardMode
): PeachLeaderboardMode {
	if (typeof raw !== "string") {
		return fallback;
	}
	const val = raw.trim().toLowerCase();
	if (val === "today" || val === "session") {
		return val;
	}
	if (val === "both" || val === "auto") {
		return "both";
	}
	return fallback;
}

export function sanitizeConfig(raw: any, fallback?: PeachGoalConfig): PeachGoalConfig {
	const base = fallback || DEFAULT_CONFIG;
	const source = raw && typeof raw === "object" ? raw : {};
	const parsedTarget = Number(source.target);
	const target =
		Number.isFinite(parsedTarget) && parsedTarget >= 1
			? Math.floor(parsedTarget)
			: base.target;
	const rawTitle = typeof source.title === "string" ? source.title.trim() : "";
	const rawBarColor = typeof source.barColor === "string" ? source.barColor.trim() : "";
	const rawBgColor = typeof source.bgColor === "string" ? source.bgColor.trim() : "";
	const rawTextColor = typeof source.textColor === "string" ? source.textColor.trim() : "";
	const parsedInterval = Number(source.leaderboardIntervalSec);
	const leaderboardIntervalSec = Number.isFinite(parsedInterval)
		? Math.min(600, Math.max(5, Math.floor(parsedInterval)))
		: base.leaderboardIntervalSec;
	return {
		target,
		title: rawTitle || base.title,
		barColor: rawBarColor || base.barColor,
		bgColor: rawBgColor || base.bgColor,
		textColor: rawTextColor || base.textColor,
		showPercent:
			typeof source.showPercent === "boolean" ? source.showPercent : base.showPercent,
		showIcon:
			typeof source.showIcon === "boolean" ? source.showIcon : base.showIcon,
		leaderboardMode: sanitizeLeaderboardMode(
			source.leaderboardMode,
			base.leaderboardMode
		),
		leaderboardIntervalSec,
		leaderboardLimit: Number.isFinite(source.leaderboardLimit)
			? Math.max(1, Math.min(MAX_LEADERBOARD_SIZE, Math.trunc(source.leaderboardLimit)))
			: base.leaderboardLimit,
		leaderboardAvatars: typeof source.leaderboardAvatars === "boolean" ? source.leaderboardAvatars : base.leaderboardAvatars,
		leaderboardShowTotal: typeof source.leaderboardShowTotal === "boolean" ? source.leaderboardShowTotal : base.leaderboardShowTotal,
		leaderboardFontSize: Number.isFinite(source.leaderboardFontSize) && source.leaderboardFontSize
			? Math.max(12, Math.min(36, Math.trunc(source.leaderboardFontSize))) : 0,
		leaderboardCompact: typeof source.leaderboardCompact === "boolean" ? source.leaderboardCompact : base.leaderboardCompact
	};
}

function cloneSessionStrict(session: PeachStreamSession): PeachStreamSession {
	return {
		id: session.id,
		liveId: session.liveId,
		startedAt: session.startedAt,
		endedAt: session.endedAt,
		date: session.date,
		peachCount: session.peachCount,
		giftEvents: session.giftEvents,
		targetAtStart: session.targetAtStart,
		status: session.status
	};
}

function cloneSession(session: PeachStreamSession | null): PeachStreamSession | null {
	if (!session) {
		return null;
	}
	return cloneSessionStrict(session);
}

export class PeachGoalCore {
	private readonly memoryOnly: boolean;
	private dataFilePath: string;
	private historyFilePath: string;
	private nowFn: () => number;
	private onUpdate?: (snapshot: PeachGoalSnapshot) => void;
	private state: PeachGoalState;
 private liveCache?: PeachGoalSnapshot;
 private blockedFile = false;
 public writeError = "";
 private retryAt = 0;
 public pauseWrites(message: string): void {
  this.blockedFile=true;this.writeError=message;
 }
 // Prepare a complete import without touching the live counters, cache or files.
 public draftImport(): PeachGoalCore {
  const draft=new PeachGoalCore({memoryOnly:true,now:this.nowFn});
  draft.state=structuredClone(this.state);
  return draft;
 }
 public acceptImport(draft: PeachGoalCore): void {
  this.state=draft.state;this.liveCache=undefined;
 }
 public retryWrite(force=false): void {
  if(this.writeError && !this.blockedFile && (force || this.nowFn()>=this.retryAt)) this.persistState();
 }
 public alreadyCounted(key: string): boolean {
  return Boolean(key && this.state.recentKeys?.includes(key));
 }


	public constructor(options: PeachGoalCoreOptions = {}) {
		this.memoryOnly = options.memoryOnly === true;
		const dataDir = this.memoryOnly ? "" : options.dataFilePath
			? path.dirname(options.dataFilePath)
			: resolveDefaultDataDir();
		this.dataFilePath = options.dataFilePath || path.join(dataDir, "peach-goal.json");
		this.historyFilePath =
			options.historyFilePath || path.join(dataDir, "peach-history.json");
		this.nowFn = options.now || (() => Date.now());
		this.onUpdate = options.onUpdate;
		this.state = this.loadInitialState();
	}

	private createEmptyState(today: string, now: number): PeachGoalState {
		return {
			version: 1,
			currentDate: today,
			todayRealCount: 0,
			todayManualOffset: 0,
			todayGiftEvents: 0,
			config: Object.assign({}, DEFAULT_CONFIG),
			dailyHistory: [],
			activeSession: null,
			streamHistory: [],
			todayContributors: {},
			sessionContributors: {},
			updatedAt: now
		};
	}

	private loadInitialState(): PeachGoalState {
		const now = this.nowFn();
		const today = formatLocalDate(now);
		const empty = this.createEmptyState(today, now);
		if (this.memoryOnly) return empty;
		if (fs.existsSync(this.dataFilePath)) {
			try {
				const raw = fs.readFileSync(this.dataFilePath, "utf8");
				const parsed = JSON.parse(raw.replace(/^\uFEFF/, ""));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed) &&
       (typeof parsed.currentDate==="string" || parsed.todayRealCount!=null)) {
     const state: PeachGoalState = {
      recentKeys: Array.isArray(parsed.recentKeys) ? parsed.recentKeys.filter((x:unknown)=>typeof x==="string" && x.length<=180).slice(-4000) : [],
						version: 1,
						currentDate:
							validDay(parsed.currentDate) && parsed.currentDate<=today
								? parsed.currentDate
								: today,
						todayRealCount: Math.max(0, Math.floor(Number(parsed.todayRealCount) || 0)),
						todayManualOffset: Math.trunc(Number(parsed.todayManualOffset) || 0),
						todayGiftEvents: Math.max(0, Math.floor(Number(parsed.todayGiftEvents) || 0)),
						config: sanitizeConfig(parsed.config, DEFAULT_CONFIG),
						dailyHistory: Array.isArray(parsed.dailyHistory)
							? parsed.dailyHistory.map((item: any) => ({
								date: String(item.date || ""),
								realCount: Math.max(0, Math.floor(Number(item.realCount) || 0)),
								manualOffset: Math.trunc(Number(item.manualOffset) || 0),
								total: Math.max(0, Math.floor(Number(item.total) || 0)),
								target: Math.max(1, Math.floor(Number(item.target) || DEFAULT_CONFIG.target)),
								giftEvents: Math.max(0, Math.floor(Number(item.giftEvents) || 0)),
								updatedAt: Number(item.updatedAt) || now
							})).filter((item: PeachDailyRecord) => Boolean(item.date))
							: [],
						activeSession:
							parsed.activeSession && parsed.activeSession.status === "live"
								? cloneSession(parsed.activeSession)
								: null,
						streamHistory: Array.isArray(parsed.streamHistory)
							? parsed.streamHistory.map((s: any) => ({
								id: String(s.id || ""),
								liveId: String(s.liveId || ""),
								startedAt: Number(s.startedAt) || now,
								endedAt: typeof s.endedAt === "number" ? s.endedAt : null,
								date: String(s.date || today),
								peachCount: Math.max(0, Math.floor(Number(s.peachCount) || 0)),
								giftEvents: Math.max(0, Math.floor(Number(s.giftEvents) || 0)),
								targetAtStart: Math.max(
									1,
									Math.floor(Number(s.targetAtStart) || DEFAULT_CONFIG.target)
								),
								status: s.status === "live" ? "live" : "ended"
							})).filter((s: PeachStreamSession) => Boolean(s.id))
							: [],
						todayContributors: sanitizeContributorMap(parsed.todayContributors, now),
						sessionContributors: sanitizeContributorMap(parsed.sessionContributors, now),
						updatedAt: Number(parsed.updatedAt) || now
					};
     state.dailyHistory=state.dailyHistory.filter(r=>validDay(r.date)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,MAX_DAILY_HISTORY);
     state.streamHistory.sort((a,b)=>b.startedAt-a.startedAt).splice(MAX_STREAM_HISTORY);
     this.state = state;
					let dirty = false;
					if (this.state.activeSession) {
						const lastActivity = Math.max(
							this.state.updatedAt || 0,
							this.state.activeSession.startedAt
						);
						if (now - lastActivity > STALE_SESSION_MS) {
							this.state.activeSession.status = "ended";
							this.state.activeSession.endedAt = lastActivity;
							this.upsertStreamRecord(this.state.activeSession);
							this.state.activeSession = null;
							this.state.sessionContributors = {};
							dirty = true;
						}
					} else if (Object.keys(this.state.sessionContributors).length > 0) {
						this.state.sessionContributors = {};
						dirty = true;
					}
					const activeId = this.state.activeSession ? this.state.activeSession.id : "";
					for (let i = 0; i < this.state.streamHistory.length; i++) {
						const item = this.state.streamHistory[i];
						if (item.status === "live" && item.id !== activeId) {
							item.status = "ended";
							if (!item.endedAt) {
								item.endedAt = this.state.updatedAt || item.startedAt;
							}
							dirty = true;
						}
					}
					if (this.rolloverIfNeeded(now) || dirty) {
						this.persistState();
					} else {
						this.syncCurrentDayHistory(now);
					}
					return this.state;
				}
			} catch (err) {
				// Keep the original intact if recovery cannot create a separate copy.
   }
   try {
    fs.copyFileSync(this.dataFilePath,this.dataFilePath+".damaged-"+now,fs.constants.COPYFILE_EXCL);
   } catch {
    this.blockedFile=true;
    this.writeError="原统计文件无法读取或备份，已暂停覆盖，请检查文件权限";
   }
  }

		this.state = empty;
		this.seedFromPeachHistory(today, now);
		this.syncCurrentDayHistory(now);
		this.persistState();
		return this.state;
	}

	private seedFromPeachHistory(today: string, now: number): void {
		if (!fs.existsSync(this.historyFilePath)) {
			return;
		}
		try {
			const raw = fs.readFileSync(this.historyFilePath, "utf8");
			const parsed = JSON.parse(raw);
			if (!Array.isArray(parsed)) {
				return;
			}
			const byDate = new Map<string, { count: number; events: number; updatedAt: number }>();
			for (let i = 0; i < parsed.length; i++) {
				const item = parsed[i];
				if (!item || typeof item !== "object") {
					continue;
				}
				const dedupKey = typeof item.dedupKey === "string" ? item.dedupKey : "";
				if (dedupKey.indexOf("test:") === 0) {
					continue;
				}
				const ts = Number(item.sendTime || item.capturedAt || now);
				const dateStr = formatLocalDate(Number.isFinite(ts) ? ts : now);
				const peachCount = Math.max(1, Math.floor(Number(item.peachCount) || 1));
				const existing = byDate.get(dateStr) || { count: 0, events: 0, updatedAt: ts };
				existing.count += peachCount;
				existing.events += 1;
				if (ts > existing.updatedAt) {
					existing.updatedAt = ts;
				}
				byDate.set(dateStr, existing);
				if (dateStr === today) {
					const contributor = normalizeContributorInput({
						userId: item.senderUserId,
						nickname: item.senderNickname,
						avatar: item.senderAvatar
					});
					if (contributor) {
						upsertContributorRecord(
							this.state.todayContributors,
							contributor,
							peachCount,
							Number.isFinite(ts) ? ts : now
						);
					}
				}
			}

			const dates = Array.from(byDate.keys()).sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));
			for (let i = 0; i < dates.length; i++) {
				const d = dates[i];
				const summary = byDate.get(d);
				if (!summary) {
					continue;
				}
				if (d === today) {
					this.state.todayRealCount = summary.count;
					this.state.todayGiftEvents = summary.events;
				} else if (d < today) {
					this.upsertDailyRecord({
						date: d,
						realCount: summary.count,
						manualOffset: 0,
						total: summary.count,
						target: this.state.config.target,
						giftEvents: summary.events,
						updatedAt: summary.updatedAt
					});
				}
			}
		} catch (err) {
			// Ignore malformed history seed file
		}
	}

	private getTodayTotalInternal(): number {
		return Math.max(0, this.state.todayRealCount + this.state.todayManualOffset);
	}

	private upsertDailyRecord(record: PeachDailyRecord): void {
		const idx = this.state.dailyHistory.findIndex(item => item.date === record.date);
		if (idx >= 0) {
			this.state.dailyHistory[idx] = record;
			return;
		} else {
			this.state.dailyHistory.push(record);
		}
		this.state.dailyHistory.sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));
		if (this.state.dailyHistory.length > MAX_DAILY_HISTORY) {
			this.state.dailyHistory = this.state.dailyHistory.slice(0, MAX_DAILY_HISTORY);
		}
	}

	private syncCurrentDayHistory(now: number): void {
		this.upsertDailyRecord({
			date: this.state.currentDate,
			realCount: this.state.todayRealCount,
			manualOffset: this.state.todayManualOffset,
			total: this.getTodayTotalInternal(),
			target: this.state.config.target,
			giftEvents: this.state.todayGiftEvents,
			updatedAt: now
		});
	}

	private upsertStreamRecord(session: PeachStreamSession): void {
		const copy = cloneSessionStrict(session);
		const idx = this.state.streamHistory.findIndex(item => item.id === copy.id);
		if (idx >= 0) {
			const previousStart=this.state.streamHistory[idx].startedAt;
			this.state.streamHistory[idx] = copy;
			if(previousStart===copy.startedAt)return;
		} else {
			this.state.streamHistory.unshift(copy);
		}
		this.state.streamHistory.sort((a, b) => b.startedAt - a.startedAt);
		if (this.state.streamHistory.length > MAX_STREAM_HISTORY) {
			this.state.streamHistory = this.state.streamHistory.slice(0, MAX_STREAM_HISTORY);
		}
	}

	private rolloverIfNeeded(now: number): boolean {
		const today = formatLocalDate(now);
		if (this.state.currentDate === today) {
			return false;
		}
		this.syncCurrentDayHistory(this.state.updatedAt || now);
		this.state.currentDate = today;
		this.state.todayRealCount = 0;
		this.state.todayManualOffset = 0;
		this.state.todayGiftEvents = 0;
		this.state.todayContributors = {};
		this.state.updatedAt = now;
		this.syncCurrentDayHistory(now);
		return true;
	}

	private persistState(): void {
  this.liveCache=undefined;
  if(this.memoryOnly || this.blockedFile)return;
  try {
   fs.mkdirSync(path.dirname(this.dataFilePath), {recursive:true});
   const tmp=this.dataFilePath+".tmp";
   fs.writeFileSync(tmp, JSON.stringify(this.state), "utf8");
   fs.renameSync(tmp,this.dataFilePath);
   this.writeError="";
  } catch {
   // Never truncate the last good file if the atomic replacement fails.
   this.writeError="投桃统计未能写入，稍后自动重试";
   this.retryAt=this.nowFn()+5000;
  }
 }

 private buildSnapshot(full=true): PeachGoalSnapshot {
		const todayTotal = this.getTodayTotalInternal();
		const target = this.state.config.target;
		const rawPercent = target > 0 ? (todayTotal / target) * 100 : 0;
		const progressPercent = Math.min(100, Math.max(0, Math.round(rawPercent * 10) / 10));
		return {
			date: this.state.currentDate,
			todayTotal,
			todayRealCount: this.state.todayRealCount,
			todayManualOffset: this.state.todayManualOffset,
			todayGiftEvents: this.state.todayGiftEvents,
			target,
			progressPercent,
			reached: todayTotal >= target,
			config: Object.assign({}, this.state.config),
			activeSession: cloneSession(this.state.activeSession),
			dailyHistory: full ? this.state.dailyHistory.map(item => Object.assign({}, item)) : [],
			streamHistory: full ? this.state.streamHistory.map(item => cloneSessionStrict(item)) : [],
			todayTop: rankTopContributors(this.state.todayContributors, Math.max(5, this.state.config.leaderboardLimit)),
			sessionTop: rankTopContributors(this.state.sessionContributors, Math.max(5, this.state.config.leaderboardLimit)),
			updatedAt: this.state.updatedAt
		};
	}

	private emitUpdate(snapshot?: PeachGoalSnapshot): PeachGoalSnapshot {
		const next = snapshot || this.buildSnapshot();
		if (this.onUpdate) {
			this.onUpdate(next);
		}
		return next;
	}

	public checkDailyRollover(): boolean {
		const now = this.nowFn();
		if (this.rolloverIfNeeded(now)) {
			this.persistState();
			this.emitUpdate();
			return true;
		}
		return false;
	}

	// Import missing calendar days only. A second import cannot add today's count again.
	public exportArchive() {
		this.checkDailyRollover();
		return JSON.parse(JSON.stringify(this.state));
	}

	public mergeArchive(input: any, history: any[]) {
		this.checkDailyRollover();
		const now=this.nowFn(), today=this.state.currentDate;
		const integer=(n:any)=>Number.isSafeInteger(+n)?+n:0;
		const positive=(n:any)=>Math.max(0,integer(n));
		const validDate=(s:any)=>validDay(s)&&s<=today;
		const byDay=new Map<string,any>(), accepted=new Set<string>();
		const occupied=new Set(this.state.dailyHistory.map(x=>x.date));
		const canRestoreToday=!this.state.todayRealCount&&!this.state.todayGiftEvents&&!this.state.todayManualOffset;
		for (const item of history) {
			const date=formatLocalDate(item.time);
			if(!validDate(date))continue;
			const row=byDay.get(date)||{date,realCount:0,giftEvents:0,manualOffset:0,target:this.state.config.target};
			if(!Number.isSafeInteger(row.realCount+item.count))throw Error('投桃数量超出范围，请检查来源记录');
			row.realCount+=item.count;row.giftEvents++;
			byDay.set(date,row);
		}
		// A v1 file sometimes only contains the goal appearance. A missing
		// summary must not replace a real total calculated from receipts.
		const summary=(date:string,row:any)=>{
			if(!validDate(date))return;
			const prior=byDay.get(date);
			const has=(v:any)=>v!==null&&v!==''&&Number.isSafeInteger(+v);
			const validReal=has(row.realCount)&&+row.realCount>=0;
			const offset=has(row.manualOffset)?+row.manualOffset:integer(prior?.manualOffset);
			const total=has(row.total)&&+row.total>=0?+row.total:null;
			if(!validReal&&total===null&&!prior&&!offset)return;
			const realCount=validReal?+row.realCount:total!==null?positive(total-offset):positive(prior?.realCount);
			if(!Number.isSafeInteger(realCount+offset))throw Error('投桃总数无效，请检查一代统计文件');
			byDay.set(date,{...prior,...row,realCount,manualOffset:offset,
				giftEvents:has(row.giftEvents)?positive(row.giftEvents):positive(prior?.giftEvents)});
		};
		for(const row of Array.isArray(input?.dailyHistory)?input.dailyHistory:[])if(row)summary(row.date,row);
		if(input?.currentDate)summary(input.currentDate,{realCount:input.todayRealCount,manualOffset:input.todayManualOffset,
			giftEvents:input.todayGiftEvents,target:input.config?.target});
		let limited=0;
		for(const date of [...byDay.keys()].sort().reverse()){
			if(date===today?!canRestoreToday:occupied.has(date))continue;
			if(date!==today&&this.state.dailyHistory.length>=MAX_DAILY_HISTORY){limited++;continue;}
			const row=byDay.get(date),realCount=positive(row.realCount),manualOffset=integer(row.manualOffset);
			const giftEvents=positive(row.giftEvents),target=positive(row.target)||this.state.config.target;
			if(date===today){
				if(!realCount&&!giftEvents&&!manualOffset)continue;
				this.state.todayRealCount=realCount;this.state.todayGiftEvents=giftEvents;this.state.todayManualOffset=manualOffset;
				this.state.todayContributors=sanitizeContributorMap(input?.currentDate===today?input.todayContributors:{},now);
				if(realCount&&!Object.keys(this.state.todayContributors).length){
					for(const h of history)if(formatLocalDate(h.time)===today){
						const person=normalizeContributorInput({userId:Number(h.uid),nickname:h.name,avatar:h.avatar});
						if(person)upsertContributorRecord(this.state.todayContributors,person,h.count,h.time);
					}
				}
				this.syncCurrentDayHistory(now);
			}else this.upsertDailyRecord({date,realCount,manualOffset,giftEvents,target,total:Math.max(0,realCount+manualOffset),updatedAt:positive(row.updatedAt)||now});
			accepted.add(date);
		}
		let sessions=0;
		const ids=new Set(this.state.streamHistory.map(x=>x.id));
		const liveIds=new Set(this.state.streamHistory.map(x=>x.liveId).filter(Boolean));
		for(const s of Array.isArray(input?.streamHistory)?input.streamHistory:[]){
			const id=String(s?.id||''),liveId=String(s?.liveId||''),start=positive(s?.startedAt),end=positive(s?.endedAt);
			if(!id||id.length>180||liveId.length>180||!validDate(s?.date)||s.status!=='ended'||!start||end<start||
				end>now+3600000||ids.has(id)||liveId&&liveIds.has(liveId))continue;
			if(this.state.streamHistory.length>=MAX_STREAM_HISTORY){limited++;continue;}
			this.upsertStreamRecord({id,liveId,date:s.date,startedAt:start,endedAt:end,status:'ended',peachCount:positive(s.peachCount),giftEvents:positive(s.giftEvents),targetAtStart:positive(s.targetAtStart)});
			ids.add(id);if(liveId)liveIds.add(liveId);sessions++;
		}
		if(accepted.size||sessions)this.persistState();
		return {days:accepted.size,sessions,accepted,limited,rows:history.filter(h=>accepted.has(formatLocalDate(h.time)))};
	}

	// Overlay readers do not need a copy of hundreds of archived days on every event.
 public getLiveSnapshot(): PeachGoalSnapshot {
  this.checkDailyRollover();
  if(!this.liveCache) this.liveCache=this.buildSnapshot(false);
  const s=this.liveCache;
  return {...s,config:{...s.config},activeSession:cloneSession(s.activeSession),
   todayTop:s.todayTop.map(x=>({...x})),sessionTop:s.sessionTop.map(x=>({...x})),dailyHistory:[],streamHistory:[]};
 }

 public getSnapshot(): PeachGoalSnapshot {
		const now = this.nowFn();
		const rolled = this.rolloverIfNeeded(now);
		if (rolled) {
			this.persistState();
		}
		const snapshot = this.buildSnapshot();
		if (rolled && this.onUpdate) {
			this.onUpdate(snapshot);
		}
		return snapshot;
	}

	public updateConfig(partialConfig: Partial<PeachGoalConfig>): PeachGoalSnapshot {
		const now = this.nowFn();
		this.rolloverIfNeeded(now);
		this.state.config = sanitizeConfig(
			Object.assign({}, this.state.config, partialConfig || {}),
			this.state.config
		);
		this.state.updatedAt = now;
		this.syncCurrentDayHistory(now);
		this.persistState();
		return this.emitUpdate();
	}

	public setTodayTotal(targetTotal: number): PeachGoalSnapshot {
		const now = this.nowFn();
		this.rolloverIfNeeded(now);
		const parsed = Number(targetTotal);
		const desired = Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
		this.state.todayManualOffset = desired - this.state.todayRealCount;
		this.state.updatedAt = now;
		this.syncCurrentDayHistory(now);
		this.persistState();
		return this.emitUpdate();
	}

	public resetTodayTotal(): PeachGoalSnapshot {
		const now = this.nowFn();
		this.rolloverIfNeeded(now);
		this.state.todayManualOffset = -this.state.todayRealCount;
		this.state.todayContributors = {};
		this.state.updatedAt = now;
		this.syncCurrentDayHistory(now);
		this.persistState();
		return this.emitUpdate();
	}

	public recordPeach(
		peachCount: number,
		eventTime?: number,
		contributorInput?: PeachContributorInput,
  messageKey?: string
	): PeachGoalSnapshot {
		const now = this.nowFn();
		if(this.rolloverIfNeeded(now)) this.persistState();
		const count = Number(peachCount);
  if(!Number.isSafeInteger(count)||count<1||(messageKey && this.alreadyCounted(messageKey)))return this.getSnapshot();
  if(messageKey) {
   const keys=this.state.recentKeys ||= [];
   keys.push(messageKey);
   if(keys.length>4000) keys.splice(0,keys.length-4000);
  }
		const hasExplicitTs = typeof eventTime === "number" && Number.isFinite(eventTime);
		const ts = hasExplicitTs && (eventTime as number)>0 && (eventTime as number)<=now+3600000 ? (eventTime as number) : now;
		const eventDate = formatLocalDate(ts);
		const contributor = normalizeContributorInput(contributorInput);

		if (eventDate < this.state.currentDate) {
			const existing = this.state.dailyHistory.find(item => item.date === eventDate);
			const nextReal = (existing ? existing.realCount : 0) + count;
			const nextOffset = existing ? existing.manualOffset : 0;
			const nextEvents = (existing ? existing.giftEvents : 0) + 1;
			this.upsertDailyRecord({
				date: eventDate,
				realCount: nextReal,
				manualOffset: nextOffset,
				total: Math.max(0, nextReal + nextOffset),
				target: existing ? existing.target : this.state.config.target,
				giftEvents: nextEvents,
				updatedAt: now
			});
		} else {
			this.state.todayRealCount += count;
			this.state.todayGiftEvents += 1;
			if (contributor) {
				upsertContributorRecord(this.state.todayContributors, contributor, count, ts);
			}
			this.syncCurrentDayHistory(now);
		}

		if (
			this.state.activeSession &&
			this.state.activeSession.status === "live" &&
			(!hasExplicitTs || ts >= this.state.activeSession.startedAt - 60000)
		) {
			this.state.activeSession.peachCount += count;
			this.state.activeSession.giftEvents += 1;
			if (contributor) {
				upsertContributorRecord(this.state.sessionContributors, contributor, count, ts);
			}
			this.upsertStreamRecord(this.state.activeSession);
		}

		this.state.updatedAt = now;
		this.persistState();
		return this.emitUpdate();
	}

	public startStreamSession(liveId?: string): PeachGoalSnapshot {
		const now = this.nowFn();
		if(this.rolloverIfNeeded(now)) this.persistState();
		const cleanLiveId = typeof liveId === "string" ? liveId.trim() : "";

		if (this.state.activeSession && this.state.activeSession.status === "live") {
			if (!cleanLiveId || this.state.activeSession.liveId === cleanLiveId) {
				return this.buildSnapshot();
			}
			if (!this.state.activeSession.liveId) {
				this.state.activeSession.liveId = cleanLiveId;
				this.state.updatedAt = now;
				this.upsertStreamRecord(this.state.activeSession);
				this.persistState();
				return this.emitUpdate();
			}
			this.state.activeSession.status = "ended";
			this.state.activeSession.endedAt = now;
			this.upsertStreamRecord(this.state.activeSession);
		}

		const suffix = cleanLiveId || String(this.state.streamHistory.length + 1);
		const session: PeachStreamSession = {
			id: `stream_${now}_${suffix}`,
			liveId: cleanLiveId,
			startedAt: now,
			endedAt: null,
			date: this.state.currentDate,
			peachCount: 0,
			giftEvents: 0,
			targetAtStart: this.state.config.target,
			status: "live"
		};
		this.state.activeSession = session;
		this.state.sessionContributors = {};
		this.state.updatedAt = now;
		this.upsertStreamRecord(session);
		this.persistState();
		return this.emitUpdate();
	}

	public endStreamSession(liveId?: string): PeachGoalSnapshot {
		const now = this.nowFn();
		if(this.rolloverIfNeeded(now)) this.persistState();
		if (!this.state.activeSession || this.state.activeSession.status !== "live") {
			return this.buildSnapshot();
		}
		const cleanLiveId = typeof liveId === "string" ? liveId.trim() : "";
		if (
			cleanLiveId &&
			this.state.activeSession.liveId &&
			this.state.activeSession.liveId !== cleanLiveId
		) {
			return this.buildSnapshot();
		}
		this.state.activeSession.status = "ended";
		this.state.activeSession.endedAt = now;
		this.upsertStreamRecord(this.state.activeSession);
		this.state.activeSession = null;
		this.state.sessionContributors = {};
		this.state.updatedAt = now;
		this.persistState();
		return this.emitUpdate();
	}
}

