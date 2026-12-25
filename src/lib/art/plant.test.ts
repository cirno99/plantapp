import { describe, expect, it } from 'vitest';
import speciesIndexRaw from '../data/species-index.json';
import type { ColorVariantId, SpeciesIndexEntry } from '../types';
import { renderPlant } from './plant';
import { VARIANT_LIST, applyVariant } from '../game/config';

const species = speciesIndexRaw as unknown as SpeciesIndexEntry[];

describe('植物数据库索引', () => {
	it('包含 1972 个物种，30 个类别', () => {
		expect(species).toHaveLength(1972);
		const categories = new Set(species.map((s) => s.category));
		expect(categories.size).toBe(30);
	});

	it('每个物种都有合法的视觉特征与中文名', () => {
		for (const s of species) {
			expect(s.nameZh.length).toBeGreaterThan(0);
			expect(s.visual.arch.length).toBeGreaterThan(0);
			expect(s.visual.totalDays).toBeGreaterThanOrEqual(10);
			expect(s.visual.totalDays).toBeLessThanOrEqual(120);
			for (const c of [...s.visual.f, ...s.visual.a, ...s.visual.l, ...s.visual.d]) {
				expect(Number.isFinite(c)).toBe(true);
			}
			expect(['common', 'uncommon', 'rare', 'legendary']).toContain(s.rarity);
		}
	});
});

describe('程序化植物插画', () => {
	it('全部 1972 个物种都能渲染出有效 SVG', () => {
		let count = 0;
		for (const s of species) {
			const svg = renderPlant(s.visual, {
				stage: 'bloom',
				variantId: 'classic',
				label: s.nameZh
			});
			expect(svg.startsWith('<svg')).toBe(true);
			expect(svg).toContain('</svg>');
			expect(svg).not.toContain('NaN');
			expect(svg).not.toContain('undefined');
			expect(svg).not.toContain('Infinity');
			expect(svg).toContain(`aria-label="${s.nameZh.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`);
			count++;
		}
		expect(count).toBe(1972);
	});

	it('所有生长阶段与花色变异都能渲染', () => {
		const samples = [
			species.find((s) => s.slug === 'sunflower-mammoth')!,
			species.find((s) => s.slug === 'better-boy')!,
			species.find((s) => s.slug === 'monstera-deliciosa')!,
			species.find((s) => s.slug === 'echeveria-blue-atoll')!,
			species.find((s) => s.slug === 'knock-out-rose')!,
			species.find((s) => s.slug === 'jade-plant')!,
			species.find((s) => s.slug === 'english-lavender')!,
			species.find((s) => s.slug === 'sugar-baby-watermelon')!,
			species.find((s) => s.slug === 'red-oak')!
		].filter(Boolean);

		for (const s of samples) {
			for (const stage of ['seed', 'sprout', 'leafy', 'bud', 'bloom', 'mature'] as const) {
				const svg = renderPlant(s.visual, { stage });
				expect(svg).not.toContain('NaN');
				expect(svg).not.toContain('undefined');
			}
			for (const v of VARIANT_LIST) {
				const svg = renderPlant(s.visual, { stage: 'bloom', variantId: v.id });
				expect(svg).not.toContain('NaN');
				expect(svg).not.toContain('undefined');
			}
		}
	});

	it('不同变异会改变配色输出', () => {
		const rose = species.find((s) => s.slug === 'knock-out-rose')!;
		const classic = renderPlant(rose.visual, { stage: 'bloom', variantId: 'classic' });
		const blue = renderPlant(rose.visual, { stage: 'bloom', variantId: 'blue' });
		const iridescent = renderPlant(rose.visual, { stage: 'bloom', variantId: 'iridescent' });
		expect(blue).not.toEqual(classic);
		expect(iridescent).not.toEqual(classic);
		expect(iridescent).toContain(`id="pa-`);
	});

	it('按物种角色应用变异：花朵、果实、叶片各有对应主色', () => {
		const tomato = species.find((s) => s.slug === 'better-boy')!;
		const tomatoBlue = applyVariant(tomato.visual, 'blue');
		expect(tomato.visual.role).toBe('fruit');
		expect(tomatoBlue.a[0]).toBe(214);
		const rose = species.find((s) => s.slug === 'knock-out-rose')!;
		const roseWhite = applyVariant(rose.visual, 'white');
		expect(rose.visual.role).toBe('flower');
		expect(roseWhite.f[2]).toBeGreaterThan(85);
		const echeveria = species.find((s) => s.slug === 'echeveria-blue-atoll')!;
		const echeveriaDeep = applyVariant(echeveria.visual, 'deep');
		expect(echeveria.visual.role).toBe('leaf');
		expect(echeveriaDeep.pattern).toBe('solid');
	});

	it('同一输入渲染结果确定（SSR 与客户端一致）', () => {
		const s = species[0];
		const a = renderPlant(s.visual, { stage: 'bloom', variantId: 'pastel' });
		const b = renderPlant(s.visual, { stage: 'bloom', variantId: 'pastel' });
		expect(a).toBe(b);
	});

	it('所有类别至少能生成一次 SVG 且不抛异常', () => {
		const seen = new Set<string>();
		for (const s of species) {
			if (seen.has(s.category)) continue;
			seen.add(s.category);
			const svg = renderPlant(s.visual, { stage: 'bloom' });
			expect(svg).toContain('<svg');
		}
		expect(seen.size).toBe(30);
	});
});

