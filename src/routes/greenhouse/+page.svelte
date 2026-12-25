<script lang="ts">
	import { page } from '$app/state';
	import { app } from '#lib/client/state.svelte';
	import type { DbMeta } from '#lib/types';
	import {
		APP_NAME,
		GARDENER_NAME,
		GREENHOUSE_LEVELS,
		RARITY_META,
		VARIANT_LIST,
		applyVariant,
		greenhouseInfo,
		hslColor
	} from '#lib/game/config';
	import { formatMinutes, relativeTime } from '#lib/utils/format';
	import dbMetaRaw from '#lib/data/db-meta.json';
	import Icon from '#lib/components/Icon.svelte';
	import GardenerArt from '#lib/components/GardenerArt.svelte';
	import GreenhouseArt from '#lib/components/GreenhouseArt.svelte';
	import PlantArt from '#lib/components/PlantArt.svelte';

	const meta = dbMetaRaw as unknown as DbMeta;
	const view = $derived(app.view);
	const gh = $derived(view ? greenhouseInfo(view.greenhouseLevel) : null);
	const nextGh = $derived(view && view.greenhouseLevel < 3 ? greenhouseInfo(view.greenhouseLevel + 1) : null);
	const stats = $derived(view?.focus.stats);
	const ghLevelRows = $derived(
		GREENHOUSE_LEVELS.map((level) => ({
			level,
			current: level.level === (view?.greenhouseLevel ?? 0),
			passed: level.level < (view?.greenhouseLevel ?? 0)
		}))
	);

	const variantPreviewVisual = {
		arch: 'rose',
		sub: 'rose',
		seed: 1972,
		f: [340, 68, 64] as [number, number, number],
		a: [44, 82, 60] as [number, number, number],
		l: [136, 42, 38] as [number, number, number],
		d: [140, 44, 26] as [number, number, number],
		h: 'm' as const,
		role: 'flower' as const,
		climate: 'temperate' as const,
		edible: false,
		totalDays: 70,
		germFrac: 0.1
	};

	let upgrading = $state(false);
	let showReset = $state(false);
	let resetting = $state(false);
	let isStandalone = $state(false);
	let fileInput: HTMLInputElement | undefined = $state();
	let pendingImport = $state<{ name: string; data: unknown } | null>(null);
	let importing = $state(false);
	const authRequired = $derived(!!page.data.authRequired);

	$effect(() => {
		if (typeof window === 'undefined') return;
		const mq = window.matchMedia('(display-mode: standalone)');
		const standalone =
			mq.matches ||
			(window.navigator as Navigator & { standalone?: boolean }).standalone === true;
		isStandalone = standalone;
		const onChange = () => (isStandalone = mq.matches);
		mq.addEventListener?.('change', onChange);
		return () => mq.removeEventListener?.('change', onChange);
	});

	const variantRows = $derived(
		VARIANT_LIST.map((v) => ({
			v,
			pal: applyVariant(variantPreviewVisual, v.id),
			rm: RARITY_META[v.rarity],
			cnt: view?.variantCounts[v.id] ?? 0
		}))
	);
	const recentDiscoveryRows = $derived(
		(view?.recentDiscoveries ?? []).slice(0, 6).map((d) => ({ d, sp: view?.species[d.slug] }))
	);

	const kindIcon: Record<string, string> = {
		info: 'info',
		water: 'water',
		fertilize: 'fertilizer',
		bloom: 'flower',
		harvest: 'harvest',
		focus: 'focus',
		weather: 'weather',
		greenhouse: 'greenhouse'
	};

	async function doUpgrade() {
		if (upgrading || app.busy) return;
		upgrading = true;
		await app.upgradeGreenhouse();
		upgrading = false;
	}
	async function doReset() {
		if (resetting || app.busy) return;
		resetting = true;
		const res = await app.resetGarden();
		resetting = false;
		if (res.ok) showReset = false;
	}
	async function toggleGardener() {
		if (!view) return;
		await app.setGardener({ enabled: !view.gardener.enabled });
	}
	async function toggleAutoFertilize() {
		if (!view) return;
		await app.setGardener({ autoFertilize: !view.gardener.autoFertilize });
	}
	function pickImportFile() {
		fileInput?.click();
	}
	async function onImportFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		if (file.size > 2_000_000) {
			app.showToast('存档文件太大了，无法导入。', 'error');
			return;
		}
		try {
			const parsed = JSON.parse(await file.text());
			pendingImport = { name: file.name, data: parsed };
		} catch {
			app.showToast('这不是合法的 JSON 存档文件。', 'error');
		}
	}
	async function confirmImport() {
		if (!pendingImport || importing || app.busy) return;
		importing = true;
		const res = await app.importSave(pendingImport.data);
		importing = false;
		if (res.ok) pendingImport = null;
	}
