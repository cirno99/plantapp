/**
 * 游戏配置与纯函数工具（客户端 & 服务端共用）
 * 这里不依赖任何 Node / 浏览器 API。
 */
import type {
	Climate,
	ColorVariantId,
	FertilizerId,
	HSL,
	Rarity,
	SeasonId,
	SpeciesVisual,
	StageKey,
	WeatherId
} from '#lib/types';

export const APP_NAME = '花间';
export const CURRENT_STATE_VERSION = 2;
export const GARDENER_NAME = '阿禾';
export const DEFAULT_TIME_SCALE = 10;
export const MUTATION_BASE_CHANCE = 0.28;
export const BLOOM_THRESHOLD = 0.78;
export const MATURE_THRESHOLD = 0.995;

/* ------------------------------ 颜色工具 ------------------------------ */

export function clamp(n: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, n));
}

export function hslColor(hsl: HSL, alpha = 1): string {
	const [h, s, l] = hsl;
	if (alpha >= 1) return `hsl(${h} ${s}% ${l}%)`;
	return `hsl(${h} ${s}% ${l}% / ${alpha})`;
}

export function adjustHsl(hsl: HSL, hueShift = 0, satMul = 1, lightDelta = 0): HSL {
	return [
		Math.round((((hsl[0] + hueShift) % 360) + 360) % 360),
		Math.round(clamp(hsl[1] * satMul, 0, 100)),
		Math.round(clamp(hsl[2] + lightDelta, 4, 98))
	];
}

export function mixHsl(a: HSL, b: HSL, t: number): HSL {
	const hueA = a[0];
	const hueB = b[0];
	let diff = ((hueB - hueA + 540) % 360) - 180;
	return [
		Math.round((((hueA + diff * t) % 360) + 360) % 360),
		Math.round(a[1] + (b[1] - a[1]) * t),
		Math.round(a[2] + (b[2] - a[2]) * t)
	];
}

/* ------------------------------ 稀有度 ------------------------------ */

export interface RarityMeta {
	id: Rarity;
	label: string;
	color: string;
	bg: string;
	border: string;
	rank: number;
}

export const RARITY_META: Record<Rarity, RarityMeta> = {
	common: { id: 'common', label: '普通', color: '#4f7d57', bg: '#e8f0e2', border: '#c6d9bd', rank: 0 },
	uncommon: { id: 'uncommon', label: '精良', color: '#3e6f8f', bg: '#e3eef5', border: '#b9d4e3', rank: 1 },
	rare: { id: 'rare', label: '稀有', color: '#7a5a9e', bg: '#eee7f6', border: '#d3c2e6', rank: 2 },
	legendary: { id: 'legendary', label: '传说', color: '#a26a22', bg: '#f8edd8', border: '#e8cf9c', rank: 3 }
};

export const RARITY_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'legendary'];

export function rarityLabel(r: Rarity): string {
	return RARITY_META[r]?.label ?? '普通';
}

/* ------------------------------ 阶段 ------------------------------ */

export interface StageMeta {
	key: StageKey;
	label: string;
	fruitLabel: string;
	min: number;
	max: number;
	hint: string;
}

export const STAGE_META: Record<StageKey, StageMeta> = {
	seed: { key: 'seed', label: '播种', fruitLabel: '播种', min: 0, max: 0.06, hint: '种子正在土壤里积蓄力量' },
	sprout: { key: 'sprout', label: '萌芽', fruitLabel: '萌芽', min: 0.06, max: 0.22, hint: '嫩芽悄悄探出了头' },
	leafy: { key: 'leafy', label: '展叶', fruitLabel: '展叶', min: 0.22, max: 0.58, hint: '叶片舒展，努力长大中' },
	bud: { key: 'bud', label: '含苞', fruitLabel: '孕蕾', min: 0.58, max: 0.78, hint: '花苞鼓起，就快要开啦' },
	bloom: { key: 'bloom', label: '绽放', fruitLabel: '结果', min: 0.78, max: 0.995, hint: '正值花期，请慢慢欣赏' },
	mature: { key: 'mature', label: '成熟', fruitLabel: '成熟', min: 0.995, max: 1, hint: '已经成熟，可以采收种子与果实' }
};

export const STAGE_ORDER: StageKey[] = ['seed', 'sprout', 'leafy', 'bud', 'bloom', 'mature'];

