<script lang="ts">
	import { app } from '#lib/client/state.svelte';
	import {
		FERTILIZER_MAP,
		FOCUS_MAX_MINUTES,
		FOCUS_MIN_MINUTES,
		FOCUS_PRESETS,
		FOCUS_PROTECTION_MAX,
		FOCUS_PROTECTION_MIN_MINUTES,
		FOCUS_TIERS,
		RARITY_META,
		focusSunBase,
		getFocusTier
	} from '#lib/game/config';
	import {
		formatCountdown,
		formatDayLabel,
		formatMinutes,
		formatTimeLabel,
		relativeTime
	} from '#lib/utils/format';
	import Icon from '#lib/components/Icon.svelte';
	import PlantArt from '#lib/components/PlantArt.svelte';

	const view = $derived(app.view);
	const active = $derived(view?.focus.active ?? null);
	const stats = $derived(view?.focus.stats);
	const sessions = $derived(view?.focus.sessions ?? []);
	const protectionCards = $derived(view?.focus.protectionCards ?? 0);
	const activeSpecies = $derived(active && view ? view.species[active.seedSlug] : undefined);

	// 神秘花种预览（未开始专注时使用）
	const mysteryVisual = {
		arch: 'flower',
		sub: 'daisy',
		seed: 20260101,
		f: [338, 68, 72] as [number, number, number],
		a: [44, 82, 60] as [number, number, number],
		l: [136, 42, 38] as [number, number, number],
		d: [140, 44, 26] as [number, number, number],
		h: 'm' as const,
		role: 'flower' as const,
		climate: 'temperate' as const,
		edible: false,
		totalDays: 60,
		germFrac: 0.1
	};

	let selectedMinutes = $state(25);
	let starting = $state(false);
	let showAbandon = $state(false);
	let fullscreen = $state(false);
	let notifPermission = $state<NotificationPermission>('default');

	let clock = $state(Date.now());
	$effect(() => {
		const id = setInterval(() => (clock = Date.now()), 500);
		return () => clearInterval(id);
	});
	const serverNow = $derived(clock + app.serverOffset);
	const remainMs = $derived(active ? Math.max(0, active.endsAt - serverNow) : 0);
	const elapsedMs = $derived(active ? Math.max(0, serverNow - active.startedAt) : 0);
	const progress = $derived(active ? Math.min(1, elapsedMs / (active.minutes * 60_000)) : 0);

	const tier = $derived(getFocusTier(selectedMinutes));
	const activeTier = $derived(active ? getFocusTier(active.minutes) : null);
	const sunBase = $derived(focusSunBase(selectedMinutes));

	const tierColor: Record<string, string> = {
		sprout: '#7da76b',
		bud: '#5e8c50',
		bloom: '#e38b97',
		deep: '#8b72b8',
		flow: '#dda02d'
	};
	const ringColor = $derived(active ? (tierColor[active.tierId] ?? '#5e8c50') : (tierColor[tier.id] ?? '#5e8c50'));

	const attempted = $derived(active ? active.minutes * 60_000 : selectedMinutes * 60_000);
	const ringRadius = 104;
	const ringCirc = 2 * Math.PI * ringRadius;
	const ringOffset = $derived(active ? ringCirc * (1 - progress) : 0);

	// 守护种子成长阶段
	const seedStage = $derived.by(() => {
		if (!active) return 'bud' as const;
		if (progress < 0.14) return 'seed' as const;
		if (progress < 0.36) return 'sprout' as const;
		if (progress < 0.62) return 'leafy' as const;
		if (progress < 0.86) return 'bud' as const;
		return 'bloom' as const;
	});

	// 7 日柱状图高度
	const maxDaily = $derived(Math.max(1, ...(stats?.daily.map((d) => d.minutes) ?? [1])));
	const bonusStreakDays = $derived(stats ? Math.min(5, Math.max(0, stats.streak - 1)) : 0);
	const tierRows = $derived(
		FOCUS_TIERS.map((t) => ({ t, current: (active ? active.tierId : tier.id) === t.id }))
	);
	const nextBonusPct = $derived(stats ? Math.min(5, Math.max(0, stats.streak)) * 10 : 0);

	function rarityHint(weights: Partial<Record<string, number>>): string {
		return Object.entries(weights)
			.map(([r, w]) => `${RARITY_META[r as keyof typeof RARITY_META]?.label ?? r} ${Math.round((w as number) * 100)}%`)
			.join(' · ');
	}

	async function startFocus() {
		if (starting || app.busy) return;
		starting = true;
		const res = await app.focusStart(selectedMinutes);
		starting = false;
		if (res.ok) {
			showAbandon = false;
			void requestWakeLock();
		}
	}

	async function confirmAbandon() {
		const res = await app.focusAbandon();
		if (res.ok) showAbandon = false;
	}

	async function toggleFullscreen() {
		try {
			if (document.fullscreenElement) {
				await document.exitFullscreen();
				fullscreen = false;
			} else {
				await document.documentElement.requestFullscreen();
				fullscreen = true;
			}
		} catch {
			// 浏览器不支持时忽略
		}
	}

	async function requestWakeLock() {
		try {
			const nav = navigator as Navigator & {
				wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
			};
			await nav.wakeLock?.request('screen');
		} catch {
			// 低电量或浏览器限制时忽略
		}
	}

	async function enableNotifications() {
		if (!('Notification' in window)) {
			app.showToast('当前浏览器不支持系统通知，完成时也会播放提示音。', 'info');
			return;
		}
		try {
			const p = await Notification.requestPermission();
			notifPermission = p;
			if (p === 'granted') app.showToast('已开启完成提醒，切到后台也会通知你。', 'success');
			else app.showToast('没有获得通知权限，可以在浏览器设置里再打开。', 'info');
		} catch {
			// ignore
		}
	}

	$effect(() => {
		if (typeof Notification !== 'undefined') notifPermission = Notification.permission;
		const onChange = () => {
			fullscreen = !!document.fullscreenElement;
		};
		document.addEventListener('fullscreenchange', onChange);
		return () => document.removeEventListener('fullscreenchange', onChange);
	});

	// 开始专注后自动申请屏幕常亮
	$effect(() => {
		if (active) void requestWakeLock();
	});
