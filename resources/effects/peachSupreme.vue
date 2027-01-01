<template>
	<div class="peach-supreme-bg">
		<div class="supreme-gradient" />
		<div class="supreme-foil-sweep" />
		<div class="supreme-stars">
			<span v-for="n in 12" :key="n" class="star" />
		</div>
		<div class="supreme-frame-glow" />
	</div>
</template>

<script lang="ts">
export default {
	name: "background",
	cname: "至尊520鎏金星辉"
};
</script>

<style lang="scss" scoped>
.peach-supreme-bg {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	overflow: hidden;
	pointer-events: none;
}
.supreme-gradient {
	position: absolute;
	inset: 0;
	background: linear-gradient(
		125deg,
		#70102c 0%,
		#c81d4e 28%,
		#ec4899 52%,
		#f59e0b 78%,
		#fde047 100%
	);
	background-size: 240% 240%;
	animation: supremeFlow 4.6s ease infinite;
}
.supreme-foil-sweep {
	position: absolute;
	top: -20%;
	left: -65%;
	width: 55%;
	height: 140%;
	background: linear-gradient(
		105deg,
		rgba(255, 255, 255, 0) 0%,
		rgba(255, 244, 179, 0.18) 38%,
		rgba(255, 255, 255, 0.45) 50%,
		rgba(255, 215, 0, 0.22) 62%,
		rgba(255, 255, 255, 0) 100%
	);
	transform: skewX(-18deg);
	animation: supremeSweep 2.6s ease-in-out infinite;
}
.supreme-frame-glow {
	position: absolute;
	inset: 0;
	box-shadow: inset 0 0 14px rgba(255, 224, 102, 0.65),
		inset 0 0 4px rgba(255, 255, 255, 0.55);
}
.supreme-stars {
	position: absolute;
	inset: 0;
}
.star {
	position: absolute;
	width: 6px;
	height: 6px;
	border-radius: 50%;
	background: radial-gradient(
		circle,
		#ffffff 0%,
		#fde047 55%,
		rgba(253, 224, 71, 0) 100%
	);
	box-shadow: 0 0 8px rgba(255, 232, 128, 0.95);
	animation: starTwinkle 2.2s ease-in-out infinite;
}
.star:nth-child(1) {
	top: 16%;
	left: 10%;
	animation-delay: 0s;
}
.star:nth-child(2) {
	top: 68%;
	left: 18%;
	width: 5px;
	height: 5px;
	animation-delay: 0.4s;
}
.star:nth-child(3) {
	top: 24%;
	left: 34%;
	width: 7px;
	height: 7px;
	animation-delay: 0.8s;
}
.star:nth-child(4) {
	top: 76%;
	left: 44%;
	animation-delay: 1.2s;
}
.star:nth-child(5) {
	top: 18%;
	left: 58%;
	width: 5px;
	height: 5px;
	animation-delay: 0.3s;
}
.star:nth-child(6) {
	top: 60%;
	left: 68%;
	width: 7px;
	height: 7px;
	animation-delay: 1.5s;
}
.star:nth-child(7) {
	top: 28%;
	left: 82%;
	animation-delay: 0.7s;
}
.star:nth-child(8) {
	top: 74%;
	left: 88%;
	width: 5px;
	height: 5px;
	animation-delay: 1.1s;
}
.star:nth-child(9) {
	top: 44%;
	left: 24%;
	width: 4px;
	height: 4px;
	animation-delay: 1.7s;
}
.star:nth-child(10) {
	top: 48%;
	left: 52%;
	width: 6px;
	height: 6px;
	animation-delay: 0.6s;
}
.star:nth-child(11) {
	top: 40%;
	left: 76%;
	width: 4px;
	height: 4px;
	animation-delay: 1.9s;
}
.star:nth-child(12) {
	top: 20%;
	left: 93%;
	width: 6px;
	height: 6px;
	animation-delay: 1.3s;
}
@keyframes supremeFlow {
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
@keyframes supremeSweep {
	0% {
		left: -65%;
	}
	55% {
		left: 125%;
	}
	100% {
		left: 125%;
	}
}
@keyframes starTwinkle {
	0%,
	100% {
		opacity: 0.25;
		transform: scale(0.75) translateY(0px);
	}
	50% {
		opacity: 1;
		transform: scale(1.3) translateY(-3px);
	}
}
</style>
