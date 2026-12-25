<script lang="ts">
	import '../app.css';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';
	import { app } from '#lib/client/state.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import RewardModal from '#lib/components/RewardModal.svelte';
	import { formatCountdown } from '#lib/utils/format';

	let { data, children }: LayoutProps = $props();

	$effect(() => {
		app.init(data.initialView);
	});

	const view = $derived(app.view ?? data.initialView);
	const pathname = $derived(page.url.pathname);
	const activeFocus = $derived(view.focus.active);
	const readyCount = $derived(view.plots.filter((p) => p.ready).length);
	const sun = $derived(view.sun);

	let clock = $state(Date.now());
	$effect(() => {
		const id = setInterval(() => {
			clock = Date.now();
		}, 500);
		return () => clearInterval(id);
	});

	const focusRemain = $derived(
		activeFocus ? Math.max(0, activeFocus.endsAt - (clock + app.serverOffset)) : 0
	);

	const navItems = [
		{ href: '/', label: '花园', icon: 'garden' },
		{ href: '/codex', label: '图鉴', icon: 'codex' },
		{ href: '/focus', label: '专注', icon: 'focus' },
		{ href: '/greenhouse', label: '温室', icon: 'greenhouse' }
	];

	function isActive(href: string): boolean {
		if (href === '/') return pathname === '/';
		if (href === '/codex') return pathname === '/codex' || pathname.startsWith('/species');
		return pathname === href || pathname.startsWith(`${href}/`);
	}

	function titleForPath(path: string): string {
		if (path === '/') return '花园';
		if (path === '/codex') return '物种图鉴';
		if (path.startsWith('/species')) return '物种档案';
		if (path === '/focus') return '专注';
		if (path === '/greenhouse') return '温室';
		if (path === '/login') return '进入花园';
		return '花间';
	}

	// 同步季节到 html，用于全站季节配色
	$effect(() => {
		if (typeof document !== 'undefined') {
			document.documentElement.dataset.season = view.weather.seasonId;
			const meta = document.querySelector('meta[name="theme-color"]');
			if (meta) {
				const colors: Record<string, string> = {
					spring: '#f8f3e8',
					summer: '#f7f3e4',
					autumn: '#f6efe1',
					winter: '#f3f3ed'
				};
				meta.setAttribute('content', colors[view.weather.seasonId] ?? '#f5f0e3');
			}
		}
	});

	// 轮询与联网恢复
	$effect(() => {
		app.startPolling(20000);
		const onVisible = () => {
			if (document.visibilityState === 'visible') void app.sync();
		};
		document.addEventListener('visibilitychange', onVisible);
		return () => document.removeEventListener('visibilitychange', onVisible);
	});

	// 专注倒计时结束后自动结算
	$effect(() => {
		const active = view.focus.active;
		if (!active) return;
		const check = () => {
			const serverNow = Date.now() + app.serverOffset;
			if (serverNow >= active.endsAt + 250 && navigator.onLine) {
				void app.autoCompleteFocus();
			}
		};
		check();
		const id = setInterval(check, 500);
		return () => clearInterval(id);
	});

	// 页面标题：专注中显示倒计时
	$effect(() => {
		const active = view.focus.active;
		const path = pathname;
		if (!active) {
			document.title = `${titleForPath(path)} · 花间`;
			return;
		}
		const update = () => {
			const remain = active.endsAt - (Date.now() + app.serverOffset);
			document.title = remain > 0 ? `${formatCountdown(remain)} · 专注中 · 花间` : '专注完成 · 花间';
		};
		update();
		const id = setInterval(update, 1000);
		return () => clearInterval(id);
	});
</script>

