<script lang="ts">
	interface Props {
		watering?: boolean;
		size?: number | string;
		class?: string;
	}
	let { watering = false, size = 120, class: className = '' }: Props = $props();
</script>

<svg
	viewBox="0 0 140 150"
	width={size}
	height={size}
	class={className}
	style="overflow: visible"
	role="img"
	aria-label="园丁阿禾"
>
	<ellipse cx="70" cy="143" rx="32" ry="6" fill="#2d3a2f" opacity="0.12" />
	<!-- 腿和雨靴 -->
	<rect x="56" y="116" width="10" height="22" rx="5" fill="#46613f" />
	<rect x="74" y="116" width="10" height="22" rx="5" fill="#46613f" />
	<path d="M52 136h16v6H53a4 4 0 0 1-1-6Z" fill="#8a6540" />
	<path d="M72 136h16a4 4 0 0 1-1 6H72Z" fill="#8a6540" />
	<!-- 身体：衬衫 + 背带裤 -->
	<path d="M48 86c2-10 10-16 22-16s20 6 22 16l4 32H44Z" fill="#f4ecd9" stroke="#d8c9ae" stroke-width="1.5" />
	<path d="M54 92h32l5 28H49Z" fill="#5e8c50" />
	<path d="M56 92l7-17M84 92l-7-17" stroke="#46713d" stroke-width="4" stroke-linecap="round" />
	<circle cx="63" cy="78" r="2.8" fill="#f5cf6b" />
	<circle cx="77" cy="78" r="2.8" fill="#f5cf6b" />
	<rect x="60" y="100" width="20" height="12" rx="4" fill="#46713d" opacity="0.7" />
	<path d="M65 106c2-3 8-3 10 0" fill="none" stroke="#c6dcbc" stroke-width="1.8" stroke-linecap="round" />
	<!-- 左臂 -->
	<path d="M50 88c-8 4-12 12-12 20 0 3 2 5 5 5s5-2 5-5c0-5 3-9 8-11Z" fill="#f4ecd9" stroke="#d8c9ae" stroke-width="1.5" />
	<circle cx="42" cy="112" r="5.5" fill="#f3d2ae" />
	<!-- 右臂 + 浇水壶 -->
	<path d="M90 88c8 3 14 10 16 18 1 3-1 6-4 7-3 0-5-1-6-4-2-5-5-8-10-10Z" fill="#f4ecd9" stroke="#d8c9ae" stroke-width="1.5" />
	<g transform="rotate({watering ? -8 : 0} 108 112)" style="transform-origin:108px 112px">
		<path d="M104 104h22l3 20h-28Z" fill="#93b8c4" stroke="#6d96a4" stroke-width="1.6" />
		<path d="M104 108c-6 0-12 4-16 10l4 3c4-4 8-6 12-6Z" fill="#93b8c4" stroke="#6d96a4" stroke-width="1.4" />
		<path d="M124 108c6 0 10 3 10 7" fill="none" stroke="#6d96a4" stroke-width="3" stroke-linecap="round" />
		<ellipse cx="115" cy="102" rx="10" ry="4" fill="#b7d3dc" stroke="#6d96a4" stroke-width="1.4" />
		<path d="M110 118h10" stroke="#dcf0f5" stroke-width="2" stroke-linecap="round" opacity="0.7" />
	</g>
	{#if watering}
		<g fill="#9fd0e2">
			<circle class="drop" cx="88" cy="124" r="2" />
			<circle class="drop drop-2" cx="82" cy="128" r="1.7" />
			<circle class="drop drop-3" cx="92" cy="130" r="1.5" />
		</g>
	{/if}
	<!-- 头部 -->
	<circle cx="70" cy="60" r="21" fill="#f6d7b8" />
	<path d="M50 58c2-14 11-21 20-21s18 7 20 21c-6-5-12-7-20-7s-14 2-20 7Z" fill="#6b4a35" />
	<!-- 眼睛与笑脸 -->
	<path d="M59 62q3-4 6 0M75 62q3-4 6 0" fill="none" stroke="#4a382b" stroke-width="2" stroke-linecap="round" />
	<path d="M65 70q5 5 10 0" fill="none" stroke="#a4573f" stroke-width="2" stroke-linecap="round" />
	<ellipse cx="56" cy="68" rx="4" ry="2.6" fill="#f0a9a4" opacity="0.65" />
	<ellipse cx="84" cy="68" rx="4" ry="2.6" fill="#f0a9a4" opacity="0.65" />
	<!-- 草帽 -->
	<ellipse cx="70" cy="45" rx="34" ry="10" fill="#f0d48c" stroke="#d8b86c" stroke-width="1.6" />
	<path d="M50 45c1-14 9-22 20-22s19 8 20 22c-6-3-12-5-20-5s-14 2-20 5Z" fill="#f6e0a6" stroke="#d8b86c" stroke-width="1.6" />
	<path d="M51 42c12 5 26 5 38 0" fill="none" stroke="#5e8c50" stroke-width="4" stroke-linecap="round" />
	<circle cx="88" cy="42" r="4" fill="#e38b97" />
	<circle cx="88" cy="42" r="1.6" fill="#f5cf6b" />
</svg>

<style>
	.drop {
		animation: drop-fall 1.1s ease-in infinite;
	}
	.drop-2 {
		animation-delay: 0.35s;
	}
	.drop-3 {
		animation-delay: 0.65s;
	}
</style>
