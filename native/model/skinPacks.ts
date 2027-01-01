type SuperChatBlockSetting = {triggerValue: number; listDuration: number; themeID:string; theme:any};
import { PeachSuperChatThemePreset } from "./peachThemes";
import { createDefaultPeachLeaderboardStyle } from "./peachLeaderboardTheme";

export type SkinPackId =
	| "sakura-glass"
	| "cyber-neon"
	| "cream-sweet"
	| "obsidian-gold"
	| "snowy-cabin"
	| "lucky-lamb"
	| "star-whale"
	| "hanabi-night"
  | "encore-pop" | "encore-bit" | "encore-moon";

export interface SkinPackMeta {
	id: SkinPackId;
	name: string;
	tagline: string;
	badge: string;
	motion?: boolean;
	illustrated?: boolean;
  encore?: boolean;
	accentColor: string;
	previewBg: string;
	previewBorder: string;
	previewNick: string;
	previewText: string;
	font: string;
	textShadowWidth: number;
	textShadowColor: string;
	giftPillGradient: string;
	giftAvatarBorder: string;
	giftTextColor: string;
	giftNickColor: string;
}

export const SKIN_PACKS: SkinPackMeta[] = [
	{
		id: "sakura-glass",
		name: "樱花二次元玻璃",
		tagline: "粉白半透毛玻璃 · 柔和二次元宅舞/杂谈首选",
		badge: "热门",
		accentColor: "#ff7eb6",
		previewBg: "rgba(36, 18, 34, 0.74)",
		previewBorder: "rgba(255, 183, 213, 0.65)",
		previewNick: "#ffb7d5",
		previewText: "#ffffff",
		font: "/fonts/站酷快乐体.ttf",
		textShadowWidth: 1,
		textShadowColor: "rgba(38, 12, 28, 0.9)",
		giftPillGradient:
			"linear-gradient(127deg, rgba(255, 117, 159, 0.94) 0%, rgba(255, 179, 209, 0.94) 100%)",
		giftAvatarBorder: "#ffd1e3",
		giftTextColor: "#ffffff",
		giftNickColor: "#fff4f8"
	},
	{
		id: "cyber-neon",
		name: "赛博霓虹暗夜",
		tagline: "深空半透霓虹描边 · 电竞/游戏/歌回高燃氛围",
		badge: "高燃",
		accentColor: "#38f9ff",
		previewBg: "rgba(10, 14, 30, 0.84)",
		previewBorder: "rgba(56, 249, 255, 0.65)",
		previewNick: "#38f9ff",
		previewText: "#eefaff",
		font: "/fonts/极影毁片圆.ttf",
		textShadowWidth: 1.1,
		textShadowColor: "rgba(4, 12, 28, 0.95)",
		giftPillGradient:
			"linear-gradient(127deg, rgba(88, 28, 220, 0.95) 0%, rgba(14, 165, 233, 0.95) 100%)",
		giftAvatarBorder: "#38f9ff",
		giftTextColor: "#f0fbff",
		giftNickColor: "#9ef8ff"
	},
	{
		id: "cream-sweet",
		name: "奶油甜品萌系",
		tagline: "暖白奶咖圆角气泡 · 可爱治愈系/亮色背景清晰可读",
		badge: "甜萌",
		accentColor: "#f4a261",
		previewBg: "rgba(255, 249, 240, 0.92)",
		previewBorder: "rgba(244, 162, 97, 0.7)",
		previewNick: "#d95d39",
		previewText: "#4a3228",
		font: "/fonts/站酷快乐体.ttf",
		textShadowWidth: 0,
		textShadowColor: "transparent",
		giftPillGradient:
			"linear-gradient(127deg, rgba(255, 175, 123, 0.95) 0%, rgba(255, 126, 149, 0.95) 100%)",
		giftAvatarBorder: "#fff4e6",
		giftTextColor: "#ffffff",
		giftNickColor: "#fff8f0"
	},
	{
		id: "obsidian-gold",
		name: "黑金奢华大厅",
		tagline: "黑曜石香槟金边框 · 稳重高级感大主播通用",
		badge: "尊享",
		accentColor: "#f5d061",
		previewBg: "rgba(16, 16, 20, 0.86)",
		previewBorder: "rgba(245, 208, 97, 0.72)",
		previewNick: "#f5d061",
		previewText: "#fffdf5",
		font: "/fonts/极影毁片圆.ttf",
		textShadowWidth: 1.1,
		textShadowColor: "#000000",
		giftPillGradient:
			"linear-gradient(127deg, rgba(35, 30, 22, 0.96) 0%, rgba(180, 134, 42, 0.95) 100%)",
		giftAvatarBorder: "#f5d061",
		giftTextColor: "#fffaf0",
		giftNickColor: "#fde68a"
	}
];

