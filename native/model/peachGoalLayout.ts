export type PeachGoalLayoutMode = "strip" | "standard" | "stacked";

export interface PeachGoalLayoutMetrics {
	mode: PeachGoalLayoutMode;
	scale: number;
	titleSize: number;
	countSize: number;
	subSize: number;
	pillSize: number;
	iconSize: number;
	barHeight: number;
	padX: number;
	padY: number;
	gap: number;
	radius: number;
}

const clampNum = (value: number, min: number, max: number): number => {
	return Math.max(min, Math.min(max, value));
};

export const computePeachGoalLayout = (
	width: number,
	height: number
): PeachGoalLayoutMetrics => {
	const rawW = Number(width);
	const rawH = Number(height);
	const w = Math.max(120, Math.round(Number.isFinite(rawW) && rawW > 0 ? rawW : 460));
	const h = Math.max(44, Math.round(Number.isFinite(rawH) && rawH > 0 ? rawH : 96));

	let mode: PeachGoalLayoutMode = "standard";
	if (h < 78 || (w >= 380 && w / h >= 6.2)) {
		mode = "strip";
	} else if (w < 290 || (h >= 120 && h / w >= 0.56)) {
		mode = "stacked";
	}

	let rawScale = Math.min(h / 96, w / 420);
	const minScale = 0.78;
	let maxScale = 1.85;
	if (mode === "strip") {
		rawScale = Math.min(h / 56, w / 420);
		maxScale = 1.55;
	} else if (mode === "stacked") {
		rawScale = Math.min(w / 240, h / 155);
	}

	const scale = Math.round(clampNum(rawScale, minScale, maxScale) * 100) / 100;
	const titleBase = mode === "strip" ? 15 : 16;
	const countBase = mode === "stacked" ? 24 : mode === "strip" ? 18 : 21;
	const iconBase = mode === "strip" ? 20 : 24;
	const barBase = mode === "strip" ? 11 : 13;
	const padYBase = mode === "strip" ? 8 : 12;

	return {
		mode,
		scale,
		titleSize: Math.round(titleBase * scale),
		countSize: Math.round(countBase * scale),
		subSize: Math.round(13 * scale),
		pillSize: Math.max(10, Math.round(11 * scale)),
		iconSize: Math.round(iconBase * scale),
		barHeight: Math.max(8, Math.round(barBase * scale)),
		padX: Math.max(10, Math.round(16 * scale)),
		padY: Math.max(6, Math.round(padYBase * scale)),
		gap: Math.max(6, Math.round(10 * scale)),
		radius: Math.max(8, Math.round(14 * scale))
	};
};

export const layoutMetricsToCssVars = (
	metrics: PeachGoalLayoutMetrics
): Record<string, string> => {
	return {
		"--pg-title-size": `${metrics.titleSize}px`,
		"--pg-count-size": `${metrics.countSize}px`,
		"--pg-sub-size": `${metrics.subSize}px`,
		"--pg-pill-size": `${metrics.pillSize}px`,
		"--pg-icon-size": `${metrics.iconSize}px`,
		"--pg-bar-h": `${metrics.barHeight}px`,
		"--pg-pad-x": `${metrics.padX}px`,
		"--pg-pad-y": `${metrics.padY}px`,
		"--pg-gap": `${metrics.gap}px`,
		"--pg-radius": `${metrics.radius}px`
	};
};

export const formatLayoutModeLabel = (mode: PeachGoalLayoutMode): string => {
	if (mode === "strip") {
		return "单行横条";
	}
	if (mode === "stacked") {
		return "竖版/方卡";
	}
	return "经典双行";
};