export function stageForGrowth(growth: number): StageKey {
	if (growth >= MATURE_THRESHOLD) return 'mature';
	if (growth >= BLOOM_THRESHOLD) return 'bloom';
	if (growth >= STAGE_META.bud.min) return 'bud';
	if (growth >= STAGE_META.leafy.min) return 'leafy';
	if (growth >= STAGE_META.sprout.min) return 'sprout';
	return 'seed';
}

export function stageLabel(stage: StageKey, edible: boolean): string {
	const meta = STAGE_META[stage];
	if (stage === 'bloom' && edible) return meta.fruitLabel;
	if (stage === 'bud' && edible) return meta.fruitLabel;
	return meta.label;
}

export function nextStageThreshold(stage: StageKey): number | null {
	const idx = STAGE_ORDER.indexOf(stage);
	if (idx < 0 || idx === STAGE_ORDER.length - 1) return null;
	return STAGE_META[STAGE_ORDER[idx + 1]].min;
}

/* ------------------------------ 花色变异 ------------------------------ */

export type VariantPattern = 'solid' | 'bicolor' | 'picotee' | 'speckled' | 'variegated' | 'iridescent';

export interface VariantMeta {
	id: ColorVariantId;
	nameZh: string;
	descZh: string;
	rarity: Rarity;
	rarityRank: number;
	weight: number;
	pattern: VariantPattern;
}

export const VARIANT_LIST: VariantMeta[] = [
	{ id: 'classic', nameZh: '本色', descZh: '保持物种原本的花色，清雅自然。', rarity: 'common', rarityRank: 0, weight: 0, pattern: 'solid' },
	{ id: 'pastel', nameZh: '粉彩', descZh: '色彩像水彩晕开一样柔和，明度更高。', rarity: 'uncommon', rarityRank: 1, weight: 22, pattern: 'solid' },
	{ id: 'deep', nameZh: '深韵', descZh: '色素更浓郁，花瓣呈现饱满的深色。', rarity: 'uncommon', rarityRank: 1, weight: 18, pattern: 'solid' },
	{ id: 'bicolor', nameZh: '双色', descZh: '花瓣出现两种对比鲜明的色彩。', rarity: 'rare', rarityRank: 2, weight: 12, pattern: 'bicolor' },
	{ id: 'picotee', nameZh: '镶边', descZh: '花瓣边缘描上一圈浅色边线。', rarity: 'rare', rarityRank: 2, weight: 9, pattern: 'picotee' },
	{ id: 'speckled', nameZh: '星斑', descZh: '花瓣上洒落细碎的星点斑纹。', rarity: 'rare', rarityRank: 2, weight: 8, pattern: 'speckled' },
	{ id: 'variegated', nameZh: '锦化', descZh: '叶片出现奶白或浅黄的锦化斑纹。', rarity: 'rare', rarityRank: 2, weight: 8, pattern: 'variegated' },
	{ id: 'blue', nameZh: '蓝调', descZh: '稀有的蓝色系变异，沉静又醒目。', rarity: 'legendary', rarityRank: 3, weight: 4, pattern: 'solid' },
	{ id: 'white', nameZh: '雪色', descZh: '近乎纯白的花瓣，像落了一层薄雪。', rarity: 'legendary', rarityRank: 3, weight: 3, pattern: 'solid' },
	{ id: 'golden', nameZh: '鎏金', descZh: '通体金黄，在阳光下格外耀眼。', rarity: 'legendary', rarityRank: 3, weight: 2.5, pattern: 'solid' },
	{ id: 'iridescent', nameZh: '虹彩', descZh: '传说级花色，花瓣在光下流转多种色彩。', rarity: 'legendary', rarityRank: 4, weight: 0.8, pattern: 'iridescent' }
];

export const VARIANT_MAP: Record<ColorVariantId, VariantMeta> = Object.fromEntries(
	VARIANT_LIST.map((v) => [v.id, v])
) as Record<ColorVariantId, VariantMeta>;

export const MUTATION_VARIANTS = VARIANT_LIST.filter((v) => v.id !== 'classic');

export interface Palette {
	f: HSL;
	a: HSL;
	l: HSL;
	d: HSL;
	pattern: VariantPattern;
}