</script>

<div class="space-y-4 pb-4">
	<!-- 头部 -->
	<section class="focus-hero">
		<div class="relative z-10 max-w-2xl">
			<p class="eyebrow">专注花园 · 番茄钟</p>
			<h1 class="display-title text-3xl md:text-4xl mt-1">把时间种进土里，等一朵花醒来</h1>
			<p class="text-sm muted mt-2 leading-relaxed">
				选择一段专注时间，守护一颗花种。期间专注于手头的事，计时结束它就会发芽，带着阳光与催芽进度加入你的花园；
				提前放弃的话，花种会枯萎，也没有奖励。每天完成至少一次专注还能累积连续天数，阳光奖励最多 +50%。
			</p>
			<div class="flex flex-wrap gap-2 mt-3">
				<span class="chip chip-moss"><Icon name="timer" size={13} />专注时长 10–240 分钟</span>
				<span class="chip chip-blush"><Icon name="sparkle" size={13} />完成即得新种子</span>
				<span class="chip chip-sun"><Icon name="flame" size={13} />连续 {stats?.streak ?? 0} 天</span>
				<span class="chip chip-cream"><Icon name="shield" size={13} />保护卡 {protectionCards}/{FOCUS_PROTECTION_MAX}</span>
			</div>
		</div>
		<div class="focus-hero-art" aria-hidden="true">
			<div class="hero-orb orb-1"></div>
			<div class="hero-orb orb-2"></div>
		</div>
	</section>

	<!-- 统计 -->
	<div class="stats-grid">
		<div class="stat-card">
			<span class="stat-card-icon" style="background:#f1f6ee;color:#46713d"><Icon name="timer" size={18} /></span>
			<div>
				<p class="text-xs faint">今日专注</p>
				<p class="display-title text-xl mt-0.5">{stats?.todayMinutes ?? 0}<span class="text-xs font-normal muted ml-1">分钟</span></p>
			</div>
		</div>
		<div class="stat-card">
			<span class="stat-card-icon" style="background:#fdf3d7;color:#a26a22"><Icon name="flame" size={18} /></span>
			<div>
				<p class="text-xs faint">连续专注</p>
				<p class="display-title text-xl mt-0.5">{stats?.streak ?? 0}<span class="text-xs font-normal muted ml-1">天</span>
					<span class="text-[10px] faint ml-1">最佳 {stats?.bestStreak ?? 0} 天</span>
				</p>
			</div>
		</div>
		<div class="stat-card">
			<span class="stat-card-icon" style="background:#eee9f9;color:#7a5a9e"><Icon name="clock" size={18} /></span>
			<div>
				<p class="text-xs faint">累计专注</p>
				<p class="display-title text-xl mt-0.5">{formatMinutes(stats?.totalMinutes ?? 0)}</p>
			</div>
		</div>
		<div class="stat-card">
			<span class="stat-card-icon" style="background:#fbeaee;color:#b06a86"><Icon name="check" size={18} /></span>
			<div>
				<p class="text-xs faint">完成次数</p>
				<p class="display-title text-xl mt-0.5">{stats?.totalSessions ?? 0}<span class="text-xs font-normal muted ml-1">次</span></p>
			</div>
		</div>
	</div>

	<div class="grid gap-4 lg:grid-cols-12">
		<!-- 计时主卡片 -->
		<section class="card timer-card lg:col-span-7">
			{#if active && activeSpecies}
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div>
						<p class="eyebrow">{active.tierName} · 专注进行中</p>
						<h2 class="section-heading mt-1">守护花种：{activeSpecies.nameZh}</h2>
					</div>
					<span class="chip chip-moss"><Icon name="shield" size={13} />守护中</span>
				</div>

				<div class="timer-wrap active">
					<svg class="timer-svg" viewBox="0 0 240 240" aria-hidden="true">
						<circle cx="120" cy="120" r={ringRadius} fill="none" stroke="rgba(88,110,78,0.12)" stroke-width="11" />
						<circle
							class="timer-ring"
							cx="120"
							cy="120"
							r={ringRadius}
							fill="none"
							stroke={ringColor}
							stroke-width="11"
							stroke-linecap="round"
							stroke-dasharray={ringCirc}
							stroke-dashoffset={ringOffset}
						/>
					</svg>
					<div class="timer-center">
						<div class="timer-plant">
							<PlantArt
								visual={activeSpecies.visual}
								stage={seedStage}
								season={view?.weather.seasonId ?? 'spring'}
								label={activeSpecies.nameZh}
								animate={true}
							/>
						</div>
						<p class="display-title text-4xl md:text-5xl tabular text-[#2d3a2f] mt-1">{formatCountdown(remainMs)}</p>
						<p class="text-xs muted mt-1">已陪伴 {Math.floor(elapsedMs / 60_000)} / {active.minutes} 分钟</p>
					</div>
				</div>

				<div class="flex flex-wrap items-center justify-center gap-2">
					<span class="chip chip-sun">阳光 +{active.sunBase}</span>
					<span class="chip chip-moss"><Icon name="seed" size={12} />{activeSpecies.nameZh} · 催芽 +{Math.round(active.seedBonus * 100)}%</span>
					{#if active.fertilizer}
						<span class="chip chip-soil"><Icon name="fertilizer" size={12} />{FERTILIZER_MAP[active.fertilizer].nameZh} ×1</span>
					{/if}
				</div>

				<div class="focus-active-note mt-4">
					<Icon name="leaf" size={16} class="text-[#46713d] flex-none mt-0.5" />
					<p class="text-xs muted leading-relaxed">
					花种会随着倒计时慢慢长大。提前放弃会让它枯萎且没有奖励；完成后奖励会自动发放到账，并弹出种子卡。
						如果困了或想休息，先放弃也没关系，下次再来就好。
					</p>
				</div>

				<div class="flex flex-wrap items-center justify-between gap-3 mt-4">
					<div class="flex items-center gap-1.5">
						<button class="icon-btn" onclick={() => app.toggleSound()} aria-label={app.soundEnabled ? '关闭提示音' : '开启提示音'} title={app.soundEnabled ? '提示音：开' : '提示音：关'}>
							<Icon name={app.soundEnabled ? 'sound' : 'soundOff'} size={19} />
						</button>
						<button class="icon-btn" onclick={toggleFullscreen} aria-label="沉浸全屏" title="沉浸全屏">
							<Icon name="fullscreen" size={19} />
						</button>
						<button class="icon-btn" onclick={enableNotifications} aria-label="开启完成通知" title="开启完成通知">
							<Icon name="bell" size={19} />
						</button>
					</div>
					<button class="btn btn-ghost" onclick={() => (showAbandon = true)}>
						<Icon name="stop" size={15} />放弃本次专注
					</button>
				</div>
			{:else}
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div>
						<p class="eyebrow">准备开始</p>
						<h2 class="section-heading mt-1">选一个时长，让花种陪你专注</h2>
					</div>
					<span class="chip chip-cream">今日首次完成 +20% 阳光</span>
				</div>

				<div class="timer-wrap">
					<svg class="timer-svg" viewBox="0 0 240 240" aria-hidden="true">
						<circle cx="120" cy="120" r={ringRadius} fill="none" stroke="rgba(88,110,78,0.12)" stroke-width="11" />
						<circle
							class="timer-ring"
							cx="120"
							cy="120"
							r={ringRadius}
							fill="none"
							stroke={ringColor}
							stroke-width="11"
							stroke-linecap="round"
							stroke-dasharray={ringCirc}
							stroke-dashoffset={0}
						/>
					</svg>
					<div class="timer-center">
						<div class="timer-plant mystery">
							<PlantArt visual={mysteryVisual} variantId="pastel" stage="bud" label="神秘花种" animate={true} />
							<span class="mystery-sparkle"><Icon name="sparkle" size={18} /></span>
						</div>
						<p class="display-title text-4xl md:text-5xl tabular text-[#2d3a2f] mt-1">
							{String(Math.floor(selectedMinutes)).padStart(2, '0')}:00
						</p>
						<p class="text-xs muted mt-1">完成后揭晓守护花种</p>
					</div>
				</div>

				<!-- 时长选择 -->
				<div class="flex flex-wrap justify-center gap-2">
					{#each FOCUS_PRESETS as m (m)}
						<button
							class="duration-pill"
							data-active={selectedMinutes === m}
							onclick={() => (selectedMinutes = m)}
						>
							<span class="text-sm font-bold">{m}</span>
							<span class="text-[10px]">分钟</span>
						</button>
					{/each}
				</div>

				<div class="custom-duration mt-3">
					<div class="flex items-center justify-between text-xs">
						<span class="muted">自定义时长</span>
						<span class="font-semibold tabular">{selectedMinutes} 分钟</span>
					</div>
					<input
						class="focus-range mt-2"
						type="range"
						min={FOCUS_MIN_MINUTES}
						max={FOCUS_MAX_MINUTES}
						step="1"
						bind:value={selectedMinutes}
						aria-label="自定义专注时长"
					/>
					<div class="flex justify-between text-[10px] faint mt-1">
						<span>{FOCUS_MIN_MINUTES} 分钟</span>
						<span>{FOCUS_MAX_MINUTES} 分钟</span>
					</div>
				</div>

				<!-- 奖励预览 -->
				<div class="reward-preview mt-4">
					<div class="flex items-center justify-between gap-2">
						<div>
							<p class="eyebrow">完成奖励</p>
							<p class="text-sm font-semibold mt-0.5">{tier.nameZh} · 约 {sunBase} 阳光</p>
						</div>
						<span class="chip chip-sun"><Icon name="sparkle" size={12} />{tier.seedHint}</span>
					</div>
					<div class="reward-preview-grid mt-3">
						<div class="reward-box">
							<span class="reward-box-icon" style="background:#fdf3d7;color:#a26a22"><Icon name="sun" size={17} /></span>
							<div>
								<p class="text-xs font-semibold">阳光 +{sunBase}</p>
								<p class="text-[10px] faint">约 {tier.sunRate.toFixed(2)} / 分钟</p>
							</div>
						</div>
						<div class="reward-box">
							<span class="reward-box-icon" style="background:#f1f6ee;color:#46713d"><Icon name="seed" size={17} /></span>
							<div>
								<p class="text-xs font-semibold">守护种子 ×1</p>
								<p class="text-[10px] faint">{rarityHint(tier.seedRarityWeights)}</p>
							</div>
						</div>
						<div class="reward-box">
							<span class="reward-box-icon" style="background:#f5eee0;color:#8a6540"><Icon name="sprout" size={17} /></span>
							<div>
								<p class="text-xs font-semibold">催芽 +{Math.round(tier.sproutBonus * 100)}%</p>
								<p class="text-[10px] faint">种下即带生长进度</p>
							</div>
						</div>
						<div class="reward-box">
							<span class="reward-box-icon" style="background:#f7e6ee;color:#b06a86"><Icon name="fertilizer" size={17} /></span>
							<div>
								<p class="text-xs font-semibold">{tier.fertilizer ? `${FERTILIZER_MAP[tier.fertilizer].nameZh} ×1` : '无化肥'}</p>
								<p class="text-[10px] faint">{tier.fertilizer ? FERTILIZER_MAP[tier.fertilizer].short : '稍长一点会有化肥哦'}</p>
							</div>
						</div>
					</div>
					{#if selectedMinutes >= FOCUS_PROTECTION_MIN_MINUTES}
						<p class="text-[11px] mt-2" style="color:#8a5e12">
							<Icon name="shield" size={12} class="inline-block align-[-2px] mr-1" />
							本次是长专注，完成后还会获得 1 张连击保护卡（最多持有 {FOCUS_PROTECTION_MAX} 张）。
						</p>
					{:else}
						<p class="text-[11px] faint mt-2 leading-relaxed">
							完成 {FOCUS_PROTECTION_MIN_MINUTES} 分钟及以上长专注可获得连击保护卡，用来抵消偶尔漏掉的一天。
						</p>
					{/if}
				</div>

				<button class="btn btn-primary btn-lg w-full mt-4" onclick={startFocus} disabled={starting || app.busy}>
					<Icon name="play" size={17} />
					{starting ? '正在挑选守护花种…' : `开始专注 · ${selectedMinutes} 分钟`}
				</button>
				<p class="text-[11px] faint text-center mt-2 leading-relaxed">
					开始后会计时；刷新或切换页面都不会中断，切到后台也会继续。完成后自动发放奖励并弹出种子卡。
				</p>
			{/if}
		</section>

		<!-- 右侧：连续天数与七日统计 -->
		<div class="space-y-4 lg:col-span-5">
			<section class="card p-5 streak-card">
				<div class="flex items-start justify-between gap-2">
					<div>
						<p class="eyebrow">连续专注</p>
						<h2 class="section-heading mt-1 flex items-center gap-1.5">
							<Icon name="flame" size={20} class="text-[#d98b4a]" />
							{stats?.streak ?? 0} 天
							<span class="text-xs font-normal faint">最佳 {stats?.bestStreak ?? 0} 天</span>
						</h2>
					</div>
					<span class="chip chip-sun">当前加成 +{Math.min(5, stats?.streak ?? 0) * 10}%</span>
				</div>
				<div class="streak-dots mt-3">
					{#each [0, 1, 2, 3, 4] as i (i)}
						<div class="streak-step" data-done={i < bonusStreakDays}>
							<span class="streak-step-icon"><Icon name={i < bonusStreakDays ? 'check' : 'flame'} size={14} /></span>
							<span class="text-[10px] font-semibold">+{(i + 1) * 10}%</span>
						</div>
					{/each}
				</div>
				<div class="shield-row mt-3">
					<span class="chip chip-cream"><Icon name="shield" size={12} />连击保护卡 {protectionCards}/{FOCUS_PROTECTION_MAX}</span>
					<p class="text-[11px] muted leading-relaxed">
						完成 {FOCUS_PROTECTION_MIN_MINUTES} 分钟以上长专注获得，每张可抵消 1 天断签。
					</p>
				</div>
				<p class="text-xs muted mt-3 leading-relaxed">
					{stats && stats.streak > 0
						? `已经连续专注 ${stats.streak} 天啦！再坚持几天，阳光加成最高可到 +50%。`
						: '今天完成一次专注就能开启连续天数；第二天起，每次完成的阳光都会额外增加。'}
					{notifPermission !== 'granted' ? ' 打开完成提醒，切到后台也不怕错过。' : ''}
				</p>
				{#if notifPermission !== 'granted'}
					<button class="btn btn-soft btn-sm mt-3" onclick={enableNotifications}>
						<Icon name="bell" size={14} />开启完成提醒
					</button>
				{/if}
			</section>

			<section class="card p-5">
				<div class="flex items-center justify-between gap-2">
					<div>
						<p class="eyebrow">近 7 天</p>
						<h2 class="section-heading mt-1">专注时间</h2>
					</div>
					<span class="chip chip-moss">本周 {formatMinutes(stats?.weekMinutes ?? 0)}</span>
				</div>
				<div class="weekly-chart mt-4">
					{#each stats?.daily ?? [] as day (day.dateKey)}
						<div class="bar-col">
							<span class="bar-val tabular">{day.minutes > 0 ? day.minutes : ''}</span>
							<div class="bar-track">
								<div
									class="bar-fill {day.label === '今天' ? 'today' : ''}"
									style="height: {day.minutes > 0 ? Math.max(8, (day.minutes / maxDaily) * 100) : 0}%"
								></div>
							</div>
							<span class="bar-label">{day.label}</span>
						</div>
					{/each}
				</div>
				<div class="flex flex-wrap gap-2 mt-3 text-[11px] faint">
					<span>今日 {stats?.todayMinutes ?? 0} 分钟</span>
					<span>·</span>
					<span>累计 {formatMinutes(stats?.totalMinutes ?? 0)}</span>
					<span>·</span>
					<span>放弃过 {(stats?.abandonedCount ?? 0)} 次</span>
				</div>
			</section>
		</div>
	</div>

	<!-- 奖励梯度 -->
	<section class="card p-5">
		<div class="flex flex-wrap items-end justify-between gap-2">
			<div>
				<p class="eyebrow">奖励梯度</p>
				<h2 class="section-heading mt-1">专注越久，花种越珍贵</h2>
			</div>
			<p class="text-xs faint">每日首次完成 +20% 阳光 · 连续天数最高 +50%</p>
		</div>
		<div class="tier-grid mt-3">
			{#each tierRows as { t, current } (t.id)}
				<div class="tier-card" data-active={current}>
					<div class="flex items-center justify-between gap-1.5">
						<p class="text-sm font-bold">{t.nameZh}</p>
						<span class="chip chip-cream">{t.minMinutes}–{t.maxMinutes} 分钟</span>
					</div>
					<div class="mt-2 space-y-1 text-[11px] muted">
						<p class="flex justify-between gap-2"><span>阳光</span><span class="font-semibold text-[#8a5e12]">×{t.sunRate.toFixed(2)} / 分钟</span></p>
						<p class="flex justify-between gap-2"><span>种子</span><span class="font-semibold text-right">{rarityHint(t.seedRarityWeights)}</span></p>
						<p class="flex justify-between gap-2"><span>化肥</span><span class="font-semibold">{t.fertilizer ? `${FERTILIZER_MAP[t.fertilizer].nameZh} ×1` : '—'}</span></p>
						<p class="flex justify-between gap-2"><span>催芽</span><span class="font-semibold text-[#46713d]">+{Math.round(t.sproutBonus * 100)}%</span></p>
					</div>
					{#if current}<span class="tier-current">当前档位</span>{/if}
				</div>
			{/each}
		</div>
	</section>

	<!-- 历史记录 -->
	<section class="card p-5">
		<div class="flex items-center justify-between gap-2">
			<div>
				<p class="eyebrow">专注记录</p>
				<h2 class="section-heading mt-1">最近完成</h2>
			</div>
			<span class="chip chip-cream">共 {stats?.totalSessions ?? 0} 次</span>
		</div>
		{#if sessions.length === 0}
			<div class="text-center py-7">
				<div class="w-16 h-16 mx-auto rounded-full flex items-center justify-center" style="background:#f1f6ee;color:#46713d">
					<Icon name="timer" size={28} />
				</div>
				<p class="text-sm font-semibold mt-2">还没有专注记录</p>
				<p class="text-xs muted mt-1">完成第一段专注，你的守护花种就会出现在这里。</p>
			</div>
		{:else}
			<div class="history-list mt-3">
				{#each sessions as s (s.id)}
					<div class="history-row">
						<span class="history-icon" style="background:{tierColor[FOCUS_TIERS.find((t) => t.nameZh === s.tierName)?.id ?? 'sprout'] ?? '#7da76b'}22;color:{tierColor[FOCUS_TIERS.find((t) => t.nameZh === s.tierName)?.id ?? 'sprout'] ?? '#5e8c50'}">
							<Icon name="check" size={16} />
						</span>
						<div class="flex-1 min-w-0">
							<p class="text-sm font-semibold">
								{s.minutes} 分钟 · {s.tierName}
								<span class="font-normal muted ml-1">→ {s.seedNameZh}（催芽 +{Math.round(s.seedBonus * 100)}%）</span>
							</p>
							<p class="text-[11px] faint mt-0.5">
								{formatDayLabel(s.completedAt)} {formatTimeLabel(s.completedAt)}
								· 阳光 +{s.sunTotal}
								{#if s.dailyBonus}· 今日首次{/if}
								{#if s.streakBonus > 0}· 连续加成 +{Math.round(s.streakBonus * 100)}%{/if}
								{#if s.fertilizer}· {FERTILIZER_MAP[s.fertilizer].nameZh} ×1{/if}
								{#if s.protectionUsed}· 保护卡抵消 {s.protectionUsed} 天断签{/if}
								{#if s.protectionCardEarned}· 获得连击保护卡{/if}
							</p>
						</div>
						<span class="text-[11px] faint flex-none">{relativeTime(s.completedAt, view?.serverNow ?? Date.now())}</span>
					</div>
				{/each}
			</div>
		{/if}
	</section>
</div>

<!-- 放弃确认 -->
{#if showAbandon && active}
	<div
		class="overlay"
		role="dialog"
		aria-modal="true"
		aria-label="放弃专注确认"
		tabindex="-1"
		onclick={(e) => e.target === e.currentTarget && (showAbandon = false)}
		onkeydown={(e) => {
			if (e.key === 'Escape') showAbandon = false;
		}}
	>
		<div class="modal-panel" style="max-width:26rem">
			<div class="flex items-start justify-between gap-3">
				<div>
					<p class="eyebrow">要放弃吗</p>
					<h2 class="display-title text-xl mt-1">花种会枯萎的</h2>
				</div>
				<button class="icon-btn" onclick={() => (showAbandon = false)} aria-label="关闭">
					<Icon name="close" size={20} />
				</button>
			</div>
			<p class="text-sm muted mt-3 leading-relaxed">
				放弃本次 {active.minutes} 分钟的专注后，守护花种「{activeSpecies?.nameZh ?? '花种'}」会枯萎，
				不会获得阳光、种子和化肥，也不会增加连续天数。如果只是需要休息，可以在完成后重新开始。
			</p>
			<div class="flex gap-2 mt-4">
				<button class="btn btn-soft flex-1" onclick={() => (showAbandon = false)}>继续坚持</button>
				<button class="btn btn-danger flex-1" onclick={confirmAbandon} disabled={app.busy}>确认放弃</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.focus-hero {
		position: relative;
		overflow: hidden;
		padding: 1.4rem 1.25rem;
		border-radius: 28px;
		background:
			radial-gradient(circle at 86% 12%, rgba(253, 243, 215, 0.92), transparent 40%),
			radial-gradient(circle at 10% 92%, rgba(227, 239, 221, 0.95), transparent 44%),
			linear-gradient(135deg, #fbf8f1, #f1f6ee 58%, #fdf6e6);
		border: 1px solid rgba(88, 110, 78, 0.14);
		box-shadow: var(--shadow-soft);
	}
	@media (min-width: 768px) {
		.focus-hero {
			padding: 1.8rem 2rem;
		}
	}
	.focus-hero-art {
		position: absolute;
		right: 0;
		top: 0;
		bottom: 0;
		width: 36%;
		pointer-events: none;
	}
	.hero-orb {
		position: absolute;
		border-radius: 999px;
		opacity: 0.55;
		filter: blur(2px);
	}
	.orb-1 {
		width: 12rem;
		height: 12rem;
		right: -2rem;
		top: -3rem;
		background: radial-gradient(circle at 35% 35%, #fbe3a3, #f5cf6b);
		opacity: 0.5;
	}
	.orb-2 {
		width: 8rem;
		height: 8rem;
		right: 4rem;
		bottom: -3rem;
		background: radial-gradient(circle at 35% 35%, #e3efdd, #a2c394);
		opacity: 0.55;
	}
	.stats-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.6rem;
	}
	@media (min-width: 768px) {
		.stats-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
			gap: 0.75rem;
		}
	}
	.stat-card {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		padding: 0.75rem 0.85rem;
		border-radius: 20px;
		background: rgba(255, 253, 247, 0.9);
		border: 1px solid rgba(88, 110, 78, 0.12);
		box-shadow: 0 10px 24px -22px rgba(45, 65, 45, 0.45);
	}
	.stat-card-icon {
		width: 2.35rem;
		height: 2.35rem;
		border-radius: 14px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
	}
	.timer-card {
		display: flex;
		flex-direction: column;
		padding: 1.15rem 1.15rem 1.3rem;
	}
	@media (min-width: 768px) {
		.timer-card {
			padding: 1.4rem 1.5rem 1.6rem;
		}
	}
	.timer-wrap {
		position: relative;
		width: min(74vw, 280px);
		aspect-ratio: 1;
		margin: 1rem auto 0.75rem;
	}
	.timer-wrap.active {
		width: min(74vw, 300px);
	}
	.timer-svg {
		width: 100%;
		height: 100%;
	}
	.timer-center {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		padding: 1.6rem;
	}
	.timer-plant {
		width: 7.6rem;
		height: 8rem;
		position: relative;
	}
	.timer-wrap.active .timer-plant {
		width: 6.4rem;
		height: 6.8rem;
	}
	.timer-plant.mystery {
		animation: breathe 5s ease-in-out infinite;
	}
	.mystery-sparkle {
		position: absolute;
		top: 0.2rem;
		right: 0.2rem;
		color: #dda02d;
		animation: sparkle 2.8s ease-in-out infinite;
	}
	.duration-pill {
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		min-width: 3.6rem;
		padding: 0.42rem 0.65rem;
		border-radius: 16px;
		background: rgba(247, 244, 233, 0.8);
		border: 1px solid transparent;
		color: var(--color-ink-soft);
		transition: all 0.18s ease;
	}
	.duration-pill:hover {
		border-color: rgba(94, 140, 80, 0.28);
		color: var(--color-moss-700);
	}
	.duration-pill[data-active='true'] {
		background: var(--color-moss-600);
		color: #fffdf6;
		box-shadow: 0 8px 18px -12px rgba(54, 90, 49, 0.8);
	}
	.custom-duration {
		padding: 0.7rem 0.85rem;
		border-radius: 16px;
		background: rgba(247, 244, 233, 0.65);
		border: 1px solid rgba(88, 110, 78, 0.08);
	}
	.focus-range {
		width: 100%;
		accent-color: var(--color-moss-500);
		height: 1.2rem;
	}
	.reward-preview {
		padding: 0.85rem 0.9rem;
		border-radius: 20px;
		background: linear-gradient(135deg, #f8f5ec, #f1f6ee);
		border: 1px solid rgba(88, 110, 78, 0.12);
	}
	.reward-preview-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
	}
	.reward-box {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 0.55rem;
		border-radius: 14px;
		background: rgba(255, 253, 247, 0.82);
		border: 1px solid rgba(88, 110, 78, 0.08);
		min-width: 0;
	}
	.reward-box-icon {
		width: 2rem;
		height: 2rem;
		border-radius: 11px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
	}
	.focus-active-note {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		padding: 0.7rem 0.8rem;
		border-radius: 16px;
		background: rgba(241, 246, 238, 0.75);
		border: 1px solid rgba(94, 140, 80, 0.14);
	}
	.streak-card {
		background:
			radial-gradient(circle at 92% 0%, rgba(253, 243, 215, 0.85), transparent 48%),
			rgba(255, 253, 247, 0.92);
	}
	.streak-dots {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 0.35rem;
	}
	.streak-step {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2rem;
		padding: 0.42rem 0.2rem;
		border-radius: 12px;
		background: rgba(247, 244, 233, 0.7);
		color: var(--color-ink-faint);
		border: 1px solid transparent;
	}
	.streak-step[data-done='true'] {
		background: #fdf3d7;
		color: #a26a22;
		border-color: rgba(221, 160, 45, 0.28);
	}
	.streak-step-icon {
		display: flex;
	}
	.weekly-chart {
		display: flex;
		align-items: flex-end;
		gap: 0.4rem;
		height: 8.2rem;
	}
	.bar-col {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
		gap: 0.25rem;
		height: 100%;
		min-width: 0;
	}
	.bar-val {
		font-size: 0.6rem;
		color: var(--color-ink-faint);
		min-height: 0.8rem;
	}
	.bar-track {
		width: 100%;
		max-width: 1.75rem;
		flex: 1;
		border-radius: 999px;
		background: rgba(88, 110, 78, 0.08);
		display: flex;
		align-items: flex-end;
		overflow: hidden;
	}
	.bar-fill {
		width: 100%;
		border-radius: 999px;
		background: linear-gradient(180deg, var(--color-moss-300), var(--color-moss-500));
		transition: height 0.5s ease;
	}
	.bar-fill.today {
		background: linear-gradient(180deg, var(--color-sun-300), var(--color-sun-500));
	}
	.bar-label {
		font-size: 0.62rem;
		color: var(--color-ink-faint);
		white-space: nowrap;
	}
	.tier-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.55rem;
	}
	@media (min-width: 820px) {
		.tier-grid {
			grid-template-columns: repeat(5, minmax(0, 1fr));
		}
	}
	.tier-card {
		position: relative;
		padding: 0.75rem 0.8rem;
		border-radius: 18px;
		background: rgba(247, 244, 233, 0.6);
		border: 1px solid rgba(88, 110, 78, 0.1);
		transition: all 0.2s ease;
	}
	.tier-card[data-active='true'] {
		background: linear-gradient(160deg, #f1f6ee, #fdf9ef);
		border-color: rgba(94, 140, 80, 0.4);
		box-shadow: 0 12px 24px -18px rgba(45, 65, 45, 0.5);
	}
	.tier-current {
		position: absolute;
		top: -0.5rem;
		right: 0.7rem;
		padding: 0.1rem 0.45rem;
		border-radius: 999px;
		background: var(--color-moss-600);
		color: #fffdf6;
		font-size: 0.58rem;
		font-weight: 700;
	}
	.history-list {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.history-row {
		display: flex;
		align-items: flex-start;
		gap: 0.6rem;
		padding: 0.6rem 0.65rem;
		border-radius: 16px;
		background: rgba(247, 244, 233, 0.55);
		border: 1px solid rgba(88, 110, 78, 0.08);
	}
	.history-icon {
		width: 2rem;
		height: 2rem;
		border-radius: 999px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
	}
	.shield-row {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.35rem;
		padding: 0.55rem 0.65rem;
		border-radius: 14px;
		background: rgba(253, 243, 215, 0.42);
		border: 1px dashed rgba(162, 106, 34, 0.22);
	}
	@media (max-width: 640px) {
		.timer-center {
			padding: 1.1rem;
		}
		.timer-plant {
			width: 6rem;
			height: 6.4rem;
		}
		.reward-preview-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
