import assert from "assert";
import fs from "fs";
import os from "os";
import path from "path";

import PeachGoal, {
	PeachGoalCore,
	PeachGoalSnapshot,
	extractLiveIdPayload,
	extractTotalPayload,
	formatLocalDate
} from "../../src/electron_nodejs/utils/peachGoal";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { test } = require("node:test");

function createTempPaths() {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "peach-goal-test-"));
	return {
		dir,
		dataFilePath: path.join(dir, "peach-goal.json"),
		historyFilePath: path.join(dir, "peach-history.json"),
		cleanup: () => fs.rmSync(dir, { recursive: true, force: true })
	};
}

test("initializes defaults and persists peach-goal.json", () => {
	const tmp = createTempPaths();
	try {
		const fixedNow = new Date(2026, 11, 10, 14, 0, 0).getTime();
		const goal = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => fixedNow
		});
		const snap = goal.getSnapshot();
		assert.equal(snap.date, "2026-12-10");
		assert.equal(snap.todayTotal, 0);
		assert.equal(snap.target, 520);
		assert.equal(snap.reached, false);
		assert.equal(snap.config.title, "今日投桃目标");
		assert.equal(fs.existsSync(tmp.dataFilePath), true);
	} finally {
		tmp.cleanup();
	}
});

test("seeds today and past daily history from existing peach-history.json", () => {
	const tmp = createTempPaths();
	try {
		const day1 = new Date(2026, 11, 9, 21, 0, 0).getTime();
		const day2 = new Date(2026, 11, 10, 10, 30, 0).getTime();
		fs.writeFileSync(
			tmp.historyFilePath,
			JSON.stringify([
				{
					capturedAt: day2,
					sendTime: day2,
					peachCount: 12,
					dedupKey: "real-1"
				},
				{
					capturedAt: day2,
					sendTime: day2,
					peachCount: 99,
					dedupKey: "test:fake"
				},
				{
					capturedAt: day1,
					sendTime: day1,
					peachCount: 66,
					dedupKey: "real-2"
				}
			]),
			"utf8"
		);

		const goal = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => day2
		});
		const snap = goal.getSnapshot();
		assert.equal(snap.todayRealCount, 12);
		assert.equal(snap.todayTotal, 12);
		assert.equal(snap.todayGiftEvents, 1);
		const yesterday = snap.dailyHistory.find(d => d.date === "2026-12-09");
		assert.ok(yesterday);
		assert.equal(yesterday ? yesterday.total : -1, 66);
	} finally {
		tmp.cleanup();
	}
});

test("supports custom goal config, manual overrides, and reset without breaking accumulation", () => {
	const tmp = createTempPaths();
	try {
		const updates: PeachGoalSnapshot[] = [];
		const now = new Date(2026, 11, 10, 15, 0, 0).getTime();
		const goal = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => now,
			onUpdate: s => updates.push(s)
		});

		goal.updateConfig({
			target: 100,
			title: "周四冲100桃",
			barColor: "#ff9f43",
			showPercent: false
		});
		goal.recordPeach(15, now);
		assert.equal(goal.getSnapshot().todayTotal, 15);

		goal.setTodayTotal(80);
		assert.equal(goal.getSnapshot().todayTotal, 80);

		goal.recordPeach(25, now);
		const reachedSnap = goal.getSnapshot();
		assert.equal(reachedSnap.todayTotal, 105);
		assert.equal(reachedSnap.todayRealCount, 40);
		assert.equal(reachedSnap.progressPercent, 100);
		assert.equal(reachedSnap.reached, true);
		assert.equal(reachedSnap.config.title, "周四冲100桃");
		assert.equal(reachedSnap.config.showPercent, false);

		goal.resetTodayTotal();
		assert.equal(goal.getSnapshot().todayTotal, 0);

		goal.recordPeach(7, now);
		assert.equal(goal.getSnapshot().todayTotal, 7);
		assert.equal(goal.getSnapshot().reached, false);
		assert.ok(updates.length >= 4);
	} finally {
		tmp.cleanup();
	}
});

