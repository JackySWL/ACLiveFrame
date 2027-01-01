import assert from "assert";
import fs from "fs";
import path from "path";
import {
	clampMaxPinCount,
	upsertPinnedPanel,
	removePinnedPanel,
	computeSuperChatElapsedRatio
} from "../../src/electron_browser/components/superChat/utils/pinQueue";
import {
	PEACH_SC_THEMES,
	buildPeachPresetRules
} from "../../src/electron_browser/components/superChat/utils/peachThemes";
import {
	isHomepagePeach,
	getPeachDanmakuTier,
	getPeachIconByCount
} from "../../src/electron_browser/util_function/peachTier";
import {
	computePeachGoalLayout,
	formatLayoutModeLabel
} from "../../src/electron_browser/util_function/peachGoalLayout";
import {
	SKIN_PACKS,
	SKIN_SC_THEMES,
	buildSuperChatRulesFromSkin,
	buildDanmakuStyleFromSkin
} from "../../src/electron_browser/util_function/skinPacks";
import {
	isLightColor,
	createDefaultPeachLeaderboardStyle,
	resolvePeachLeaderboardTheme
} from "../../src/electron_browser/util_function/peachLeaderboardTheme";
import { position } from "../../src/electron_browser/components/danmakuFlow/utils/styleGetter";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { describe, it } = require("node:test");

