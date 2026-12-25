<script lang="ts">
	import { goto } from '$app/navigation';
	import type { PageProps } from './$types';
	import type { CalendarEntry, ColorVariantId, SpeciesDetail } from '#lib/types';
	import { app } from '#lib/client/state.svelte';
	import {
		RARITY_META,
		VARIANT_LIST,
		applyVariant,
		hslColor,
		VARIANT_MAP
	} from '#lib/game/config';
	import { speciesTint } from '#lib/utils/format';
	import Icon from '#lib/components/Icon.svelte';
	import PlantArt from '#lib/components/PlantArt.svelte';

	let { data }: PageProps = $props();

	const detail = $derived(data.detail as SpeciesDetail);
	const view = $derived(app.view);
	const timeScale = $derived(view?.timeScale ?? 10);
	const rm = $derived(RARITY_META[detail.rarity]);

	// 当前拥有情况以客户端最新状态为准（刚种下/刚获得种子后即时更新）
	const seedPacks = $derived(view ? view.seeds.filter((s) => s.slug === detail.slug) : []);
	const bestBonus = $derived(seedPacks.reduce((max, s) => Math.max(max, s.bonus), 0));
	const plantedCount = $derived(
		view ? view.plots.filter((p) => p.slug === detail.slug).length : data.owned.plantedCount
	);
	const discoveredVariants = $derived(
		view?.species[detail.slug]?.discoveredVariants ?? (data.owned.discoveredVariants as ColorVariantId[])
	);
	const discoveredSet = $derived(new Set<ColorVariantId>(discoveredVariants));
	const canPlant = $derived(seedPacks.length > 0 || (!view && data.owned.seedPacks > 0));

	const defaultVariant = $derived<ColorVariantId>(
		(data.owned.discoveredVariants.find((v) => v !== 'classic') as ColorVariantId | undefined) ??
			'classic'
	);
	let variantOverride = $state<ColorVariantId | null>(null);
	const selectedVariant = $derived(variantOverride ?? defaultVariant);
	let planting = $state(false);
	let justPlanted = $state(false);

	async function plantNow() {
		if (planting) return;
		planting = true;
		const res = await app.plant(detail.slug);
		planting = false;
		if (res.ok) justPlanted = true;
	}

	const months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
	let selectedZoneOverride = $state<string | null>(null);
	const selectedZone = $derived(selectedZoneOverride ?? data.defaultZone);
	const zoneInfo = $derived(data.zones.find((z) => String(z.number) === selectedZone));
	const calendarEntry = $derived<CalendarEntry | undefined>(detail.calendar[selectedZone]);
	const variantCards = $derived(
		VARIANT_LIST.map((v) => ({
			v,
			discovered:
				v.id === 'classic'
					? discoveredSet.has('classic') || selectedVariant === 'classic'
					: discoveredSet.has(v.id),
			pal: applyVariant(detail.visual, v.id),
			clickable: v.id === 'classic' || discoveredSet.has(v.id)
		}))
	);

	// 切换到另一个物种档案时，重置预览状态
	$effect(() => {
		const slug = detail.slug;
		void slug;
		variantOverride = null;
		selectedZoneOverride = null;
	});

	const calendarRows = $derived.by(() => {
		const e = calendarEntry;
		return [
			{ key: 'indoor', label: '室内育苗', color: '#6aa9ca', range: e?.indoor },
			{ key: 'transplant', label: '移栽定植', color: '#7da76b', range: e?.transplant },
			{ key: 'direct', label: '露地直播', color: '#eeb944', range: e?.direct },
			{ key: 'harvest', label: '采收期', color: '#d98b4a', range: e?.harvest }
		];
	});
	function inRange(month: number, range?: [number, number]): boolean {
		if (!range) return false;
		const [s, e] = range;
		return s <= e ? month >= s && month <= e : month >= s || month <= e;
	}

	const facts = $derived([
		{ icon: 'sun', label: '光照', value: detail.sunZh },
		{ icon: 'water', label: '浇水', value: detail.waterZh },
		{ icon: 'sprout', label: '种植难度', value: detail.difficultyZh },
		{
			icon: 'clock',
			label: '花园生长周期',
			value: `${detail.visual.totalDays} 花园日（约 ${Math.max(0.5, detail.visual.totalDays / timeScale).toFixed(1)} 现实日）`
		},
		{ icon: 'leaf', label: '成熟株高', value: detail.heightZh || '中等' },
		{ icon: 'garden', label: '株距建议', value: detail.spacingZh || '按品种调整' },
		{ icon: 'globe', label: '适宜气候', value: `${detail.climateZh} · ${detail.suitableSeasons.join('、')}` },
		{ icon: 'thermometer', label: '耐寒区', value: `USDA ${detail.zoneMin}–${detail.zoneMax} 区` },
		{ icon: 'seed', label: '播种方式', value: detail.sowingZh },
		{ icon: 'fertilizer', label: '土壤', value: detail.soilZh || '排水良好的疏松土壤' },
		{ icon: 'droplet', label: '土壤酸碱度', value: detail.soilPh || '6.0–7.0' },
		{
			icon: 'heart',
			label: '其他特征',
			value: [detail.containerFriendly ? '适合盆栽' : null, detail.isHeirloom ? '传家宝品种' : null, detail.isHybrid ? '杂交品种' : null]
				.filter(Boolean)
				.join(' · ') || '—'
		}
	]);