test("rolls over daily totals at local midnight while preserving live stream session count", () => {
	const tmp = createTempPaths();
	try {
		let now = new Date(2026, 11, 10, 23, 55, 0).getTime();
		const goal = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => now
		});

		goal.startStreamSession("live-midnight");
		goal.recordPeach(30, now);
		assert.equal(goal.getSnapshot().todayTotal, 30);
		assert.equal(goal.getSnapshot().activeSession?.peachCount, 30);

		now = new Date(2026, 11, 11, 0, 5, 0).getTime();
		const rolled = goal.checkDailyRollover();
		assert.equal(rolled, true);

		goal.recordPeach(20, now);
		const snap = goal.getSnapshot();
		assert.equal(snap.date, formatLocalDate(now));
		assert.equal(snap.todayTotal, 20);
		assert.equal(snap.activeSession?.peachCount, 50);

		const dec10 = snap.dailyHistory.find(d => d.date === "2026-12-10");
		const dec11 = snap.dailyHistory.find(d => d.date === "2026-12-11");
		assert.equal(dec10?.total, 30);
		assert.equal(dec11?.total, 20);
	} finally {
		tmp.cleanup();
	}
});

test("handles idempotent stream reconnects, multiple sessions, and disk persistence", () => {
	const tmp = createTempPaths();
	try {
		let now = new Date(2026, 11, 10, 18, 0, 0).getTime();
		const goal = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => now
		});

		goal.startStreamSession("room-A");
		goal.recordPeach(10, now);
		// Reconnect with same liveId must not create a duplicate session
		goal.startStreamSession("room-A");
		assert.equal(goal.getSnapshot().streamHistory.length, 1);
		goal.recordPeach(5, now);

		now += 600_000;
		goal.endStreamSession("room-A");
		assert.equal(goal.getSnapshot().activeSession, null);
		assert.equal(goal.getSnapshot().streamHistory[0].status, "ended");
		assert.equal(goal.getSnapshot().streamHistory[0].peachCount, 15);

		now += 3600_000;
		goal.startStreamSession("room-B");
		goal.recordPeach(40, now);

		// Reload from disk
		const reloaded = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => now
		});
		const snap = reloaded.getSnapshot();
		assert.equal(snap.todayTotal, 55);
		assert.equal(snap.activeSession?.liveId, "room-B");
		assert.equal(snap.activeSession?.peachCount, 40);
		assert.equal(snap.streamHistory.length, 2);
		assert.equal(snap.streamHistory[0].liveId, "room-B");
		assert.equal(snap.streamHistory[1].liveId, "room-A");
	} finally {
		tmp.cleanup();
	}
});

test("extracts JSON-stringified and raw IPC payloads accurately", () => {
	assert.equal(extractLiveIdPayload(JSON.stringify({ liveId: "abc-123" })), "abc-123");
	assert.equal(extractLiveIdPayload(JSON.stringify({ liveId: "" })), "");
	assert.equal(extractLiveIdPayload("raw-live-456"), "raw-live-456");
	assert.equal(extractLiveIdPayload({ liveId: " obj-789 " }), "obj-789");
	assert.equal(extractTotalPayload(JSON.stringify({ total: 250 })), 250);
	assert.equal(extractTotalPayload(88), 88);
	assert.equal(extractTotalPayload("120"), 120);
	assert.ok(Number.isNaN(extractTotalPayload("invalid-number")));
});

test("ignores pre-stream peach timestamps for live session count and closes stale sessions on reload", () => {
	const tmp = createTempPaths();
	try {
		const tStart = new Date(2026, 11, 10, 20, 0, 0).getTime();
		const goal = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => tStart
		});
		goal.startStreamSession("room-live");
		// Notification from 1 hour before stream start counts toward daily total, not this live session
		goal.recordPeach(10, tStart - 3600_000);
		assert.equal(goal.getSnapshot().todayTotal, 10);
		assert.equal(goal.getSnapshot().activeSession?.peachCount, 0);

		// Inject orphaned "live" entry in history and test >12h stale reload cleanup
		const persisted = JSON.parse(fs.readFileSync(tmp.dataFilePath, "utf8"));
		persisted.streamHistory.push({
			id: "orphan-live",
			liveId: "room-orphan",
			startedAt: tStart - 2 * 3600_000,
			endedAt: null,
			date: "2026-12-10",
			peachCount: 5,
			giftEvents: 1,
			targetAtStart: 520,
			status: "live"
		});
		fs.writeFileSync(tmp.dataFilePath, JSON.stringify(persisted, null, 2), "utf8");

		const thirteenHoursLater = tStart + 13 * 3600_000;
		const reloaded = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => thirteenHoursLater
		});
		const snap = reloaded.getSnapshot();
		assert.equal(snap.activeSession, null);
		assert.ok(snap.streamHistory.every(item => item.status === "ended"));
	} finally {
		tmp.cleanup();
	}
});