<div class="app-shell flex min-h-dvh flex-col">
	<header class="top-bar">
		<div class="top-bar-inner">
			<a href="/" class="brand" aria-label="花间首页">
				<span class="brand-mark" aria-hidden="true">
					<svg viewBox="0 0 40 40" width="34" height="34">
						<circle cx="20" cy="20" r="19" fill="#e3efdd" />
						<path d="M20 30V17" fill="none" stroke="#46713d" stroke-width="2.6" stroke-linecap="round" />
						<path d="M20 18c0-5-3.2-8.2-8-8.8 0 5 3.2 8.2 8 8.8Z" fill="#7da76b" />
						<path d="M20 22c0-4.4 2.8-7.4 7-7.8 0 4.4-2.8 7.4-7 7.8Z" fill="#a2c394" />
						<circle cx="20" cy="14" r="3" fill="#e38b97" />
						<circle cx="20" cy="14" r="1.2" fill="#f5cf6b" />
					</svg>
				</span>
				<span class="brand-text">
					<span class="display-title brand-name">花间</span>
					<span class="brand-sub">慢慢生长的花园</span>
				</span>
			</a>

			<nav class="desktop-nav" aria-label="主导航">
				{#each navItems as item (item.href)}
					<a href={item.href} class="desktop-nav-item" data-active={isActive(item.href)}>
						<Icon name={item.icon} size={17} />
						{item.label}
						{#if item.href === '/' && readyCount > 0}
							<span class="nav-dot nav-dot-sun">{readyCount}</span>
						{/if}
					</a>
				{/each}
			</nav>

			<div class="top-actions">
				{#if activeFocus}
					<a href="/focus" class="focus-pill" aria-label="正在专注，点击查看">
						<span class="pulse-dot"></span>
						<span class="tabular font-semibold">{formatCountdown(focusRemain)}</span>
						<span class="hidden sm:inline">专注中</span>
					</a>
				{/if}
				<span class="sun-chip" title="阳光用于升级温室">
					<Icon name="sun" size={16} />
					<span class="tabular font-semibold">{sun}</span>
				</span>
			</div>
		</div>
	</header>

	{#if app.offline}
		<div class="offline-bar" role="status">
			<Icon name="wifiOff" size={15} />
			<span>{app.cached ? '当前离线，正在显示上次的花园画面' : '当前网络不可用'}</span>
			<button class="btn btn-sm btn-ghost" onclick={() => app.sync()}>重试连接</button>
		</div>
	{/if}

	<main class="flex-1">
		<div class="page-wrap">
			{@render children()}
		</div>
	</main>

	<nav class="bottom-nav md:hidden" aria-label="底部导航">
		{#each navItems as item (item.href)}
			<a href={item.href} class="nav-item" data-active={isActive(item.href)}>
				<span class="relative">
					<Icon name={item.icon} size={22} />
					{#if item.href === '/' && readyCount > 0}
						<span class="nav-badge">{readyCount}</span>
					{/if}
					{#if item.href === '/focus' && activeFocus}
						<span class="nav-badge nav-badge-focus">{formatCountdown(focusRemain)}</span>
					{/if}
				</span>
				<span>{item.label}</span>
			</a>
		{/each}
	</nav>

	{#if app.toast}
		{#key app.toast.id}
			<div
				class="toast anim-pop {app.toast.tone === 'error' ? 'tone-error' : app.toast.tone === 'success' ? 'tone-success' : ''}"
				role="status"
			>
				<Icon
					name={app.toast.tone === 'error' ? 'info' : app.toast.tone === 'success' ? 'check' : 'info'}
					size={16}
				/>
				<span>{app.toast.message}</span>
			</div>
		{/key}
	{/if}

	{#if app.reward}
		<RewardModal
			reward={app.reward}
			species={app.view?.species[app.reward.seedSlug]}
			onClose={() => app.dismissReward()}
			onGoGarden={() => {
				app.dismissReward();
				void goto('/');
			}}
		/>
	{/if}
</div>

<style>
	.top-bar {
		position: sticky;
		top: 0;
		z-index: 35;
		background: rgba(251, 248, 241, 0.82);
		border-bottom: 1px solid rgba(88, 110, 78, 0.1);
		backdrop-filter: blur(16px);
	}
	.top-bar-inner {
		max-width: 76rem;
		margin: 0 auto;
		padding: 0.6rem 1rem;
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	@media (min-width: 768px) {
		.top-bar-inner {
			padding: 0.75rem 2rem;
		}
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		flex: none;
	}
	.brand-mark {
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.brand-text {
		display: flex;
		flex-direction: column;
		line-height: 1.05;
	}
	.brand-name {
		font-size: 1.35rem;
		color: var(--color-moss-700);
	}
	.brand-sub {
		font-size: 0.62rem;
		letter-spacing: 0.08em;
		color: var(--color-ink-faint);
		margin-top: 2px;
	}
	@media (max-width: 420px) {
		.brand-sub {
			display: none;
		}
	}
	.desktop-nav {
		display: none;
		align-items: center;
		gap: 0.3rem;
		margin: 0 auto;
		padding: 0.25rem;
		border-radius: 999px;
		background: rgba(240, 231, 213, 0.55);
		border: 1px solid rgba(88, 110, 78, 0.08);
	}
	@media (min-width: 768px) {
		.desktop-nav {
			display: flex;
		}
	}
	.desktop-nav-item {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.45rem 0.95rem;
		border-radius: 999px;
		font-size: 0.84rem;
		font-weight: 600;
		color: var(--color-ink-soft);
		transition: all 0.2s ease;
	}
	.desktop-nav-item:hover {
		color: var(--color-moss-700);
	}
	.desktop-nav-item[data-active='true'] {
		background: #fffdf7;
		color: var(--color-moss-700);
		box-shadow: 0 4px 12px -8px rgba(45, 65, 45, 0.4);
	}
	.nav-dot {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 1rem;
		height: 1rem;
		padding: 0 0.2rem;
		border-radius: 999px;
		font-size: 0.6rem;
		font-weight: 700;
	}
	.nav-dot-sun {
		background: var(--color-sun-300);
		color: #6b4712;
	}
	.top-actions {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex: none;
	}
	@media (min-width: 768px) {
		.top-actions {
			margin-left: 0;
			min-width: 8.5rem;
			justify-content: flex-end;
		}
	}
	.sun-chip {
		display: inline-flex;
		align-items: center;
		gap: 0.28rem;
		padding: 0.35rem 0.7rem;
		border-radius: 999px;
		background: var(--color-sun-100);
		border: 1px solid rgba(221, 160, 45, 0.25);
		color: #8a5e12;
		font-size: 0.82rem;
	}
	.focus-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.35rem 0.7rem;
		border-radius: 999px;
		background: var(--color-moss-50);
		border: 1px solid rgba(94, 140, 80, 0.25);
		color: var(--color-moss-700);
		font-size: 0.78rem;
	}
	.pulse-dot {
		width: 7px;
		height: 7px;
		border-radius: 999px;
		background: var(--color-moss-500);
		box-shadow: 0 0 0 0 rgba(94, 140, 80, 0.5);
		animation: ready-pulse 1.8s ease-in-out infinite;
	}
	.offline-bar {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		padding: 0.4rem 1rem;
		background: #f8edd8;
		color: #8a5e12;
		font-size: 0.8rem;
		border-bottom: 1px solid rgba(221, 160, 45, 0.25);
	}
	.toast {
		position: fixed;
		left: 50%;
		bottom: calc(5.2rem + env(safe-area-inset-bottom));
		transform: translateX(-50%);
		z-index: 80;
		display: flex;
		align-items: center;
		gap: 0.45rem;
		max-width: min(92vw, 28rem);
		padding: 0.65rem 1rem;
		border-radius: 999px;
		background: rgba(45, 58, 47, 0.92);
		color: #fffdf6;
		font-size: 0.84rem;
		font-weight: 500;
		box-shadow: 0 14px 32px -14px rgba(25, 35, 25, 0.65);
		backdrop-filter: blur(8px);
	}
	.toast.tone-error {
		background: rgba(156, 61, 61, 0.94);
	}
	.toast.tone-success {
		background: rgba(54, 90, 49, 0.94);
	}
	@media (min-width: 768px) {
		.toast {
			bottom: 2rem;
		}
	}
	.nav-badge-focus {
		right: calc(50% - 2.2rem);
		width: auto;
		padding: 0 0.25rem;
		background: var(--color-moss-600);
		box-shadow: 0 2px 6px rgba(54, 90, 49, 0.45);
		font-size: 0.54rem;
	}
</style>