/** 对单一颜色应用变异的主色变换 */
function transformVariantColor(base: HSL, id: ColorVariantId): HSL {
	switch (id) {
		case 'pastel':
			return adjustHsl(base, 0, 0.78, 14);
		case 'deep':
			return adjustHsl(base, 0, 1.14, -13);
		case 'blue':
			return [214, 62, 56];
		case 'white':
			return [base[0], 10, 93];
		case 'golden':
			return [44, 88, 56];
		case 'iridescent':
			return [(base[0] + 300) % 360, 72, 62];
		default:
			return [...base] as HSL;
	}
}

function variantSecondary(baseHue: number, id: ColorVariantId, fallback: HSL): { color: HSL; pattern: VariantPattern } {
	switch (id) {
		case 'bicolor':
			return { color: [(baseHue + 145) % 360, 76, 63], pattern: 'bicolor' };
		case 'picotee':
			return { color: [baseHue, 16, 95], pattern: 'picotee' };
		case 'speckled':
			return { color: [(baseHue + 42) % 360, 86, 76], pattern: 'speckled' };
		case 'iridescent':
			return { color: [(baseHue + 140) % 360, 78, 66], pattern: 'iridescent' };
		case 'variegated':
			return { color: [48, 72, 86], pattern: 'variegated' };
		default:
			return { color: fallback, pattern: 'solid' };
	}
}

/**
 * 根据花色变异调整物种基础配色（渲染器与图鉴共用）。
 *
 * 约定：
 * - role = flower：主色在 f（花瓣），a 为副色 / 图案色 / 花心
 * - role = fruit：主色在 a（果实），f 为副色 / 图案色（也用于小花）
 * - role = leaf：主色在 l（叶片），d 为暗部叶色，a 为图案副色，f 为小花
 */
export function applyVariant(visual: SpeciesVisual, variantId: ColorVariantId | null | undefined): Palette {
	const id = variantId ?? 'classic';
	const base: Palette = {
		f: [...visual.f] as HSL,
		a: [...visual.a] as HSL,
		l: [...visual.l] as HSL,
		d: [...visual.d] as HSL,
		pattern: 'solid'
	};
	if (id === 'classic') return base;

	if (visual.role === 'fruit') {
		const main = transformVariantColor(base.a, id);
		if (id === 'variegated') {
			return {
				...base,
				a: main,
				f: adjustHsl(base.f, 0, 0.9, 8),
				l: adjustHsl(base.l, 0, 0.85, 16),
				pattern: 'variegated'
			};
		}
		const secondary = variantSecondary(base.a[0], id, base.f);
		return {
			...base,
			a: main,
			f: id === 'pastel' || id === 'deep' ? transformVariantColor(base.f, id) : secondary.color,
			pattern: secondary.pattern
		};
	}

	if (visual.role === 'leaf') {
		const main = transformVariantColor(base.l, id);
		const flower = transformVariantColor(base.f, id);
		const secondary = variantSecondary(base.l[0], id, base.a);
		return {
			...base,
			l: main,
			d: adjustHsl(main, 0, 1, -12),
			f: flower,
			a: secondary.color,
			pattern: secondary.pattern
		};
	}

	// role === 'flower'
	const main = transformVariantColor(base.f, id);
	if (id === 'variegated') {
		return {
			...base,
			f: main,
			l: adjustHsl(base.l, 0, 0.85, 16),
			a: [48, 72, 86],
			pattern: 'variegated'
		};
	}
	const secondary = variantSecondary(base.f[0], id, base.a);
	return {
		...base,
		f: main,
		a: id === 'pastel' || id === 'deep' ? transformVariantColor(base.a, id) : secondary.color,
		pattern: secondary.pattern
	};
}

/* ------------------------------ 化肥 ------------------------------ */

export interface FertilizerMeta {
	id: FertilizerId;
	nameZh: string;
	descZh: string;
	growth: number;
	hours: number;
	mutation: number;
	color: string;
	bg: string;
	short: string;
}