const illustrated: SkinPackMeta[] = [
  {
    id: "snowy-cabin", name: "初雪小屋", tagline: "松林飘雪，雪人点头", badge: "动态", motion: true, illustrated: true,
    accentColor: "#8ee8ff", previewBg: "#153958", previewBorder: "#87cbef",
    previewNick: "#97f3ff", previewText: "#f7fcff", font: "", textShadowWidth: 0, textShadowColor: "transparent",
    giftPillGradient: "linear-gradient(112deg, #164561, #185572 61%, #266783)",
    giftAvatarBorder: "#ade8ff", giftTextColor: "#ffffff", giftNickColor: "#ffdf90"
  },
  {
    id: "lucky-lamb", name: "咩咩迎春", tagline: "羊年限定，绒绒小羊拜年", badge: "动态", motion: true, illustrated: true,
    accentColor: "#df445a", previewBg: "#fff4e8", previewBorder: "#f59880",
    previewNick: "#a82543", previewText: "#552735", font: "/fonts/站酷快乐体.ttf", textShadowWidth: 0, textShadowColor: "transparent",
    giftPillGradient: "linear-gradient(111deg, #ffe4bd, #ffd7b1 60%, #ffb899)",
    giftAvatarBorder: "#e86d53", giftTextColor: "#4d2130", giftNickColor: "#95233b"
  },
  {
    id: "star-whale", name: "星鲸漫游", tagline: "鲸鱼划过星河", badge: "动态", motion: true, illustrated: true,
    accentColor: "#65e9ed", previewBg: "#171e4f", previewBorder: "#7785ef",
    previewNick: "#6ff5ea", previewText: "#f6f5ff", font: "/fonts/极影毁片圆.ttf", textShadowWidth: 0, textShadowColor: "transparent",
    giftPillGradient: "linear-gradient(105deg, #35317a, #305192 65%, #245474)",
    giftAvatarBorder: "#98f5fc", giftTextColor: "#fff", giftNickColor: "#ffe59d"
  },
  {
    id: "hanabi-night", name: "花火夏祭", tagline: "灯笼摇曳，花火绽放", badge: "动态", motion: true, illustrated: true,
    accentColor: "#ff9c93", previewBg: "#401e42", previewBorder: "#d7758e",
    previewNick: "#ffc58d", previewText: "#fff2eb", font: "/fonts/站酷快乐体.ttf", textShadowWidth: 0, textShadowColor: "transparent",
    giftPillGradient: "linear-gradient(108deg, #742a53, #9b354e 75%, #883c54)",
    giftAvatarBorder: "#ffd2a0", giftTextColor: "#fff7ef", giftNickColor: "#ffeb96"
  }
];
const encore: SkinPackMeta[] = [
  {
    "id": "encore-pop",
    "name": "莓电返场",
    "tagline": "甜酷 · 霓虹声浪",
    "badge": "甜酷",
    "motion": true,
    "encore": true,
    "accentColor": "#ff65ae",
    "previewBg": "#201629",
    "previewBorder": "#f77bb2",
    "previewNick": "#ff99c8",
    "previewText": "#fff5fc",
    "font": "",
    "textShadowWidth": 0,
    "textShadowColor": "transparent",
    "giftPillGradient": "linear-gradient(108deg,#531936,#7f1b4f 58%,#aa306a)",
    "giftAvatarBorder": "#ff9add",
    "giftTextColor": "#fff5f9",
    "giftNickColor": "#ffe3a8"
  },
  {
    "id": "encore-bit",
    "name": "心跳存档",
    "tagline": "像素 · 星币冒险",
    "badge": "像素",
    "motion": true,
    "encore": true,
    "accentColor": "#48ffc3",
    "previewBg": "#241d4b",
    "previewBorder": "#a393ff",
    "previewNick": "#67fff0",
    "previewText": "#fffaff",
    "font": "",
    "textShadowWidth": 0,
    "textShadowColor": "transparent",
    "giftPillGradient": "linear-gradient(90deg,#423189,#62399c 75%,#382873)",
    "giftAvatarBorder": "#99f7ff",
    "giftTextColor": "#fffde7",
    "giftNickColor": "#ffdf6d"
  },
  {
    "id": "encore-moon",
    "name": "海棠听月",
    "tagline": "国风 · 团扇飞花",
    "badge": "国风",
    "motion": true,
    "encore": true,
    "accentColor": "#c24e60",
    "previewBg": "#fff5e4",
    "previewBorder": "#d6ad68",
    "previewNick": "#a92d48",
    "previewText": "#163d3e",
    "font": "",
    "textShadowWidth": 0,
    "textShadowColor": "transparent",
    "giftPillGradient": "linear-gradient(111deg,#0b4145,#0f5b59 69%,#197368)",
    "giftAvatarBorder": "#f6d18f",
    "giftTextColor": "#fff7d9",
    "giftNickColor": "#ffdb95"
  }
];
SKIN_PACKS.push(...illustrated,...encore);

