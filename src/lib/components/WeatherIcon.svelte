<script lang="ts">
	import type { WeatherId } from '#lib/types';

	interface Props {
		type: WeatherId;
		size?: number | string;
		class?: string;
		animate?: boolean;
	}
	let { type, size = 40, class: className = '', animate = true }: Props = $props();
</script>

<svg
	viewBox="0 0 64 64"
	width={size}
	height={size}
	class="{className} {animate ? 'anim-bob' : ''}"
	style="overflow: visible"
	aria-hidden="true"
>
	{#if type === 'sunny'}
		<g>
			<circle cx="32" cy="32" r="13" fill="#f5cf6b" />
			<circle cx="27" cy="27" r="5" fill="#fae3a3" opacity="0.8" />
			<g stroke="#eeb944" stroke-width="3.6" stroke-linecap="round">
				<path d="M32 8v7M32 49v7M8 32h7M49 32h7M15 15l5 5M44 44l5 5M49 15l-5 5M20 44l-5 5" />
			</g>
		</g>
	{:else if type === 'partly_cloudy'}
		<circle cx="40" cy="24" r="11" fill="#f5cf6b" />
		<g stroke="#eeb944" stroke-width="3" stroke-linecap="round">
			<path d="M40 6v4M55 12l-3 3M58 24h-4" />
		</g>
		<path d="M18 46a9 9 0 0 1 1-18 13 13 0 0 1 25 3 8 8 0 0 1 2 15Z" fill="#fbfdfe" stroke="#cfe0e8" stroke-width="2" />
	{:else if type === 'cloudy'}
		<path d="M14 40a10 10 0 0 1 1-20 14 14 0 0 1 27 3 9 9 0 0 1 3 17Z" fill="#eef3f5" stroke="#c5d6de" stroke-width="2" />
		<path d="M22 48h22a7 7 0 0 0 1-14 11 11 0 0 0-21 2 6 6 0 0 0-2 12Z" fill="#fbfdfe" stroke="#c5d6de" stroke-width="2" />
	{:else if type === 'drizzle'}
		<path d="M16 36a9 9 0 0 1 1-18 13 13 0 0 1 25 3 8 8 0 0 1 2 15Z" fill="#fbfdfe" stroke="#c5d6de" stroke-width="2" />
		<g stroke="#8bbcd6" stroke-width="3" stroke-linecap="round">
			<path d="M24 44l-2 6M33 44l-2 6M42 44l-2 6" />
		</g>
	{:else if type === 'rain'}
		<path d="M16 34a9 9 0 0 1 1-18 13 13 0 0 1 25 3 8 8 0 0 1 2 15Z" fill="#e9f1f4" stroke="#b9ced8" stroke-width="2" />
		<g stroke="#6aa9ca" stroke-width="3.4" stroke-linecap="round">
			<path d="M22 42l-3 9M32 42l-3 9M42 42l-3 9M27 42l-2 6M37 42l-2 6" />
		</g>
	{:else if type === 'storm'}
		<path d="M16 32a9 9 0 0 1 1-18 13 13 0 0 1 25 3 8 8 0 0 1 2 15Z" fill="#c9d4d9" stroke="#9eb0b8" stroke-width="2" />
		<path d="M35 30l-9 15h8l-5 12 14-18h-8l4-9Z" fill="#f5cf6b" stroke="#dda02d" stroke-width="1.6" stroke-linejoin="round" />
		<g stroke="#6aa9ca" stroke-width="3" stroke-linecap="round">
			<path d="M19 42l-2 8M47 42l-2 8" />
		</g>
	{:else if type === 'heatwave'}
		<circle cx="32" cy="28" r="13" fill="#ee9d4e" />
		<circle cx="27" cy="23" r="5" fill="#f9c686" opacity="0.8" />
		<g stroke="#eeb944" stroke-width="3.4" stroke-linecap="round">
			<path d="M32 5v6M10 28h6M48 28h6M16 12l4 4M48 12l-4 4" />
		</g>
		<g stroke="#d98b4a" stroke-width="2.6" stroke-linecap="round" opacity="0.8">
			<path d="M18 50q5-4 10 0t10 0 10 0" fill="none" />
		</g>
	{:else if type === 'cold_wave'}
		<g stroke="#7faec8" stroke-width="3" stroke-linecap="round">
			<path d="M32 8v48M11 20l42 24M53 20L11 44" />
			<path d="M26 12l6 6 6-6M26 52l6-6 6 6M12 26l7 3-4 7M52 38l-7-3 4-7M52 26l-7 3 4 7M12 38l7-3-4-7" />
		</g>
		<circle cx="32" cy="32" r="7" fill="#dceaf2" stroke="#9cc0d4" stroke-width="2" />
	{:else if type === 'windy'}
		<g fill="none" stroke="#8bbccf" stroke-width="3.4" stroke-linecap="round">
			<path d="M8 22h30a6 6 0 1 0-6-6" />
			<path d="M8 34h42a6 6 0 1 1-6 6" />
			<path d="M12 46h18a5 5 0 1 1-5 5" />
		</g>
	{:else if type === 'snow'}
		<path d="M16 32a9 9 0 0 1 1-18 13 13 0 0 1 25 3 8 8 0 0 1 2 15Z" fill="#fbfdfe" stroke="#c5d6de" stroke-width="2" />
		<g stroke="#a9c9dc" stroke-width="2.4" stroke-linecap="round">
			<path d="M22 42v10M17.5 44.5l9 5M26.5 44.5l-9 5" />
			<path d="M32 45v11M27 47.5l10 6M37 47.5l-10 6" />
			<path d="M42 42v10M37.5 44.5l9 5M46.5 44.5l-9 5" />
		</g>
	{:else}
		<circle cx="32" cy="32" r="13" fill="#f5cf6b" />
	{/if}
</svg>
