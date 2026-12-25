<script lang="ts">
	interface Props {
		name: string;
		size?: number | string;
		strokeWidth?: number;
		class?: string;
	}
	let { name, size = 20, strokeWidth = 1.8, class: className = '' }: Props = $props();

	const ICONS: Record<string, string> = {
		garden:
			'<path d="M12 21V11"/><path d="M12 11c0-4-2.5-6.5-6-7 0 4 2.5 6.5 6 7Z"/><path d="M12 14c0-3.5 2.2-5.8 5.5-6.2 0 3.5-2.2 5.8-5.5 6.2Z"/><path d="M4 21h16"/><path d="M7 21c0-2 .8-3.2 2.5-3.7"/>',
		codex:
			'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5Z"/><path d="M4 19a2 2 0 0 1 2-2h14"/><path d="M8 7h8M8 11h5"/>',
		focus:
			'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M9 2h6"/><path d="M12 2v3"/>',
		greenhouse:
			'<path d="M3 21V11L12 4l9 7v10"/><path d="M3 21h18"/><path d="M12 4v17"/><path d="M3 13h18"/><path d="M7 21v-7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v7"/><path d="M12 21v-5"/>',
		sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
		water: '<path d="M12 2.5c3.5 4.6 6 7.8 6 11.2a6 6 0 0 1-12 0c0-3.4 2.5-6.6 6-11.2Z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>',
		fertilizer:
			'<path d="M5 9h14l-1.5 11h-11Z"/><path d="M8 9V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v3"/><path d="M12 12v5M9.5 14.5h5"/>',
		seed: '<path d="M12 21c-5 0-8-3-8-7 4 0 8 2 8 7Z"/><path d="M12 21c5 0 8-3 8-7-4 0-8 2-8 7Z"/><path d="M12 21V9"/><path d="M12 9c0-3 1.5-5.5 4-7 1 3 .5 6-4 7Z"/>',
		harvest:
			'<path d="M5 20V9l7-5 7 5v11"/><path d="M9 20v-6h6v6"/><path d="M3 20h18"/><path d="M12 4v4"/>',
		timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M9 2h6"/>',
		book: '<path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 0-2 2Z"/><path d="M8 7h7M8 11h5"/>',
		leaf: '<path d="M20 4c-8 0-14 4-14 10a5 5 0 0 0 5 5c6 0 9-6 9-15Z"/><path d="M5 20c2-5 6-8 11-10"/>',
		flower:
			'<circle cx="12" cy="12" r="2.4"/><path d="M12 9.6c-1.4-2.8-1.4-5.6 0-7.6 1.4 2 1.4 4.8 0 7.6ZM12 14.4c1.4 2.8 1.4 5.6 0 7.6-1.4-2-1.4-4.8 0-7.6ZM9.6 12c-2.8-1.4-5.6-1.4-7.6 0 2 1.4 4.8 1.4 7.6 0ZM14.4 12c2.8 1.4 5.6 1.4 7.6 0-2-1.4-4.8-1.4-7.6 0Z"/><path d="M12 14.4V21"/>',
		plus: '<path d="M12 5v14M5 12h14"/>',
		close: '<path d="M6 6l12 12M18 6L6 18"/>',
		check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
		chevronLeft: '<path d="M15 5l-7 7 7 7"/>',
		chevronRight: '<path d="M9 5l7 7-7 7"/>',
		chevronDown: '<path d="M5 9l7 7 7-7"/>',
		sparkle:
			'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z"/><path d="M19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7Z"/>',
		info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.5h.01"/>',
		sound: '<path d="M4 9h4l5-4v14l-5-4H4Z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
		soundOff:
			'<path d="M4 9h4l5-4v14l-5-4H4Z"/><path d="M16 9l5 6M21 9l-5 6"/>',
		install:
			'<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16v2H4z"/>',
		reset: '<path d="M4 4v6h6"/><path d="M20 12a8 8 0 1 1-2.3-5.7L20 10"/>',
		lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
		play: '<path d="M8 5l11 7-11 7Z"/>',
		stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
		flame: '<path d="M12 22c4 0 7-3 7-7 0-3-2-5-3.5-7C14 6 13 4 13 2c-2 2-3 5-3 7-1-1-1.8-2.3-2-4C6 7 5 10 5 13c0 5 3 9 7 9Z"/><path d="M12 22c2 0 3.5-1.8 3.5-4 0-1.6-1-2.8-2-3.8C12.7 15 12 16 12 17c-.6-.6-1-1.4-1.2-2.2C9.8 15.6 8.5 17.2 8.5 18c0 2.2 1.5 4 3.5 4Z"/>',
		utensils: '<path d="M7 3v8a2 2 0 0 0 4 0V3"/><path d="M9 11v10"/><path d="M17 3c-1.5 2-2 4-2 6 0 1.5.8 2.5 2 2.5S19 10.5 19 9c0-2-.5-4-2-6Z"/><path d="M17 11.5V21"/>',
		wind: '<path d="M3 8h10a2.5 2.5 0 1 0-2.5-2.5"/><path d="M3 12h15a2.5 2.5 0 1 1-2.5 2.5"/><path d="M3 16h7a2 2 0 1 1-2 2"/>',
		search: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>',
		filter: '<path d="M4 5h16l-6 7v6l-4 2v-8Z"/>',
		arrowRight: '<path d="M4 12h16"/><path d="M14 6l6 6-6 6"/>',
		trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
		wifiOff: '<path d="M3 3l18 18"/><path d="M8.5 13.5a5 5 0 0 1 5.5-1.3"/><path d="M5 10a10 10 0 0 1 4-2.5"/><path d="M14 7.2A10 10 0 0 1 19 10"/><path d="M2 7a15 15 0 0 1 5-3.2"/><path d="M12 19h.01"/>',
		bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4Z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
		fullscreen: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
		droplet: '<path d="M12 3c3.5 4.5 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.5-6.5 6-11Z"/>',
		sprout: '<path d="M12 21V11"/><path d="M12 11c0-4-2.5-6.5-6-7 0 4 2.5 6.5 6 7Z"/><path d="M12 14c0-3.5 2.2-5.8 5.5-6.2 0 3.5-2.2 5.8-5.5 6.2Z"/>',
		heart: '<path d="M12 20s-7-4.3-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.7-7 10-7 10Z"/>',
		calendar: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
		globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"/>',
		thermometer: '<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0Z"/><path d="M12 9v7"/>',
		shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6Z"/><path d="M9 12l2 2 4-4"/>',
		cpu: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/>',
		weather: '<path d="M6 17a4 4 0 0 1 .5-8 6 6 0 0 1 11.5 1.5A3.5 3.5 0 0 1 17.5 17Z"/>',
		location: '<path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
		edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="M13.5 6.5l4 4"/>',
		clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
		gift: '<rect x="3" y="8" width="18" height="5" rx="1.5"/><path d="M5 13v8h14v-8"/><path d="M12 8v13"/><path d="M12 8c-2 0-4-1-4-2.5S10 4 12 8ZM12 8c2 0 4-1 4-2.5S14 4 12 8Z"/>',
		bookmark: '<path d="M6 3h12v18l-6-4-6 4Z"/>',
		download: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/>',
		upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 20h16"/>',
		logout: '<path d="M10 4H5v16h5"/><path d="M14 8l5 4-5 4"/><path d="M19 12H9"/>'
	};

	const inner = $derived(ICONS[name] ?? '');
</script>

<svg
	viewBox="0 0 24 24"
	width={size}
	height={size}
	fill="none"
	stroke="currentColor"
	stroke-width={strokeWidth}
	stroke-linecap="round"
	stroke-linejoin="round"
	class={className}
	aria-hidden="true"
>
	{@html inner}
</svg>