// An existing R3 selection should move to the same slot. Leave colours,
// fonts, opacity, motion and other personal edits alone unless still stock.
const r3Packs: Record<string, {id: SkinPackId, bg:string, ink:string, accent:string}> = {
  "jade-hills": {id:"snowy-cabin",bg:"#e6f6ec",ink:"#133f38",accent:"#086b60"},
  "citrus-post": {id:"lucky-lamb",bg:"#fff4dc",ink:"#573a2a",accent:"#a84016"}
};
export function migrateIllustratedSkin(visual: Record<string,any>): void {
  if(!visual || !Object.hasOwn(r3Packs,visual.skin)) return;
  const from=r3Packs[visual.skin];
  const to=getSkinPackMeta(from.id);
  visual.skin=from.id;
  // Switching dark/light independently could leave dark text on a dark field.
  if(["bg","ink","accent"].every(key=>String(visual[key]).toLowerCase()===from[key as "bg"|"ink"|"accent"])){
    Object.assign(visual,{bg:to.previewBg,ink:to.previewText,accent:to.previewNick});
  }
}

const createSkinScThemeValue = (
	defaultText: string,
	backgroundColor: string,
	backgroundDynamic: string,
	backgroundType: number,
	font: string,
	textColor: string,
	shadowWidth: number,
	shadowColor: string
): Record<string, any> => ({
	config: {
		text: defaultText
	},
	background: {
		backgroundType,
		backgroundColor,
		backgroundImage: "",
		backgroundSize: 100,
		backgroundPosition: "center",
		backgroundDynamic,
		backgroundSizeType: 0,
		backgroundOpacity: 100
	},
	listStyle: {
		font,
		fontSize: 14,
		fontWeight: "bolder",
		color: textColor,
		textShadowWidth: shadowWidth,
		textShadowColor: shadowColor
	},
	panelStyle: {
		font: "/fonts/极影毁片圆.ttf",
		fontSize: 14,
		fontWeight: "bolder",
		color: textColor,
		textShadowWidth: shadowWidth,
		textShadowColor: shadowColor
	}
});