export const FERTILIZER_LIST: FertilizerMeta[] = [
	{
		id: 'compost',
		nameZh: '堆肥',
		descZh: '温和滋养土壤，生长速度 +18%，持续 6 小时。园丁会自动使用。',
		growth: 1.18,
		hours: 6,
		mutation: 0.02,
		color: '#8a6540',
		bg: '#f0e6d7',
		short: '生长 +18% · 6 小时'
	},
	{
		id: 'balanced',
		nameZh: '均衡肥',
		descZh: '氮磷钾均衡，生长速度 +35%，持续 10 小时。',
		growth: 1.35,
		hours: 10,
		mutation: 0.04,
		color: '#5d8a55',
		bg: '#e6f0e0',
		short: '生长 +35% · 10 小时'
	},
	{
		id: 'bloom',
		nameZh: '花芽肥',
		descZh: '促花促色，生长 +12%，花色变异率 +15%，持续 12 小时。',
		growth: 1.12,
		hours: 12,
		mutation: 0.15,
		color: '#b06a86',
		bg: '#f7e6ee',
		short: '花色变异 +15% · 12 小时'
	},
	{
		id: 'rare',
		nameZh: '花露精华',
		descZh: '珍贵的花园秘方，生长 +50%，花色变异率 +28%，持续 18 小时。',
		growth: 1.5,
		hours: 18,
		mutation: 0.28,
		color: '#8b72b8',
		bg: '#eee9f9',
		short: '生长 +50% · 变异 +28%'
	}
];

export const FERTILIZER_MAP: Record<FertilizerId, FertilizerMeta> = Object.fromEntries(
	FERTILIZER_LIST.map((f) => [f.id, f])
) as Record<FertilizerId, FertilizerMeta>;

/* ------------------------------ 温室 ------------------------------ */

export interface GreenhouseLevelMeta {
	level: number;
	nameZh: string;
	subtitle: string;
	descZh: string;
	plots: number;
	cost: number;
	growthBonus: number;
	winterBonus: number;
	weatherShield: number;
	mutationBonus: number;
	rareBoost: number;
}

export const GREENHOUSE_LEVELS: GreenhouseLevelMeta[] = [
	{
		level: 0,
		nameZh: '露天花圃',
		subtitle: '与四季和风雨直接相处',
		descZh: '拥有 6 块花圃。天气与季节的影响完全作用在植物身上，园丁会尽力照料。',
		plots: 6,
		cost: 0,
		growthBonus: 0,
		winterBonus: 0,
		weatherShield: 0,
		mutationBonus: 0,
		rareBoost: 1
	},
	{
		level: 1,
		nameZh: '简易温室',
		subtitle: '木架与薄膜搭起的小棚',
		descZh: '新增 2 块花圃。挡下 50% 的风雨寒潮，冬季生长 +18%，花色变异率 +5%。',
		plots: 8,
		cost: 120,
		growthBonus: 0.03,
		winterBonus: 0.18,
		weatherShield: 0.5,
		mutationBonus: 0.05,
		rareBoost: 1
	},
	{
		level: 2,
		nameZh: '玻璃温室',
		subtitle: '通透温暖的玻璃花房',
		descZh: '新增 2 块花圃。挡下 80% 的风雨寒潮，冬季生长 +32%，花色变异率 +10%。',
		plots: 10,
		cost: 320,
		growthBonus: 0.06,
		winterBonus: 0.32,
		weatherShield: 0.8,
		mutationBonus: 0.1,
		rareBoost: 1.15
	},
	{
		level: 3,
		nameZh: '智能温室',
		subtitle: '自动调温调湿的四季花房',
		descZh: '新增 2 块花圃。完全隔绝恶劣天气，冬季生长 +45%，花色变异率 +18%，稀有变异权重提升。',
		plots: 12,
		cost: 680,
		growthBonus: 0.1,
		winterBonus: 0.45,
		weatherShield: 1,
		mutationBonus: 0.18,
		rareBoost: 1.6
	}
];

export function greenhouseInfo(level: number): GreenhouseLevelMeta {
	return GREENHOUSE_LEVELS[clamp(Math.floor(level), 0, GREENHOUSE_LEVELS.length - 1)];
}

export function plotCapacity(level: number): number {
	return greenhouseInfo(level).plots;
}

export const MAX_PLOT_CAPACITY = 12;

/* ------------------------------ 季节 ------------------------------ */

export interface SeasonMeta {
	id: SeasonId;
	nameZh: string;
	subtitle: string;
	descZh: string;
}

