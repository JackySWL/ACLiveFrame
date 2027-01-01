<template>
	<div class="background">
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
		<span></span>
	</div>
</template>

<script>
export default {
	name: "background",
	cname: "粉色萤火虫"
};
</script>

<style lang="scss" scoped>
@use "sass:math";
@use "sass:list";
.background {
	position: absolute;
	top: 0px;
	left: 0px;
	width: 100%;
	height: 100%;
	background: #3e1e68;
	background-repeat: repeat !important;
}

$particleSize: 10px;
$animationDuration: 6s;
$amount: 20;
.background span {
	width: $particleSize;
	height: $particleSize;
	border-radius: $particleSize;
	backface-visibility: hidden;
	position: absolute;
	animation-name: move;
	animation-duration: $animationDuration;
	animation-timing-function: linear;
	animation-iteration-count: infinite;
	$colors: (#583c87, #e45a84, #ffacac);
	@for $i from 1 through $amount {
		&:nth-child(#{$i}) {
			color: list.nth($colors, math.random(list.length($colors)));
			top: math.random(100) * 1%;
			left: math.random(100) * 1%;
			animation-duration: math.div(math.random(math.div($animationDuration, 1s) * 10), 10) *
				1s +
				10s;
			animation-delay: math.div(math.random(math.div($animationDuration + 10s, 1s) * 10), 10) * -1s;
			transform-origin: (math.random(50) - 25) * 1vw (math.random(50) - 25) * 1vh;
			$blurRadius: (math.random() + 0.5) * $particleSize * 0.5;
			$x: if(math.random() > 0.5, -1, 1);
			box-shadow: ($particleSize * 2 * $x) 0 $blurRadius currentColor;
		}
	}
}

@keyframes move {
	100% {
		transform: translate3d(0, 0, 1px) rotate(360deg);
	}
}
</style>
