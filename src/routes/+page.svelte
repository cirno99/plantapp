<script lang="ts">
	import { goto } from '$app/navigation';
	import { app } from '#lib/client/state.svelte';
	import type { FertilizerId, PlotView, SeedPack, SpeciesCompact } from '#lib/types';
	import {
		FERTILIZER_LIST,
		FERTILIZER_MAP,
		GARDENER_NAME,
		MUTATION_BASE_CHANCE,
		RARITY_META,
		VARIANT_MAP,
		getFocusTier,
		greenhouseInfo,
		plotCapacity
	} from '#lib/game/config';
	import { formatCountdown, formatHours, greetingZh, relativeTime } from '#lib/utils/format';
	import Icon from '#lib/components/Icon.svelte';
	import PlantArt from '#lib/components/PlantArt.svelte';
	import GardenerArt from '#lib/components/GardenerArt.svelte';
	import GreenhouseArt from '#lib/components/GreenhouseArt.svelte';
	import WeatherIcon from '#lib/components/WeatherIcon.svelte';
	import WeatherEffects from '#lib/components/WeatherEffects.svelte';

	const view = $derived(app.view);
	const nowMs = $derived(view?.serverNow ?? Date.now());
	const today = $derived(new Date(nowMs));
	const greeting = $derived(greetingZh(today));
	const dayNumber = $derived(view ? Math.max(1, Math.floor((view.serverNow - view.createdAt) / 86_400_000) + 1) : 1);
	const dayPhase = $derived.by(() => {
		const h = new Date(nowMs).getHours();
		if (h >= 5 && h < 7) return 'dawn' as const;
		if (h >= 7 && h < 17) return 'day' as const;
		if (h >= 17 && h < 19) return 'dusk' as const;
		return 'night' as const;
	});
	const dayPhaseMeta = $derived(
		({ dawn: { label: '清晨', icon: 'sunrise' }, day: { label: '白天', icon: 'sun' }, dusk: { label: '傍晚', icon: 'sunset' }, night: { label: '夜晚', icon: 'moon' } } as const)[dayPhase]
	);
	const gh = $derived(view ? greenhouseInfo(view.greenhouseLevel) : null);
	const nextGh = $derived(view && view.greenhouseLevel < 3 ? greenhouseInfo(view.greenhouseLevel + 1) : null);
	const plotIndices = $derived(view ? Array.from({ length: view.plotCapacity }, (_, i) => i) : []);
	const plotByIndex = $derived(new Map((view?.plots ?? []).map((p) => [p.index, p])));
	const plotRows = $derived(
		plotIndices.map((i) => {
			const plot = plotByIndex.get(i);
			return { i, plot, sp: plot && view ? view.species[plot.slug] : undefined };
		})
	);
	const readyPlots = $derived((view?.plots ?? []).filter((p) => p.ready));
	const latestLog = $derived(view?.log[0] ?? null);

	let clock = $state(Date.now());
	$effect(() => {
		const id = setInterval(() => (clock = Date.now()), 1000);
		return () => clearInterval(id);
	});
	const activeFocus = $derived(view?.focus.active ?? null);
	const focusRemain = $derived(activeFocus ? Math.max(0, activeFocus.endsAt - (clock + app.serverOffset)) : 0);

	let showTip = $state(false);
	let tipMounted = $state(false);
	$effect(() => {
		if (!tipMounted && typeof localStorage !== 'undefined') {
			tipMounted = true;
			if (localStorage.getItem('plantapp:tip-dismissed') !== '1') showTip = true;
		}
	});
	function dismissTip() {
		showTip = false;
		try {
			localStorage.setItem('plantapp:tip-dismissed', '1');
		} catch {
			// ignore
		}
	}

	let selectedPlotIndex = $state<number | null>(null);
	const selectedPlot = $derived(selectedPlotIndex === null ? null : (plotByIndex.get(selectedPlotIndex) ?? null));
	const selectedSpecies = $derived(
		selectedPlot && view ? (view.species[selectedPlot.slug] as SpeciesCompact | undefined) : undefined
	);
	const selectedMutationChance = $derived.by(() => {
		if (!view || !selectedPlot) return MUTATION_BASE_CHANCE;
		const g = greenhouseInfo(view.greenhouseLevel);
		let c = MUTATION_BASE_CHANCE + g.mutationBonus + view.weather.today.mutationBonus + (view.gardener.enabled ? 0.02 : 0);
		if (selectedPlot.fertilizer) {
			const f = FERTILIZER_MAP[selectedPlot.fertilizer.type];
			if (selectedPlot.fertilizer.until > view.serverNow) c += f.mutation;
		}
		return Math.min(0.85, Math.max(0.05, c));
	});
	let confirmRemove = $state(false);
	let fertilizing = $state<FertilizerId | null>(null);
	let nicknameDraft = $state('');
	let savingPlant = $state(false);

	let seedPickerPlot = $state<number | null>(null);
	const seedGroups = $derived.by(() => {
		if (!view) {
			return [] as { slug: string; count: number; best: SeedPack; species?: SpeciesCompact; sp?: SpeciesCompact }[];
		}
		const map = new Map<
			string,
			{ slug: string; count: number; best: SeedPack; species?: SpeciesCompact; sp?: SpeciesCompact }
		>();
		for (const pack of view.seeds) {
			const existing = map.get(pack.slug);
			if (existing) {
				existing.count += 1;
				if (pack.bonus > existing.best.bonus) existing.best = pack;
			} else {
				map.set(pack.slug, {
					slug: pack.slug,
					count: 1,
					best: pack,
					species: view.species[pack.slug]
				});
			}
		}
		return [...map.values()]
			.sort((a, b) => {
				const ra = RARITY_META[a.species?.rarity ?? 'common'].rank;
				const rb = RARITY_META[b.species?.rarity ?? 'common'].rank;
				return rb - ra || (a.species?.nameZh ?? '').localeCompare(b.species?.nameZh ?? '', 'zh');
			})
			.map((g) => ({ ...g, sp: g.species ?? view.species[g.slug] }));
	});

	function openPlot(index: number) {
		confirmRemove = false;
		selectedPlotIndex = index;
		const p = plotByIndex.get(index);
		nicknameDraft = p?.nickname ?? '';
		if (p && (p.stage === 'bloom' || p.stage === 'mature')) {
			void app.visitPlant(index);
		}
	}
	function openSeedPicker(index: number) {
		seedPickerPlot = index;
	}
	function closeModals() {
		selectedPlotIndex = null;
		seedPickerPlot = null;
		confirmRemove = false;
	}

	async function doFertilize(type: FertilizerId) {
		if (selectedPlotIndex === null) return;
		fertilizing = type;
		await app.fertilize(selectedPlotIndex, type);
		fertilizing = null;
	}
	async function doHarvest() {
		if (selectedPlotIndex === null) return;
		const res = await app.harvest(selectedPlotIndex);
		if (res.ok) closeModals();
	}
	async function doRemove() {
		if (selectedPlotIndex === null) return;
		if (!confirmRemove) {
			confirmRemove = true;
			return;
		}
		const res = await app.remove(selectedPlotIndex);
		if (res.ok) closeModals();
	}
	async function plantFromPicker(slug: string) {
		if (seedPickerPlot === null) return;
		const res = await app.plant(slug, seedPickerPlot);
		if (res.ok) closeModals();
	}
	async function harvestAllReady() {
		await app.harvestAll();
	}
	async function saveNickname() {
		if (selectedPlotIndex === null || savingPlant) return;
		savingPlant = true;
		await app.updatePlant(selectedPlotIndex, { nickname: nicknameDraft.trim() || null });
		savingPlant = false;
	}
	async function toggleFavorite() {
		if (!selectedPlot || savingPlant) return;
		savingPlant = true;
		await app.updatePlant(selectedPlot.index, { favorite: !selectedPlot.favorite });
		savingPlant = false;
	}
	async function toggleLock() {
		if (!selectedPlot || savingPlant) return;
		savingPlant = true;
		await app.updatePlant(selectedPlot.index, { locked: !selectedPlot.locked });
		savingPlant = false;
	}
	async function claimDaily() {
		if (app.busy) return;
		await app.claimDailyTasks();
	}
	async function toggleGardener() {
		if (!view) return;
		await app.setGardener({ enabled: !view.gardener.enabled });
	}
	async function toggleAutoFertilize() {
		if (!view) return;
		await app.setGardener({ autoFertilize: !view.gardener.autoFertilize });
	}
	function handleOverlayClick(e: MouseEvent) {
		if (e.target === e.currentTarget) closeModals();
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape') closeModals();
	}}
