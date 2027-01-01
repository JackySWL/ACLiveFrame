export interface PeachLeaderboardStyleConfig {
	followDanmakuTheme: boolean;
	backgroundColor: string;
	borderColor: string;
	borderWidth: number;
	borderRadius: number;
	textColor: string;
	accentColor: string;
	rank1Bg: string;
	rank1Border: string;
	rowBg: string;
	font: string;
	textShadow: string;
}

export interface ResolvedPeachLeaderboardTheme {
	source: "query" | "custom" | "danmaku" | "default";
	isLight: boolean;
	isTransparent: boolean;
	backgroundColor: string;
	borderColor: string;
	borderWidth: number;
	borderRadius: number;
	textColor: string;
	accentColor: string;
	rank1Bg: string;
	rank1Border: string;
	rank1CountColor: string;
	rowBg: string;
	pillBg: string;
	pillBorder: string;
	font: string;
	textShadow: string;
	boxShadow: string;
}

export interface LeaderboardPresetItem {
	id: string;
	label: string;
	config: PeachLeaderboardStyleConfig;
}

export function createDefaultPeachLeaderboardStyle(): PeachLeaderboardStyleConfig {
	return {
		followDanmakuTheme: true,
		backgroundColor:
			"linear-gradient(145deg, rgba(20, 22, 34, 0.86) 0%, rgba(44, 22, 40, 0.84) 100%)",
		borderColor: "rgba(255, 168, 198, 0.35)",
		borderWidth: 1,
		borderRadius: 14,
		textColor: "#ffffff",
		accentColor: "#ff9eb5",
		rank1Bg:
			"linear-gradient(90deg, rgba(255, 193, 7, 0.22) 0%, rgba(255, 107, 129, 0.2) 100%)",
		rank1Border: "rgba(255, 215, 79, 0.58)",
		rowBg: "rgba(255, 255, 255, 0.08)",
		font: "",
		textShadow: "none"
	};
}