export const SEASON_META: Record<SeasonId, SeasonMeta> = {
	spring: { id: 'spring', nameZh: '春季', subtitle: '万物萌发', descZh: '气温回暖，大多数植物进入生长旺季。' },
	summer: { id: 'summer', nameZh: '夏季', subtitle: '向阳生长', descZh: '阳光炽烈，喜温植物快速生长，注意热浪。' },
	autumn: { id: 'autumn', nameZh: '秋季', subtitle: '沉淀与收获', descZh: '天气转凉，喜凉植物状态正好，树木开始变色。' },
	winter: { id: 'winter', nameZh: '冬季', subtitle: '静待春来', descZh: '寒冷让露天植物放慢脚步，温室里仍有一方暖意。' }
};

export const SEASON_MODS: Record<Climate, Record<SeasonId, number>> = {
	warm: { spring: 1.08, summer: 1.15, autumn: 0.95, winter: 0.62 },
	cool: { spring: 1.15, summer: 0.88, autumn: 1.1, winter: 0.8 },
	temperate: { spring: 1.06, summer: 1.05, autumn: 1.0, winter: 0.78 },
	indoor: { spring: 1.02, summer: 1.02, autumn: 1.0, winter: 0.98 }
};

/* ------------------------------ 天气 ------------------------------ */

export interface WeatherMeta {
	id: WeatherId;
	nameZh: string;
	growthMod: number;
	mutationBonus: number;
	tempOffset: number;
	effectZh: string;
	shortZh: string;
}

export const WEATHER_META: Record<WeatherId, WeatherMeta> = {
	sunny: {
		id: 'sunny',
		nameZh: '晴朗',
		growthMod: 1.08,
		mutationBonus: 0.02,
		tempOffset: 3,
		effectZh: '阳光充足，生长 +8%，花色变异率小幅提升',
		shortZh: '阳光正好'
	},
	partly_cloudy: {
		id: 'partly_cloudy',
		nameZh: '多云间晴',
		growthMod: 1.0,
		mutationBonus: 0.01,
		tempOffset: 1,
		effectZh: '云朵遮住一半阳光，生长如常',
		shortZh: '云淡风轻'
	},
	cloudy: {
		id: 'cloudy',
		nameZh: '阴天',
		growthMod: 0.95,
		mutationBonus: 0,
		tempOffset: -1,
		effectZh: '光照偏少，生长 -5%',
		shortZh: '天色微阴'
	},
	drizzle: {
		id: 'drizzle',
		nameZh: '细雨',
		growthMod: 1.05,
		mutationBonus: 0.01,
		tempOffset: -2,
		effectZh: '毛毛雨滋润土壤，生长 +5%',
		shortZh: '润物无声'
	},
	rain: {
		id: 'rain',
		nameZh: '降雨',
		growthMod: 1.1,
		mutationBonus: 0.02,
		tempOffset: -3,
		effectZh: '雨水充沛，生长 +10%',
		shortZh: '听雨生长'
	},
	storm: {
		id: 'storm',
		nameZh: '暴雨大风',
		growthMod: 0.78,
		mutationBonus: 0.01,
		tempOffset: -4,
		effectZh: '风雨交加，露天生长 -22%，温室可以挡下大部分风雨',
		shortZh: '风雨交加'
	},
	heatwave: {
		id: 'heatwave',
		nameZh: '热浪',
		growthMod: 0.85,
		mutationBonus: 0.03,
		tempOffset: 8,
		effectZh: '酷热难耐，露天生长 -15%，温室可以遮阳降温',
		shortZh: '热浪滚滚'
	},
	cold_wave: {
		id: 'cold_wave',
		nameZh: '寒潮',
		growthMod: 0.72,
		mutationBonus: 0.04,
		tempOffset: -8,
		effectZh: '寒潮来袭，露天生长 -28%，温室可以保温',
		shortZh: '寒潮南下'
	},
	windy: {
		id: 'windy',
		nameZh: '大风',
		growthMod: 0.92,
		mutationBonus: 0.01,
		tempOffset: -2,
		effectZh: '风大干燥，生长 -8%',
		shortZh: '风掠过花园'
	},
	snow: {
		id: 'snow',
		nameZh: '降雪',
		growthMod: 0.6,
		mutationBonus: 0.03,
		tempOffset: -3,
		effectZh: '大雪覆盖，露天生长 -40%，温室可以保暖',
		shortZh: '落雪无声'
	}
};