/>

{#if view && gh}
	<div class="space-y-4 pb-4">
		{#if showTip}
			<div class="tip-banner anim-fade-up">
				<span class="tip-icon"><Icon name="sprout" size={20} /></span>
				<div class="flex-1 text-sm leading-relaxed">
					<p class="font-semibold text-[#365a31]">欢迎来到花间</p>
					<p class="muted">
						植物会按现实时间的 {view.timeScale} 倍速自动生长，园丁{GARDENER_NAME}会替你浇水、施肥、挡风遮雨。你只需要赏花、挑选物种，以及去专注换一颗新种子。
					</p>
				</div>
				<button class="btn btn-sm btn-soft flex-none" onclick={dismissTip}>知道啦</button>
			</div>
		{/if}

		<!-- 花园主场景 -->
		<section class="hero-card" data-phase={dayPhase}>
			<div class="hero-head">
				<div class="min-w-0">
					<p class="eyebrow">花园日记 · 第 {dayNumber} 天 · {dayPhaseMeta.label}</p>
					<h1 class="display-title text-2xl md:text-3xl mt-1">
						{greeting}，欢迎回到花间
					</h1>
					<p class="text-sm muted mt-1.5">
						现实 1 天 = 花园 {view.timeScale} 天 · 园丁{GARDENER_NAME}正在照料 · {view.weather.seasonZh}{view.weather.seasonDesc}
					</p>
				</div>
				<div class="weather-now">
					<div class="weather-icon-wrap">
						<WeatherIcon type={view.weather.today.weatherId} size={52} />
					</div>
					<div class="min-w-0">
						<p class="text-sm font-semibold">
							{view.weather.today.nameZh}
							<span class="tabular font-normal muted ml-1">{view.weather.today.tempHigh}° / {view.weather.today.tempLow}°</span>
						</p>
						<p class="text-xs muted mt-0.5 leading-snug">{view.weather.today.effectZh}</p>
					</div>
				</div>
			</div>

			<div class="scene-top">
				<WeatherEffects weather={view.weather.today.weatherId} season={view.weather.seasonId} phase={dayPhase} />
				<svg class="scene-hills" viewBox="0 0 800 150" preserveAspectRatio="none" aria-hidden="true">
					{#if dayPhase === 'night'}
						<g fill="#fff7d6">
							<circle cx="90" cy="24" r="1.5" opacity="0.85" />
							<circle cx="180" cy="48" r="1.1" opacity="0.6" />
							<circle cx="270" cy="18" r="1.4" opacity="0.8" />
							<circle cx="380" cy="40" r="1" opacity="0.55" />
							<circle cx="470" cy="20" r="1.6" opacity="0.75" />
							<circle cx="560" cy="52" r="1.1" opacity="0.6" />
							<circle cx="740" cy="26" r="1.3" opacity="0.7" />
							<circle cx="110" cy="64" r="0.9" opacity="0.45" />
							<circle cx="330" cy="72" r="0.9" opacity="0.4" />
						</g>
						<circle cx="670" cy="42" r="27" fill="#f7f4df" opacity="0.92" />
						<circle cx="681" cy="35" r="23" fill="#3b5068" opacity="0.92" />
					{:else}
						<circle cx={dayPhase === 'dusk' ? 712 : dayPhase === 'dawn' ? 628 : 670} cy={dayPhase === 'dawn' || dayPhase === 'dusk' ? 68 : 42} r="30" fill="#fae3a3" opacity="0.85" />
						<circle cx={dayPhase === 'dusk' ? 712 : dayPhase === 'dawn' ? 628 : 670} cy={dayPhase === 'dawn' || dayPhase === 'dusk' ? 68 : 42} r="19" fill={dayPhase === 'dusk' ? '#f2a65e' : '#f5cf6b'} opacity="0.9" />
						<ellipse cx="180" cy="42" rx="46" ry="14" fill="#ffffff" opacity={dayPhase === 'dusk' || dayPhase === 'dawn' ? 0.45 : 0.65} />
						<ellipse cx="215" cy="34" rx="30" ry="12" fill="#ffffff" opacity={dayPhase === 'dusk' || dayPhase === 'dawn' ? 0.4 : 0.6} />
						<ellipse cx="520" cy="58" rx="38" ry="11" fill="#ffffff" opacity="0.45" />
					{/if}
					<path d="M0 150V98c90-34 180-26 270 2s190 14 290-14 180-10 240 16v48Z" style="fill:var(--hill-far)" />
					<path d="M0 150v-34c110-20 190-4 290 10s220 6 300-10 150-8 210 10v24Z" style="fill:var(--hill-near)" />
				</svg>

				<div class="scene-gardener">
					<GardenerArt watering={view.gardener.enabled} size={104} />
					<div class="speech-bubble">
						<p>{latestLog?.text ?? '今天的花园也很有精神～'}</p>
					</div>
				</div>

				<div class="scene-gh">
					{#if view.greenhouseLevel > 0}
						<GreenhouseArt level={view.greenhouseLevel} showGround={false} />
					{:else}
						<div class="open-garden-sign">
							<Icon name="sun" size={16} />
							<span>露天花园</span>
						</div>
					{/if}
				</div>

				<div class="scene-meta">
					<span class="chip chip-cream"><Icon name="leaf" size={13} />{gh.nameZh}</span>
					{#if readyPlots.length > 0}
						<button class="btn btn-sm btn-sun" onclick={harvestAllReady} disabled={app.busy}>
							<Icon name="harvest" size={14} />一键采收 ({readyPlots.length})
						</button>
					{/if}
				</div>
			</div>

			<div class="plot-grid">
				{#each plotRows as { i, plot, sp } (i)}
					{#if plot && sp}
						<button
							class="plot-tile {plot.ready ? 'plot-ready' : ''}"
							onclick={() => openPlot(i)}
							aria-label={`查看 ${sp.nameZh} 的花圃`}
						>
							<div class="plot-top">
								<div class="min-w-0">
									<p class="plot-name">
										{#if plot.favorite}<span class="plot-flag" aria-label="已收藏"><Icon name="bookmark" size={12} /></span>{/if}
										{plot.displayName}
										{#if plot.locked}<span class="plot-flag" aria-label="已锁定"><Icon name="lock" size={11} /></span>{/if}
									</p>
									<p class="plot-sub">{sp.categoryZh} · {sp.name}</p>
								</div>
								<span class="chip chip-moss flex-none">{plot.stageLabel}</span>
							</div>
							<div class="plot-art">
								<div class="plot-soil"></div>
								<div class="plot-plant">
									<PlantArt
										visual={sp.visual}
										variantId={plot.variantKnown ? plot.variantId : null}
										stage={plot.stage}
										season={view.weather.seasonId}
										protectedByGreenhouse={view.greenhouseLevel > 0}
										label={sp.nameZh}
									/>
								</div>
								{#if plot.ready}
									<span class="ready-badge anim-ready">
										<Icon name="sparkle" size={12} />可采收
									</span>
								{/if}
								{#if plot.fertilizer}
									<span class="fert-badge" title="肥效中">
										<Icon name="fertilizer" size={12} />{plot.fertilizer.nameZh}
									</span>
								{/if}
							</div>
							<div class="plot-bottom">
								<div class="progress-track">
									<div class="progress-fill" style="width: {Math.round(plot.growth * 100)}%"></div>
								</div>
								<div class="plot-meta">
									<span class="truncate">
										{#if plot.variantKnown}
											花色 · {plot.variantNameZh}
											{:else}
											花色待揭晓
										{/if}
									</span>
									<span class="tabular flex-none">{Math.round(plot.growth * 100)}%</span>
								</div>
							</div>
						</button>
					{:else}
						<button class="plot-tile plot-empty" onclick={() => openSeedPicker(i)}>
							<span class="plus-circle"><Icon name="plus" size={22} /></span>
							<span class="font-semibold text-sm text-[#4a5d45]">{i + 1} 号花圃空着</span>
							<span class="text-xs faint">点击播种 · 背包有 {view.seeds.length} 颗种子</span>
						</button>
					{/if}
				{/each}
			</div>

			<div class="hero-foot">
				<div class="stat-strip">
					<div class="stat-item">
						<span class="stat-icon" style="background:#f7e6ee;color:#b06a86"><Icon name="flower" size={16} /></span>
						<div><p class="stat-val">{view.codex.bloomed.length}</p><p class="stat-label">已绽放物种</p></div>
					</div>
					<div class="stat-item">
						<span class="stat-icon" style="background:#eee9f9;color:#7a5a9e"><Icon name="sparkle" size={16} /></span>
						<div><p class="stat-val">{view.discoveredCount}</p><p class="stat-label">花色发现</p></div>
					</div>
					<div class="stat-item">
						<span class="stat-icon" style="background:#e3efdd;color:#46713d"><Icon name="seed" size={16} /></span>
						<div><p class="stat-val">{view.seeds.length}</p><p class="stat-label">种子包</p></div>
					</div>
					<div class="stat-item">
						<span class="stat-icon" style="background:#fdf3d7;color:#a26a22"><Icon name="sun" size={16} /></span>
						<div><p class="stat-val">{view.sun}</p><p class="stat-label">阳光</p></div>
					</div>
				</div>
				<p class="text-xs faint mt-3 flex items-start gap-1.5">
					<Icon name="info" size={14} class="mt-0.5 flex-none" />
					<span>
						植物经历「播种 → 萌芽 → 展叶 → 含苞 → 绽放 → 成熟」，绽放时会揭晓花色变异，成熟后可采收一次种子与阳光。点开花圃可以施肥、采收或查看详情。
					</span>
				</p>
			</div>
		</section>

		<!-- 每日小任务 -->
		<section class="card p-4 daily-card">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<p class="eyebrow">每日小任务</p>
					<h2 class="section-heading mt-0.5">赏花、采收、专注，各做一点点</h2>
				</div>
				<span class="chip {view.dailyTasks.claimed ? 'chip-moss' : 'chip-sun'}">
					<Icon name={view.dailyTasks.claimed ? 'check' : 'gift'} size={13} />
					{view.dailyTasks.claimed ? '今日已领取' : `全部完成 +${view.dailyTasks.rewardSun} 阳光`}
				</span>
			</div>
			<div class="daily-grid mt-3">
				{#each view.dailyTasks.items as task (task.id)}
					<div class="daily-item" data-done={task.done}>
						<span class="daily-check"><Icon name={task.done ? 'check' : task.id === 'visit' ? 'flower' : task.id === 'harvest' ? 'harvest' : 'focus'} size={15} /></span>
						<div class="min-w-0">
							<p class="text-sm font-semibold">{task.label}</p>
							<p class="text-[11px] muted mt-0.5 leading-snug">{task.hint}</p>
						</div>
					</div>
				{/each}
			</div>
			{#if view.dailyTasks.allDone && !view.dailyTasks.claimed}
				<button class="btn btn-sun btn-sm mt-3" onclick={claimDaily} disabled={app.busy}>
					<Icon name="gift" size={14} />领取今日奖励 +{view.dailyTasks.rewardSun} 阳光
				</button>
			{:else if !view.dailyTasks.allDone}
				<p class="text-[11px] faint mt-2 leading-relaxed">每天零点刷新。点开一株绽放的植物算作赏花，采收与完成专注会自动记录进度。</p>
			{/if}
		</section>

		<!-- 天气与季节 -->
		<section class="card p-5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<p class="eyebrow">天气与季节</p>
					<h2 class="section-heading mt-1">{view.weather.seasonZh} · 七日天气预报</h2>
				</div>
				<span class="chip chip-cream">
					<Icon name="thermometer" size={13} />
					今日 {view.weather.today.tempHigh}° / {view.weather.today.tempLow}°
				</span>
			</div>
			<div class="forecast-row">
				{#each view.weather.forecast as day (day.dateKey)}
					<div class="forecast-day" data-today={day.isToday}>
						<span class="forecast-weekday">{day.isToday ? '今天' : day.weekdayZh}</span>
						<span class="forecast-date">{day.dateLabel}</span>
						<WeatherIcon type={day.weatherId} size={38} animate={false} />
						<span class="forecast-name">{day.nameZh}</span>
						<span class="forecast-temp tabular">{day.tempHigh}°<span class="faint"> / {day.tempLow}°</span></span>
					</div>
				{/each}
			</div>
			<div class="forecast-note">
				<span class="chip chip-sun"><Icon name="weather" size={13} />{view.weather.today.nameZh}</span>
				<p class="text-xs muted">
					{view.weather.today.effectZh}
					{#if view.greenhouseLevel > 0}
						· {gh.nameZh}已为你挡下 {Math.round(gh.weatherShield * 100)}% 的恶劣天气
					{:else}
						· 升级温室可以减少恶劣天气的影响
					{/if}
				</p>
			</div>
		</section>

		<div class="grid gap-4 lg:grid-cols-12">
			<!-- 园丁 -->
			<section class="card p-5 lg:col-span-5">
				<div class="flex items-center gap-3">
					<div class="gardener-avatar">
						<GardenerArt watering={view.gardener.enabled} size={76} />
					</div>
					<div class="min-w-0">
						<p class="eyebrow">你的园丁</p>
						<h2 class="section-heading mt-0.5">{GARDENER_NAME}
							<span class="text-xs font-normal faint ml-1">{view.gardener.enabled ? '正在照料花园' : '正在休息'}</span>
						</h2>
						<p class="text-xs muted mt-1 leading-snug">
							主动浇水、松土、检查叶背，还会在恶劣天气前关好温室门窗。
						</p>
					</div>
				</div>

				<div class="soft-panel p-3 mt-4 space-y-3">
					<div class="flex items-center gap-3">
						<div class="flex-1">
							<p class="text-sm font-semibold">让阿禾照料花园</p>
							<p class="text-xs muted mt-0.5">开启后所有植物生长速度 +8%</p>
						</div>
						<button
							class="toggle"
							data-on={view.gardener.enabled}
							role="switch"
							aria-checked={view.gardener.enabled}
							aria-label="园丁照料开关"
							onclick={toggleGardener}
							disabled={app.busy}
						></button>
					</div>
					<div class="divider"></div>
					<div class="flex items-center gap-3">
						<div class="flex-1">
							<p class="text-sm font-semibold">自动施用化肥</p>
							<p class="text-xs muted mt-0.5">
								每天自动挑一株植物使用 1 份堆肥或均衡肥（背包：堆肥 {view.fertilizers.compost} · 均衡肥 {view.fertilizers.balanced}）
							</p>
						</div>
						<button
							class="toggle"
							data-on={view.gardener.autoFertilize}
							role="switch"
							aria-checked={view.gardener.autoFertilize}
							aria-label="自动施肥开关"
							onclick={toggleAutoFertilize}
							disabled={app.busy || !view.gardener.enabled}
						></button>
					</div>
				</div>

				<ul class="log-list mt-4">
					{#each view.log.slice(0, 4) as entry (entry.id)}
						<li>
							<span class="log-dot kind-{entry.kind}"></span>
							<div class="min-w-0">
								<p class="text-xs leading-relaxed text-[#4b5a4b]">{entry.text}</p>
								<span class="text-[11px] faint">{relativeTime(entry.at, view.serverNow)}</span>
							</div>
						</li>
					{/each}
				</ul>
				<a href="/greenhouse" class="btn btn-ghost btn-sm w-full mt-3">
					查看全部日志与温室
					<Icon name="arrowRight" size={14} />
				</a>
			</section>

			<!-- 专注入口 -->
			<section class="card p-5 lg:col-span-4 focus-card">
				{#if activeFocus && view.species[activeFocus.seedSlug]}
					<p class="eyebrow">专注进行中</p>
					<h2 class="section-heading mt-1">守护花种正在发芽</h2>
					<div class="focus-mini mt-3">
						<div class="w-20 h-20 flex-none">
							<PlantArt
								visual={view.species[activeFocus.seedSlug].visual}
								stage={activeFocus.endsAt - (clock + app.serverOffset) < 0 ? 'bloom' : 'sprout'}
								season={view.weather.seasonId}
								animate={true}
							/>
						</div>
						<div class="min-w-0">
							<p class="text-sm font-semibold">{view.species[activeFocus.seedSlug].nameZh}</p>
							<p class="tabular display-title text-2xl mt-1 text-[#365a31]">{formatCountdown(focusRemain)}</p>
							<p class="text-xs muted">完成后获得 {activeFocus.sunBase} 阳光与催芽 +{Math.round(activeFocus.seedBonus * 100)}% 的种子</p>
						</div>
					</div>
					<a href="/focus" class="btn btn-primary w-full mt-4">回到专注</a>
				{:else}
					<p class="eyebrow">专注换种子</p>
					<h2 class="section-heading mt-1">去专注，换一颗新种子</h2>
					<p class="text-sm muted mt-2 leading-relaxed">
						完成番茄钟，守护花种会带着催芽进度和阳光加入花园。15 分钟就有第一份奖励，连续专注还能提高阳光加成。
					</p>
					<div class="flex flex-wrap gap-1.5 mt-3">
						{#each [15, 25, 45, 60, 90] as m (m)}
							<span class="chip chip-cream">{m} 分钟 · {getFocusTier(m).nameZh}</span>
						{/each}
					</div>
					<a href="/focus" class="btn btn-primary w-full mt-4">
						<Icon name="focus" size={16} />
						开始一段专注
					</a>
				{/if}
			</section>

			<!-- 温室升级 -->
			<section class="card p-5 lg:col-span-3">
				<p class="eyebrow">温室</p>
				<h2 class="section-heading mt-1">{gh.nameZh}</h2>
				<p class="text-xs muted mt-1.5 leading-relaxed">{gh.descZh}</p>
				<div class="space-y-1.5 mt-3 text-xs">
					<div class="flex justify-between"><span class="muted">花圃数量</span><span class="font-semibold">{gh.plots} 块</span></div>
					<div class="flex justify-between"><span class="muted">冬季生长加成</span><span class="font-semibold">+{Math.round(gh.winterBonus * 100)}%</span></div>
					<div class="flex justify-between"><span class="muted">天气削减</span><span class="font-semibold">{Math.round(gh.weatherShield * 100)}%</span></div>
					<div class="flex justify-between"><span class="muted">花色变异加成</span><span class="font-semibold">+{Math.round(gh.mutationBonus * 100)}%</span></div>
				</div>
				{#if nextGh}
					<div class="divider my-3"></div>
					<p class="text-xs muted">
						下一级：<span class="font-semibold text-[#365a31]">{nextGh.nameZh}</span>（{nextGh.cost} 阳光）
					</p>
					<a href="/greenhouse" class="btn btn-soft btn-sm w-full mt-3">
						去温室升级
						<Icon name="arrowRight" size={14} />
					</a>
				{:else}
					<div class="chip chip-moss mt-3"><Icon name="check" size={13} />已达到最高等级</div>
				{/if}
			</section>
		</div>
	</div>
{/if}

<!-- 植物详情弹窗 -->
{#if view && selectedPlot && selectedSpecies}
	<div
		class="overlay"
		role="dialog"
		aria-modal="true"
		aria-label="植物详情"
		tabindex="-1"
		onclick={handleOverlayClick}
		onkeydown={(e) => {
			if (e.key === 'Escape') closeModals();
		}}
	>
		<div class="modal-panel plant-modal">
			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<p class="eyebrow">{selectedSpecies.categoryZh} · 第 {selectedPlot.index + 1} 号花圃</p>
					<h2 class="display-title text-2xl mt-1 flex items-center gap-2 flex-wrap">
						{selectedPlot.displayName}
						<span
							class="chip"
							style="background:{RARITY_META[selectedSpecies.rarity].bg};color:{RARITY_META[selectedSpecies.rarity].color};border:1px solid {RARITY_META[selectedSpecies.rarity].border}"
						>
							{RARITY_META[selectedSpecies.rarity].label}
						</span>
						{#if selectedPlot.favorite}<span class="chip chip-blush"><Icon name="bookmark" size={11} />已收藏</span>{/if}
						{#if selectedPlot.locked}<span class="chip chip-cream"><Icon name="lock" size={11} />已锁定</span>{/if}
					</h2>
					<p class="text-xs faint mt-1">
						{selectedSpecies.name}
						{#if selectedPlot.nickname} · 物种名：{selectedSpecies.nameZh}{/if}
					</p>
					<div class="plant-edit-row mt-3">
						<input
							class="plant-name-input"
							type="text"
							maxlength="24"
							bind:value={nicknameDraft}
							placeholder={selectedSpecies.nameZh}
							aria-label="给植物起个昵称"
						/>
						<button class="btn btn-soft btn-sm" onclick={saveNickname} disabled={savingPlant || app.busy}>
							<Icon name="edit" size={13} />保存昵称
						</button>
						<button
							class="icon-btn plant-toggle"
							data-on={selectedPlot.favorite}
							onclick={toggleFavorite}
							disabled={savingPlant || app.busy}
							aria-label={selectedPlot.favorite ? '取消收藏' : '收藏这株植物'}
							title={selectedPlot.favorite ? '取消收藏' : '收藏'}
						>
							<Icon name="bookmark" size={17} />
						</button>
						<button
							class="icon-btn plant-toggle"
							data-on={selectedPlot.locked}
							onclick={toggleLock}
							disabled={savingPlant || app.busy}
							aria-label={selectedPlot.locked ? '解锁植物' : '锁定植物，避免误清理'}
							title={selectedPlot.locked ? '解锁' : '锁定，避免误清理'}
						>
							<Icon name={selectedPlot.locked ? 'lock' : 'shield'} size={17} />
						</button>
					</div>
				</div>
				<button class="icon-btn" onclick={closeModals} aria-label="关闭">
					<Icon name="close" size={20} />
				</button>
			</div>

			<div class="plant-modal-stage">
				<div class="plant-modal-art">
					<PlantArt
						visual={selectedSpecies.visual}
						variantId={selectedPlot.variantKnown ? selectedPlot.variantId : null}
						stage={selectedPlot.stage}
						season={view.weather.seasonId}
						protectedByGreenhouse={view.greenhouseLevel > 0}
						label={selectedSpecies.nameZh}
					/>
				</div>
				<div class="flex-1 min-w-0">
					<div class="flex flex-wrap gap-1.5">
						<span class="chip chip-moss">{selectedPlot.stageLabel}</span>
						<span class="chip chip-cream">已生长 {Math.round(selectedPlot.ageGameDays)} 花园日</span>
						{#if selectedPlot.fertilizer}
							<span class="chip chip-soil"><Icon name="fertilizer" size={12} />{selectedPlot.fertilizer.nameZh}生效中</span>
						{/if}
						{#if view.greenhouseLevel > 0}
							<span class="chip chip-moss"><Icon name="greenhouse" size={12} />温室保护</span>
						{/if}
					</div>
					<div class="mt-3">
						<div class="flex justify-between text-xs mb-1">
							<span class="muted">成长进度</span>
							<span class="tabular font-semibold">{Math.round(selectedPlot.growth * 100)}%</span>
						</div>
						<div class="progress-track">
							<div class="progress-fill" style="width:{Math.round(selectedPlot.growth * 100)}%"></div>
						</div>
						<p class="text-xs muted mt-2">
							当前生长速度 ×{selectedPlot.growthRate.toFixed(2)} · 距下一阶段{formatHours(selectedPlot.nextStageInHours)}
						</p>
					</div>
					<div class="mt-3 soft-panel p-3">
						{#if selectedPlot.variantKnown}
							<p class="text-xs font-semibold text-[#365a31]">
								花色：{selectedPlot.variantNameZh}
								{#if selectedPlot.variantId && selectedPlot.variantId !== 'classic'}
									<span class="chip chip-blush ml-1">变异</span>
								{/if}
							</p>
							<p class="text-xs muted mt-1 leading-relaxed">
								{selectedPlot.variantId ? VARIANT_MAP[selectedPlot.variantId].descZh : '花色已稳定。'}
							</p>
						{:else}
							<p class="text-xs font-semibold text-[#7a5a9e]">花色待揭晓</p>
							<p class="text-xs muted mt-1 leading-relaxed">
								这株植物在绽放时才会确定花色。当前花色变异率约 {Math.round(selectedMutationChance * 100)}%，温室、花芽肥与好天气都能提高变异概率。
							</p>
						{/if}
					</div>
				</div>
			</div>

			{#if selectedPlot.ready}
				<div class="harvest-callout mt-4">
					<div>
						<p class="text-sm font-semibold text-[#8a5e12]">已经成熟，可以采收啦</p>
						<p class="text-xs muted mt-0.5">采收后可获得阳光与同物种种子，植物会继续留在花园里。</p>
					</div>
					<button class="btn btn-sun btn-sm flex-none" onclick={doHarvest} disabled={app.busy}>
						<Icon name="harvest" size={14} />采收
					</button>
				</div>
			{:else if selectedPlot.harvestedAt}
				<div class="harvest-callout done mt-4">
					<p class="text-sm font-semibold text-[#365a31]">已经采收过了</p>
					<p class="text-xs muted mt-0.5">就让它继续留在花圃里，慢慢赏花吧。</p>
				</div>
			{/if}

			<div class="mt-4">
				<p class="text-xs font-semibold muted mb-2">施用化肥</p>
				<div class="fert-grid">
					{#each FERTILIZER_LIST as f (f.id)}
						<button
							class="fert-btn"
							style="--fcolor:{f.color};--fbg:{f.bg}"
							disabled={(view.fertilizers[f.id] ?? 0) <= 0 || !!(selectedPlot.fertilizer && selectedPlot.fertilizer.until > view.serverNow) || app.busy}
							onclick={() => doFertilize(f.id)}
						>
							<span class="fert-btn-icon"><Icon name="fertilizer" size={17} /></span>
							<span class="min-w-0 text-left">
								<span class="block text-xs font-semibold">{f.nameZh} ×{view.fertilizers[f.id] ?? 0}</span>
								<span class="block text-[10px] muted truncate">{f.short}</span>
							</span>
							{#if fertilizing === f.id}
								<span class="text-[10px] faint">…</span>
							{/if}
						</button>
					{/each}
				</div>
				{#if selectedPlot.fertilizer && selectedPlot.fertilizer.until > view.serverNow}
					<p class="text-[11px] faint mt-2">
						{selectedPlot.fertilizer.nameZh}还有约 {Math.max(1, Math.ceil((selectedPlot.fertilizer.until - view.serverNow) / 60000))} 分钟结束。
					</p>
				{/if}
			</div>

			<div class="flex flex-wrap gap-2 mt-5">
				<a href="/species/{selectedPlot.slug}" class="btn btn-soft flex-1">
					<Icon name="book" size={15} />物种档案
				</a>
				<button
					class="btn {confirmRemove ? 'btn-danger' : 'btn-ghost'}"
					onclick={doRemove}
					disabled={app.busy || selectedPlot.locked}
					title={selectedPlot.locked ? '已锁定，先解锁才能清理' : undefined}
				>
					<Icon name={selectedPlot.locked ? 'lock' : 'trash'} size={15} />
					{selectedPlot.locked ? '已锁定' : confirmRemove ? '再点一次确认清理' : '清理花圃'}
				</button>
			</div>
			{#if selectedPlot.locked}
				<p class="text-[11px] faint mt-2">这株植物已锁定，避免误清理；先点开上方的锁图标解锁，再清理花圃。</p>
			{:else if confirmRemove}
				<p class="text-[11px] faint mt-2">清理后不会返还种子，请确认这株植物不再需要。</p>
			{/if}
		</div>
	</div>
{/if}

<!-- 播种弹窗 -->
{#if view && seedPickerPlot !== null}
	<div
		class="overlay"
		role="dialog"
		aria-modal="true"
		aria-label="选择种子"
		tabindex="-1"
		onclick={handleOverlayClick}
		onkeydown={(e) => {
			if (e.key === 'Escape') closeModals();
		}}
	>
		<div class="modal-panel">
			<div class="flex items-center justify-between gap-3">
				<div>
					<p class="eyebrow">播种 · 第 {seedPickerPlot + 1} 号花圃</p>
					<h2 class="display-title text-xl mt-1">选择一颗种子</h2>
				</div>
				<button class="icon-btn" onclick={closeModals} aria-label="关闭">
					<Icon name="close" size={20} />
				</button>
			</div>

			{#if seedGroups.length === 0}
				<div class="seed-empty mt-4">
					<div class="w-28 h-28 mx-auto opacity-90">
						<PlantArt
							visual={{
								arch: 'flower',
								sub: 'daisy',
								seed: 2026,
								f: [340, 68, 70],
								a: [44, 85, 60],
								l: [136, 42, 38],
								d: [140, 44, 26],
								h: 'm',
								role: 'flower',
								climate: 'temperate',
								edible: false,
								totalDays: 60,
								germFrac: 0.1
							}}
							stage="bloom"
							season={view.weather.seasonId}
						/>
					</div>
					<p class="text-center text-sm font-semibold mt-2">背包里还没有种子</p>
					<p class="text-center text-xs muted mt-1 leading-relaxed">
						完成一次专注，或者采收已经成熟的植物，就能获得新的种子。
					</p>
					<div class="flex gap-2 mt-4">
						<button class="btn btn-soft flex-1" onclick={() => { closeModals(); void goto('/codex'); }}>浏览图鉴</button>
						<button class="btn btn-primary flex-1" onclick={() => { closeModals(); void goto('/focus'); }}>去专注换种子</button>
					</div>
				</div>
			{:else}
				<div class="seed-list mt-4 space-y-2">
					{#each seedGroups as { slug, count, best, sp } (slug)}
						{#if sp}
							<button class="seed-row" onclick={() => plantFromPicker(slug)} disabled={app.busy}>
								<div class="seed-thumb">
									<PlantArt visual={sp.visual} stage="bloom" season={view.weather.seasonId} animate={false} showShadow={false} />
								</div>
								<div class="flex-1 min-w-0 text-left">
									<div class="flex items-center gap-1.5 flex-wrap">
										<span class="text-sm font-semibold">{sp.nameZh}</span>
										<span
											class="chip"
											style="background:{RARITY_META[sp.rarity].bg};color:{RARITY_META[sp.rarity].color};border:1px solid {RARITY_META[sp.rarity].border}"
										>
											{RARITY_META[sp.rarity].label}
										</span>
										{#if best.bonus > 0}
											<span class="chip chip-sun">催芽 +{Math.round(best.bonus * 100)}%</span>
										{/if}
									</div>
									<p class="text-xs faint mt-0.5 truncate">{sp.categoryZh} · {sp.name} · 持有 ×{count}</p>
									<p class="text-[11px] muted mt-1">{sp.colorLabel}</p>
								</div>
								<span class="btn btn-primary btn-sm flex-none">种下</span>
							</button>
						{/if}
					{/each}
				</div>
				<p class="text-[11px] faint mt-3 text-center">
					优先使用催芽进度最高的种子 · 也可以先去图鉴了解每个物种的习性
				</p>
			{/if}
		</div>
	</div>
{/if}

<style>
	.tip-banner {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		padding: 0.9rem 1rem;
		border-radius: 20px;
		background: #f1f6ee;
		border: 1px solid rgba(94, 140, 80, 0.22);
	}
	.tip-icon {
		width: 2rem;
		height: 2rem;
		border-radius: 999px;
		background: #e3efdd;
		color: #46713d;
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
	}
	.hero-card {
		position: relative;
		overflow: hidden;
		border-radius: 28px;
		background: linear-gradient(180deg, rgba(255, 253, 247, 0.96), rgba(251, 248, 241, 0.98));
		border: 1px solid rgba(88, 110, 78, 0.14);
		box-shadow: var(--shadow-soft);
	}
	.hero-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1rem;
		padding: 1.1rem 1.25rem 0.95rem;
		background:
			radial-gradient(circle at 88% 0%, rgba(253, 243, 215, 0.75), transparent 42%),
			linear-gradient(180deg, rgba(234, 244, 248, 0.6), rgba(255, 253, 247, 0));
	}
	.weather-now {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.55rem 0.85rem;
		border-radius: 18px;
		background: rgba(255, 253, 247, 0.8);
		border: 1px solid rgba(88, 110, 78, 0.12);
		max-width: 21rem;
	}
	.weather-icon-wrap {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.scene-top {
		position: relative;
		height: 168px;
		overflow: hidden;
		background: linear-gradient(180deg, var(--sky-top), var(--sky-bottom) 74%, #e7efdb 100%);
	}
	@media (min-width: 768px) {
		.scene-top {
			height: 182px;
		}
	}
	.hero-card[data-phase='dawn'] .scene-top {
		background: linear-gradient(180deg, #f4d7c0, #faead6 62%, #e7efdb 100%);
	}
	.hero-card[data-phase='dusk'] .scene-top {
		background: linear-gradient(180deg, #dca883, #f2cda8 58%, #dfe6c8 100%);
	}
	.hero-card[data-phase='night'] .scene-top {
		background: linear-gradient(180deg, #223349, #3b5068 62%, #4f665c 100%);
	}
	.hero-card[data-phase='night'] .scene-top::after {
		content: '';
		position: absolute;
		inset: 0;
		background: radial-gradient(circle at 30% 20%, rgba(255, 244, 196, 0.16), transparent 46%);
		pointer-events: none;
	}
	.scene-hills {
		position: absolute;
		inset: auto 0 0 0;
		width: 100%;
		height: 100%;
		z-index: 0;
	}
	.scene-gardener {
		position: absolute;
		left: 4%;
		bottom: -2px;
		z-index: 2;
		display: flex;
		align-items: flex-end;
		gap: 0.5rem;
	}
	.speech-bubble {
		position: relative;
		margin-bottom: 2.6rem;
		max-width: 12.5rem;
		padding: 0.5rem 0.7rem;
		border-radius: 14px 14px 14px 4px;
		background: rgba(255, 253, 247, 0.92);
		border: 1px solid rgba(88, 110, 78, 0.14);
		box-shadow: 0 8px 20px -14px rgba(45, 65, 45, 0.4);
		font-size: 0.68rem;
		line-height: 1.5;
		color: #4b5a4b;
		display: none;
	}
	@media (min-width: 640px) {
		.speech-bubble {
			display: block;
		}
	}
	.speech-bubble p {
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.scene-gh {
		position: absolute;
		right: 4%;
		bottom: -4px;
		width: clamp(150px, 26vw, 240px);
		z-index: 1;
		opacity: 0.96;
	}
	.open-garden-sign {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.4rem 0.8rem;
		margin-bottom: 1.8rem;
		border-radius: 999px;
		background: rgba(255, 253, 247, 0.85);
		border: 1px solid rgba(138, 101, 64, 0.22);
		color: #6d4e31;
		font-size: 0.72rem;
		font-weight: 600;
		box-shadow: 0 6px 16px -12px rgba(45, 65, 45, 0.4);
	}
	.scene-meta {
		position: absolute;
		left: 50%;
		top: 0.75rem;
		transform: translateX(-50%);
		display: flex;
		align-items: center;
		gap: 0.4rem;
		z-index: 3;
	}
	.plot-grid {
		position: relative;
		z-index: 2;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.7rem;
		padding: 0.9rem;
		background:
			radial-gradient(circle at 12% 8%, rgba(255, 255, 255, 0.35), transparent 28%),
			linear-gradient(180deg, #eef3e2, #f8f4e9);
	}
	@media (min-width: 768px) {
		.plot-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 0.9rem;
			padding: 1rem 1.2rem 1.2rem;
		}
	}
	.plot-tile {
		position: relative;
		display: flex;
		flex-direction: column;
		min-height: 218px;
		padding: 0.7rem 0.7rem 0.6rem;
		border-radius: 20px;
		background: rgba(255, 253, 247, 0.86);
		border: 1px solid rgba(88, 110, 78, 0.13);
		box-shadow: 0 10px 24px -20px rgba(45, 65, 45, 0.5);
		text-align: left;
		transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
		overflow: hidden;
	}
	@media (min-width: 768px) {
		.plot-tile {
			min-height: 238px;
		}
	}
	.plot-tile:hover {
		transform: translateY(-3px);
		box-shadow: 0 18px 34px -22px rgba(45, 65, 45, 0.55);
		border-color: rgba(94, 140, 80, 0.32);
	}
	.plot-tile:active {
		transform: scale(0.985);
	}
	.plot-ready {
		border-color: rgba(221, 160, 45, 0.5);
		background: linear-gradient(180deg, #fffdf5, #fff8e6);
	}
	.plot-top {
		position: relative;
		z-index: 2;
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.4rem;
	}
	.plot-name {
		font-size: 0.86rem;
		font-weight: 700;
		color: #2d3a2f;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.plot-sub {
		font-size: 0.62rem;
		color: var(--color-ink-faint);
		margin-top: 1px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 9.5rem;
	}
	.plot-art {
		position: relative;
		flex: 1;
		min-height: 132px;
		margin: 0.15rem -0.25rem 0.25rem;
		display: flex;
		align-items: flex-end;
		justify-content: center;
	}
	.plot-soil {
		position: absolute;
		left: 50%;
		bottom: 0.25rem;
		transform: translateX(-50%);
		width: 78%;
		height: 26px;
		border-radius: 50%;
		background: radial-gradient(ellipse at 50% 40%, var(--soil-top), var(--soil-bottom) 78%);
		opacity: 0.92;
		box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.16);
	}
	.plot-plant {
		position: relative;
		z-index: 1;
		width: 88%;
		height: 148px;
		margin-bottom: 0.15rem;
	}
	@media (min-width: 768px) {
		.plot-plant {
			height: 158px;
		}
	}
	.ready-badge {
		position: absolute;
		top: 0.1rem;
		right: 0.1rem;
		z-index: 3;
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		padding: 0.2rem 0.5rem;
		border-radius: 999px;
		background: var(--color-sun-300);
		color: #5a3c12;
		font-size: 0.64rem;
		font-weight: 700;
		box-shadow: 0 4px 10px -4px rgba(221, 160, 45, 0.65);
	}
	.fert-badge {
		position: absolute;
		top: 0.1rem;
		left: 0.1rem;
		z-index: 3;
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		padding: 0.18rem 0.44rem;
		border-radius: 999px;
		background: var(--color-soil-100);
		color: var(--color-soil-600);
		font-size: 0.6rem;
		font-weight: 600;
	}
	.plot-bottom {
		position: relative;
		z-index: 2;
	}
	.plot-meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem;
		margin-top: 0.35rem;
		font-size: 0.64rem;
		color: var(--color-ink-soft);
	}
	.plot-empty {
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		border: 1.5px dashed rgba(94, 140, 80, 0.32);
		background: rgba(247, 244, 233, 0.7);
		text-align: center;
	}
	.plot-empty:hover {
		background: rgba(241, 246, 238, 0.9);
	}
	.plus-circle {
		width: 2.6rem;
		height: 2.6rem;
		border-radius: 999px;
		background: #e3efdd;
		color: #46713d;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 0.2rem;
	}
	.hero-foot {
		padding: 0.9rem 1.25rem 1.15rem;
		border-top: 1px solid rgba(88, 110, 78, 0.1);
	}
	.stat-strip {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.6rem;
	}
	@media (min-width: 640px) {
		.stat-strip {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	.stat-item {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		padding: 0.55rem 0.65rem;
		border-radius: 16px;
		background: rgba(255, 253, 247, 0.85);
		border: 1px solid rgba(88, 110, 78, 0.09);
	}
	.stat-icon {
		width: 2.1rem;
		height: 2.1rem;
		border-radius: 12px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
	}
	.stat-val {
		font-family: var(--font-display);
		font-weight: 650;
		font-size: 1.1rem;
		line-height: 1.1;
	}
	.stat-label {
		font-size: 0.66rem;
		color: var(--color-ink-faint);
		margin-top: 2px;
	}
	.forecast-row {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.5rem;
		margin-top: 0.9rem;
	}
	@media (min-width: 640px) {
		.forecast-row {
			grid-template-columns: repeat(7, minmax(0, 1fr));
		}
	}
	.forecast-day {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.15rem;
		padding: 0.55rem 0.3rem;
		border-radius: 16px;
		background: rgba(247, 244, 233, 0.7);
		border: 1px solid transparent;
		text-align: center;
	}
	.forecast-day[data-today='true'] {
		background: #fffdf7;
		border-color: rgba(221, 160, 45, 0.35);
		box-shadow: 0 8px 18px -14px rgba(221, 160, 45, 0.6);
	}
	.forecast-weekday {
		font-size: 0.72rem;
		font-weight: 700;
		color: var(--color-ink);
	}
	.forecast-date {
		font-size: 0.6rem;
		color: var(--color-ink-faint);
	}
	.forecast-name {
		font-size: 0.66rem;
		color: var(--color-ink-soft);
		font-weight: 600;
	}
	.forecast-temp {
		font-size: 0.66rem;
		color: var(--color-ink);
	}
	.forecast-note {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.85rem;
		padding-top: 0.75rem;
		border-top: 1px dashed rgba(88, 110, 78, 0.14);
	}
	.gardener-avatar {
		width: 4.4rem;
		height: 4.6rem;
		flex: none;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		border-radius: 22px;
		background: linear-gradient(180deg, #f2f7ef, #e3efdd);
	}
	.log-list {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	.log-list li {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
	}
	.log-dot {
		width: 7px;
		height: 7px;
		margin-top: 0.34rem;
		border-radius: 999px;
		background: var(--color-moss-300);
		flex: none;
	}
	.log-dot.kind-bloom {
		background: var(--color-blush-400);
	}
	.log-dot.kind-fertilize {
		background: var(--color-soil-400);
	}
	.log-dot.kind-focus {
		background: #7a5a9e;
	}
	.log-dot.kind-harvest {
		background: var(--color-sun-400);
	}
	.log-dot.kind-weather {
		background: #6aa9ca;
	}
	.log-dot.kind-greenhouse {
		background: #5d7f9a;
	}
	.focus-card {
		background:
			radial-gradient(circle at 90% 0%, rgba(227, 239, 221, 0.85), transparent 55%),
			rgba(255, 253, 247, 0.92);
	}
	.focus-mini {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		padding: 0.6rem;
		border-radius: 18px;
		background: rgba(242, 247, 239, 0.75);
		border: 1px solid rgba(94, 140, 80, 0.16);
	}
	.plant-modal-stage {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.9rem;
		margin-top: 0.9rem;
		padding: 0.9rem;
		border-radius: 22px;
		background: linear-gradient(180deg, rgba(242, 247, 239, 0.75), rgba(255, 253, 247, 0.6));
		border: 1px solid rgba(88, 110, 78, 0.1);
	}
	@media (min-width: 560px) {
		.plant-modal-stage {
			flex-direction: row;
			align-items: stretch;
		}
	}
	.plant-modal-art {
		width: 10.5rem;
		height: 11.2rem;
		margin: 0 auto;
		flex: none;
	}
	.harvest-callout {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.75rem 0.9rem;
		border-radius: 18px;
		background: #fdf3d7;
		border: 1px solid rgba(221, 160, 45, 0.3);
	}
	.harvest-callout.done {
		background: #f1f6ee;
		border-color: rgba(94, 140, 80, 0.22);
	}
	.fert-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.45rem;
	}
	.fert-btn {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		padding: 0.5rem 0.55rem;
		border-radius: 14px;
		background: var(--fbg);
		border: 1px solid rgba(88, 110, 78, 0.12);
		color: var(--color-ink);
		transition: transform 0.18s ease, opacity 0.18s ease;
	}
	.fert-btn:hover:not(:disabled) {
		transform: translateY(-1px);
	}
	.fert-btn:disabled {
		opacity: 0.48;
	}
	.fert-btn-icon {
		width: 1.8rem;
		height: 1.8rem;
		border-radius: 10px;
		background: rgba(255, 255, 255, 0.55);
		color: var(--fcolor);
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
	}
	.seed-list {
		max-height: 58dvh;
		overflow-y: auto;
		padding-right: 2px;
	}
	.seed-row {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 0.65rem;
		padding: 0.55rem 0.65rem;
		border-radius: 18px;
		background: rgba(255, 253, 247, 0.9);
		border: 1px solid rgba(88, 110, 78, 0.12);
		transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
	}
	.seed-row:hover:not(:disabled) {
		transform: translateY(-2px);
		border-color: rgba(94, 140, 80, 0.35);
		box-shadow: var(--shadow-soft);
	}
	.seed-row:disabled {
		opacity: 0.6;
	}
	.seed-thumb {
		width: 4.2rem;
		height: 4.4rem;
		flex: none;
		border-radius: 14px;
		background: linear-gradient(160deg, #f2f7ef, #fbf8f1);
		overflow: hidden;
	}
	.seed-empty {
		padding: 0.5rem 0.25rem 0.25rem;
	}
	.plot-flag {
		display: inline-flex;
		align-items: center;
		vertical-align: -1px;
		margin-right: 0.2rem;
		color: #b06a86;
	}
	.plot-name {
		display: flex;
		align-items: center;
		gap: 0.15rem;
	}
	.daily-card {
		background:
			radial-gradient(circle at 92% 0%, rgba(253, 243, 215, 0.65), transparent 42%),
			rgba(255, 253, 247, 0.94);
	}
	.daily-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr));
		gap: 0.6rem;
	}
	.daily-item {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		padding: 0.55rem 0.65rem;
		border-radius: 16px;
		background: rgba(255, 255, 255, 0.55);
		border: 1px solid rgba(88, 110, 78, 0.1);
		transition: border-color 0.2s ease, background 0.2s ease;
	}
	.daily-item[data-done='true'] {
		background: #f1f6ee;
		border-color: rgba(94, 140, 80, 0.28);
	}
	.daily-check {
		width: 1.85rem;
		height: 1.85rem;
		border-radius: 999px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
		background: #f3efe4;
		color: #8a7a5c;
	}
	.daily-item[data-done='true'] .daily-check {
		background: #dcebd5;
		color: #46713d;
	}
	.plant-edit-row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.plant-name-input {
		flex: 1;
		min-width: 7rem;
		max-width: 13rem;
		padding: 0.42rem 0.6rem;
		border-radius: 12px;
		border: 1px solid rgba(88, 110, 78, 0.2);
		background: #fffdf7;
		font-size: 0.78rem;
		outline: none;
	}
	.plant-name-input:focus {
		border-color: #7da76b;
		box-shadow: 0 0 0 3px rgba(125, 167, 107, 0.16);
	}
	.plant-toggle {
		width: 2.05rem;
		height: 2.05rem;
		color: #8a8f80;
	}
	.plant-toggle[data-on='true'] {
		color: #b06a86;
		background: #f7e6ee;
	}
	.plant-toggle:last-child[data-on='true'] {
		color: #8a5e12;
		background: #fdf3d7;
	}
</style>