</script>

{#if view && gh}
	<div class="space-y-4 pb-4">
		<!-- 温室主视觉 -->
		<section class="gh-hero">
			<div class="relative z-10">
				<div class="flex flex-wrap items-center gap-2">
					<span class="chip chip-moss"><Icon name="greenhouse" size={13} />{gh.level} 级温室</span>
					<span class="chip chip-sun"><Icon name="sun" size={13} />阳光 {view.sun}</span>
					<span class="chip chip-cream"><Icon name="leaf" size={13} />花圃 {view.plotCapacity} 块</span>
				</div>
				<h1 class="display-title text-3xl md:text-4xl mt-2">{gh.nameZh}</h1>
				<p class="text-sm font-medium text-[#4b5a4a] mt-1">{gh.subtitle}</p>
				<p class="text-sm muted mt-2 leading-relaxed max-w-xl">{gh.descZh}</p>

				<div class="gh-bonus-grid mt-4">
					<div class="gh-bonus">
						<span class="text-xs faint">冬季生长</span>
						<span class="text-sm font-bold text-[#46713d]">+{Math.round(gh.winterBonus * 100)}%</span>
					</div>
					<div class="gh-bonus">
						<span class="text-xs faint">恶劣天气削减</span>
						<span class="text-sm font-bold text-[#46713d]">{Math.round(gh.weatherShield * 100)}%</span>
					</div>
					<div class="gh-bonus">
						<span class="text-xs faint">花色变异加成</span>
						<span class="text-sm font-bold text-[#7a5a9e]">+{Math.round(gh.mutationBonus * 100)}%</span>
					</div>
					<div class="gh-bonus">
						<span class="text-xs faint">稀有变异权重</span>
						<span class="text-sm font-bold text-[#a26a22]">×{gh.rareBoost}</span>
					</div>
				</div>

				{#if nextGh}
					<div class="gh-upgrade-cta mt-4">
						<div class="flex-1 min-w-0">
							<p class="text-sm font-semibold">升级到「{nextGh.nameZh}」</p>
							<p class="text-xs muted mt-0.5 leading-snug">
								花圃扩至 {nextGh.plots} 块 · 冬季 +{Math.round(nextGh.winterBonus * 100)}% ·
								天气削减 {Math.round(nextGh.weatherShield * 100)}% · 变异 +{Math.round(nextGh.mutationBonus * 100)}%
							</p>
						</div>
						<button
							class="btn btn-sun flex-none"
							onclick={doUpgrade}
							disabled={upgrading || app.busy || view.sun < nextGh.cost}
						>
							<Icon name="sun" size={15} />
							{upgrading ? '升级中…' : view.sun < nextGh.cost ? `还差 ${nextGh.cost - view.sun} 阳光` : `${nextGh.cost} 阳光升级`}
						</button>
					</div>
				{:else}
					<div class="gh-upgrade-cta mt-4">
						<Icon name="sparkle" size={18} class="text-[#a26a22] flex-none" />
						<p class="text-sm font-semibold text-[#8a5e12]">温室已经升到最高等级，四季如春啦。</p>
					</div>
				{/if}
			</div>

			<div class="gh-hero-art" aria-hidden="true">
				<GreenhouseArt level={view.greenhouseLevel} showGround={true} />
			</div>
		</section>

		<!-- 花园概览 -->
		<section class="overview-grid">
			<div class="overview-card">
				<span class="overview-icon" style="background:#f1f6ee;color:#46713d"><Icon name="flower" size={18} /></span>
				<p class="overview-label">已绽放物种</p>
				<p class="overview-val">{view.codex.bloomed.length}</p>
			</div>
			<div class="overview-card">
				<span class="overview-icon" style="background:#eee9f9;color:#7a5a9e"><Icon name="sparkle" size={18} /></span>
				<p class="overview-label">花色发现</p>
				<p class="overview-val">{view.discoveredCount}</p>
			</div>
			<div class="overview-card">
				<span class="overview-icon" style="background:#fdf3d7;color:#a26a22"><Icon name="harvest" size={18} /></span>
				<p class="overview-label">已采收物种</p>
				<p class="overview-val">{view.codex.harvested.length}</p>
			</div>
			<div class="overview-card">
				<span class="overview-icon" style="background:#fbeaee;color:#b06a86"><Icon name="timer" size={18} /></span>
				<p class="overview-label">累计专注</p>
				<p class="overview-val !text-base pt-1.5">{formatMinutes(stats?.totalMinutes ?? 0)}</p>
			</div>
		</section>

		<!-- 温室升级路线 -->
		<section class="card p-5">
			<div class="flex flex-wrap items-end justify-between gap-2">
				<div>
					<p class="eyebrow">温室升级路线</p>
					<h2 class="section-heading mt-1">从露天花圃到四季花房</h2>
				</div>
				<p class="text-xs faint">升级立即生效并扩展花圃，不需要额外维护</p>
			</div>
			<div class="gh-levels mt-4">
				{#each ghLevelRows as { level, current, passed } (level.level)}
					<div class="gh-level-card" data-current={current} data-passed={passed}>
						<div class="flex items-center justify-between gap-2">
							<span class="gh-level-num">{level.level}</span>
							<div class="text-right">
								{#if current}
									<span class="chip chip-moss">当前</span>
								{:else if passed}
									<span class="chip chip-cream"><Icon name="check" size={11} />已解锁</span>
								{:else}
									<span class="chip chip-sun"><Icon name="sun" size={11} />{level.cost}</span>
								{/if}
							</div>
						</div>
						<p class="text-sm font-bold mt-2">{level.nameZh}</p>
						<p class="text-[11px] faint mt-0.5">{level.subtitle}</p>
						<p class="text-xs muted mt-2 leading-relaxed">{level.descZh}</p>
						<div class="gh-level-stats mt-3">
							<div class="flex justify-between text-[11px]"><span class="muted">花圃</span><span class="font-semibold">{level.plots} 块</span></div>
							<div class="flex justify-between text-[11px]"><span class="muted">冬季</span><span class="font-semibold">+{Math.round(level.winterBonus * 100)}%</span></div>
							<div class="flex justify-between text-[11px]"><span class="muted">天气削减</span><span class="font-semibold">{Math.round(level.weatherShield * 100)}%</span></div>
							<div class="flex justify-between text-[11px]"><span class="muted">变异</span><span class="font-semibold">+{Math.round(level.mutationBonus * 100)}%</span></div>
						</div>
						{#if level.level === view.greenhouseLevel + 1}
							<button class="btn btn-soft btn-sm w-full mt-3" onclick={doUpgrade} disabled={upgrading || app.busy || view.sun < level.cost}>
								{#if view.sun < level.cost}还差 {level.cost - view.sun} 阳光{:else}升级（{level.cost} 阳光）{/if}
							</button>
						{/if}
					</div>
				{/each}
			</div>
		</section>

		<!-- 园丁与日志 -->
		<div class="grid gap-4 lg:grid-cols-12">
			<section class="card p-5 lg:col-span-5">
				<div class="flex items-center gap-3">
					<div class="gardener-avatar">
						<GardenerArt watering={view.gardener.enabled} size={84} />
					</div>
					<div>
						<p class="eyebrow">园丁</p>
						<h2 class="section-heading mt-0.5">{GARDENER_NAME}</h2>
						<p class="text-xs muted mt-1 leading-snug">
							{view.gardener.enabled ? '正在照料花园' : '正在休息，植物们要自己努力啦'}
						</p>
					</div>
				</div>
				<p class="text-sm muted mt-3 leading-relaxed">
					阿禾是花园的常驻园丁。开启照料时，所有植物生长速度 +8%，他还会自动浇水、松土、检查病虫害，
					并在寒潮、暴雨、降雪前检查温室门窗。你不需要每天上线照顾，只需要偶尔来看看花。
				</p>
				<div class="soft-panel p-3 mt-3 space-y-3">
					<div class="flex items-center gap-3">
						<div class="flex-1">
							<p class="text-sm font-semibold">让阿禾照料花园</p>
							<p class="text-xs muted mt-0.5">生长 +8%，自动处理日常照料</p>
						</div>
						<button class="toggle" data-on={view.gardener.enabled} role="switch" aria-checked={view.gardener.enabled} aria-label="园丁照料开关" onclick={toggleGardener} disabled={app.busy}></button>
					</div>
					<div class="divider"></div>
					<div class="flex items-center gap-3">
						<div class="flex-1">
							<p class="text-sm font-semibold">每天自动施肥 1 次</p>
							<p class="text-xs muted mt-0.5">优先消耗堆肥，没有时使用均衡肥</p>
						</div>
						<button class="toggle" data-on={view.gardener.autoFertilize} role="switch" aria-checked={view.gardener.autoFertilize} aria-label="自动施肥开关" onclick={toggleAutoFertilize} disabled={app.busy || !view.gardener.enabled}></button>
					</div>
				</div>
				<div class="grid grid-cols-2 gap-2 mt-3">
					<div class="soft-panel p-2.5 flex items-center gap-2">
						<Icon name="fertilizer" size={16} class="text-[#8a6540]" />
						<div><p class="text-[10px] faint">堆肥</p><p class="text-sm font-semibold">{view.fertilizers.compost}</p></div>
					</div>
					<div class="soft-panel p-2.5 flex items-center gap-2">
						<Icon name="fertilizer" size={16} class="text-[#5d8a55]" />
						<div><p class="text-[10px] faint">均衡肥</p><p class="text-sm font-semibold">{view.fertilizers.balanced}</p></div>
					</div>
					<div class="soft-panel p-2.5 flex items-center gap-2">
						<Icon name="fertilizer" size={16} class="text-[#b06a86]" />
						<div><p class="text-[10px] faint">花芽肥</p><p class="text-sm font-semibold">{view.fertilizers.bloom}</p></div>
					</div>
					<div class="soft-panel p-2.5 flex items-center gap-2">
						<Icon name="fertilizer" size={16} class="text-[#8b72b8]" />
						<div><p class="text-[10px] faint">花露精华</p><p class="text-sm font-semibold">{view.fertilizers.rare}</p></div>
					</div>
				</div>
			</section>

			<section class="card p-5 lg:col-span-7">
				<div class="flex items-center justify-between gap-2">
					<div>
						<p class="eyebrow">花园日志</p>
						<h2 class="section-heading mt-1">最近发生的事</h2>
					</div>
					<span class="chip chip-cream">最近 {view.log.length} 条</span>
				</div>
				<ul class="gh-log-list mt-3 thin-scrollbar">
					{#each view.log as entry (entry.id)}
						<li>
							<span class="gh-log-icon kind-{entry.kind}"><Icon name={kindIcon[entry.kind] ?? 'info'} size={14} /></span>
							<div class="flex-1 min-w-0">
								<p class="text-xs leading-relaxed text-[#4b5a4b]">{entry.text}</p>
								<span class="text-[10px] faint">{relativeTime(entry.at, view.serverNow)}</span>
							</div>
						</li>
					{:else}
						<li class="text-xs faint py-4 text-center">还没有日志，去花园看看吧。</li>
					{/each}
				</ul>
			</section>
		</div>

		<!-- 花色图鉴 -->
		<section class="card p-5">
			<div class="flex flex-wrap items-end justify-between gap-2">
				<div>
					<p class="eyebrow">花色图鉴</p>
					<h2 class="section-heading mt-1">花色性状变异图鉴</h2>
				</div>
				<span class="chip chip-blush"><Icon name="sparkle" size={12} />已发现 {view.discoveredCount} 次</span>
			</div>
			<p class="text-xs muted mt-2 leading-relaxed">
				每个物种绽放时，都有机会开出与原本不同的花色。变异受温室、花芽肥、天气和园丁照料影响；
				所有已发现的花色都会记录在这里，也会显示在对应物种的档案里。
			</p>
			<div class="variant-codex-grid mt-4">
				{#each variantRows as { v, pal, rm, cnt } (v.id)}
					<div class="variant-codex-card">
						<div class="variant-codex-swatch">
							<span style="background:{hslColor(pal.f)}"></span>
							<span style="background:{hslColor(pal.a)}"></span>
							<span style="background:{hslColor(pal.l)}"></span>
						</div>
						<div class="flex-1 min-w-0">
							<div class="flex items-center gap-1.5 flex-wrap">
								<p class="text-sm font-bold">{v.nameZh}</p>
								<span class="chip" style="background:{rm.bg};color:{rm.color};border:1px solid {rm.border};font-size:0.6rem;padding:0.1rem 0.4rem">{rm.label}</span>
								{#if cnt > 0}<span class="chip chip-moss" style="font-size:0.6rem;padding:0.1rem 0.4rem">已发现 {cnt} 次</span>{/if}
							</div>
							<p class="text-[11px] muted mt-1 leading-relaxed">{v.descZh}</p>
						</div>
					</div>
				{/each}
			</div>

			{#if view.recentDiscoveries.length > 0}
				<div class="divider my-4"></div>
				<p class="eyebrow">最近发现</p>
				<div class="recent-discoveries mt-2">
					{#each recentDiscoveryRows as { d, sp } (d.slug + d.variantId)}
						{#if sp}
							<a href="/species/{d.slug}" class="recent-discovery">
								<div class="w-14 h-14 flex-none rounded-xl overflow-hidden" style="background:#f7f4e9">
									<PlantArt visual={sp.visual} variantId={d.variantId} stage="bloom" animate={false} showShadow={false} label={d.nameZh} />
								</div>
								<div class="min-w-0">
									<p class="text-xs font-semibold truncate">{d.nameZh}</p>
									<p class="text-[11px] muted">发现「{VARIANT_LIST.find((v) => v.id === d.variantId)?.nameZh ?? d.variantId}」</p>
									<p class="text-[10px] faint">{relativeTime(d.at, view.serverNow)}</p>
								</div>
							</a>
						{/if}
					{/each}
				</div>
			{/if}
		</section>

		<!-- 存档与访问 -->
		<section class="card p-5">
			<div class="flex flex-wrap items-end justify-between gap-2">
				<div>
					<p class="eyebrow">存档与访问</p>
					<h2 class="section-heading mt-1">导出、迁移与保护你的花园</h2>
				</div>
				<span class="chip chip-cream"><Icon name="shield" size={12} />每日自动备份</span>
			</div>
			<p class="text-xs muted mt-2 leading-relaxed">
				存档保存在服务器的 SQLite 数据库中，每天首次写入时会自动备份到 <code>data/backups/</code>，只保留最近 7 份。
				你也可以导出 JSON 存档备份到本地，或在换设备后导入恢复全部植物、种子、专注记录与花色发现。
			</p>
			<div class="save-actions mt-4">
				<button class="btn btn-soft btn-sm" onclick={() => app.exportSave()} disabled={app.busy}>
					<Icon name="download" size={14} />导出存档 JSON
				</button>
				<button class="btn btn-soft btn-sm" onclick={pickImportFile} disabled={app.busy}>
					<Icon name="upload" size={14} />导入存档
				</button>
				<input
					bind:this={fileInput}
					type="file"
					accept="application/json,.json"
					class="sr-only"
					onchange={onImportFile}
					aria-label="选择要导入的存档文件"
				/>
				{#if authRequired}
					<button class="btn btn-ghost btn-sm" onclick={() => app.logout()}>
						<Icon name="logout" size={14} />退出访问口令会话
					</button>
				{:else}
					<span class="chip chip-cream"><Icon name="lock" size={12} />未开启访问口令</span>
				{/if}
			</div>
			<p class="text-[11px] faint mt-3 leading-relaxed">
				开启访问口令：在环境变量中设置 <code>PLANTAPP_PASSCODE</code> 后重启服务；未设置时不做登录校验。
			</p>
		</section>

		<!-- 应用与数据 -->
		<div class="grid gap-4 lg:grid-cols-2">
			<section class="card p-5">
				<div class="flex items-start gap-3">
					<span class="stat-card-icon" style="background:#eaf4f8;color:#3e6f8f;width:2.6rem;height:2.6rem;border-radius:16px;display:flex;align-items:center;justify-content:center;flex:none">
						<Icon name="install" size={21} />
					</span>
					<div class="flex-1 min-w-0">
						<p class="eyebrow">安装到设备</p>
						<h2 class="section-heading mt-1">把花间装进手机 / 电脑</h2>
						<p class="text-xs muted mt-1.5 leading-relaxed">
							花间是 PWA 应用，可以像普通 App 一样安装到主屏幕，离线时也能查看上次的花园画面。
							安装后在手机上打开专注计时，切到后台或锁屏都会继续倒计时，完成时播放提示音并发送通知。
						</p>
						{#if isStandalone}
							<span class="chip chip-moss mt-3"><Icon name="check" size={12} />已经以应用方式运行</span>
						{:else if app.installPrompt}
							<button class="btn btn-primary btn-sm mt-3" onclick={() => app.installApp()}>
								<Icon name="install" size={14} />安装花间
							</button>
						{:else}
							<div class="install-tips mt-3">
								<p><strong>iPhone / iPad：</strong>用 Safari 打开，点分享按钮 →「添加到主屏幕」。</p>
								<p><strong>Android / 桌面：</strong>在浏览器菜单或地址栏右侧选择「安装应用 / 添加到主屏幕」。</p>
							</div>
						{/if}
					</div>
				</div>
				<div class="divider my-4"></div>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div>
						<p class="text-sm font-semibold">提示音与后台提醒</p>
						<p class="text-xs muted mt-0.5">专注完成时播放柔和提示音；切到后台需要允许系统通知。</p>
					</div>
					<button class="btn btn-soft btn-sm" onclick={() => app.toggleSound()}>
						<Icon name={app.soundEnabled ? 'sound' : 'soundOff'} size={14} />
						{app.soundEnabled ? '提示音：开' : '提示音：关'}
					</button>
				</div>
			</section>

			<section class="card p-5">
				<p class="eyebrow">关于花间</p>
				<h2 class="section-heading mt-1">数据、节奏与致谢</h2>
				<div class="space-y-2 mt-3 text-xs muted leading-relaxed">
					<p class="flex justify-between gap-2"><span>当前版本</span><span class="font-semibold text-[#2d3a2f]">v{view.appVersion}</span></p>
					<p class="flex justify-between gap-2"><span>生长倍速</span><span class="font-semibold text-[#2d3a2f]">现实 1 天 = 花园 {view.timeScale} 天</span></p>
					<p class="flex justify-between gap-2"><span>物种数量</span><span class="font-semibold text-[#2d3a2f]">{meta.speciesCount.toLocaleString('zh-CN')} 个</span></p>
					<p class="flex justify-between gap-2"><span>耐寒区</span><span class="font-semibold text-[#2d3a2f]">USDA 1–13 区</span></p>
					<p class="flex justify-between gap-2"><span>存储</span><span class="font-semibold text-[#2d3a2f]">本地 SQLite（Drizzle ORM）</span></p>
				</div>
				<div class="divider my-4"></div>
				<p class="text-[11px] faint leading-relaxed">
					植物品种与种植日历数据来自
					<a href={meta.source.url} target="_blank" rel="noopener noreferrer" class="underline hover:text-[#365a31]">{meta.source.name}</a>
					（{meta.source.license}）。感谢 Wind River Greens 将这份整理好的开放数据分享给所有人。
					程序化插画、花色变异、天气季节系统与专注番茄钟为本应用原创设计。
				</p>
				<div class="divider my-4"></div>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div>
						<p class="text-sm font-semibold text-[#9c3d3d]">重新开始花园</p>
						<p class="text-xs muted mt-0.5">清空所有植物、种子、阳光、专注记录与花色发现，无法恢复。</p>
					</div>
					<button class="btn btn-danger btn-sm" onclick={() => (showReset = true)}>
						<Icon name="reset" size={14} />重新开始
					</button>
				</div>
			</section>
		</div>
	</div>

	{#if showReset}
		<div
			class="overlay"
			role="dialog"
			aria-modal="true"
			aria-label="重新开始花园确认"
			tabindex="-1"
			onclick={(e) => e.target === e.currentTarget && (showReset = false)}
			onkeydown={(e) => {
				if (e.key === 'Escape') showReset = false;
			}}
		>
			<div class="modal-panel" style="max-width:26rem">
				<div class="flex items-start justify-between gap-3">
					<div>
						<p class="eyebrow">请再确认一次</p>
						<h2 class="display-title text-xl mt-1">重新开始花园？</h2>
					</div>
					<button class="icon-btn" onclick={() => (showReset = false)} aria-label="关闭">
						<Icon name="close" size={20} />
					</button>
				</div>
				<p class="text-sm muted mt-3 leading-relaxed">
					这会清空花园里的全部植物、种子包、化肥、阳光、专注历史、连续天数与已发现的花色，
					并恢复到初始的 4 株植物与 4 包种子。操作无法撤销。
				</p>
				<div class="flex gap-2 mt-4">
					<button class="btn btn-soft flex-1" onclick={() => (showReset = false)}>取消</button>
					<button class="btn btn-danger flex-1" onclick={doReset} disabled={resetting || app.busy}>
						{resetting ? '正在重置…' : '确认重新开始'}
					</button>
				</div>
			</div>
		</div>
	{/if}

	{#if pendingImport}
		<div class="overlay" role="dialog" aria-modal="true" aria-label="确认导入存档">
			<div class="modal-panel" style="max-width:26rem">
				<div class="flex items-start justify-between gap-3">
					<div>
						<p class="eyebrow">导入存档</p>
						<h2 class="display-title text-xl mt-1">用「{pendingImport.name}」覆盖当前花园？</h2>
					</div>
					<button class="icon-btn" onclick={() => (pendingImport = null)} aria-label="关闭">
						<Icon name="close" size={20} />
					</button>
				</div>
				<p class="text-sm muted mt-3 leading-relaxed">
					导入会整份替换当前的花园、种子、阳光、专注记录、连续天数与花色发现，
					旧版本存档会在读取时自动补齐字段并迁移。建议先导出一份当前存档作为备份。
				</p>
				<div class="flex gap-2 mt-4">
					<button class="btn btn-soft flex-1" onclick={() => (pendingImport = null)} disabled={importing}>
						取消
					</button>
					<button class="btn btn-primary flex-1" onclick={confirmImport} disabled={importing || app.busy}>
						{importing ? '正在导入…' : '确认导入并覆盖'}
					</button>
				</div>
			</div>
		</div>
	{/if}
{/if}

<style>
	.gh-hero {
		position: relative;
		overflow: hidden;
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 1.4rem 1.25rem;
		border-radius: 28px;
		background:
			radial-gradient(circle at 86% 12%, rgba(253, 243, 215, 0.92), transparent 38%),
			radial-gradient(circle at 10% 92%, rgba(227, 239, 221, 0.95), transparent 44%),
			linear-gradient(135deg, #fbf8f1, #f1f6ee 58%, #fdf6e6);
		border: 1px solid rgba(88, 110, 78, 0.14);
		box-shadow: var(--shadow-soft);
	}
	@media (min-width: 768px) {
		.gh-hero {
			padding: 1.8rem 2rem;
		}
	}
	.gh-hero-art {
		display: none;
		width: 36%;
		flex: none;
		position: relative;
		z-index: 1;
	}
	@media (min-width: 900px) {
		.gh-hero-art {
			display: block;
		}
	}
	.gh-bonus-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.45rem;
		max-width: 30rem;
	}
	@media (min-width: 640px) {
		.gh-bonus-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	.gh-bonus {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
		padding: 0.5rem 0.6rem;
		border-radius: 14px;
		background: rgba(255, 253, 247, 0.82);
		border: 1px solid rgba(88, 110, 78, 0.1);
	}
	.gh-upgrade-cta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		max-width: 36rem;
		padding: 0.75rem 0.85rem;
		border-radius: 18px;
		background: rgba(253, 243, 215, 0.75);
		border: 1px solid rgba(221, 160, 45, 0.28);
	}
	.overview-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.6rem;
	}
	@media (min-width: 768px) {
		.overview-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
			gap: 0.75rem;
		}
	}
	.overview-card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.25rem;
		padding: 0.8rem 0.9rem;
		border-radius: 20px;
		background: rgba(255, 253, 247, 0.9);
		border: 1px solid rgba(88, 110, 78, 0.12);
		box-shadow: 0 10px 24px -22px rgba(45, 65, 45, 0.45);
	}
	.overview-icon {
		width: 2.2rem;
		height: 2.2rem;
		border-radius: 12px;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 0.15rem;
	}
	.overview-label {
		font-size: 0.68rem;
		color: var(--color-ink-faint);
	}
	.overview-val {
		font-family: var(--font-display);
		font-weight: 650;
		font-size: 1.3rem;
		line-height: 1.1;
		color: var(--color-ink);
	}
	.gh-levels {
		display: grid;
		grid-template-columns: 1fr;
		gap: 0.6rem;
	}
	@media (min-width: 640px) {
		.gh-levels {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.gh-levels {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	.gh-level-card {
		position: relative;
		padding: 0.85rem;
		border-radius: 20px;
		background: rgba(247, 244, 233, 0.55);
		border: 1px solid rgba(88, 110, 78, 0.1);
		transition: all 0.2s ease;
	}
	.gh-level-card[data-passed='true'] {
		background: rgba(241, 246, 238, 0.7);
		border-color: rgba(94, 140, 80, 0.22);
	}
	.gh-level-card[data-current='true'] {
		background: linear-gradient(160deg, #fffdf7, #f4f8f1);
		border-color: rgba(94, 140, 80, 0.5);
		box-shadow: 0 14px 28px -20px rgba(45, 65, 45, 0.55);
	}
	.gh-level-num {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.7rem;
		height: 1.7rem;
		border-radius: 10px;
		background: #e3efdd;
		color: #365a31;
		font-weight: 700;
		font-size: 0.8rem;
	}
	.gh-level-stats {
		padding: 0.45rem 0.55rem;
		border-radius: 12px;
		background: rgba(255, 253, 247, 0.7);
		border: 1px solid rgba(88, 110, 78, 0.08);
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}
	.gardener-avatar {
		width: 4.8rem;
		height: 5rem;
		flex: none;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		border-radius: 22px;
		background: linear-gradient(180deg, #f2f7ef, #e3efdd);
	}
	.gh-log-list {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		max-height: 26rem;
		overflow-y: auto;
		padding-right: 0.35rem;
	}
	.gh-log-list li {
		display: flex;
		align-items: flex-start;
		gap: 0.55rem;
		padding: 0.5rem 0.6rem;
		border-radius: 14px;
		background: rgba(247, 244, 233, 0.55);
		border: 1px solid rgba(88, 110, 78, 0.07);
	}
	.gh-log-icon {
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 10px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
		background: #e3efdd;
		color: #46713d;
	}
	.kind-bloom {
		background: #fbeaee;
		color: #b06a86;
	}
	.kind-fertilize {
		background: #f0e6d9;
		color: #8a6540;
	}
	.kind-focus {
		background: #eee9f9;
		color: #7a5a9e;
	}
	.kind-harvest {
		background: #fdf3d7;
		color: #a26a22;
	}
	.kind-weather {
		background: #eaf4f8;
		color: #3e6f8f;
	}
	.kind-greenhouse {
		background: #e8eef5;
		color: #44627a;
	}
	.variant-codex-grid {
		display: grid;
		grid-template-columns: 1fr;
		gap: 0.5rem;
	}
	@media (min-width: 640px) {
		.variant-codex-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.variant-codex-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.variant-codex-card {
		display: flex;
		align-items: flex-start;
		gap: 0.6rem;
		padding: 0.6rem 0.65rem;
		border-radius: 16px;
		background: rgba(255, 253, 247, 0.82);
		border: 1px solid rgba(88, 110, 78, 0.1);
	}
	.variant-codex-swatch {
		display: flex;
		flex-direction: column;
		width: 2.2rem;
		height: 2.8rem;
		border-radius: 12px;
		overflow: hidden;
		border: 1px solid rgba(45, 65, 45, 0.12);
		flex: none;
	}
	.variant-codex-swatch span {
		flex: 1;
	}
	.recent-discoveries {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
	}
	@media (min-width: 768px) {
		.recent-discoveries {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.recent-discovery {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		padding: 0.45rem 0.55rem;
		border-radius: 16px;
		background: rgba(255, 253, 247, 0.85);
		border: 1px solid rgba(88, 110, 78, 0.1);
		transition: border-color 0.18s ease, transform 0.18s ease;
	}
	.recent-discovery:hover {
		border-color: rgba(94, 140, 80, 0.35);
		transform: translateY(-1px);
	}
	.install-tips {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		font-size: 0.72rem;
		color: var(--color-ink-soft);
		line-height: 1.55;
	}
	.save-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	code {
		font-size: 0.72rem;
		padding: 0.05rem 0.3rem;
		border-radius: 6px;
		background: rgba(88, 110, 78, 0.08);
	}
</style>