test("getSnapshot crossing midnight emits update once without recursion and stop() cleans SSE clients", () => {
	const tmp = createTempPaths();
	try {
		let now = new Date(2026, 11, 10, 23, 59, 0).getTime();
		let updateCount = 0;
		const goal = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => now,
			onUpdate: () => {
				updateCount += 1;
			}
		});
		goal.recordPeach(18, now);
		const countBeforeRollover = updateCount;

		now = new Date(2026, 11, 11, 0, 1, 0).getTime();
		const snap = goal.getSnapshot();
		assert.equal(snap.todayTotal, 0);
		assert.equal(updateCount, countBeforeRollover + 1);
	} finally {
		tmp.cleanup();
	}

	const written: string[] = [];
	let ended = false;
	const reqListeners: Record<string, () => void> = {};
	const req = {
		on: (ev: string, fn: () => void) => {
			reqListeners[ev] = fn;
		}
	};
	const res = {
		writableEnded: false,
		setHeader: () => undefined,
		write: (chunk: string) => {
			written.push(chunk);
			return true;
		},
		end: () => {
			ended = true;
			res.writableEnded = true;
		},
		on: () => undefined
	};
	PeachGoal.addSseClient(req, res);
	assert.ok(written.length >= 1);
	assert.ok(written[0].startsWith("data: "));
	PeachGoal.stop();
	assert.equal(ended, true);
});

test("tracks todayTop & sessionTop contributor leaderboards, tie-breaking, rollover & session isolation", () => {
	const tmp = createTempPaths();
	try {
		let now = new Date(2026, 11, 10, 22, 0, 0).getTime();
		const goal = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => now
		});

		goal.startStreamSession("live-lb-1");
		// Boss A sends 66 then 10 (total 76)
		goal.recordPeach(66, now, { userId: 1001, nickname: "老板A", avatar: "https://a1.png" });
		goal.recordPeach(10, now + 5000, { userId: 1001, nickname: "老板A新昵称", avatar: "https://a2.png" });
		// Boss B sends 76 before Boss A reaches 76 (latest timestamp of B is later? No, B sends 76 at now+1000)
		// Wait: Boss A's lastSendTime = now+5000, Boss B's lastSendTime = now+1000 -> equal 76 breaks tie by earlier lastSendTime (B first)
		goal.recordPeach(76, now + 1000, { userId: 1002, nickname: "老板B", avatar: "https://b1.png" });
		// Boss C sends 233 -> undisputed #1
		goal.recordPeach(233, now + 2000, { userId: 1003, nickname: "老板C", avatar: "https://c1.png" });
		// Boss D sends 10
		goal.recordPeach(10, now + 3000, { userId: 1004, nickname: "老板D", avatar: "" });

		let snap = goal.getSnapshot();
		assert.deepStrictEqual(
			snap.todayTop.map(u => u.userId),
			[1003, 1002, 1001, 1004]
		);
		assert.strictEqual(snap.todayTop[0].peachCount, 233);
		assert.strictEqual(snap.todayTop[2].nickname, "老板A新昵称");
		assert.strictEqual(snap.todayTop[2].avatar, "https://a2.png");
		assert.strictEqual(snap.todayTop[2].giftEvents, 2);
		assert.deepStrictEqual(
			snap.sessionTop.map(u => u.userId),
			[1003, 1002, 1001, 1004]
		);

		// Reconnecting with same liveId preserves sessionTop
		goal.startStreamSession("live-lb-1");
		assert.strictEqual(goal.getSnapshot().sessionTop.length, 4);

		// Midnight rollover clears todayTop while keeping live sessionTop intact
		now = new Date(2026, 11, 11, 0, 2, 0).getTime();
		goal.checkDailyRollover();
		snap = goal.getSnapshot();
		assert.strictEqual(snap.todayTop.length, 0);
		assert.strictEqual(snap.sessionTop.length, 4);

		// Ending and starting new live resets sessionTop cleanly
		goal.endStreamSession("live-lb-1");
		assert.strictEqual(goal.getSnapshot().sessionTop.length, 0);
		goal.startStreamSession("live-lb-2");
		goal.recordPeach(520, now + 1000, { userId: 2001, nickname: "新场榜一" });
		snap = goal.getSnapshot();
		assert.strictEqual(snap.sessionTop[0].userId, 2001);
		assert.strictEqual(snap.todayTop[0].userId, 2001);
	} finally {
		tmp.cleanup();
	}
});