export const SEASON_BASE_TEMP: Record<SeasonId, number> = {
	spring: 17,
	summer: 28,
	autumn: 16,
	winter: 2
};

/* ------------------------------ 专注奖励梯度 ------------------------------ */

export interface FocusTier {
	id: string;
	nameZh: string;
	minMinutes: number;
	maxMinutes: number;
	sunRate: number;
	seedRarityWeights: Partial<Record<Rarity, number>>;
	fertilizer: FertilizerId | null;
	sproutBonus: number;
	seedHint: string;
}

export const FOCUS_TIERS: FocusTier[] = [
	{
		id: 'sprout',
		nameZh: '萌芽专注',
		minMinutes: 10,
		maxMinutes: 19,
		sunRate: 1.0,
		seedRarityWeights: { common: 1 },
		fertilizer: null,
		sproutBonus: 0.1,
		seedHint: '普通种子 · 催芽 +10%'
	},
	{
		id: 'bud',
		nameZh: '含苞专注',
		minMinutes: 20,
		maxMinutes: 34,
		sunRate: 1.2,
		seedRarityWeights: { common: 0.7, uncommon: 0.3 },
		fertilizer: 'compost',
		sproutBonus: 0.2,
		seedHint: '普通～精良种子 · 堆肥 ×1 · 催芽 +20%'
	},
	{
		id: 'bloom',
		nameZh: '盛放专注',
		minMinutes: 35,
		maxMinutes: 59,
		sunRate: 1.333,
		seedRarityWeights: { uncommon: 0.55, rare: 0.45 },
		fertilizer: 'balanced',
		sproutBonus: 0.35,
		seedHint: '精良～稀有种子 · 均衡肥 ×1 · 催芽 +35%'
	},
	{
		id: 'deep',
		nameZh: '沉浸专注',
		minMinutes: 60,
		maxMinutes: 89,
		sunRate: 1.5,
		seedRarityWeights: { uncommon: 0.15, rare: 0.65, legendary: 0.2 },
		fertilizer: 'bloom',
		sproutBonus: 0.5,
		seedHint: '稀有种子为主 · 花芽肥 ×1 · 催芽 +50%'
	},
	{
		id: 'flow',
		nameZh: '心流专注',
		minMinutes: 90,
		maxMinutes: 240,
		sunRate: 1.667,
		seedRarityWeights: { rare: 0.6, legendary: 0.4 },
		fertilizer: 'rare',
		sproutBonus: 0.65,
		seedHint: '稀有～传说种子 · 花露精华 ×1 · 催芽 +65%'
	}
];

export const FOCUS_PRESETS = [15, 25, 45, 60, 90];
export const FOCUS_MIN_MINUTES = 10;
export const FOCUS_MAX_MINUTES = 240;

export function getFocusTier(minutes: number): FocusTier {
	const m = clamp(Math.round(minutes), FOCUS_MIN_MINUTES, FOCUS_MAX_MINUTES);
	return FOCUS_TIERS.find((t) => m >= t.minMinutes && m <= t.maxMinutes) ?? FOCUS_TIERS[0];
}

export function focusSunBase(minutes: number): number {
	const tier = getFocusTier(minutes);
	return Math.round(minutes * tier.sunRate);
}

export const FOCUS_DAILY_BONUS = 0.2;
export const FOCUS_STREAK_STEP = 0.1;
export const FOCUS_STREAK_CAP = 0.5;

/** 连击保护卡：完成至少 60 分钟的长专注获得 1 张，最多持有 3 张 */
export const FOCUS_PROTECTION_MIN_MINUTES = 60;
export const FOCUS_PROTECTION_MAX = 3;

/* ------------------------------ 每日小任务 ------------------------------ */

export const DAILY_TASK_REWARD_SUN = 20;

export const DAILY_TASK_META = [
	{ id: 'visit' as const, label: '赏花', hint: '点开一株正在绽放的植物' },
	{ id: 'harvest' as const, label: '采收', hint: '采收一株成熟的植物' },
	{ id: 'focus' as const, label: '专注', hint: '完成一次专注番茄钟' }
];

/* ------------------------------ 类别 ------------------------------ */

export interface CategoryMeta {
	slug: string;
	label: string;
	group: '蔬菜' | '香草' | '花果' | '观叶';
}

export const CATEGORY_GROUPS: CategoryMeta['group'][] = ['花果', '观叶', '香草', '蔬菜'];