describe("SuperChat Multi-Pin Queue & Peach 4-Tier Helpers", () => {
	it("1. clamps maxPinCount to 1..5 with default 2", () => {
		assert.strictEqual(clampMaxPinCount(undefined), 2);
		assert.strictEqual(clampMaxPinCount("invalid"), 2);
		assert.strictEqual(clampMaxPinCount(0), 1);
		assert.strictEqual(clampMaxPinCount(1), 1);
		assert.strictEqual(clampMaxPinCount(3.9), 3);
		assert.strictEqual(clampMaxPinCount(9), 5);
	});

	it("2. displays multiple pinned bosses simultaneously and evicts oldest top card when full", () => {
		const bossA = { uid: 101, nickName: "老板A", content: "加油" };
		const bossB = { uid: 102, nickName: "老板B", content: "冲鸭" };
		const bossC = { uid: 103, nickName: "老板C", content: "排面" };

		let panels = upsertPinnedPanel([], bossA, 2, true);
		assert.deepStrictEqual(panels.map(p => p.uid), [101]);

		panels = upsertPinnedPanel(panels, bossB, 2, true);
		assert.deepStrictEqual(panels.map(p => p.uid), [101, 102]);

		// Boss C arrives -> oldest top card (bossA) is evicted, [bossB, bossC] remain
		panels = upsertPinnedPanel(panels, bossC, 2, true);
		assert.deepStrictEqual(panels.map(p => p.uid), [102, 103]);

		// Updating bossB in place (chat / combo) keeps both pinned in order without duplicating
		const bossBUpdated = { uid: 102, nickName: "老板B", content: "新留言内容" };
		panels = upsertPinnedPanel(panels, bossBUpdated, 2, false);
		assert.deepStrictEqual(panels.map(p => p.uid), [102, 103]);
		assert.strictEqual(panels[0].content, "新留言内容");

		// Re-pinning bumped bossA brings bossA in and evicts oldest top (bossB)
		panels = upsertPinnedPanel(panels, bossA, 2, false);
		assert.deepStrictEqual(panels.map(p => p.uid), [103, 101]);
	});

	it("3. removes expired pinned boss and backfills active unpinned boss without exceeding limit", () => {
		const now = 100000;
		const bossA = { uid: 1, listEndTime: now + 60000 };
		const bossB = { uid: 2, listEndTime: now + 30000 };
		const bossC = { uid: 3, listEndTime: now + 90000 };
		const expiredBoss = { uid: 4, listEndTime: now - 1000 };

		const allActive = [expiredBoss, bossA, bossB, bossC];
		const panels = [bossB, bossC];

		const next = removePinnedPanel(panels, allActive, 2, 2, now);
		assert.deepStrictEqual(next.map(p => p.uid), [1, 3]);
	});

	it("4. provides 4 progressive SuperChat peach preset themes & descending rules", () => {
		assert.strictEqual(PEACH_SC_THEMES.length, 4);
		const rules = buildPeachPresetRules();
		assert.deepStrictEqual(
			rules.map(r => r.triggerValue),
			[520, 233, 66, 10]
		);
		assert.ok(rules[0].listDuration >= rules[1].listDuration);
		assert.ok(rules[1].listDuration >= rules[2].listDuration);
		assert.ok(rules[2].listDuration >= rules[3].listDuration);
		assert.ok(rules[0].theme.background.backgroundColor.includes("linear-gradient"));
		assert.strictEqual(rules[0].theme.background.backgroundType, 1);
		assert.strictEqual(rules[0].theme.background.backgroundDynamic, "peachSupreme");
	});

	it("5. maps peach counts to tiers 1..4 and ignores non-peach gifts", () => {
		assert.strictEqual(getPeachDanmakuTier({ type: 1000, data: {} }), 0);
		assert.strictEqual(
			getPeachDanmakuTier({
				type: 1005,
				data: { count: 10, giftDetail: { giftID: 123 } }
			}),
			0
		);
		assert.strictEqual(
			getPeachDanmakuTier({
				type: 1005,
				peachSource: "homepage_gift_message",
				peachTier: 1,
				data: { count: 10, giftDetail: { giftID: 999001 } }
			}),
			1
		);
		assert.strictEqual(
			getPeachDanmakuTier({
				type: 1005,
				peachSource: "homepage_gift_message",
				data: { count: 66, giftDetail: { giftID: 999001 } }
			}),
			2
		);
		assert.strictEqual(
			getPeachDanmakuTier({
				type: 1005,
				peachSource: "homepage_gift_message",
				data: { count: 233, giftDetail: { giftID: 999001 } }
			}),
			3
		);
		assert.strictEqual(
			getPeachDanmakuTier({
				type: 1005,
				peachSource: "homepage_gift_message",
				data: { count: 520, giftDetail: { giftID: 999001 } }
			}),
			4
		);
		assert.strictEqual(getPeachIconByCount(10), "/imgs/common/peach-tier1.png");
		assert.strictEqual(getPeachIconByCount(66), "/imgs/common/peach-tier2.png");
		assert.strictEqual(getPeachIconByCount(233), "/imgs/common/peach-tier3.png");
		assert.strictEqual(getPeachIconByCount(520), "/imgs/common/peach-tier4.png");
	});

	it("6. identifies homepage peaches and dynamically upgrades tier when combo count grows", () => {
		const regularGift = {
			type: 1005,
			data: { count: 10, giftDetail: { giftID: 123 } }
		};
		assert.strictEqual(isHomepagePeach(regularGift), false);

		const peach: any = {
			type: 1005,
			peachSource: "homepage_gift_message",
			peachTier: 1,
			count: 10,
			data: {
				count: 10,
				giftDetail: { giftID: 999001 }
			}
		};
		assert.strictEqual(isHomepagePeach(peach), true);
		assert.strictEqual(getPeachDanmakuTier(peach), 1);

		// Simulate combineGift updating gift.count before/without updating explicit peachTier
		peach.count = 76;
		assert.strictEqual(getPeachDanmakuTier(peach), 2);

		peach.count = 250;
		assert.strictEqual(getPeachDanmakuTier(peach), 3);

		peach.count = 520;
		assert.strictEqual(getPeachDanmakuTier(peach), 4);
	});

	it("7. selects adaptive 3-mode Peach Goal layout and harmonious typography across aspect ratios", () => {
		const strip = computePeachGoalLayout(600, 58);
		assert.strictEqual(strip.mode, "strip");
		assert.strictEqual(formatLayoutModeLabel(strip.mode), "单行横条");
		assert.ok(strip.countSize > strip.titleSize);
		assert.ok(strip.titleSize > strip.subSize);

		const standard = computePeachGoalLayout(460, 98);
		assert.strictEqual(standard.mode, "standard");
		assert.strictEqual(formatLayoutModeLabel(standard.mode), "经典双行");
		assert.ok(standard.countSize > standard.titleSize);
		assert.ok(standard.titleSize > standard.subSize);

		const stacked = computePeachGoalLayout(230, 180);
		assert.strictEqual(stacked.mode, "stacked");
		assert.strictEqual(formatLayoutModeLabel(stacked.mode), "竖版/方卡");
		assert.ok(stacked.countSize > stacked.titleSize);
		assert.ok(stacked.titleSize > stacked.subSize);

		const square = computePeachGoalLayout(260, 260);
		assert.strictEqual(square.mode, "stacked");
		assert.ok(square.countSize > square.titleSize);
	});

	it("8. provides 8 standard and 3 Encore skin packs that build valid SC rules and danmaku styles without mutating base", () => {
		assert.strictEqual(SKIN_PACKS.length, 11);
		assert.deepStrictEqual(SKIN_PACKS.slice(0,4).map(s=>s.id), ["sakura-glass","cyber-neon","cream-sweet","obsidian-gold"]);
		assert.deepStrictEqual(SKIN_PACKS.slice(4).map(s=>!!s.motion), [true, true, true, true, true, true, true]);
		assert.strictEqual(SKIN_SC_THEMES.length, 44);

		const themeIdSet = new Set(SKIN_SC_THEMES.map(t => t.id));
		for (const pack of SKIN_PACKS) {
			const rules = buildSuperChatRulesFromSkin(pack.id);
			assert.deepStrictEqual(
				rules.map(r => r.triggerValue),
				[520, 233, 66, 10]
			);
			assert.ok(themeIdSet.has(rules[0].themeID));
			assert.ok(rules[0].listDuration >= rules[1].listDuration);
			assert.ok(rules[1].listDuration >= rules[2].listDuration);
			assert.ok(rules[2].listDuration >= rules[3].listDuration);
		}

		const baseStyle = {
			1000: {
				name: "评论",
				code: 1000,
				widgets: [
					{
						id: "w-nick",
						labelEn: "nickName",
						value: { style: { color: "#111", font: "/fonts/old.ttf", textShadowWidth: 1, textShadowColor: "#000" } }
					},
					{
						id: "w-content",
						labelEn: "content",
						value: { style: { color: "#222", font: "/fonts/old.ttf", textShadowWidth: 1, textShadowColor: "#000" } }
					},
					{
						id: "w-bg",
						labelEn: "mainBlock",
						value: { style: { backgroundColor: "transparent", borderRadius: 0, borderWidth: 0, borderColor: "#000" } }
					}
				]
			},
			1005: {
				label: "礼物",
				code: 1005,
				widgets: [
					{ id: "w-avatar", labelEn: "avatar", value: { style: { borderColor: "#000" } } },
					{ id: "w-pill", labelEn: "normalBlock", value: { style: { width: -100, backgroundColor: "#000", borderRadius: 44 } } },
					{ id: "w-pic", labelEn: "giftBlock", value: { config: { type: "picture" }, style: { width: 80, height: 80, position: "absolute", right: 0 } } }
				]
			}
		};

		const cyber = buildDanmakuStyleFromSkin("cyber-neon", baseStyle);
		// Must not mutate original fixture
		assert.strictEqual(baseStyle["1000"].widgets[0].value.style.color, "#111");
		// Preserves widget IDs & applies curated cyber colors
		assert.strictEqual(cyber["1000"].widgets[0].id, "w-nick");
		assert.strictEqual(cyber["1000"].widgets[0].value.style.color, "#38f9ff");
		assert.strictEqual(cyber["1000"].widgets[2].value.style.borderRadius, 14);
		assert.ok(
			cyber["1005"].widgets[1].value.style.backgroundColor.includes("linear-gradient")
		);
		assert.strictEqual(cyber["1005"].widgets[2].value.style.top, 0);
	});

	it("9. computes SuperChat elapsed progress ratio accurately across 0%..100% and bounds", () => {
		const start = 100000;
		const duration = 60000;
		const end = start + duration;

		assert.strictEqual(computeSuperChatElapsedRatio(end, duration, start), 0);
		assert.strictEqual(computeSuperChatElapsedRatio(end, duration, start + 15000), 0.25);
		assert.strictEqual(computeSuperChatElapsedRatio(end, duration, start + 30000), 0.5);
		assert.strictEqual(computeSuperChatElapsedRatio(end, duration, start + 45000), 0.75);
		assert.strictEqual(computeSuperChatElapsedRatio(end, duration, end), 1);
		assert.strictEqual(computeSuperChatElapsedRatio(end, duration, end + 5000), 1);
		assert.strictEqual(computeSuperChatElapsedRatio(end, duration, start - 5000), 0);
		assert.strictEqual(computeSuperChatElapsedRatio(end, 0, start), 1);
	});

	it("10. shares danmaku theme with Peach Leaderboard by default and supports custom/query overrides", () => {
		// 1. Empty / unskinned style falls back to default obsidian-rose theme
		const emptyResolved = resolvePeachLeaderboardTheme(null);
		assert.strictEqual(emptyResolved.source, "default");
		assert.strictEqual(emptyResolved.isLight, false);

		// 2. Curated skin packs drive peach leaderboard appearance automatically (followDanmakuTheme: true)
		const base1000 = {
			1000: {
				code: 1000,
				widgets: [
					{ labelEn: "mainBlock", value: { style: { backgroundColor: "transparent", borderRadius: 0 } } },
					{ labelEn: "nickName", value: { style: { color: "#000", font: "" } } },
					{ labelEn: "content", value: { style: { color: "#fff", font: "" } } }
				]
			}
		};
		const sakuraStyle = buildDanmakuStyleFromSkin("sakura-glass", base1000);
		const sakuraTheme = resolvePeachLeaderboardTheme(sakuraStyle);
		assert.strictEqual(sakuraTheme.source, "danmaku");
		assert.strictEqual(sakuraTheme.isLight, false);
		assert.strictEqual(sakuraTheme.backgroundColor, "rgba(36, 18, 34, 0.74)");
		assert.strictEqual(sakuraTheme.accentColor, "#ffb7d5");

		const creamStyle = buildDanmakuStyleFromSkin("cream-sweet", base1000);
		const creamTheme = resolvePeachLeaderboardTheme(creamStyle);
		assert.strictEqual(creamTheme.source, "danmaku");
		assert.strictEqual(creamTheme.isLight, true);
		assert.strictEqual(isLightColor("rgba(255, 249, 240, 0.92)"), true);
		assert.strictEqual(creamTheme.textColor, "#4a3228");

		// 3. Explicit custom override when followDanmakuTheme is false
		const customContainer = {
			...sakuraStyle,
			peachLeaderboard: {
				...createDefaultPeachLeaderboardStyle(),
				followDanmakuTheme: false,
				backgroundColor: "#112233",
				borderColor: "#44aaff",
				borderWidth: 2,
				borderRadius: 18,
				textColor: "#f8fafc",
				accentColor: "#38bdf8"
			}
		};
		const customTheme = resolvePeachLeaderboardTheme(customContainer);
		assert.strictEqual(customTheme.source, "custom");
		assert.strictEqual(customTheme.backgroundColor, "#112233");
		assert.strictEqual(customTheme.borderWidth, 2);
		assert.strictEqual(customTheme.borderRadius, 18);

		// 4. URL query ?theme=transparent takes precedence for OBS quick overrides
		const queryTheme = resolvePeachLeaderboardTheme(customContainer, "transparent");
		assert.strictEqual(queryTheme.source, "query");
		assert.strictEqual(queryTheme.isTransparent, true);
	});

	it("11. uses warm readable creamDream background instead of white-bg spring in cream-sweet 233 SC preset", () => {
		const creamTier3 = SKIN_SC_THEMES.find(theme => theme.id === "skin_cream_3");
		assert.ok(creamTier3, "skin_cream_3 preset must exist");
		assert.strictEqual(creamTier3?.value.background.backgroundDynamic, "creamDream");
		for (const theme of SKIN_SC_THEMES) {
			assert.notStrictEqual(
				theme.value.background.backgroundDynamic,
				"spring",
				`${theme.id} should never use white-washout spring background`
			);
		}
	});

	it("12. hardens position() CSS helper and web.json 1005 gift picture top/zIndex anchoring", () => {
		const zeroPos = position({ position: "absolute", right: 0, top: 0 });
		assert.strictEqual(zeroPos.right, "0px");
		assert.strictEqual(zeroPos.top, "0px");

		const sanitizedPos = position({
			position: "absolute",
			right: 0,
			top: null,
			bottom: "",
			left: "auto"
		});
		assert.strictEqual(sanitizedPos.right, "0px");
		assert.strictEqual("top" in sanitizedPos, false);
		assert.strictEqual("bottom" in sanitizedPos, false);
		assert.strictEqual("left" in sanitizedPos, false);

		const mixedPos = position({ position: "absolute", left: 90, top: -50 });
		assert.strictEqual(mixedPos.left, "90px");
		assert.strictEqual(mixedPos.top, "50%");

		const candidatePaths = [
			path.resolve(process.cwd(), "public/styles/web.json"),
			path.resolve(__dirname, "../../../public/styles/web.json")
		];
		const webStylePath = candidatePaths.find(p => fs.existsSync(p));
		assert.ok(webStylePath, "public/styles/web.json must be locatable");
		const webStyle = JSON.parse(fs.readFileSync(webStylePath as string, "utf8"));
		const giftWidgets = webStyle["1005"]?.widgets || [];
		const pictureWidget = giftWidgets.find(
			(w: any) => w?.id === "276946" || (w?.labelEn === "giftBlock" && w?.value?.config?.type === "picture")
		);
		assert.ok(pictureWidget, "web.json must include 1005 gift picture widget");
		assert.strictEqual(pictureWidget.value.style.position, "absolute");
		assert.strictEqual(pictureWidget.value.style.right, 0);
		assert.strictEqual(pictureWidget.value.style.top, 0);
		assert.strictEqual(pictureWidget.value.style.zIndex, 3);
	});
});