test("seeds todayTop leaderboard from existing peach-history.json", () => {
	const tmp = createTempPaths();
	try {
		const todayTs = new Date(2026, 11, 10, 14, 0, 0).getTime();
		fs.writeFileSync(
			tmp.historyFilePath,
			JSON.stringify([
				{
					capturedAt: todayTs,
					sendTime: todayTs,
					peachCount: 66,
					senderUserId: 88,
					senderNickname: "桃子大佬",
					senderAvatar: "https://avatar/88.png",
					dedupKey: "real-lb-1"
				},
				{
					capturedAt: todayTs + 1000,
					sendTime: todayTs + 1000,
					peachCount: 10,
					senderUserId: 88,
					senderNickname: "桃子大佬",
					senderAvatar: "https://avatar/88.png",
					dedupKey: "real-lb-2"
				}
			]),
			"utf8"
		);

		const goal = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => todayTs + 2000
		});
		const snap = goal.getSnapshot();
		assert.strictEqual(snap.todayTop.length, 1);
		assert.strictEqual(snap.todayTop[0].userId, 88);
		assert.strictEqual(snap.todayTop[0].peachCount, 76);
		assert.strictEqual(snap.todayTop[0].giftEvents, 2);
	} finally {
		tmp.cleanup();
	}
});

test("supports configuring single/dual leaderboard mode and 60s default rotation interval", () => {
	const tmp = createTempPaths();
	try {
		const now = new Date(2026, 11, 11, 21, 0, 0).getTime();
		const goal = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => now
		});

		assert.strictEqual(goal.getSnapshot().config.leaderboardMode, "both");
		assert.strictEqual(goal.getSnapshot().config.leaderboardIntervalSec, 60);

		goal.updateConfig({ leaderboardMode: "today", leaderboardIntervalSec: 120 });
		assert.strictEqual(goal.getSnapshot().config.leaderboardMode, "today");
		assert.strictEqual(goal.getSnapshot().config.leaderboardIntervalSec, 120);

		goal.updateConfig({ leaderboardMode: "session", leaderboardIntervalSec: 2 });
		assert.strictEqual(goal.getSnapshot().config.leaderboardMode, "session");
		assert.strictEqual(goal.getSnapshot().config.leaderboardIntervalSec, 5);

		goal.updateConfig({
			leaderboardMode: "auto" as any,
			leaderboardIntervalSec: 9999
		});
		assert.strictEqual(goal.getSnapshot().config.leaderboardMode, "both");
		assert.strictEqual(goal.getSnapshot().config.leaderboardIntervalSec, 600);

		const reloaded = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => now
		});
		assert.strictEqual(reloaded.getSnapshot().config.leaderboardMode, "both");
		assert.strictEqual(reloaded.getSnapshot().config.leaderboardIntervalSec, 600);
	} finally {
		tmp.cleanup();
	}
});

test("resetTodayTotal clears todayTop leaderboard while manual setTodayTotal preserves contributors", () => {
	const tmp = createTempPaths();
	try {
		const now = new Date(2026, 11, 11, 21, 30, 0).getTime();
		const goal = new PeachGoalCore({
			dataFilePath: tmp.dataFilePath,
			historyFilePath: tmp.historyFilePath,
			now: () => now
		});

		goal.recordPeach(10, now, { userId: 101, nickname: "测试老板A" });
		goal.recordPeach(66, now + 1000, { userId: 102, nickname: "测试老板B" });
		assert.strictEqual(goal.getSnapshot().todayTotal, 76);
		assert.strictEqual(goal.getSnapshot().todayTop.length, 2);

		// Manual calibration should preserve contributors
		const calibrated = goal.setTodayTotal(50);
		assert.strictEqual(calibrated.todayTotal, 50);
		assert.strictEqual(calibrated.todayTop.length, 2);

		// Reset today should zero todayTotal AND clear todayTop leaderboard
		const resetSnap = goal.resetTodayTotal();
		assert.strictEqual(resetSnap.todayTotal, 0);
		assert.strictEqual(resetSnap.todayTop.length, 0);
		assert.strictEqual(resetSnap.dailyHistory[0].total, 0);

		// Subsequent real gift starts a clean leaderboard
		const afterSnap = goal.recordPeach(20, now + 2000, { userId: 103, nickname: "新老板C" });
		assert.strictEqual(afterSnap.todayTotal, 20);
		assert.strictEqual(afterSnap.todayTop.length, 1);
		assert.strictEqual(afterSnap.todayTop[0].nickname, "新老板C");
	} finally {
		tmp.cleanup();
	}
});