export const SKIN_SC_THEMES: PeachSuperChatThemePreset[] = [
	// 樱花二次元玻璃
	{
		id: "skin_sakura_1",
		label: "樱花玻璃 1档 (10)",
		triggerValue: 10,
		listDuration: 60000,
		value: createSkinScThemeValue(
			"送出心意投桃，樱吹雪般的心动~",
			"linear-gradient(135deg, #ff8fb1 0%, #ffc2d4 100%)",
			"default",
			0,
			"/fonts/站酷快乐体.ttf",
			"rgba(255, 255, 255, 1)",
			0.8,
			"rgba(92, 22, 54, 0.88)"
		)
	},
	{
		id: "skin_sakura_2",
		label: "樱花玻璃 2档 (66)",
		triggerValue: 66,
		listDuration: 120000,
		value: createSkinScThemeValue(
			"送出 66 桃意浓，粉色气泡全屏闪烁~",
			"linear-gradient(135deg, #ec4899 0%, #fb7185 55%, #fda4af 100%)",
			"default",
			0,
			"/fonts/站酷快乐体.ttf",
			"rgba(255, 255, 255, 1)",
			0.8,
			"rgba(92, 22, 54, 0.9)"
		)
	},
	{
		id: "skin_sakura_3",
		label: "樱花玻璃 3档 (233 · 柔光粒子)",
		triggerValue: 233,
		listDuration: 180000,
		value: createSkinScThemeValue(
			"233 桃浪漫登场，梦幻光斑为老板亮起~",
			"linear-gradient(135deg, #be185d 0%, #f43f5e 60%, #fb923c 100%)",
			"bokeh",
			1,
			"/fonts/站酷快乐体.ttf",
			"rgba(255, 255, 255, 1)",
			0.9,
			"rgba(0, 0, 0, 0.88)"
		)
	},
	{
		id: "skin_sakura_4",
		label: "樱花玻璃 4档 (520 · 至尊鎏金)",
		triggerValue: 520,
		listDuration: 300000,
		value: createSkinScThemeValue(
			"520 至尊告白！满庭樱花为你加冕~",
			"linear-gradient(135deg, #9d174d 0%, #e11d48 48%, #f59e0b 100%)",
			"peachSupreme",
			1,
			"/fonts/极影毁片圆.ttf",
			"rgba(255, 255, 255, 1)",
			0.9,
			"rgba(0, 0, 0, 0.9)"
		)
	},
	// 赛博霓虹暗夜
	{
		id: "skin_cyber_1",
		label: "赛博霓虹 1档 (10)",
		triggerValue: 10,
		listDuration: 60000,
		value: createSkinScThemeValue(
			"霓虹脉冲充能成功，感谢投桃支持~",
			"linear-gradient(135deg, #0284c7 0%, #2563eb 100%)",
			"default",
			0,
			"/fonts/极影毁片圆.ttf",
			"rgba(240, 251, 255, 1)",
			0.9,
			"rgba(4, 12, 28, 0.95)"
		)
	},
	{
		id: "skin_cyber_2",
		label: "赛博霓虹 2档 (66)",
		triggerValue: 66,
		listDuration: 120000,
		value: createSkinScThemeValue(
			"超频电波共振，66 桃排面在线~",
			"linear-gradient(135deg, #6d28d9 0%, #2563eb 55%, #06b6d4 100%)",
			"default",
			0,
			"/fonts/极影毁片圆.ttf",
			"rgba(240, 251, 255, 1)",
			0.9,
			"rgba(4, 12, 28, 0.95)"
		)
	},
	{
		id: "skin_cyber_3",
		label: "赛博霓虹 3档 (233 · 霓虹灯效)",
		triggerValue: 233,
		listDuration: 180000,
		value: createSkinScThemeValue(
			"霓虹光幕全开！感谢老板 233 桃超强应援~",
			"linear-gradient(135deg, #3b0764 0%, #7c3aed 50%, #0891b2 100%)",
			"neonlight",
			1,
			"/fonts/极影毁片圆.ttf",
			"rgba(255, 255, 255, 1)",
			0.9,
			"rgba(0, 0, 0, 0.95)"
		)
	},
	{
		id: "skin_cyber_4",
		label: "赛博霓虹 4档 (520 · 划破流星)",
		triggerValue: 520,
		listDuration: 300000,
		value: createSkinScThemeValue(
			"520 赛博流星降临！全场进入最高耀眼时刻~",
			"linear-gradient(135deg, #0f172a 0%, #4f46e5 50%, #06b6d4 100%)",
			"shootingStar",
			1,
			"/fonts/极影毁片圆.ttf",
			"rgba(255, 255, 255, 1)",
			0.9,
			"rgba(0, 0, 0, 0.95)"
		)
	},
	// 奶油甜品萌系
	{
		id: "skin_cream_1",
		label: "奶油甜品 1档 (10)",
		triggerValue: 10,
		listDuration: 60000,
		value: createSkinScThemeValue(
			"递上一份草莓奶油小甜点~",
			"linear-gradient(135deg, #ff9a76 0%, #ffbe98 100%)",
			"default",
			0,
			"/fonts/站酷快乐体.ttf",
			"rgba(255, 255, 255, 1)",
			0.7,
			"rgba(92, 45, 22, 0.85)"
		)
	},
	{
		id: "skin_cream_2",
		label: "奶油甜品 2档 (66)",
		triggerValue: 66,
		listDuration: 120000,
		value: createSkinScThemeValue(
			"双倍焦糖蜂蜜布丁，66 桃甜度满分~",
			"linear-gradient(135deg, #f97316 0%, #fb923c 50%, #fda4af 100%)",
			"default",
			0,
			"/fonts/站酷快乐体.ttf",
			"rgba(255, 255, 255, 1)",
			0.7,
			"rgba(92, 45, 22, 0.88)"
		)
	},
	{
		id: "skin_cream_3",
		label: "奶油甜品 3档 (233 · 暖糖星光)",
		triggerValue: 233,
		listDuration: 180000,
		value: createSkinScThemeValue(
			"233 桃春日午后派对开场啦~",
			"linear-gradient(135deg, #ea580c 0%, #f43f5e 100%)",
			"creamDream",
			1,
			"/fonts/站酷快乐体.ttf",
			"rgba(255, 255, 255, 1)",
			0.8,
			"rgba(74, 32, 18, 0.9)"
		)
	},
	{
		id: "skin_cream_4",
		label: "奶油甜品 4档 (520 · 至尊鎏金)",
		triggerValue: 520,
		listDuration: 300000,
		value: createSkinScThemeValue(
			"520 至尊蜜桃盛宴！甜度爆表全场欢呼~",
			"linear-gradient(135deg, #e11d48 0%, #f59e0b 65%, #fde047 100%)",
			"peachSupreme",
			1,
			"/fonts/极影毁片圆.ttf",
			"rgba(255, 255, 255, 1)",
			0.9,
			"rgba(0, 0, 0, 0.9)"
		)
	},
	// 黑金奢华大厅
	{
		id: "skin_gold_1",
		label: "黑金奢华 1档 (10)",
		triggerValue: 10,
		listDuration: 60000,
		value: createSkinScThemeValue(
			"尊贵黑金入席，感谢老板小试身手~",
			"linear-gradient(135deg, #27272a 0%, #78551a 100%)",
			"default",
			0,
			"/fonts/极影毁片圆.ttf",
			"rgba(255, 250, 235, 1)",
			0.8,
			"rgba(0, 0, 0, 0.95)"
		)
	},
	{
		id: "skin_gold_2",
		label: "黑金奢华 2档 (66)",
		triggerValue: 66,
		listDuration: 120000,
		value: createSkinScThemeValue(
			"琥珀鎏金绽放，66 桃尊享席位留座~",
			"linear-gradient(135deg, #18181b 0%, #92400e 60%, #d97706 100%)",
			"default",
			0,
			"/fonts/极影毁片圆.ttf",
			"rgba(255, 250, 235, 1)",
			0.8,
			"rgba(0, 0, 0, 0.95)"
		)
	},
	{
		id: "skin_gold_3",
		label: "黑金奢华 3档 (233 · 璀璨星河)",
		triggerValue: 233,
		listDuration: 180000,
		value: createSkinScThemeValue(
			"233 桃星河铺展，黑金殿堂礼遇老板~",
			"linear-gradient(135deg, #09090b 0%, #713f12 55%, #ca8a04 100%)",
			"stars",
			1,
			"/fonts/极影毁片圆.ttf",
			"rgba(255, 252, 240, 1)",
			0.9,
			"rgba(0, 0, 0, 0.95)"
		)
	},
	{
		id: "skin_gold_4",
		label: "黑金奢华 4档 (520 · 至尊鎏金)",
		triggerValue: 520,
		listDuration: 300000,
		value: createSkinScThemeValue(
			"520 至尊黑金皇冠！感谢老板豪气撑场~",
			"linear-gradient(135deg, #1c1917 0%, #b45309 55%, #facc15 100%)",
			"peachSupreme",
			1,
			"/fonts/极影毁片圆.ttf",
			"rgba(255, 255, 255, 1)",
			0.9,
			"rgba(0, 0, 0, 0.95)"
		)
	}
];