describe('物种花型与视觉原型修正', () => {
	const bySlug = new Map(species.map((s) => [s.slug, s]));

	it('百日草、鸡冠花、金鱼草等按属名归类，不再误画成月季', () => {
		expect(bySlug.get('zinnia-state-fair-mix')?.visual.sub).toBe('zinnia');
		expect(bySlug.get('celosia-red-chief')?.visual.sub).toBe('celosia_crest');
		expect(bySlug.get('snapdragon-rocket-mix')?.visual.sub).toBe('snapdragon');
		expect(bySlug.get('marigold-french-bonita-mix')?.visual.sub).toBe('marigold');
		expect(bySlug.get('dahlia-cafe-au-lait')?.visual.sub).toBe('dahlia');
		expect(bySlug.get('peony-sarah-bernhardt')?.visual.sub).toBe('peony');
		// 仅 Rosa 属保留 rose 花型
		expect(species.filter((s) => s.visual.sub === 'rose').every((s) => s.nameZh === '月季')).toBe(true);
	});

	it('葱蒜、西瓜、草莓、多肉等使用更准确的原型', () => {
		expect(bySlug.get('garlic-chives')?.visual).toMatchObject({ arch: 'stalk', sub: 'allium_chive' });
		expect(bySlug.get('red-carpet-chives')?.visual.sub).toBe('allium_chive');
		expect(bySlug.get('sugar-baby-watermelon')?.visual.sub).toBe('watermelon');
		expect(bySlug.get('alexandria')?.visual).toMatchObject({ arch: 'groundcover', sub: 'strawberry' });
		expect(bySlug.get('desert-rose')?.visual.sub).toBe('desert_rose');
		expect(bySlug.get('english-lavender')?.visual).toMatchObject({ arch: 'bush', sub: 'herb_spike' });
		expect(bySlug.get('hydrangea-endless-summer')?.visual.sub).toBe('hydrangea');
	});

	it('明显错配的物种中文名已修正', () => {
		expect(bySlug.get('red-oak')?.nameZh).toBe('红橡树');
		expect(bySlug.get('chocolate-mint')?.nameZh).toBe('薄荷');
		expect(bySlug.get('apple-mint')?.nameZh).toBe('薄荷');
		expect(bySlug.get('watermelon-radish')?.nameZh).toBe('萝卜');
		expect(bySlug.get('nelson-carrot')?.nameZh).toBe('胡萝卜');
		expect(bySlug.get('golden-beet')?.nameZh).toBe('甜菜');
		expect(bySlug.get('desert-rose')?.nameZh).toBe('沙漠玫瑰');
	});

	it('新增花型在全部生长阶段与花色变异下都不会产生非法 SVG', () => {
		const subs = [
			'zinnia', 'celosia_crest', 'celosia_plume', 'snapdragon', 'stock', 'eustoma', 'marigold', 'dahlia',
			'peony', 'dianthus', 'sweetpea', 'strawflower', 'globe', 'umbel', 'trumpet', 'nasturtium', 'iris',
			'columbine', 'trillium', 'thistle', 'bleedingheart', 'hydrangea', 'sixpetal', 'foxglove'
		];
		const samples = subs.map((sub) => species.find((s) => s.visual.sub === sub)).filter(Boolean) as SpeciesIndexEntry[];
		expect(samples).toHaveLength(subs.length);
		for (const s of samples) {
			for (const stage of ['seed', 'sprout', 'leafy', 'bud', 'bloom', 'mature'] as const) {
				const svg = renderPlant(s.visual, { stage, variantId: 'classic' });
				expect(svg).not.toContain('NaN');
				expect(svg).not.toContain('undefined');
				expect(svg).not.toContain('Infinity');
			}
			for (const variantId of ['pastel', 'blue', 'speckled', 'variegated'] as const) {
				const svg = renderPlant(s.visual, { stage: 'bloom', variantId });
				expect(svg).not.toContain('NaN');
				expect(svg).not.toContain('undefined');
				expect(svg).not.toContain('Infinity');
			}
		}
	});
});