</script>

<div class="space-y-4 pb-4">
	<nav class="breadcrumb" aria-label="面包屑">
		<a href="/codex" class="inline-flex items-center gap-1 hover:text-[#365a31]">
			<Icon name="codex" size={14} />物种图鉴
		</a>
		<Icon name="chevronRight" size={12} class="faint" />
		<a href="/codex?category={detail.category}" class="hover:text-[#365a31]">{detail.categoryZh}</a>
		<Icon name="chevronRight" size={12} class="faint" />
		<span class="text-[#4b5a4b]">{detail.nameZh}</span>
	</nav>

	<!-- 头部：大图 + 关键信息 -->
	<section class="detail-hero card">
		<div class="detail-visual" style="background: {speciesTint(detail.visual)}">
			<div class="detail-art">
				<PlantArt
					visual={detail.visual}
					variantId={selectedVariant}
					stage="bloom"
					label={detail.nameZh}
					animate={true}
				/>
			</div>
			{#if discoveredVariants.length > 0}
				<div class="variant-picker">
					{#each VARIANT_LIST.filter((v) => v.id === 'classic' || discoveredSet.has(v.id)) as v (v.id)}
						<button
							class="variant-dot-btn"
							data-active={selectedVariant === v.id}
							title={v.nameZh}
							aria-label={`预览${v.nameZh}花色`}
							onclick={() => (variantOverride = v.id)}
						>
							<span
								class="variant-dot"
								style="background: {hslColor(applyVariant(detail.visual, v.id).f)}; box-shadow: 0 0 0 2px {selectedVariant === v.id ? '#fff' : 'transparent'}"
							></span>
							<span class="text-[10px] font-semibold">{v.nameZh}</span>
						</button>
					{/each}
				</div>
			{/if}
		</div>

		<div class="detail-info">
			<div class="flex flex-wrap items-center gap-1.5">
				<span class="chip chip-moss">{detail.categoryZh}</span>
				<span class="chip" style="background:{rm.bg};color:{rm.color};border:1px solid {rm.border}">
					<Icon name="sparkle" size={12} />{rm.label}
				</span>
				<span class="chip chip-cream">{detail.colorLabel}</span>
				{#if detail.isHeirloom}<span class="chip chip-soil">传家宝</span>{/if}
				{#if detail.isHybrid}<span class="chip chip-cream">杂交</span>{/if}
			</div>
			<h1 class="display-title text-3xl md:text-4xl mt-2">{detail.nameZh}</h1>
			<p class="text-sm text-[#5c6a5d] mt-1">
				<span class="font-semibold">{detail.name}</span>
				<span class="faint mx-1">·</span>
				<span class="italic">{detail.scientificName}</span>
			</p>

			<p class="text-sm muted mt-3 leading-relaxed">
				这是一株<strong>{detail.difficultyZh}</strong>的{detail.categoryZh}，喜欢<strong>{detail.sunZh}</strong>、
				<strong>{detail.waterZh}</strong>的土壤，适合在<strong>{detail.suitableSeasons.join('、')}</strong>生长。
				在 10 倍速花园里，从种下到成熟大约需要 {detail.visual.totalDays} 个花园日；绽放时有机会发生花色变异。
			</p>

			<div class="plant-action mt-4">
				{#if canPlant}
					<div class="flex-1">
						<p class="text-sm font-semibold text-[#365a31]">
							背包里有 {seedPacks.length || data.owned.seedPacks} 颗{detail.nameZh}种子
							{#if (bestBonus || data.owned.bestBonus) > 0}
								· 催芽 +{Math.round((bestBonus || data.owned.bestBonus) * 100)}%
							{/if}
						</p>
						<p class="text-xs muted mt-0.5">
							点击后会种到第一块空花圃；如果花圃已满，可以先去花园采收或升级温室。
						</p>
					</div>
					<button class="btn btn-primary flex-none" onclick={plantNow} disabled={planting || app.busy}>
						<Icon name="sprout" size={16} />
						{planting ? '正在种下…' : justPlanted ? '再种一株' : '种进花园'}
					</button>
				{:else}
					<div class="flex-1">
						<p class="text-sm font-semibold text-[#4b5a4b]">还没有这种植物的种子</p>
						<p class="text-xs muted mt-0.5">
							完成专注番茄钟会奖励随机种子包；拥有之后采收也能持续获得同种种子。
						</p>
					</div>
					<button class="btn btn-sun flex-none" onclick={() => void goto('/focus')}>
						<Icon name="focus" size={15} />去专注获取
					</button>
				{/if}
			</div>
			<div class="flex flex-wrap items-center gap-2 mt-3 text-xs muted">
				{#if plantedCount > 0}
					<span class="chip chip-moss"><Icon name="leaf" size={12} />花园中已有 {plantedCount} 株</span>
				{/if}
				{#if discoveredVariants.length > 0}
					<span class="chip chip-blush"><Icon name="sparkle" size={12} />已发现 {discoveredVariants.length} / {VARIANT_LIST.length} 种花色</span>
				{/if}
				{#if justPlanted}
					<a href="/" class="chip chip-sun"><Icon name="garden" size={12} />已种下，去花园看看</a>
				{/if}
				<span class="inline-flex items-center gap-1">
					<Icon name="droplet" size={12} />{detail.colorRaw}
				</span>
			</div>
			{#if detail.description}
				<details class="original-desc mt-3">
					<summary>英文原始介绍（数据库原文，可选阅读）</summary>
					<p>{detail.description}</p>
				</details>
			{/if}
		</div>
	</section>

	<!-- 特性 -->
	<section class="card p-5">
		<p class="eyebrow">生长习性</p>
		<h2 class="section-heading mt-1">它喜欢怎样的环境</h2>
		<div class="facts-grid mt-3">
			{#each facts as fact (fact.label)}
				<div class="fact-item">
					<span class="fact-icon"><Icon name={fact.icon} size={17} /></span>
					<div class="min-w-0">
						<p class="text-[11px] faint">{fact.label}</p>
						<p class="text-sm font-semibold text-[#2d3a2f] leading-snug mt-0.5">{fact.value}</p>
					</div>
				</div>
			{/each}
		</div>
	</section>

	<div class="grid gap-4 lg:grid-cols-2">
		<!-- 花色变异 -->
		<section class="card p-5">
			<div class="flex items-center justify-between gap-2">
				<div>
					<p class="eyebrow">花色性状变异</p>
					<h2 class="section-heading mt-1">可能开出的花色</h2>
				</div>
				<span class="chip chip-blush"><Icon name="sparkle" size={12} />{discoveredVariants.length} / {VARIANT_LIST.length}</span>
			</div>
			<p class="text-xs muted mt-2 leading-relaxed">
				每株植物在<strong>含苞到绽放</strong>之间确定花色。基础变异率约 28%，温室、花芽肥、好天气都能提高变异率。
				点击已经发现的花色可以预览。
			</p>
			<div class="variants-grid mt-3">
				{#each variantCards as { v, discovered, pal, clickable } (v.id)}
					<button
						class="variant-card {discovered ? 'discovered' : ''}"
						data-active={selectedVariant === v.id}
						disabled={!clickable}
						onclick={() => clickable && (variantOverride = v.id)}
					>
						<span class="variant-swatch">
							<span style="background:{hslColor(pal.f)}"></span>
							<span style="background:{hslColor(pal.a)}"></span>
							<span style="background:{hslColor(pal.l)}"></span>
						</span>
						<span class="min-w-0 text-left">
							<span class="block text-xs font-semibold flex items-center gap-1">
								{discovered ? v.nameZh : '？？？'}
								{#if discovered}<Icon name="check" size={11} class="text-[#46713d]" />{/if}
							</span>
							<span class="block text-[10px] faint mt-0.5 leading-snug">
								{discovered ? v.descZh : '绽放时有机会发现'}
							</span>
						</span>
					</button>
				{/each}
			</div>
		</section>

		<!-- 种植日历 -->
		<section class="card p-5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<p class="eyebrow">种植日历</p>
					<h2 class="section-heading mt-1">按耐寒区安排农时</h2>
				</div>
				<label class="flex items-center gap-1.5 text-xs muted">
					耐寒区
					<select
						class="select"
						value={selectedZone}
						onchange={(e) => (selectedZoneOverride = e.currentTarget.value)}
						aria-label="选择耐寒区"
					>
						{#each data.zones as z (z.number)}
							<option value={String(z.number)}>第 {z.number} 区</option>
						{/each}
					</select>
				</label>
			</div>
			{#if zoneInfo}
				<div class="zone-info mt-3">
					<span class="chip chip-cream"><Icon name="thermometer" size={12} />冬季最低 {zoneInfo.minC}～{zoneInfo.maxC}℃</span>
					<span class="chip chip-cream">终霜 {zoneInfo.lastFrostZh}</span>
					<span class="chip chip-cream">初霜 {zoneInfo.firstFrostZh}</span>
					<span class="chip chip-moss">生长季 {zoneInfo.growingSeasonDays} 天</span>
				</div>
			{/if}
			{#if calendarEntry}
				<div class="calendar-wrap mt-3">
					<div class="calendar-grid">
						<span class="cal-label"></span>
						{#each months as m (m)}
							<span class="cal-month">{m}月</span>
						{/each}
						{#each calendarRows as row (row.key)}
							<span class="cal-label">{row.label}</span>
							{#each months as m (m)}
								<span
									class="cal-cell"
									data-on={inRange(m, row.range)}
									style="--on-color:{row.color}"
									title="{row.label} {m}月"
								></span>
							{/each}
						{/each}
					</div>
				</div>
				<p class="text-xs muted mt-2 leading-relaxed">
					该品种适合 <strong>{detail.zoneMin}–{detail.zoneMax}</strong> 区（当前查看第 {selectedZone} 区）。
					日历来自数据库的逐区种植计划，花园里的实际生长会按当前季节和天气额外修正。
				</p>
			{:else}
				<p class="text-sm muted mt-4 leading-relaxed">
					这个品种在 USDA 第 {selectedZone} 区暂时没有种植日历数据，可以切换其他耐寒区查看。
				</p>
			{/if}
		</section>
	</div>

	<div class="grid gap-4 lg:grid-cols-2">
		<!-- 伴生植物 -->
		<section class="card p-5">
			<p class="eyebrow">伴生植物</p>
			<h2 class="section-heading mt-1">和谁做邻居更好</h2>
			<div class="grid gap-3 mt-3 sm:grid-cols-2">
				<div>
					<div class="flex items-center gap-1.5 mb-2">
						<span class="chip chip-moss"><Icon name="heart" size={12} />有益伴生</span>
						<span class="text-[11px] faint">{detail.companions.beneficial.length} 种</span>
					</div>
					<div class="flex flex-wrap gap-1.5">
						{#each detail.companions.beneficial as c (c.name)}
							<span class="companion-chip" title={c.reason}>
								<span class="font-semibold">{c.nameZh}</span>
								{#if c.nameZh !== c.name}<span class="text-[10px] faint ml-1">{c.name}</span>{/if}
							</span>
						{:else}
							<span class="text-xs faint">暂无记录</span>
						{/each}
					</div>
				</div>
				<div>
					<div class="flex items-center gap-1.5 mb-2">
						<span class="chip chip-blush"><Icon name="close" size={12} />不宜靠近</span>
						<span class="text-[11px] faint">{detail.companions.harmful.length} 种</span>
					</div>
					<div class="flex flex-wrap gap-1.5">
						{#each detail.companions.harmful as c (c.name)}
							<span class="companion-chip harmful" title={c.reason}>
								<span class="font-semibold">{c.nameZh}</span>
								{#if c.nameZh !== c.name}<span class="text-[10px] faint ml-1">{c.name}</span>{/if}
							</span>
						{:else}
							<span class="text-xs faint">暂无需要避开的植物</span>
						{/each}
					</div>
				</div>
			</div>
			<details class="original-desc mt-3">
				<summary>查看伴生原因的英文原文</summary>
				<ul class="space-y-1.5 mt-2">
					{#each [...detail.companions.beneficial, ...detail.companions.harmful] as c (c.name + c.reason)}
						<li><span class="font-semibold">{c.nameZh}：</span>{c.reason}</li>
					{/each}
				</ul>
			</details>
		</section>

		<!-- 病虫害与营养 -->
		<section class="card p-5 space-y-4">
			<div>
				<p class="eyebrow">常见病虫害</p>
				<h2 class="section-heading mt-1">需要留意的小麻烦</h2>
				<div class="flex flex-wrap gap-1.5 mt-3">
					{#each detail.pestsZh as p (p)}
						<span class="chip chip-cream"><Icon name="info" size={12} />{p}</span>
					{/each}
					{#each detail.diseasesZh as d (d)}
						<span class="chip chip-blush">{d}</span>
					{/each}
					{#if detail.pestsZh.length === 0 && detail.diseasesZh.length === 0}
						<span class="text-xs faint">数据库暂无明确记录，园丁会替你留意。</span>
					{/if}
				</div>
				{#if detail.diseaseResistance}
					<details class="original-desc mt-3">
						<summary>抗病性说明（英文原文）</summary>
						<p>{detail.diseaseResistance}</p>
					</details>
				{/if}
			</div>
			{#if detail.nutrition}
				<div class="divider"></div>
				<div>
					<div class="flex items-center justify-between">
						<div>
							<p class="eyebrow">营养成分</p>
							<h2 class="section-heading mt-1">吃进嘴里的收获</h2>
						</div>
						<span class="chip chip-moss">每 100 克</span>
					</div>
					<div class="nutrition-grid mt-3">
						{#each detail.nutrition.items as item (item.label)}
							<div class="nutrition-item">
								<span class="text-sm font-semibold tabular">{item.value}</span>
								<span class="text-[10px] faint">{item.unit}</span>
								<span class="text-[11px] muted">{item.label}</span>
							</div>
						{/each}
					</div>
					<p class="text-[11px] faint mt-2">数据来自 USDA FoodData Central。</p>
				</div>
			{/if}
		</section>
	</div>

	<!-- 来源 -->
	<section class="card p-5">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div>
				<p class="eyebrow">资料来源</p>
				<h2 class="section-heading mt-1">可追溯的植物档案</h2>
			</div>
			<a href={detail.originalUrl} target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">
				原始页面 <Icon name="arrowRight" size={13} />
			</a>
		</div>
		<div class="flex flex-wrap gap-2 mt-3">
			{#each detail.sources as s (s.url)}
				<a href={s.url} target="_blank" rel="noopener noreferrer" class="source-chip">
					<span class="chip chip-cream">{s.typeZh}</span>
					<span class="text-xs font-semibold">{s.label}</span>
					<Icon name="arrowRight" size={12} class="faint" />
				</a>
			{:else}
				<span class="text-xs faint">暂无外部引用链接。</span>
			{/each}
		</div>
		<p class="text-[11px] faint mt-3 leading-relaxed">
			植物品种数据来自
			<a href={data.attribution.url} target="_blank" rel="noopener noreferrer" class="underline hover:text-[#365a31]">{data.attribution.name}</a>
			（{data.attribution.license}）。本应用对数据进行了中文化、花色解析与程序化插画设计。
		</p>
	</section>

	<div class="flex justify-center gap-2 pt-1">
		<a href="/codex" class="btn btn-ghost"><Icon name="chevronLeft" size={15} />返回物种图鉴</a>
		<a href="/" class="btn btn-soft"><Icon name="garden" size={15} />回到我的花园</a>
	</div>
</div>

<style>
	.breadcrumb {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.74rem;
		color: var(--color-ink-soft);
		padding: 0 0.2rem;
		flex-wrap: wrap;
	}
	.detail-hero {
		overflow: hidden;
		display: grid;
		grid-template-columns: 1fr;
	}
	@media (min-width: 800px) {
		.detail-hero {
			grid-template-columns: minmax(260px, 38%) 1fr;
		}
	}
	.detail-visual {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		padding: 1rem 1rem 0.9rem;
		min-height: 280px;
	}
	.detail-art {
		width: 15rem;
		height: 16rem;
		max-width: 100%;
	}
	.variant-picker {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.35rem;
	}
	.variant-dot-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.28rem;
		padding: 0.24rem 0.55rem 0.24rem 0.34rem;
		border-radius: 999px;
		background: rgba(255, 253, 247, 0.85);
		border: 1px solid rgba(88, 110, 78, 0.14);
		color: var(--color-ink-soft);
		transition: all 0.18s ease;
	}
	.variant-dot-btn[data-active='true'] {
		background: #fffdf7;
		border-color: rgba(94, 140, 80, 0.4);
		color: var(--color-moss-700);
		box-shadow: 0 6px 14px -10px rgba(45, 65, 45, 0.5);
	}
	.variant-dot {
		width: 0.95rem;
		height: 0.95rem;
		border-radius: 999px;
		border: 1px solid rgba(45, 65, 45, 0.15);
	}
	.detail-info {
		padding: 1.15rem 1.25rem 1.3rem;
		display: flex;
		flex-direction: column;
		justify-content: center;
	}
	.plant-action {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		padding: 0.8rem 0.9rem;
		border-radius: 18px;
		background: linear-gradient(135deg, #f1f6ee, #fdf9ef);
		border: 1px solid rgba(94, 140, 80, 0.2);
	}
	.original-desc {
		font-size: 0.74rem;
		color: var(--color-ink-soft);
		line-height: 1.65;
	}
	.original-desc summary {
		cursor: pointer;
		font-weight: 600;
		color: var(--color-ink-faint);
		padding: 0.25rem 0;
		list-style: none;
	}
	.original-desc summary::before {
		content: '▸ ';
		font-size: 0.7rem;
	}
	.original-desc[open] summary::before {
		content: '▾ ';
	}
	.original-desc p,
	.original-desc ul {
		margin-top: 0.35rem;
		padding: 0.6rem 0.75rem;
		border-radius: 12px;
		background: rgba(247, 244, 233, 0.75);
	}
	.facts-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
	}
	@media (min-width: 700px) {
		.facts-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.facts-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	.fact-item {
		display: flex;
		align-items: flex-start;
		gap: 0.55rem;
		padding: 0.6rem 0.65rem;
		border-radius: 16px;
		background: rgba(247, 244, 233, 0.6);
		border: 1px solid rgba(88, 110, 78, 0.08);
	}
	.fact-icon {
		width: 2rem;
		height: 2rem;
		border-radius: 11px;
		background: #e3efdd;
		color: #46713d;
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
	}
	.variants-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.45rem;
	}
	@media (min-width: 560px) {
		.variants-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.variant-card {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 0.55rem;
		border-radius: 14px;
		background: rgba(247, 244, 233, 0.55);
		border: 1px solid transparent;
		opacity: 0.62;
		transition: all 0.18s ease;
	}
	.variant-card.discovered {
		opacity: 1;
		background: rgba(255, 253, 247, 0.9);
		border-color: rgba(88, 110, 78, 0.12);
	}
	.variant-card.discovered:hover {
		border-color: rgba(94, 140, 80, 0.38);
		transform: translateY(-1px);
	}
	.variant-card[data-active='true'] {
		border-color: rgba(94, 140, 80, 0.55);
		box-shadow: 0 8px 18px -14px rgba(45, 65, 45, 0.6);
	}
	.variant-swatch {
		display: flex;
		flex: none;
		width: 2.1rem;
		height: 2.1rem;
		border-radius: 10px;
		overflow: hidden;
		border: 1px solid rgba(45, 65, 45, 0.12);
	}
	.variant-swatch span {
		flex: 1;
	}
	.zone-info {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	.calendar-wrap {
		overflow-x: auto;
	}
	.calendar-grid {
		display: grid;
		grid-template-columns: 4.6rem repeat(12, minmax(1.55rem, 1fr));
		gap: 0.22rem;
		align-items: center;
		min-width: 28rem;
	}
	.cal-label {
		font-size: 0.68rem;
		font-weight: 600;
		color: var(--color-ink-soft);
	}
	.cal-month {
		text-align: center;
		font-size: 0.6rem;
		color: var(--color-ink-faint);
	}
	.cal-cell {
		height: 1.15rem;
		border-radius: 6px;
		background: rgba(88, 110, 78, 0.08);
	}
	.cal-cell[data-on='true'] {
		background: var(--on-color);
		box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.25);
	}
	.companion-chip {
		display: inline-flex;
		align-items: baseline;
		padding: 0.28rem 0.55rem;
		border-radius: 999px;
		font-size: 0.74rem;
		color: #365a31;
		background: #f1f6ee;
		border: 1px solid rgba(94, 140, 80, 0.18);
		cursor: help;
	}
	.companion-chip.harmful {
		color: #8b4050;
		background: #fbeaee;
		border-color: rgba(207, 109, 124, 0.22);
	}
	.nutrition-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.4rem;
	}
	@media (min-width: 640px) {
		.nutrition-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	.nutrition-item {
		display: flex;
		flex-direction: column;
		padding: 0.45rem 0.55rem;
		border-radius: 12px;
		background: rgba(247, 244, 233, 0.65);
		border: 1px solid rgba(88, 110, 78, 0.08);
	}
	.source-chip {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.28rem 0.6rem 0.28rem 0.3rem;
		border-radius: 999px;
		background: rgba(255, 253, 247, 0.85);
		border: 1px solid rgba(88, 110, 78, 0.12);
		transition: border-color 0.18s ease, transform 0.18s ease;
	}
	.source-chip:hover {
		border-color: rgba(94, 140, 80, 0.35);
		transform: translateY(-1px);
	}
</style>