export const LEADERBOARD_STYLE_PRESETS: LeaderboardPresetItem[] = [
	{
		id: "dark",
		label: "深色半透",
		config: {
			...createDefaultPeachLeaderboardStyle(),
			followDanmakuTheme: false
		}
	},
	{
		id: "sakura",
		label: "樱花玻璃",
		config: {
			followDanmakuTheme: false,
			backgroundColor: "rgba(36, 18, 34, 0.78)",
			borderColor: "rgba(255, 183, 213, 0.65)",
			borderWidth: 1,
			borderRadius: 14,
			textColor: "#ffffff",
			accentColor: "#ffb7d5",
			rank1Bg:
				"linear-gradient(90deg, rgba(255, 193, 7, 0.22) 0%, rgba(255, 117, 159, 0.28) 100%)",
			rank1Border: "rgba(255, 215, 79, 0.62)",
			rowBg: "rgba(255, 255, 255, 0.08)",
			font: "/fonts/站酷快乐体.ttf",
			textShadow: "0 1px 2px rgba(38, 12, 28, 0.85)"
		}
	},
	{
		id: "cyber",
		label: "赛博霓虹",
		config: {
			followDanmakuTheme: false,
			backgroundColor: "rgba(10, 14, 30, 0.86)",
			borderColor: "rgba(56, 249, 255, 0.65)",
			borderWidth: 1,
			borderRadius: 14,
			textColor: "#eefaff",
			accentColor: "#38f9ff",
			rank1Bg:
				"linear-gradient(90deg, rgba(56, 249, 255, 0.2) 0%, rgba(124, 58, 237, 0.28) 100%)",
			rank1Border: "rgba(56, 249, 255, 0.7)",
			rowBg: "rgba(255, 255, 255, 0.07)",
			font: "/fonts/极影毁片圆.ttf",
			textShadow: "0 1px 3px rgba(4, 12, 28, 0.9)"
		}
	},
	{
		id: "cream",
		label: "奶油甜品",
		config: {
			followDanmakuTheme: false,
			backgroundColor: "rgba(255, 249, 240, 0.92)",
			borderColor: "rgba(244, 162, 97, 0.7)",
			borderWidth: 1,
			borderRadius: 14,
			textColor: "#4a3228",
			accentColor: "#d95d39",
			rank1Bg:
				"linear-gradient(90deg, rgba(255, 224, 130, 0.5) 0%, rgba(255, 196, 214, 0.45) 100%)",
			rank1Border: "rgba(245, 158, 11, 0.65)",
			rowBg: "rgba(217, 93, 57, 0.06)",
			font: "/fonts/站酷快乐体.ttf",
			textShadow: "none"
		}
	},
	{
		id: "gold",
		label: "黑金奢华",
		config: {
			followDanmakuTheme: false,
			backgroundColor: "rgba(16, 16, 20, 0.88)",
			borderColor: "rgba(245, 208, 97, 0.72)",
			borderWidth: 1,
			borderRadius: 14,
			textColor: "#fffdf5",
			accentColor: "#f5d061",
			rank1Bg:
				"linear-gradient(90deg, rgba(245, 208, 97, 0.24) 0%, rgba(180, 134, 42, 0.28) 100%)",
			rank1Border: "rgba(245, 208, 97, 0.78)",
			rowBg: "rgba(255, 255, 255, 0.07)",
			font: "/fonts/极影毁片圆.ttf",
			textShadow: "0 1px 2px rgba(0, 0, 0, 0.9)"
		}
	},
	{
		id: "transparent",
		label: "全透明",
		config: {
			followDanmakuTheme: false,
			backgroundColor: "transparent",
			borderColor: "transparent",
			borderWidth: 0,
			borderRadius: 14,
			textColor: "#ffffff",
			accentColor: "#ff9eb5",
			rank1Bg:
				"linear-gradient(90deg, rgba(255, 193, 7, 0.28) 0%, rgba(255, 107, 129, 0.24) 100%)",
			rank1Border: "rgba(255, 215, 79, 0.65)",
			rowBg: "rgba(18, 18, 28, 0.48)",
			font: "",
			textShadow: "0 1px 4px rgba(0, 0, 0, 0.88)"
		}
	}
];

function parseColorRgb(color: string): { r: number; g: number; b: number; a: number } | null {
	const trimmed = String(color || "").trim().toLowerCase();
	if (!trimmed || trimmed === "transparent") {
		return null;
	}
	const rgbaMatch = trimmed.match(
		/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)/
	);
	if (rgbaMatch) {
		return {
			r: Math.min(255, Math.max(0, Number(rgbaMatch[1]))),
			g: Math.min(255, Math.max(0, Number(rgbaMatch[2]))),
			b: Math.min(255, Math.max(0, Number(rgbaMatch[3]))),
			a: rgbaMatch[4] !== undefined ? Math.min(1, Math.max(0, Number(rgbaMatch[4]))) : 1
		};
	}
	const hex = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
	if (hex) {
		const raw = hex[1];
		if (raw.length === 3) {
			return {
				r: parseInt(raw[0] + raw[0], 16),
				g: parseInt(raw[1] + raw[1], 16),
				b: parseInt(raw[2] + raw[2], 16),
				a: 1
			};
		}
		return {
			r: parseInt(raw.slice(0, 2), 16),
			g: parseInt(raw.slice(2, 4), 16),
			b: parseInt(raw.slice(4, 6), 16),
			a: 1
		};
	}
	return null;
}

export function isLightColor(color: string): boolean {
	const parsed = parseColorRgb(color);
	if (!parsed || parsed.a < 0.25) {
		return false;
	}
	const luminance = (0.299 * parsed.r + 0.587 * parsed.g + 0.114 * parsed.b) / 255;
	return luminance >= 0.62;
}

function pickStr(val: unknown, fallback: string): string {
	return typeof val === "string" && val.trim() ? val.trim() : fallback;
}

