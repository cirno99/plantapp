<script lang="ts">
	import type { PageProps } from './$types';
	import type { CodexItem, CodexResult } from '#lib/types';
	import { app } from '#lib/client/state.svelte';
	import { CATEGORIES, CATEGORY_GROUPS, RARITY_META, RARITY_ORDER } from '#lib/game/config';
	import { speciesTint } from '#lib/utils/format';
	import Icon from '#lib/components/Icon.svelte';
	import PlantArt from '#lib/components/PlantArt.svelte';

	let { data }: PageProps = $props();

	let fetchedResult = $state<CodexResult | null>(null);
	const result = $derived(fetchedResult ?? data.initialResult);
	let loading = $state(false);

	let q = $state('');
	let group = $state('all');
	let category = $state('all');
	let rarity = $state('all');
	let status = $state('all');
	let sort = $state('default');
	let pageNum = $state(1);

	let requestSeq = 0;
	let hydrated = $state(false);

	const activeFilters = $derived(
		q.trim() !== '' || group !== 'all' || category !== 'all' || rarity !== 'all' || status !== 'all' || sort !== 'default'
	);

	const view = $derived(app.view);
	const currentCategories = $derived(
		CATEGORIES.filter((c) => (group === 'all' ? true : c.group === group))
	);

	const itemRows = $derived(
		result.items.map((item) => ({
			item,
			rm: RARITY_META[item.rarity],
			extraVariants: item.discoveredVariants.filter((v) => v !== 'classic').length
		}))
	);

	const pageNumbers = $derived.by(() => {
		const pages = result.pages;
		const cur = result.page;
		const set = new Set<number>([1, pages, cur - 1, cur, cur + 1]);
		return [...set].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
	});

	interface QueryParams {
		q: string;
		group: string;
		category: string;
		rarity: string;
		status: string;
		sort: string;
		page: number;
	}

	async function fetchList(params: QueryParams) {
		const seq = ++requestSeq;
		loading = true;
		const sp = new URLSearchParams({
			q: params.q,
			group: params.group,
			category: params.category,
			rarity: params.rarity,
			status: params.status,
			sort: params.sort,
			page: String(params.page),
			perPage: '24'
		});
		try {
			const res = await fetch(`/api/species?${sp.toString()}`);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const json = (await res.json()) as CodexResult;
			if (seq !== requestSeq) return;
			fetchedResult = json;
			if (json.page !== pageNum) pageNum = json.page;
		} catch {
			if (seq === requestSeq) {
				// 离线或失败时保留上一次结果
			}
		} finally {
			if (seq === requestSeq) loading = false;
		}
	}

	$effect(() => {
		if (!hydrated) {
			hydrated = true;
			return;
		}
		const params: QueryParams = { q: q.trim(), group, category, rarity, status, sort, page: pageNum };
		const timer = setTimeout(() => void fetchList(params), params.q ? 240 : 0);
		return () => clearTimeout(timer);
	});

	function selectGroup(g: string) {
		group = g;
		category = 'all';
		pageNum = 1;
	}
	function selectCategory(c: string) {
		category = c;
		pageNum = 1;
	}
	function selectRarity(r: string) {
		rarity = r;
		pageNum = 1;
	}
	function selectStatus(s: string) {
		status = s;
		pageNum = 1;
	}
	function resetFilters() {
		q = '';
		group = 'all';
		category = 'all';
		rarity = 'all';
		status = 'all';
		sort = 'default';
		pageNum = 1;
	}
	function goPage(p: number) {
		if (p === pageNum || p < 1 || p > result.pages) return;
		pageNum = p;
		requestAnimationFrame(() => {
			document.getElementById('codex-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
		});
	}

	function variantFor(item: CodexItem) {
		return item.discoveredVariants.find((v) => v !== 'classic') ?? 'classic';
	}

	const showcase = $derived(data.initialResult.items.slice(0, 3));
	const totalSpecies = $derived(data.initialResult.counts.all);
</script>

<div class="space-y-4 pb-4">
	<!-- 头部 -->
	<section class="codex-hero">
		<div class="relative z-10 max-w-2xl">
			<p class="eyebrow">物种图鉴 · 全部可种植物</p>
			<h1 class="display-title text-3xl md:text-4xl mt-1 text-[#2d3a2f]">挑一株喜欢的植物，种进花园</h1>
			<p class="text-sm muted mt-2 leading-relaxed">
				这里收录了 {totalSpecies.toLocaleString('zh-CN')} 个可种植的物种与栽培品种，覆盖 30 个类别。
				所有数据来自 Wind River Greens Plant Variety Database（CC BY 4.0），每个物种都有自己的花色与生长节奏。
			</p>
			<div class="flex flex-wrap gap-2 mt-3">
				<span class="chip chip-moss"><Icon name="seed" size={13} />已栽培 {view?.codex.planted.length ?? 0}</span>
				<span class="chip chip-blush"><Icon name="flower" size={13} />已绽放 {view?.codex.bloomed.length ?? 0}</span>
				<span class="chip chip-soil"><Icon name="sparkle" size={13} />花色发现 {view?.discoveredCount ?? 0}</span>
				<span class="chip chip-sun"><Icon name="seed" size={13} />种子包 {view?.seeds.length ?? 0}</span>
			</div>
		</div>
		<div class="codex-showcase" aria-hidden="true">
			{#each showcase as item, i (item.slug)}
				<div class="showcase-plant anim-bob delay-{i + 1}" style="--tint: {speciesTint(item.visual)}">
					<PlantArt visual={item.visual} stage="bloom" variantId="classic" animate={false} label={item.nameZh} />
				</div>
			{/each}
		</div>
	</section>

	<!-- 搜索与筛选 -->
	<section class="card p-4 md:p-5 space-y-3">
		<div class="flex flex-col md:flex-row gap-2.5">
			<label class="search-box flex-1">
				<Icon name="search" size={18} class="text-[#899485] flex-none" />
				<input
					class="search-input"
					type="search"
					placeholder="搜索中文名、品种名、学名、花色…"
					bind:value={q}
					oninput={() => (pageNum = 1)}
					aria-label="搜索物种"
				/>
				{#if q}
					<button class="icon-btn !w-7 !h-7" onclick={() => { q = ''; pageNum = 1; }} aria-label="清空搜索">
						<Icon name="close" size={15} />
					</button>
				{/if}
			</label>
			<div class="flex gap-2">
				<select class="select flex-1 md:flex-none" bind:value={status} onchange={() => (pageNum = 1)} aria-label="拥有状态筛选">
					<option value="all">全部状态</option>
					<option value="owned">已拥有</option>
					<option value="planted">已栽培</option>
					<option value="bloomed">已绽放</option>
					<option value="harvested">已采收</option>
				</select>
				<select class="select flex-1 md:flex-none" bind:value={sort} onchange={() => (pageNum = 1)} aria-label="排序方式">
					<option value="default">默认排序</option>
					<option value="name">按名称</option>
					<option value="days">生长周期短 → 长</option>
					<option value="rarity">稀有度 高 → 低</option>
					<option value="rarity_desc">稀有度 低 → 高</option>
				</select>
			</div>
		</div>

		<!-- 大分类 -->
		<div class="filter-row">
			<span class="filter-label">大类</span>
			<div class="filter-chips">
				<button class="chip-filter" data-active={group === 'all'} onclick={() => selectGroup('all')}>
					全部 <span class="count">{result.counts.all}</span>
				</button>
				{#each CATEGORY_GROUPS as g (g)}
					<button class="chip-filter" data-active={group === g} onclick={() => selectGroup(g)}>
						{g} <span class="count">{result.counts.byGroup[g] ?? 0}</span>
					</button>
				{/each}
			</div>
		</div>

		<!-- 类别 -->
		<div class="filter-row">
			<span class="filter-label">类别</span>
			<div class="filter-chips no-scrollbar">
				<button class="chip-filter" data-active={category === 'all'} onclick={() => selectCategory('all')}>
					全部类别
				</button>
				{#each currentCategories as c (c.slug)}
					<button
						class="chip-filter"
						data-active={category === c.slug}
						disabled={(result.counts.byCategory[c.slug] ?? 0) === 0 && category !== c.slug}
						onclick={() => selectCategory(c.slug)}
					>
						{c.label} <span class="count">{result.counts.byCategory[c.slug] ?? 0}</span>
					</button>
				{/each}
			</div>
		</div>

		<!-- 稀有度 -->
		<div class="filter-row">
			<span class="filter-label">稀有度</span>
			<div class="filter-chips">
				<button class="chip-filter" data-active={rarity === 'all'} onclick={() => selectRarity('all')}>全部</button>
				{#each RARITY_ORDER as r (r)}
					<button class="chip-filter" data-active={rarity === r} onclick={() => selectRarity(r)}>
						<span class="rarity-dot" style="background:{RARITY_META[r].color}"></span>
						{RARITY_META[r].label}
					</button>
				{/each}
				{#if activeFilters}
					<button class="btn btn-ghost btn-sm ml-auto" onclick={resetFilters}>
						<Icon name="reset" size={13} />重置筛选
					</button>
				{/if}
			</div>
		</div>
	</section>

	<!-- 结果 -->
	<section id="codex-results" class="rr-scroll-anchor">
		<div class="flex items-center justify-between gap-2 mb-3 px-1">
			<p class="text-sm text-[#4b5a4b]">
				共找到 <span class="font-semibold tabular">{result.total.toLocaleString('zh-CN')}</span> 个物种
				{#if loading}<span class="text-xs faint ml-2">正在查找…</span>{/if}
				{#if q.trim()}<span class="text-xs faint ml-2">关键词「{q.trim()}」</span>{/if}
			</p>
			<p class="text-xs faint tabular">第 {result.page} / {result.pages} 页</p>
		</div>

		{#if result.items.length === 0}
			<div class="card empty-state">
				<div class="w-24 h-24 mx-auto opacity-70">
					<Icon name="search" size={80} strokeWidth={1.1} />
				</div>
				<p class="font-semibold mt-2">没有找到符合条件的物种</p>
				<p class="text-xs muted mt-1">换一个关键词，或者放宽筛选条件试试。</p>
				<button class="btn btn-soft btn-sm mt-3" onclick={resetFilters}>重置筛选</button>
			</div>
		{:else}
			<div class="species-grid {loading ? 'loading' : ''}">
				{#each itemRows as { item, rm, extraVariants } (item.slug)}
					<a href="/species/{item.slug}" class="species-card card-hover">
						<div class="species-visual" style="background: {speciesTint(item.visual)}">
							<div class="species-art">
								<PlantArt
									visual={item.visual}
									variantId={variantFor(item)}
									stage="bloom"
									label={item.nameZh}
									animate={false}
								/>
							</div>
							<span class="chip chip-cream absolute top-2 left-2 backdrop-blur">{item.categoryZh}</span>
							<span class="rarity-badge" style="background:{rm.bg};color:{rm.color};border-color:{rm.border}">
								{rm.label}
							</span>
							{#if item.isOwned || item.isPlanted || item.bloomed}
								<span class="own-badge">
									{#if item.bloomed}
										<Icon name="flower" size={11} />已绽放
									{:else if item.isPlanted}
										<Icon name="sprout" size={11} />生长中
									{:else}
										<Icon name="seed" size={11} />已拥有
									{/if}
								</span>
							{/if}
							{#if extraVariants > 0}
								<span class="variant-badge"><Icon name="sparkle" size={11} />花色 ×{item.discoveredVariants.length}</span>
							{/if}
						</div>
						<div class="species-body">
							<p class="species-zh">{item.nameZh}</p>
							<p class="species-en" title={item.name}>{item.name}</p>
							<p class="species-color">{item.colorLabel}</p>
							<div class="species-foot">
								<span class="inline-flex items-center gap-1">
									<Icon name="clock" size={12} />{item.visual.totalDays} 花园日
								</span>
								<span class="inline-flex items-center gap-1 text-[#46713d] font-semibold">
									档案 <Icon name="chevronRight" size={12} />
								</span>
							</div>
						</div>
					</a>
				{/each}
			</div>

			{#if result.pages > 1}
				<nav class="pagination" aria-label="分页">
					<button class="page-btn" disabled={result.page <= 1} onclick={() => goPage(result.page - 1)} aria-label="上一页">
						<Icon name="chevronLeft" size={16} />
					</button>
					{#each pageNumbers as p, idx (p)}
						{#if idx > 0 && p - pageNumbers[idx - 1] > 1}
							<span class="page-gap">…</span>
						{/if}
						<button class="page-btn" data-active={p === result.page} onclick={() => goPage(p)}>{p}</button>
					{/each}
					<button class="page-btn" disabled={result.page >= result.pages} onclick={() => goPage(result.page + 1)} aria-label="下一页">
						<Icon name="chevronRight" size={16} />
					</button>
				</nav>
			{/if}
		{/if}
	</section>
</div>

<style>
	.codex-hero {
		position: relative;
		overflow: hidden;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 1.4rem 1.25rem;
		border-radius: 28px;
		background:
			radial-gradient(circle at 82% 14%, rgba(253, 243, 215, 0.9), transparent 38%),
			radial-gradient(circle at 12% 90%, rgba(227, 239, 221, 0.9), transparent 44%),
			linear-gradient(135deg, #fbf8f1, #f2f7ef 55%, #fdf6e6);
		border: 1px solid rgba(88, 110, 78, 0.14);
		box-shadow: var(--shadow-soft);
	}
	@media (min-width: 768px) {
		.codex-hero {
			padding: 1.8rem 2rem;
		}
	}
	.codex-showcase {
		display: none;
		gap: 0.5rem;
		flex: none;
	}
	@media (min-width: 900px) {
		.codex-showcase {
			display: flex;
		}
	}
	.showcase-plant {
		width: 7.6rem;
		height: 8.2rem;
		padding: 0.35rem;
		border-radius: 22px;
		background: var(--tint);
		border: 1px solid rgba(88, 110, 78, 0.12);
		box-shadow: 0 14px 28px -20px rgba(45, 65, 45, 0.5);
	}
	.search-box {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		padding: 0.35rem 0.85rem;
		border-radius: 999px;
		border: 1px solid rgba(88, 110, 78, 0.18);
		background: rgba(255, 253, 247, 0.92);
		transition: border-color 0.2s ease, box-shadow 0.2s ease;
	}
	.search-box:focus-within {
		border-color: var(--color-moss-400);
		box-shadow: 0 0 0 3px rgba(125, 167, 107, 0.18);
	}
	.search-input {
		flex: 1;
		min-width: 0;
		border: none;
		outline: none;
		background: transparent;
		padding: 0.35rem 0;
		font-size: 0.9rem;
		color: var(--color-ink);
	}
	.search-input::placeholder {
		color: var(--color-ink-faint);
	}
	.filter-row {
		display: flex;
		align-items: flex-start;
		gap: 0.65rem;
	}
	.filter-label {
		flex: none;
		width: 3.1rem;
		padding-top: 0.35rem;
		font-size: 0.7rem;
		font-weight: 700;
		color: var(--color-ink-faint);
	}
	.filter-chips {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem;
		min-width: 0;
	}
	.chip-filter {
		display: inline-flex;
		align-items: center;
		gap: 0.28rem;
		padding: 0.32rem 0.66rem;
		border-radius: 999px;
		background: rgba(247, 244, 233, 0.85);
		border: 1px solid transparent;
		font-size: 0.74rem;
		font-weight: 600;
		color: var(--color-ink-soft);
		white-space: nowrap;
		transition: all 0.18s ease;
	}
	.chip-filter:hover:not(:disabled) {
		color: var(--color-moss-700);
		border-color: rgba(94, 140, 80, 0.2);
	}
	.chip-filter[data-active='true'] {
		background: var(--color-moss-600);
		color: #fffdf6;
		box-shadow: 0 6px 14px -10px rgba(54, 90, 49, 0.8);
	}
	.chip-filter:disabled {
		opacity: 0.4;
	}
	.chip-filter .count {
		font-size: 0.64rem;
		opacity: 0.78;
		font-variant-numeric: tabular-nums;
	}
	.rarity-dot {
		width: 7px;
		height: 7px;
		border-radius: 999px;
	}
	.rr-scroll-anchor {
		scroll-margin-top: 5rem;
	}
	.species-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
		transition: opacity 0.2s ease;
	}
	@media (min-width: 700px) {
		.species-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 1080px) {
		.species-grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
			gap: 0.9rem;
		}
	}
	.species-grid.loading {
		opacity: 0.55;
	}
	.species-card {
		display: flex;
		flex-direction: column;
		border-radius: 22px;
		background: rgba(255, 253, 247, 0.94);
		border: 1px solid rgba(88, 110, 78, 0.12);
		box-shadow: 0 10px 24px -20px rgba(45, 65, 45, 0.45);
		overflow: hidden;
	}
	.species-visual {
		position: relative;
		height: 9.4rem;
		padding: 0.4rem 0.8rem 0;
		display: flex;
		align-items: flex-end;
		justify-content: center;
	}
	.species-art {
		width: 8.2rem;
		height: 8.8rem;
		transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
	}
	.species-card:hover .species-art {
		transform: translateY(-4px) scale(1.04);
	}
	.rarity-badge {
		position: absolute;
		top: 0.5rem;
		right: 0.5rem;
		padding: 0.16rem 0.46rem;
		border-radius: 999px;
		font-size: 0.62rem;
		font-weight: 700;
		border: 1px solid;
		backdrop-filter: blur(4px);
	}
	.own-badge,
	.variant-badge {
		position: absolute;
		bottom: 0.45rem;
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		padding: 0.16rem 0.44rem;
		border-radius: 999px;
		font-size: 0.6rem;
		font-weight: 700;
	}
	.own-badge {
		left: 0.5rem;
		background: rgba(255, 253, 247, 0.9);
		color: var(--color-moss-700);
		border: 1px solid rgba(94, 140, 80, 0.22);
	}
	.variant-badge {
		right: 0.5rem;
		background: rgba(238, 231, 246, 0.94);
		color: #7a5a9e;
		border: 1px solid rgba(122, 90, 158, 0.2);
	}
	.species-body {
		padding: 0.6rem 0.75rem 0.7rem;
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		flex: 1;
	}
	.species-zh {
		font-size: 0.92rem;
		font-weight: 700;
		color: var(--color-ink);
		line-height: 1.3;
	}
	.species-en {
		font-size: 0.68rem;
		color: var(--color-ink-faint);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.species-color {
		font-size: 0.68rem;
		color: var(--color-ink-soft);
		margin-top: 1px;
	}
	.species-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem;
		margin-top: auto;
		padding-top: 0.5rem;
		font-size: 0.66rem;
		color: var(--color-ink-faint);
		border-top: 1px dashed rgba(88, 110, 78, 0.12);
	}
	.empty-state {
		padding: 2.2rem 1rem;
		text-align: center;
	}
	.pagination {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		margin-top: 1.4rem;
		flex-wrap: wrap;
	}
	.page-btn {
		min-width: 2.2rem;
		height: 2.2rem;
		padding: 0 0.55rem;
		border-radius: 999px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--color-ink-soft);
		background: rgba(255, 253, 247, 0.85);
		border: 1px solid rgba(88, 110, 78, 0.14);
		font-variant-numeric: tabular-nums;
		transition: all 0.18s ease;
	}
	.page-btn:hover:not(:disabled) {
		border-color: rgba(94, 140, 80, 0.35);
		color: var(--color-moss-700);
	}
	.page-btn[data-active='true'] {
		background: var(--color-moss-600);
		border-color: var(--color-moss-600);
		color: #fffdf6;
	}
	.page-btn:disabled {
		opacity: 0.4;
	}
	.page-gap {
		color: var(--color-ink-faint);
		font-size: 0.8rem;
		padding: 0 0.15rem;
	}
	@media (max-width: 640px) {
		.filter-row {
			flex-direction: column;
			gap: 0.25rem;
		}
		.filter-label {
			padding-top: 0;
		}
		.filter-chips {
			flex-wrap: nowrap;
			overflow-x: auto;
			padding-bottom: 0.15rem;
			max-width: 100%;
		}
		.species-visual {
			height: 8.6rem;
		}
		.species-art {
			width: 7.4rem;
			height: 8rem;
		}
	}
</style>
