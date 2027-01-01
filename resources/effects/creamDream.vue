<template>
	<div class="cream-dream-bg">
		<div class="cream-gradient" />
		<div class="cream-sheen" />
		<div class="cream-sparkles">
			<span v-for="n in 10" :key="n" class="sparkle" />
		</div>
		<div class="cream-frame-glow" />
	</div>
</template>

<script lang="ts">
export default {
	name: "background",
	cname: "奶油暖光星糖"
};
</script>

<style lang="scss" scoped>
.cream-dream-bg {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	overflow: hidden;
	pointer-events: none;
}
.cream-gradient {
	position: absolute;
	inset: 0;
	background: linear-gradient(
		125deg,
		#c2410c 0%,
		#ea580c 30%,
		#f43f5e 62%,
		#fb923c 100%
	);
	background-size: 240% 240%;
	animation: creamFlow 5.4s ease infinite;
}
.cream-sheen {
	position: absolute;
	top: -20%;
	left: -60%;
	width: 50%;
	height: 140%;
	background: linear-gradient(
		105deg,
		rgba(255, 255, 255, 0) 0%,
		rgba(255, 247, 237, 0.16) 42%,
		rgba(255, 255, 255, 0.34) 50%,
		rgba(254, 215, 170, 0.16) 58%,
		rgba(255, 255, 255, 0) 100%
	);
	transform: skewX(-18deg);
	animation: creamSweep 3.4s ease-in-out infinite;
}
.cream-frame-glow {
	position: absolute;
	inset: 0;
	box-shadow: inset 0 0 12px rgba(255, 237, 213, 0.45);
}
.cream-sparkles {
	position: absolute;
	inset: 0;
}
.sparkle {
	position: absolute;
	width: 7px;
	height: 7px;
	border-radius: 50%;
	background: radial-gradient(
		circle,
		#fffbeb 0%,
		#fde68a 58%,
		rgba(253, 230, 138, 0) 100%
	);
	box-shadow: 0 0 8px rgba(255, 247, 237, 0.9);
	animation: sparkleFloat 2.8s ease-in-out infinite;
}
.sparkle:nth-child(1) {
	top: 18%;
	left: 12%;
	animation-delay: 0s;
}
.sparkle:nth-child(2) {
	top: 72%;
	left: 20%;
	width: 5px;
	height: 5px;
	animation-delay: 0.5s;
}
.sparkle:nth-child(3) {
	top: 26%;
	left: 36%;
	width: 8px;
	height: 8px;
	animation-delay: 0.9s;
}
.sparkle:nth-child(4) {
	top: 76%;
	left: 48%;
	animation-delay: 1.4s;
}
.sparkle:nth-child(5) {
	top: 20%;
	left: 60%;
	width: 5px;
	height: 5px;
	animation-delay: 0.3s;
}
.sparkle:nth-child(6) {
	top: 64%;
	left: 72%;
	width: 7px;
	height: 7px;
	animation-delay: 1.7s;
}
.sparkle:nth-child(7) {
	top: 32%;
	left: 84%;
	width: 6px;
	height: 6px;
	animation-delay: 1.1s;
}
.sparkle:nth-child(8) {
	top: 80%;
	left: 88%;
	width: 5px;
	height: 5px;
	animation-delay: 2s;
}
.sparkle:nth-child(9) {
	top: 46%;
	left: 28%;
	width: 6px;
	height: 6px;
	animation-delay: 1.6s;
}
.sparkle:nth-child(10) {
	top: 48%;
	left: 76%;
	width: 5px;
	height: 5px;
	animation-delay: 0.7s;
}
@keyframes creamFlow {
	0% {
		background-position: 0% 50%;
	}
	50% {
		background-position: 100% 50%;
	}
	100% {
		background-position: 0% 50%;
	}
}
@keyframes creamSweep {
	0% {
		left: -60%;
		opacity: 0;
	}
	18% {
		opacity: 1;
	}
	55% {
		left: 120%;
		opacity: 0.85;
	}
	100% {
		left: 120%;
		opacity: 0;
	}
}
@keyframes sparkleFloat {
	0%,
	100% {
		opacity: 0.35;
		transform: scale(0.8) translateY(0px);
	}
	50% {
		opacity: 1;
		transform: scale(1.25) translateY(-2px);
	}
}
</style>