function buildResolvedFromCustom(
	cfg: Partial<PeachLeaderboardStyleConfig>,
	source: "query" | "custom" | "danmaku" | "default"
): ResolvedPeachLeaderboardTheme {
	const defaults = createDefaultPeachLeaderboardStyle();
	const backgroundColor = pickStr(cfg.backgroundColor, defaults.backgroundColor);
	const isTransparent = backgroundColor.toLowerCase() === "transparent";
	const isLight = !isTransparent && isLightColor(backgroundColor);

	const defaultBorder = isTransparent ? "transparent" : defaults.borderColor;
	const borderColor = pickStr(cfg.borderColor, defaultBorder);

	let borderWidth = defaults.borderWidth;
	if (isTransparent) {
		borderWidth = 0;
	} else if (Number.isFinite(Number(cfg.borderWidth))) {
		borderWidth = Math.min(6, Math.max(0, Number(cfg.borderWidth)));
	}

	const borderRadius = Number.isFinite(Number(cfg.borderRadius))
		? Math.min(28, Math.max(0, Number(cfg.borderRadius)))
		: defaults.borderRadius;

	const defaultText = isLight ? "#303133" : "#ffffff";
	const textColor = pickStr(cfg.textColor, defaultText);

	const defaultAccent = isLight ? "#e11d48" : "#ff9eb5";
	const accentColor = pickStr(cfg.accentColor, defaultAccent);

	const defaultRank1Bg = isLight
		? "linear-gradient(90deg, rgba(255, 224, 130, 0.48) 0%, rgba(255, 196, 214, 0.44) 100%)"
		: defaults.rank1Bg;
	const defaultRank1Border = isLight ? "rgba(245, 158, 11, 0.65)" : defaults.rank1Border;

	let defaultRowBg = "rgba(255, 255, 255, 0.08)";
	if (isTransparent) {
		defaultRowBg = "rgba(18, 18, 28, 0.48)";
	} else if (isLight) {
		defaultRowBg = "rgba(0, 0, 0, 0.045)";
	}

	let pillBorder = "rgba(255, 143, 171, 0.45)";
	if (isLight) {
		pillBorder = "rgba(255, 138, 165, 0.42)";
	} else if (isTransparent) {
		pillBorder = "rgba(255, 255, 255, 0.28)";
	} else if (borderColor !== "transparent") {
		pillBorder = borderColor;
	}

	const defaultTextShadow = isTransparent ? "0 1px 4px rgba(0, 0, 0, 0.88)" : "none";
	let boxShadow = "0 8px 24px rgba(0, 0, 0, 0.32)";
	if (isTransparent) {
		boxShadow = "none";
	} else if (isLight) {
		boxShadow = "0 8px 22px rgba(0, 0, 0, 0.14)";
	}

	return {
		source,
		isLight,
		isTransparent,
		backgroundColor,
		borderColor,
		borderWidth,
		borderRadius,
		textColor,
		accentColor,
		rank1Bg: pickStr(cfg.rank1Bg, defaultRank1Bg),
		rank1Border: pickStr(cfg.rank1Border, defaultRank1Border),
		rank1CountColor: isLight ? "#b45309" : "#fde047",
		rowBg: pickStr(cfg.rowBg, defaultRowBg),
		pillBg: isLight ? "rgba(255, 107, 129, 0.14)" : "rgba(255, 107, 129, 0.24)",
		pillBorder,
		font: typeof cfg.font === "string" ? cfg.font.trim() : "",
		textShadow: pickStr(cfg.textShadow, defaultTextShadow),
		boxShadow
	};
}