// All four palettes have matching, readable pin cards. Animated chat
// artwork is independent of the optional super-chat background effects.
const palettes: Record<string,string[]> = {
  "encore-pop":["#35203d","#77224e","#92184f","#531837"],
  "encore-bit":["#25204c","#433886","#5d2579","#312775"],
  "encore-moon":["#19434b","#155c5c","#315044","#264d50"],
  "snowy-cabin":["#164561","#185572","#205979","#163c61"],
  "lucky-lamb":["#ffe4bd","#ffd2b5","#ffc9ad","#ffd8bf"],
  "star-whale":["#205181","#48439b","#115e77","#3c347b"],
  "hanabi-night":["#7d315a","#9b344f","#832657","#752444"]
};
for(const meta of [...illustrated,...encore]){
  [10,66,233,520].forEach((n,i)=>{
    SKIN_SC_THEMES.push({
      id: "skin_"+meta.id+"_"+(i+1), label: meta.name+" · "+(i+1)+"档",
      triggerValue:n, listDuration:[60,120,180,300][i]*1000,
      value:createSkinScThemeValue(["谢谢你的支持！","今天也很开心遇见你","感谢你的陪伴！","谢谢你点亮了直播间！"][i],
        "linear-gradient(115deg, "+palettes[meta.id][i]+", "+palettes[meta.id][(i+1)%4]+")",
        "default",0,meta.font,meta.giftTextColor,0,"transparent")
    });
  });
}
const SKIN_SC_PREFIX_MAP: Record<SkinPackId, string> = {
  "encore-pop":"skin_encore-pop_", "encore-bit":"skin_encore-bit_", "encore-moon":"skin_encore-moon_",
  "snowy-cabin":"skin_snowy-cabin_", "lucky-lamb":"skin_lucky-lamb_",
  "star-whale":"skin_star-whale_", "hanabi-night":"skin_hanabi-night_",
	"sakura-glass": "skin_sakura_",
	"cyber-neon": "skin_cyber_",
	"cream-sweet": "skin_cream_",
	"obsidian-gold": "skin_gold_"
};