export const CATEGORIES: CategoryMeta[] = [
	{ slug: 'flower', label: '观赏花卉', group: '花果' },
	{ slug: 'rose', label: '月季', group: '花果' },
	{ slug: 'native-wildflower', label: '本土野花', group: '花果' },
	{ slug: 'shrub', label: '灌木', group: '观叶' },
	{ slug: 'vine', label: '藤本植物', group: '观叶' },
	{ slug: 'ornamental-tree', label: '观花树', group: '观叶' },
	{ slug: 'shade-tree', label: '遮荫树', group: '观叶' },
	{ slug: 'fruit-tree', label: '果树', group: '花果' },
	{ slug: 'nut-tree', label: '坚果树', group: '花果' },
	{ slug: 'berry', label: '浆果', group: '花果' },
	{ slug: 'tropical', label: '热带植物', group: '观叶' },
	{ slug: 'houseplant', label: '观叶植物', group: '观叶' },
	{ slug: 'succulent', label: '多肉植物', group: '观叶' },
	{ slug: 'grass', label: '观赏草', group: '观叶' },
	{ slug: 'ground-cover', label: '地被植物', group: '观叶' },
	{ slug: 'herb', label: '香草', group: '香草' },
	{ slug: 'tomato', label: '番茄', group: '蔬菜' },
	{ slug: 'pepper', label: '辣椒', group: '蔬菜' },
	{ slug: 'eggplant', label: '茄子', group: '蔬菜' },
	{ slug: 'lettuce', label: '生菜', group: '蔬菜' },
	{ slug: 'brassica', label: '十字花科', group: '蔬菜' },
	{ slug: 'root-vegetable', label: '根茎蔬菜', group: '蔬菜' },
	{ slug: 'allium', label: '葱蒜类', group: '蔬菜' },
	{ slug: 'corn', label: '玉米', group: '蔬菜' },
	{ slug: 'bean', label: '豆类', group: '蔬菜' },
	{ slug: 'pea', label: '豌豆', group: '蔬菜' },
	{ slug: 'cucumber', label: '黄瓜', group: '蔬菜' },
	{ slug: 'squash', label: '南瓜西葫芦', group: '蔬菜' },
	{ slug: 'melon', label: '甜瓜', group: '蔬菜' },
	{ slug: 'microgreen', label: '芽苗菜', group: '蔬菜' }
];

export const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
	CATEGORIES.map((c) => [c.slug, c.label])
);

/* ------------------------------ 初始花园 ------------------------------ */

export const STARTER_PLANTS: { slug: string; plot: number; growth: number; variantId?: ColorVariantId; bloomedHoursAgo?: number }[] = [
	{ slug: 'sunflower-mammoth', plot: 0, growth: 0.44 },
	{ slug: 'better-boy', plot: 1, growth: 0.16 },
	{ slug: 'knock-out-rose', plot: 2, growth: 0.86, variantId: 'classic', bloomedHoursAgo: 3 },
	{ slug: 'echeveria-blue-atoll', plot: 3, growth: 0.62 }
];

export const STARTER_SEEDS: { slug: string; bonus: number }[] = [
	{ slug: 'genovese-basil', bonus: 0 },
	{ slug: 'buttercrunch', bonus: 0 },
	{ slug: 'cosmos-sensation-mix', bonus: 0 },
	{ slug: 'english-lavender', bonus: 0 }
];

export const STARTER_FERTILIZERS: Record<FertilizerId, number> = {
	compost: 2,
	balanced: 1,
	bloom: 0,
	rare: 0
};

export const STARTER_SUN = 60;

/* ------------------------------ 园丁话语 ------------------------------ */

export const GARDENER_AMBIENT_LOGS = [
	'园丁清晨巡视了花园，给每块花圃松了松土。',
	'园丁把浇水壶放在阳光下晒暖，顺手擦掉了叶片上的灰尘。',
	'园丁修剪了几片发黄的叶子，花园看起来更精神了。',
	'园丁在花圃边种了一小丛薄荷，说是能招来蜜蜂。',
	'园丁检查了每一株植物的叶背，没有发现虫子的踪影。',
	'园丁给花圃围了一圈小石子，浇水时泥土就不会乱跑啦。',
	'园丁搬来一把小木椅，午后在花丛边打了个短短的盹。'
];
