// Shared v1 layout calculations for the OBS and desktop renderer.
export const size = (style: any): any => {
	const output = {};
	const sizes = ["width", "height"];
	sizes.forEach((size: string) => {
		if (style[size] === undefined) {
			return;
		}

		if (style[size] > 0) {
			// @ts-ignore
			output[size] = `${style[size]}px`;
		}
		if (style[size] < 0) {
			// @ts-ignore
			output[size] = `${-style[size]}%`;
		}
	});
	return output;
};
export const position = (style: any): any => {
	const output: any = {
		position: style.position,
		zIndex: style.zIndex,
		display: ""
	};
	if (output.position === "relativeBlock") {
		output.position = "relative";
		output.display = "block";
	}
	const positions = ["left", "top", "right", "bottom"];
	positions.forEach((pos: string) => {
		const raw = style[pos];
		if (raw === undefined || raw === null || raw === "") {
			return;
		}
		const num = Number(raw);
		if (!Number.isFinite(num)) {
			return;
		}
		if (num === 0) {
			output[pos] = "0px";
		} else if (num > 0) {
			output[pos] = `${num}px`;
		} else {
			output[pos] = `${-num}%`;
		}
	});
	return output;
};
export function computeSuperChatElapsedRatio(
	listEndTime: number,
	listDuration: number,
	currentTime: number
): number {
	const duration = Number(listDuration);
	if (!Number.isFinite(duration) || duration <= 0) {
		return 1;
	}
	const remaining = Number(listEndTime) - Number(currentTime);
	if (!Number.isFinite(remaining) || remaining <= 0) {
		return 1;
	}
	const remainingRatio = Math.min(1, Math.max(0, remaining / duration));
	return Math.round((1 - remainingRatio) * 10000) / 10000;
}