export function deriveLeaderboardThemeFromDanmaku(
	settingOfType: Record<string, any> | null | undefined
): ResolvedPeachLeaderboardTheme {
	const commentStyle =
		settingOfType && typeof settingOfType === "object"
			? settingOfType["1000"]
			: null;
	const widgets = Array.isArray(commentStyle?.widgets) ? commentStyle.widgets : [];
	const mainBlock = widgets.find((w: any) => w?.labelEn === "mainBlock")?.value?.style;
	const nickStyle = widgets.find((w: any) => w?.labelEn === "nickName")?.value?.style;
	const contentStyle = widgets.find((w: any) => w?.labelEn === "content")?.value?.style;

	const rawBg = typeof mainBlock?.backgroundColor === "string"
		? mainBlock.backgroundColor.trim()
		: "";
	const inheritedFont =
		(typeof contentStyle?.font === "string" && contentStyle.font.trim()) ||
		(typeof nickStyle?.font === "string" && nickStyle.font.trim()) ||
		"";
	const inheritedNickColor =
		typeof nickStyle?.color === "string" && nickStyle.color.trim()
			? nickStyle.color.trim()
			: "";

	if (rawBg && rawBg.toLowerCase() !== "transparent") {
		const isLight = isLightColor(rawBg);
		const rawBorder =
			typeof mainBlock?.borderColor === "string" && mainBlock.borderColor.trim()
				? mainBlock.borderColor.trim()
				: "";
		const rawRadius = Number(mainBlock?.borderRadius);
		const rawBorderWidth = Number(mainBlock?.borderWidth);
		const rawTextColor = pickStr(
			contentStyle?.color,
			isLight ? "#303133" : "#ffffff"
		);
		const borderColor =
			rawBorder && rawBorder !== "#000" && rawBorder !== "transparent"
				? rawBorder
				: pickStr("", isLight ? "rgba(244, 162, 97, 0.55)" : "rgba(255, 255, 255, 0.25)");

		return buildResolvedFromCustom(
			{
				backgroundColor: rawBg,
				borderColor,
				borderWidth: Number.isFinite(rawBorderWidth) && rawBorderWidth > 0 ? Math.min(4, rawBorderWidth) : 1,
				borderRadius:
					Number.isFinite(rawRadius) && rawRadius >= 8
						? Math.min(20, rawRadius)
						: 14,
				textColor: rawTextColor,
				accentColor: inheritedNickColor || (isLight ? "#d95d39" : "#ff9eb5"),
				font: inheritedFont
			},
			"danmaku"
		);
	}

	return buildResolvedFromCustom(
		{
			font: inheritedFont,
			accentColor: inheritedNickColor || "#ff9eb5"
		},
		"default"
	);
}

export function resolvePeachLeaderboardTheme(
	settingOfType?: Record<string, any> | null,
	queryTheme?: string
): ResolvedPeachLeaderboardTheme {
	const rawQuery = typeof queryTheme === "string" ? queryTheme.trim().toLowerCase() : "";
	if (rawQuery === "light") {
		return buildResolvedFromCustom(
			{
				backgroundColor: "rgba(255, 255, 255, 0.9)",
				borderColor: "rgba(255, 138, 165, 0.45)",
				borderWidth: 1,
				borderRadius: 14,
				textColor: "#303133",
				accentColor: "#e11d48",
				rowBg: "rgba(255, 240, 245, 0.7)"
			},
			"query"
		);
	}
	if (rawQuery === "transparent") {
		return buildResolvedFromCustom(
			{
				backgroundColor: "transparent",
				borderColor: "transparent",
				borderWidth: 0,
				borderRadius: 14,
				textColor: "#ffffff",
				accentColor: "#ff9eb5",
				rowBg: "rgba(18, 18, 28, 0.48)",
				textShadow: "0 1px 4px rgba(0, 0, 0, 0.88)"
			},
			"query"
		);
	}
	if (rawQuery === "dark") {
		return buildResolvedFromCustom(createDefaultPeachLeaderboardStyle(), "query");
	}

	const customCfg =
		settingOfType && typeof settingOfType === "object"
			? settingOfType.peachLeaderboard
			: null;
	if (
		customCfg &&
		typeof customCfg === "object" &&
		customCfg.followDanmakuTheme === false
	) {
		return buildResolvedFromCustom(customCfg, "custom");
	}

	return deriveLeaderboardThemeFromDanmaku(settingOfType);
}