export function getSkinPackMeta(skinId: SkinPackId): SkinPackMeta {
  if(Object.hasOwn(r3Packs,skinId))skinId=r3Packs[skinId].id;
	return (
		SKIN_PACKS.find(pack => pack.id === skinId) || SKIN_PACKS[0]
	);
}

export function buildSuperChatRulesFromSkin(
	skinId: SkinPackId
): SuperChatBlockSetting[] {
  if(Object.hasOwn(r3Packs,skinId))skinId=r3Packs[skinId].id;
	const prefix = SKIN_SC_PREFIX_MAP[skinId] || SKIN_SC_PREFIX_MAP["sakura-glass"];
	const matching = SKIN_SC_THEMES.filter(
		theme => theme.id.indexOf(prefix) === 0
	);
	return [...matching]
		.sort((a, b) => b.triggerValue - a.triggerValue)
		.map(preset => ({
			triggerValue: preset.triggerValue,
			listDuration: preset.listDuration,
			themeID: preset.id,
			theme: JSON.parse(JSON.stringify(preset.value))
		}));
}

export function buildDanmakuStyleFromSkin(
	skinId: SkinPackId,
	baseSettingOfType: Record<string, any>
): Record<string, any> {
	const meta = getSkinPackMeta(skinId);
	const next = JSON.parse(
		JSON.stringify(baseSettingOfType && typeof baseSettingOfType === "object" ? baseSettingOfType : {})
	);

	for (const key of Object.keys(next)) {
		const block = next[key];
		if (!block || !Array.isArray(block.widgets)) {
			continue;
		}
		const isGiftType = String(key) === "1005" || Number(block.code) === 1005;

		for (const widget of block.widgets) {
			if (!widget || !widget.value) {
				continue;
			}
			const style = widget.value.style;
			if (!style || typeof style !== "object") {
				continue;
			}

			if (!isGiftType) {
				if (widget.labelEn === "mainBlock") {
					style.backgroundColor = meta.previewBg;
					style.borderRadius = 14;
					style.borderWidth = 1;
					style.borderColor = meta.previewBorder;
					style.paddingLeft = 12;
					style.paddingRight = 14;
					style.paddingTop = 6;
					style.paddingBottom = 6;
					style.marginTop = 8;
				} else if (widget.labelEn === "nickName") {
					style.color = meta.previewNick;
					style.font = meta.font;
					style.textShadowWidth = meta.textShadowWidth;
					style.textShadowColor = meta.textShadowColor;
				} else if (
					widget.labelEn === "content" ||
					widget.labelEn === "normalBlock"
				) {
					style.color = meta.previewText;
					style.font = meta.font;
					style.textShadowWidth = meta.textShadowWidth;
					style.textShadowColor = meta.textShadowColor;
				}
			} else {
				// 1005 礼物卡片：保留 4 档主页投桃动态特效兼容性，同步替换礼物胶囊渐变、头像框及字色
				if (widget.labelEn === "normalBlock" && Number(style.width) < 0) {
					style.backgroundColor = meta.giftPillGradient;
					style.borderRadius = 44;
					style.borderWidth = 1;
					style.borderColor = meta.previewBorder;
				} else if (widget.labelEn === "avatar") {
					style.borderColor = meta.giftAvatarBorder;
				} else if (widget.labelEn === "nickName") {
					style.color = meta.giftNickColor;
					style.font = meta.font;
				} else if (
					widget.labelEn === "normalBlock" ||
					widget.labelEn === "giftBlock"
				) {
					if (
						widget.labelEn === "giftBlock" &&
						widget.value.config?.type === "picture" &&
						style.position === "absolute" &&
						style.top === undefined &&
						style.bottom === undefined
					) {
						style.top = 0;
					}
					if (style.color) {
						style.color = meta.giftTextColor;
					}
					if (style.font) {
						style.font = meta.font;
					}
				}
			}
		}
	}

	next.peachLeaderboard = {
		...createDefaultPeachLeaderboardStyle(),
		followDanmakuTheme: true
	};

	return next;
}
