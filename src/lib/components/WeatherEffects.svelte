<script lang="ts">
	import type { SeasonId, WeatherId } from '#lib/types';

	interface Props {
		weather: WeatherId;
		season: SeasonId;
		phase?: 'dawn' | 'day' | 'dusk' | 'night';
		class?: string;
	}
	let { weather, season, phase = 'day', class: className = '' }: Props = $props();

	interface Particle {
		left: number;
		delay: number;
		duration: number;
		size: number;
		opacity: number;
		drift: number;
	}
	function rng(seed: number) {
		let a = seed >>> 0;
		return () => {
			a = (a + 0x6d2b79f5) | 0;
			let t = Math.imul(a ^ (a >>> 15), 1 | a);
			t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}
	function particles(seed: number, count: number, opacity = 0.8): Particle[] {
		const r = rng(seed);
		return Array.from({ length: count }, () => ({
			left: Math.round(r() * 1000) / 10,
			delay: Math.round(r() * 80) / 10,
			duration: Math.round((7 + r() * 9) * 10) / 10,
			size: Math.round((6 + r() * 8) * 10) / 10,
			opacity: Math.round((opacity * (0.5 + r() * 0.5)) * 100) / 100,
			drift: Math.round(r() * 40 - 20)
		}));
	}

	const isRain = $derived(weather === 'rain' || weather === 'drizzle' || weather === 'storm');
	const isSnow = $derived(weather === 'snow' || weather === 'cold_wave');
	const isSunny = $derived(weather === 'sunny' || weather === 'partly_cloudy' || weather === 'heatwave');
	const isStorm = $derived(weather === 'storm');

	const rainDrops = $derived(
		isRain
			? Array.from({ length: weather === 'storm' ? 34 : weather === 'drizzle' ? 14 : 24 }, (_, i) => ({
					left: Math.round(((i * 37 + 13) % 97) * 10) / 10,
					delay: Math.round((i * 0.37) * 10) / 10,
					duration: Math.round((0.75 + (i % 5) * 0.12) * 100) / 100,
					height: 12 + (i % 3) * 5
				}))
			: []
	);
	const snowFlakes = $derived(isSnow ? particles(71, weather === 'snow' ? 24 : 12, 0.95) : []);
	const petals = $derived(season === 'spring' && !isRain && !isSnow ? particles(31, 9, 0.85) : []);
	const leaves = $derived(season === 'autumn' && !isRain && !isSnow ? particles(47, 8, 0.85) : []);
	const isNight = $derived(phase === 'night' || phase === 'dusk');
	const fireflies = $derived(
		isNight && !isRain && weather !== 'storm'
			? particles(59, 12, 0.95)
			: season === 'summer' && !isRain && weather !== 'storm'
				? particles(59, 6, 0.9)
				: []
	);
</script>

<div class="fx {className}" aria-hidden="true">
	{#if isSunny}
		<div class="ray ray-1"></div>
		<div class="ray ray-2"></div>
	{/if}
	{#if isStorm}
		<div class="flash"></div>
	{/if}
	{#each rainDrops as d, i (i)}
		<span
			class="drop"
			style="left:{d.left}%; animation-delay:{d.delay}s; animation-duration:{d.duration}s; height:{d.height}px"
		></span>
	{/each}
	{#each snowFlakes as p, i (i)}
		<span
			class="flake"
			style="left:{p.left}%; width:{p.size * 0.55}px; height:{p.size * 0.55}px; opacity:{p.opacity}; animation-delay:{p.delay}s; animation-duration:{p.duration + 5}s"
		></span>
	{/each}
	{#each petals as p, i (i)}
		<span
			class="petal"
			style="left:{p.left}%; width:{p.size}px; height:{p.size * 0.66}px; opacity:{p.opacity}; animation-delay:{p.delay}s; animation-duration:{p.duration + 5}s"
		></span>
	{/each}
	{#each leaves as p, i (i)}
		<span
			class="leaf"
			style="left:{p.left}%; width:{p.size + 2}px; height:{p.size * 0.62}px; opacity:{p.opacity}; animation-delay:{p.delay}s; animation-duration:{p.duration + 4}s"
		></span>
	{/each}
	{#each fireflies as p, i (i)}
		<span
			class="firefly"
			style="left:{p.left}%; top:{30 + ((p.delay * 7) % 48)}%; animation-delay:{p.delay}s; animation-duration:{p.duration * 0.6 + 3}s"
		></span>
	{/each}
</div>

<style>
	.fx {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
		border-radius: inherit;
		z-index: 1;
	}
	.ray {
		position: absolute;
		top: -20%;
		width: 34%;
		height: 120%;
		background: linear-gradient(180deg, rgba(255, 244, 204, 0.55), rgba(255, 244, 204, 0));
		transform-origin: top center;
		animation: ray-drift 9s ease-in-out infinite;
		filter: blur(6px);
	}
	.ray-1 {
		left: 12%;
	}
	.ray-2 {
		left: 54%;
		animation-delay: -4s;
		opacity: 0.6;
	}
	.drop {
		position: absolute;
		top: -8%;
		width: 2px;
		border-radius: 999px;
		background: linear-gradient(180deg, rgba(148, 196, 222, 0.1), rgba(118, 170, 200, 0.85));
		animation: rain-fall 1s linear infinite;
	}
	.flake {
		position: absolute;
		top: -6%;
		border-radius: 999px;
		background: #ffffff;
		box-shadow: 0 0 6px rgba(255, 255, 255, 0.85);
		animation: snow-fall 10s linear infinite;
	}
	.petal {
		position: absolute;
		top: -6%;
		border-radius: 70% 0 70% 0;
		background: linear-gradient(135deg, #f7c9d2, #e999a8);
		animation: petal-fall 9s linear infinite;
	}
	.leaf {
		position: absolute;
		top: -6%;
		border-radius: 70% 0 70% 0;
		background: linear-gradient(135deg, #efbf72, #cf8341);
		animation: leaf-fall 9s linear infinite;
	}
	.firefly {
		position: absolute;
		width: 5px;
		height: 5px;
		border-radius: 999px;
		background: #fff1a8;
		box-shadow: 0 0 10px 3px rgba(255, 233, 150, 0.75);
		animation: float-y 4s ease-in-out infinite;
	}
	.flash {
		position: absolute;
		inset: 0;
		background: rgba(255, 255, 255, 0.65);
		opacity: 0;
		animation: lightning 8s linear infinite;
	}
	@keyframes lightning {
		0%,
		86%,
		100% {
			opacity: 0;
		}
		87% {
			opacity: 0.55;
		}
		88% {
			opacity: 0.05;
		}
		89.5% {
			opacity: 0.4;
		}
		91% {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.ray,
		.drop,
		.flake,
		.petal,
		.leaf,
		.firefly,
		.flash {
			display: none;
		}
	}
</style>
