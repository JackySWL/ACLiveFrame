type SuperChatBlockSetting = {triggerValue:number; listDuration:number; themeID:string; theme:any};

export interface PeachSuperChatThemePreset {
	id: string;
	label: string;
	triggerValue: number;
	listDuration: number;
	value: Record<string, any>;
}

const createThemeValue = (
	defaultText: string,
	backgroundGradient: string,
	backgroundDynamic = "default",
	backgroundType = 0
): Record<string, any> => ({
	config: {
		text: defaultText
	},
	background: {
		backgroundType,
		backgroundColor: backgroundGradient,
		backgroundImage: "",
		backgroundSize: 100,
		backgroundPosition: "center",
		backgroundDynamic,
		backgroundSizeType: 0,
		backgroundOpacity: 100
	},
	listStyle: {
		font: "/fonts/站酷快乐体.ttf",
		fontSize: 14,
		fontWeight: "bolder",
		color: "rgba(255, 255, 255, 1)",
		textShadowWidth: 0.6,
		textShadowColor: "#000"
	},
	panelStyle: {
		font: "/fonts/极影毁片圆.ttf",
		fontSize: 14,
		fontWeight: "bolder",
		color: "rgba(255, 255, 255, 1)",
		textShadowWidth: 0.8,
		textShadowColor: "rgba(0, 0, 0, 0.85)"
	}
});

export const PEACH_SC_THEMES: PeachSuperChatThemePreset[] = [
	{
		id: "peach_tier_1",
		label: "投桃1档 · 蜜桃粉 (10桃)",
		triggerValue: 10,
		listDuration: 60000,
		value: createThemeValue(
			"送出 10 个桃子，祝主播天天开心~",
			"linear-gradient(135deg, #ff7eb3 0%, #ff758c 100%)"
		)
	},
	{
		id: "peach_tier_2",
		label: "投桃2档 · 暖橙金 (66桃)",
		triggerValue: 66,
		listDuration: 120000,
		value: createThemeValue(
			"送出 66 个桃子，六六大顺人气爆棚~",
			"linear-gradient(135deg, #f97316 0%, #f59e0b 55%, #fbbf24 100%)"
		)
	},
	{
		id: "peach_tier_3",
		label: "投桃3档 · 霓虹紫粉 (233桃)",
		triggerValue: 233,
		listDuration: 180000,
		value: createThemeValue(
			"送出 233 个桃子，排面拉满全场瞩目~",
			"linear-gradient(135deg, #7c3aed 0%, #d946ef 52%, #ec4899 100%)"
		)
	},
	{
		id: "peach_tier_4",
		label: "投桃4档 · 至尊鎏金 (520桃)",
		triggerValue: 520,
		listDuration: 300000,
		value: createThemeValue(
			"送出 520 个桃子，至尊单推真爱永恒~",
			"linear-gradient(135deg, #881337 0%, #e11d48 45%, #f59e0b 85%, #fde047 100%)",
			"peachSupreme",
			1
		)
	}
];

export const buildPeachPresetRules = (): SuperChatBlockSetting[] => {
	return [...PEACH_SC_THEMES]
		.sort((a, b) => b.triggerValue - a.triggerValue)
		.map(preset => ({
			triggerValue: preset.triggerValue,
			listDuration: preset.listDuration,
			themeID: preset.id,
			theme: JSON.parse(JSON.stringify(preset.value))
		}));
};
