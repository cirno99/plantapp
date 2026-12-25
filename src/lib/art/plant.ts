/**
 * 程序化植物插画渲染器（纯函数，输出 SVG 字符串，SSR 与客户端结果完全一致）
 * 每个物种由 arch（原型）/ sub（子类型）/ seed（随机种子）/ 配色驱动。
 */
import type { ColorVariantId, HSL, SeasonId, SpeciesVisual, StageKey } from '#lib/types';
import { adjustHsl, applyVariant, hslColor, STAGE_ORDER, type Palette, type VariantPattern } from '#lib/game/config';

export interface PlantRenderOptions {
	variantId?: ColorVariantId | null;
	stage?: StageKey;
	season?: SeasonId;
	protectedByGreenhouse?: boolean;
	animate?: boolean;
	showShadow?: boolean;
	label?: string;
}

interface Ctx {
	visual: SpeciesVisual;
	palette: Palette;
	stage: StageKey;
	rank: number;
	showBloom: boolean;
	showBuds: boolean;
	season: SeasonId;
	protected: boolean;
	animate: boolean;
	showShadow: boolean;
	pattern: VariantPattern;
	uid: string;
	scale: number;
	f: string;
	a: string;
	l: string;
	d: string;
	fLight: string;
	fDark: string;
	lLight: string;
	lDark: string;
	aLight: string;
	aDark: string;
	petalFill: string;
	fruitFill: string;
	petalStroke: string;
	fruitStroke: string;
	patternColor: string;
	center: string;
	centerLight: string;
	centerDark: string;
	stem: string;
	bark: string;
	barkDark: string;
	soilTop: string;
	soilDark: string;
	snow: string;
	winterBare: boolean;
	grassWinter: boolean;
	autumnTint: boolean;
	canopyL: string;
	canopyD: string;
	canopyLight: string;
}

function escAttr(s: string): string {
	return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function rngFrom(seed: number): () => number {
	let a = (seed ^ 0x9e3779b9) >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
const rr = (r: () => number, min: number, max: number) => min + r() * (max - min);
const n = (v: number) => (Math.round(v * 100) / 100).toString();
const isGreenHue = (h: HSL) => h[0] >= 85 && h[0] <= 180;

function createCtx(visual: SpeciesVisual, opts: PlantRenderOptions): Ctx {
	const stage = opts.stage ?? 'bloom';
	const rank = Math.max(0, STAGE_ORDER.indexOf(stage));
	const season = opts.season ?? 'spring';
	const protectedGh = opts.protectedByGreenhouse ?? false;
	const palette = applyVariant(visual, opts.variantId ?? null);
	const pattern = palette.pattern;
	const uid = `pa-${(visual.seed % 1000000000).toString(36)}-${opts.variantId ?? 'classic'}-${stage}`;
	const f = hslColor(palette.f);
	const a = hslColor(palette.a);
	const l = hslColor(palette.l);
	const d = hslColor(palette.d);
	const fLight = hslColor(adjustHsl(palette.f, 0, 0.9, 14));
	const fDark = hslColor(adjustHsl(palette.f, 0, 1.06, -13));
	const lLight = hslColor(adjustHsl(palette.l, 0, 0.9, 13));
	const lDark = hslColor(adjustHsl(palette.l, 0, 1.04, -12));
	const aLight = hslColor(adjustHsl(palette.a, 0, 0.9, 14));
	const aDark = hslColor(adjustHsl(palette.a, 0, 1.06, -14));
	const centerHsl = visual.role === 'leaf' ? palette.f : palette.a;
	const winterBare = season === 'winter' && !protectedGh && (visual.arch === 'tree' || visual.arch === 'grass');
	const autumnTint =
		season === 'autumn' &&
		!protectedGh &&
		visual.arch === 'tree' &&
		['shade_tree', 'ornamental_tree', 'fruit_tree'].includes(visual.sub) &&
		!(palette.l[0] > 320 || palette.l[0] < 45);
	return {
		visual,
		palette,
		stage,
		rank,
		showBloom: rank >= 4,
		showBuds: rank >= 3,
		season,
		protected: protectedGh,
		animate: opts.animate ?? true,
		showShadow: opts.showShadow ?? true,
		pattern,
		uid,
		scale: rank === 2 ? 0.9 : rank === 3 ? 0.97 : rank === 5 ? 1.03 : 1,
		f,
		a,
		l,
		d,
		fLight,
		fDark,
		lLight,
		lDark,
		aLight,
		aDark,
		petalFill: `url(#${uid}-f)`,
		fruitFill: `url(#${uid}-a)`,
		petalStroke: pattern === 'picotee' ? a : palette.f[2] > 78 ? fDark : 'none',
		fruitStroke: pattern === 'picotee' ? f : 'none',
		patternColor: visual.role === 'fruit' ? f : a,
		center: visual.role === 'leaf' ? f : a,
		centerLight: hslColor(adjustHsl(centerHsl, 0, 1.08, 16)),
		centerDark: hslColor(adjustHsl(centerHsl, 0, 0.92, -16)),
		stem: hslColor(adjustHsl(palette.l, 0, 0.82, -14)),
		bark: '#8f6a49',
		barkDark: '#6e5036',
		soilTop: '#b08a60',
		soilDark: '#7d5a3a',
		snow: '#f7fafb',
		winterBare,
		grassWinter: season === 'winter' && !protectedGh && visual.arch === 'grass',
		autumnTint,
		canopyL: autumnTint ? '#d98a4e' : l,
		canopyD: autumnTint ? '#b96e3a' : d,
		canopyLight: autumnTint ? '#f0b469' : lLight
	};
}

/* ------------------------------ 渐变与基础图形 ------------------------------ */

function stops(main: HSL, second: HSL, light: HSL, pattern: VariantPattern): string {
	if (pattern === 'bicolor')
		return `<stop offset="0%" stop-color="${hslColor(main)}"/><stop offset="52%" stop-color="${hslColor(main)}"/><stop offset="100%" stop-color="${hslColor(second)}"/>`;
	if (pattern === 'iridescent')
		return `<stop offset="0%" stop-color="${hslColor(main)}"/><stop offset="34%" stop-color="${hslColor(second)}"/><stop offset="68%" stop-color="${hslColor(light)}"/><stop offset="100%" stop-color="${hslColor(main)}"/>`;
	return `<stop offset="0%" stop-color="${hslColor(adjustHsl(main, 0, 0.92, 13))}"/><stop offset="100%" stop-color="${hslColor(main)}"/>`;
}

function gradientDefs(ctx: Ctx): string {
	const { palette: p, uid, pattern } = ctx;
	return `<linearGradient id="${uid}-f" x1="0" y1="0" x2="0.85" y2="1">${stops(p.f, p.a, p.l, pattern)}</linearGradient><linearGradient id="${uid}-a" x1="0" y1="0" x2="0.85" y2="1">${stops(p.a, p.f, p.l, pattern)}</linearGradient>`;
}

function leafSvg(ctx: Ctx, x: number, y: number, rot: number, sc: number, color: string, dark: string): string {
	const v = ctx.pattern === 'variegated' ? `<path d="M9 -5 C 15 -10, 23 -12, 30 -8 C 24 -3, 16 0, 9 -5 Z" fill="#f6ecc0" opacity="0.82"/>` : '';
	const veins =
		`<path d="M13 -4 L 16 -10 M20 -6 L 23 -11 M26 -6 L 28 -10 M17 1 L 21 6 M24 2 L 28 5" fill="none" stroke="${dark}" stroke-width="0.9" stroke-linecap="round" opacity="0.35"/>` +
		`<path d="M6 -5 C 13 -11, 22 -13, 30 -9" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity="0.16"/>`;
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})"><path d="M0 0 C 9 -12, 25 -17, 38 -4 C 27 10, 9 9, 0 0 Z" fill="${color}"/><path d="M4 -1 C 12 -6, 24 -8, 34 -4" fill="none" stroke="${dark}" stroke-width="1.3" stroke-linecap="round" opacity="0.5"/>${veins}${v}</g>`;
}

function wavyLeafSvg(ctx: Ctx, x: number, y: number, rot: number, sc: number, color: string, dark: string): string {
	const v = ctx.pattern === 'variegated' ? `<path d="M10 -6 C 18 -14, 30 -16, 40 -9 C 32 -2, 20 0, 10 -6 Z" fill="#f6ecc0" opacity="0.82"/>` : '';
	const veins = `<path d="M12 -3 C 18 -9, 26 -12, 34 -8 M20 -6 L 23 -12 M28 -8 L 31 -13 M28 2 L 33 6 M20 4 L 25 9" fill="none" stroke="${dark}" stroke-width="1" stroke-linecap="round" opacity="0.38"/>`;
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})"><path d="M0 0 C 8 -10, 14 -22, 25 -21 C 34 -20, 32 -8, 41 -9 C 48 -9, 46 2, 51 6 C 41 14, 28 9, 22 13 C 12 13, 6 6, 0 0 Z" fill="${color}"/><path d="M6 -2 C 18 -8, 32 -10, 44 -6" fill="none" stroke="${dark}" stroke-width="1.4" stroke-linecap="round" opacity="0.45"/>${veins}${v}</g>`;
}

/** 蔷薇/月季、番茄等使用的锯齿状小叶 */
function serratedLeafletSvg(ctx: Ctx, x: number, y: number, rot: number, sc: number, color: string, dark: string): string {
	const v = ctx.pattern === 'variegated' ? `<path d="M10 -4 C 16 -9, 22 -10, 28 -6 C 22 -2, 16 -1, 10 -4 Z" fill="#f6ecc0" opacity="0.78"/>` : '';
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})">
		<path d="M0 0 L 4 -3 L 4 -6 L 8 -7 L 8 -10 L 12 -11 L 13 -14 L 17 -13 L 19 -16 L 23 -13 L 26 -13 L 28 -10 L 31 -9 L 29 -5 L 31 -2 L 28 1 L 28 5 L 24 5 L 23 9 L 19 8 L 17 11 L 14 9 L 10 10 L 8 7 L 4 6 L 3 3 Z" fill="${color}" stroke="${dark}" stroke-width="0.6" stroke-linejoin="round"/>
		<path d="M2 0 C 10 -2, 20 -4, 29 -4" fill="none" stroke="${dark}" stroke-width="1.2" stroke-linecap="round" opacity="0.55"/>
		<path d="M10 -2 L 12 -6 M16 -3 L 18 -8 M22 -4 L 24 -8 M13 0 L 15 5 M20 -1 L 22 4" fill="none" stroke="${dark}" stroke-width="0.8" stroke-linecap="round" opacity="0.38"/>
		${v}
	</g>`;
}

/** 羽状复叶（月季、番茄、树莓等） */
function compoundLeafSvg(ctx: Ctx, x: number, y: number, rot: number, sc: number, color: string, dark: string, pairs = 2): string {
	const leaflet = (lx: number, ly: number, lrot: number, lsc: number, col: string) => serratedLeafletSvg(ctx, lx, ly, lrot, lsc, col, dark);
	const axis = 12 + pairs * 11;
	let out = `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})"><path d="M0 0 C ${n(axis * 0.45)} -1, ${n(axis * 0.78)} -1, ${n(axis)} -1" fill="none" stroke="${ctx.stem}" stroke-width="1.7" stroke-linecap="round"/>`;
	for (let i = 0; i < pairs; i++) {
		const px = 10 + i * 11;
		out += leaflet(px, -2.4, -(62 - i * 5), 0.42, i % 2 === 0 ? color : ctx.l);
		out += leaflet(px, 1.4, 58 - i * 5, 0.42, i % 2 === 0 ? ctx.lDark : color);
	}
	out += leaflet(axis - 3, -1, 0, 0.48, color) + '</g>';
	return out;
}

/** 羽状细裂叶（欧芹、香菜、莳萝、茴香等伞形科香草） */
function featheryLeafSvg(ctx: Ctx, x: number, y: number, rot: number, sc: number, color: string, dark: string): string {
	const seg = (px: number, py: number, ang: number, len: number, col: string) =>
		`<g transform="translate(${n(px)} ${n(py)}) rotate(${n(ang)})"><path d="M0 0 C ${n(len * 0.35)} ${n(-len * 0.28)}, ${n(len * 0.75)} ${n(-len * 0.22)}, ${n(len)} 0 C ${n(len * 0.7)} ${n(len * 0.18)}, ${n(len * 0.35)} ${n(len * 0.2)}, 0 0 Z" fill="${col}" opacity="0.96"/></g>`;
	let out = `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})"><path d="M0 0 C 10 -2, 24 -2, 38 0" fill="none" stroke="${ctx.stem}" stroke-width="1.5" stroke-linecap="round"/>`;
	for (let i = 0; i < 5; i++) {
		const px = 6 + i * 6.5;
		const len = 12 - i * 1.2;
		out += seg(px, -1, -58 + i * 4, len, color);
		out += seg(px, 1, 58 - i * 4, len, dark);
	}
	out += seg(34, 0, 0, 10, ctx.lLight) + '</g>';
	return out;
}

/** 掌状浅裂叶（西瓜、甜瓜、黄瓜、南瓜等葫芦科） */
function lobedLeafSvg(ctx: Ctx, x: number, y: number, rot: number, sc: number, color: string, dark: string): string {
	const v = ctx.pattern === 'variegated' ? `<path d="M12 -4 C 20 -12, 30 -14, 38 -9 C 30 -3, 22 -1, 12 -4 Z" fill="#f6ecc0" opacity="0.8"/>` : '';
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})">
		<path d="M0 0 C 4 -9, 7 -19, 13 -24 C 12 -17, 15 -12, 20 -14 C 18 -7, 22 -3, 31 -4 C 27 2, 26 7, 31 13 C 23 11, 17 14, 15 21 C 11 16, 7 12, 0 0 Z" fill="${color}"/>
		<path d="M3 -1 C 11 -7, 21 -11, 29 -5 M8 -3 C 9 -9, 10 -14, 12 -19 M13 -5 C 15 -9, 17 -11, 20 -13 M12 -3 C 13 4, 14 10, 16 16" fill="none" stroke="${dark}" stroke-width="1.3" stroke-linecap="round" opacity="0.55"/>
		${v}
	</g>`;
}

/** 盾状圆叶（旱金莲、铜钱草等） */
function roundLeafSvg(ctx: Ctx, x: number, y: number, rot: number, sc: number, color: string, dark: string): string {
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})">
		<path d="M0 0 C 2 -12, 12 -20, 22 -18 C 34 -16, 38 -4, 32 6 C 26 16, 12 18, 3 12 C 0 10, -1 4, 0 0 Z" fill="${color}"/>
		<path d="M0 0 C 8 -6, 18 -10, 28 -8 M0 0 C 8 -2, 20 -2, 32 2 M0 0 C 8 4, 18 8, 26 8 M0 0 C 4 -8, 6 -14, 8 -18" fill="none" stroke="${dark}" stroke-width="1.1" stroke-linecap="round" opacity="0.5"/>
		<circle cx="21" cy="-7" r="4" fill="#fff" opacity="0.14"/>
	</g>`;
}

/** 细长带状叶（葱蒜、薰衣草、鸢尾等） */
function strapLeafSvg(ctx: Ctx, x: number, y: number, rot: number, len: number, width: number, color: string, dark: string): string {
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)})"><path d="M0 0 C ${n(-width)} ${n(-len * 0.35)}, ${n(-width * 0.5)} ${n(-len * 0.8)}, 0 ${n(-len)} C ${n(width * 0.5)} ${n(-len * 0.8)}, ${n(width)} ${n(-len * 0.35)}, 0 0 Z" fill="${color}"/><path d="M0 -3 C ${n(-width * 0.2)} ${n(-len * 0.4)}, ${n(width * 0.1)} ${n(-len * 0.7)}, 0 ${n(-len + 2)}" fill="none" stroke="${dark}" stroke-width="0.9" opacity="0.4"/></g>`;
}

/** 卷须 */
function tendrilSvg(ctx: Ctx, x: number, y: number, rot: number, sc: number, color = ctx.stem): string {
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})"><path d="M0 0 C 6 -4, 12 -4, 14 2 C 16 8, 9 12, 5 8 C 2 5, 4 0, 8 -1" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" opacity="0.82"/></g>`;
}

/** 尖瓣星形花（番茄、辣椒、茄子、铁线莲等） */
function starFlowerSvg(ctx: Ctx, x: number, y: number, sc: number, rot: number, petals = 5, fill = ctx.petalFill, centerFill = '#f2c94c'): string {
	const step = 360 / petals;
	const ps = Array.from({ length: petals }, (_, i) =>
		`<path d="M0 0 C -4 -6, -4.8 -12, 0 -18 C 4.8 -12, 4 -6, 0 0 Z" transform="rotate(${n(i * step + step / 2)})" fill="${fill}" stroke="${ctx.petalStroke}" stroke-width="1.1"/>`
	).join('');
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})">${ps}<circle r="3.4" fill="${centerFill}"/><circle r="1.4" fill="${ctx.centerLight}" opacity="0.75"/></g>`;
}

function speckleDots(ctx: Ctx, points: [number, number][], r = 1.6): string {
	if (ctx.pattern !== 'speckled') return '';
	return points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${ctx.patternColor}" opacity="0.88"/>`).join('');
}

function bloom5Svg(ctx: Ctx, x: number, y: number, sc: number, rot: number): string {
	const petals = [0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-8" rx="5.6" ry="8.6" transform="rotate(${a})" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.5"/>`).join('');
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})">${petals}${speckleDots(ctx, [[-4, -8], [5, -6], [0, -13]], 1.2)}<circle r="3.8" fill="${ctx.center}"/><circle r="1.7" fill="${ctx.centerLight}" opacity="0.9"/></g>`;
}

function roseHeadSvg(ctx: Ctx, x: number, y: number, sc: number, rot: number): string {
	const petals = (count: number, len: number, wid: number, offset: number, fill: string, opacity = 1) =>
		Array.from({ length: count }, (_, i) => {
			const a = offset + (360 / count) * i;
			return `<path d="M0 0 C ${n(-wid)} ${n(-len * 0.3)}, ${n(-wid * 1.05)} ${n(-len * 0.88)}, ${n(-wid * 0.22)} ${n(-len)}, Q 0 ${n(-len * 1.04)} ${n(wid * 0.22)} ${n(-len)}, C ${n(wid * 1.05)} ${n(-len * 0.88)}, ${n(wid)} ${n(-len * 0.3)}, 0 0 Z" transform="rotate(${n(a)})" fill="${fill}" stroke="${ctx.petalStroke}" stroke-width="1.1" opacity="${opacity}"/>`;
		}).join('');
	const outer = petals(5, 15.5, 10.5, 0, ctx.petalFill);
	const mid = petals(5, 11.5, 8.4, 36, ctx.fLight, 0.97);
	const inner = petals(5, 8.2, 6.2, 18, ctx.petalFill, 0.95);
	const swirl = petals(5, 5.2, 4.1, 44, ctx.f, 0.92);
	const stamens = Array.from({ length: 7 }, (_, i) => {
		const a = (i / 7) * Math.PI * 2 + 0.3;
		const rr0 = i % 2 === 0 ? 3.2 : 2.2;
		return `<circle cx="${n(Math.cos(a) * rr0)}" cy="${n(Math.sin(a) * rr0)}" r="1.05" fill="#f6d56a" opacity="0.92"/>`;
	}).join('');
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})">
		<circle r="14.5" fill="${ctx.fDark}" opacity="0.16"/>
		${outer}
		<circle r="9" fill="${ctx.fDark}" opacity="0.12"/>
		${mid}
		${inner}
		${swirl}
		<path d="M-4 2 C -6 -4, 0 -8, 5 -5 C 10 -2, 9 6, 2 8 C -6 10, -10 2, -7 -4" fill="none" stroke="${ctx.fDark}" stroke-width="1.5" stroke-linecap="round" opacity="0.62"/>
		${stamens}
		${speckleDots(ctx, [[-6, -6], [6, -4], [0, -10], [-3, 5]], 1.15)}
	</g>`;
}

function flowerHeadSvg(ctx: Ctx, sub: string, x: number, y: number, sc: number, rot: number): string {
	const ss = ctx.pattern === 'speckled';
	const ring = (count: number, length: number, width: number, offset: number, fill: string, gap = 0, stroke = ctx.petalStroke, opacity = 1) =>
		Array.from({ length: count }, (_, i) =>
			`<ellipse cx="0" cy="${n(-(gap + length / 2))}" rx="${n(width)}" ry="${n(length / 2)}" transform="rotate(${n(offset + (360 / count) * i)})" fill="${fill}" stroke="${stroke}" stroke-width="1.15" opacity="${opacity}"/>`
		).join('');
	const pointedRing = (count: number, length: number, width: number, offset: number, fill: string, gap = 0) =>
		Array.from({ length: count }, (_, i) =>
			`<path d="M0 ${n(-gap)} C ${n(-width)} ${n(-gap - length * 0.38)}, ${n(-width * 0.72)} ${n(-gap - length * 0.84)}, 0 ${n(-gap - length)} C ${n(width * 0.72)} ${n(-gap - length * 0.84)}, ${n(width)} ${n(-gap - length * 0.38)}, 0 ${n(-gap)} Z" transform="rotate(${n(offset + (360 / count) * i)})" fill="${fill}" stroke="${ctx.petalStroke}" stroke-width="1.1"/>`
		).join('');
	const budCore = `<circle r="7.8" fill="${ctx.center}"/><circle r="4" fill="${ctx.centerLight}" opacity="0.9"/><circle r="1.8" fill="${ctx.centerDark}" opacity="0.6"/>`;
	let g = '';

	if (sub === 'sunflower') {
		g =
			ring(16, 34, 7.4, 0, ctx.petalFill) +
			ring(16, 25, 5.4, 11.25, ctx.fLight) +
			`<circle r="16.5" fill="${ctx.center}"/><circle r="11.5" fill="${ctx.centerDark}" opacity="0.72"/>` +
			Array.from({ length: 12 }, (_, i) => {
				const a = (i / 12) * Math.PI * 2;
				const r = 5 + (i % 3) * 2.6;
				return `<circle cx="${n(Math.cos(a) * r)}" cy="${n(Math.sin(a) * r)}" r="1.2" fill="${ctx.centerLight}" opacity="0.55"/>`;
			}).join('') +
			`<circle r="5" fill="${ctx.centerLight}" opacity="0.35"/>` +
			(ss ? speckleDots(ctx, [[-8, -6], [7, -8], [0, 4], [-5, 8], [9, 5]], 1.7) : '');
	} else if (sub === 'rose') {
		g = roseHeadSvg(ctx, 0, 0, 1.5, 0);
	} else if (sub === 'tulip') {
		g = `<ellipse cx="-8" cy="-15" rx="7.6" ry="17" transform="rotate(-16 -8 -15)" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.5"/><ellipse cx="8" cy="-15" rx="7.6" ry="17" transform="rotate(16 8 -15)" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.5"/><ellipse cx="0" cy="-18" rx="8.6" ry="18.5" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.5"/><path d="M0 -34 C 3 -24, 3 -10, 0 -2" fill="none" stroke="${ctx.fDark}" stroke-width="1.3" opacity="0.5"/><path d="M-5 -7 C -4 -13, -3 -18, -1 -23" fill="none" stroke="#fff" stroke-width="1.6" opacity="0.25" stroke-linecap="round"/>${ss ? speckleDots(ctx, [[-4, -12], [4, -14], [0, -22]], 1.3) : ''}`;
	} else if (sub === 'lily') {
		g =
			[0, 60, 120, 180, 240, 300].map((a) => `<path d="M0 0 C 6 -10, 8 -24, 0 -35 C -8 -24, -6 -10, 0 0 Z" transform="rotate(${a})" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.4"/>`).join('') +
			[-20, -8, 4, 16].map((dx) => `<path d="M0 0 Q ${n(dx * 0.6)} -12 ${n(dx * 0.9)} -22" fill="none" stroke="${ctx.centerDark}" stroke-width="1.2"/><circle cx="${n(dx * 0.9)}" cy="-22" r="2" fill="${ctx.center}"/>`).join('') +
			`${ss ? speckleDots(ctx, [[-9, -12], [8, -10], [0, -22]], 1.4) : ''}<circle r="3.4" fill="${ctx.center}" opacity="0.8"/>`;
	} else if (sub === 'poppy') {
		g =
			[0, 90, 180, 270].map((a, i) => `<ellipse cx="0" cy="-13" rx="15" ry="12.5" transform="rotate(${a})" fill="${i % 2 === 0 ? ctx.petalFill : ctx.fLight}" stroke="${ctx.petalStroke}" stroke-width="1.5" opacity="0.97"/>`).join('') +
			`${ss ? speckleDots(ctx, [[-6, -8], [7, -10], [0, -18]], 1.6) : ''}<circle r="6.2" fill="${ctx.centerDark}"/><circle r="4" fill="${ctx.center}"/><circle r="1.8" fill="${ctx.centerLight}" opacity="0.7"/><g fill="${ctx.centerLight}" opacity="0.85">${Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return `<circle cx="${n(Math.cos(a) * 8)}" cy="${n(Math.sin(a) * 8)}" r="1.1"/>`; }).join('')}</g>`;
	} else if (sub === 'pansy') {
		g =
			([[ -9, -11, -25], [9, -11, 25], [-15, -3, -50], [15, -3, 50], [0, -6, 0]] as [number, number, number][]).map(([cx, cy, a]) => `<ellipse cx="${cx}" cy="${cy}" rx="8.5" ry="11" transform="rotate(${a} ${cx} ${cy})" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.4"/>`).join('') +
			`<circle cx="0" cy="-6" r="3.4" fill="${ctx.center}"/><circle cx="-2.5" cy="-7.5" r="1.2" fill="${ctx.centerLight}"/><circle cx="2.5" cy="-7.5" r="1.2" fill="${ctx.centerLight}"/>`;
	} else if (sub === 'orchid') {
		g =
			[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-15" rx="4.8" ry="15" transform="rotate(${a})" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.3"/>`).join('') +
			`<path d="M-7 0 C -5 12, 5 12, 7 0 C 4 3, -4 3, -7 0 Z" fill="${ctx.a}" stroke="${ctx.petalStroke}" stroke-width="1.2"/><circle r="2.6" fill="${ctx.centerLight}"/>`;
	} else if (sub === 'bell') {
		const bell = `<path d="M-10 0 C -12 13, -8 22, 0 24 C 8 22, 12 13, 10 0 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.6"/><circle cx="0" cy="24" r="2.6" fill="${ctx.center}"/>`;
		g = `<g transform="translate(-13 0) scale(0.82)">${bell}</g><g transform="translate(13 0) scale(0.82)">${bell}</g>${bell}`;
	} else if (sub === 'spike') {
		g = ([[0, -34], [-6, -27], [6, -27], [0, -20], [-6, -13], [6, -13], [0, -6]] as [number, number][]).map(([cx, cy], i) => `<circle cx="${cx}" cy="${cy}" r="${i % 2 === 0 ? 4.4 : 3.6}" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1"/>`).join('');
	} else if (sub === 'cluster') {
		g = ([[0, 0], [-13, -6], [13, -6], [-8, -17], [8, -17], [0, -24], [-17, 6], [17, 6]] as [number, number][]).map(([cx, cy], i) => `<circle cx="${cx}" cy="${cy}" r="${i === 0 ? 7 : 6.2}" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.2"/><circle cx="${cx}" cy="${cy}" r="1.8" fill="${ctx.centerLight}" opacity="0.9"/>`).join('');
	} else if (sub === 'zinnia') {
		g =
			ring(12, 22, 6.8, 0, ctx.petalFill, 3) +
			ring(10, 15, 5.8, 18, ctx.fLight, 2) +
			ring(8, 10, 4.8, 9, ctx.petalFill, 1) +
			`<circle r="7.2" fill="${ctx.centerDark}" opacity="0.85"/><circle r="5.4" fill="${ctx.center}"/><circle r="2.4" fill="${ctx.centerLight}" opacity="0.9"/>` +
			Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return `<circle cx="${n(Math.cos(a) * 5.8)}" cy="${n(Math.sin(a) * 5.8)}" r="1.05" fill="${ctx.centerLight}" opacity="0.8"/>`; }).join('') +
			(ss ? speckleDots(ctx, [[-8, -8], [8, -6], [0, -14]], 1.3) : '');
	} else if (sub === 'dahlia') {
		g =
			pointedRing(13, 26, 7.2, 0, ctx.petalFill, 1) +
			pointedRing(11, 20, 6.2, 13, ctx.fLight, 0) +
			pointedRing(9, 15, 5.2, 6, ctx.petalFill, 0) +
			pointedRing(7, 10, 4.2, 18, ctx.fDark, 0) +
			pointedRing(5, 6, 3.2, 8, ctx.f, 0) +
			`<circle r="3.8" fill="${ctx.center}"/><circle r="1.8" fill="${ctx.centerLight}"/>`;
	} else if (sub === 'peony') {
		g =
			ring(7, 24, 11.5, 0, ctx.petalFill, 1) +
			ring(6, 17, 9, 30, ctx.fLight, 1) +
			ring(5, 11, 7, 15, ctx.petalFill, 0) +
			`<g fill="#f4d26a" opacity="0.95">${Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2; return `<circle cx="${n(Math.cos(a) * 5.4)}" cy="${n(Math.sin(a) * 5.4)}" r="1.6"/>`; }).join('')}</g><circle r="2.6" fill="#c99a2e"/>` +
			(ss ? speckleDots(ctx, [[-10, -7], [9, -9], [0, -18]], 1.3) : '');
	} else if (sub === 'marigold') {
		g =
			ring(18, 24, 6.4, 0, ctx.petalFill, 0) +
			ring(16, 19, 6, 10, ctx.fLight, 0) +
			ring(13, 14, 5.2, 6, ctx.petalFill, 0) +
			ring(10, 10, 4.6, 16, ctx.fDark, 0) +
			ring(7, 6.5, 3.8, 8, ctx.fLight, 0) +
			`<circle r="3.4" fill="${ctx.center}"/><circle r="1.6" fill="${ctx.centerLight}"/>`;
	} else if (sub === 'celosia_crest') {
		g =
			`<path d="M-22 8 C -28 -4, -21 -18, -12 -19 C -9 -26, 0 -24, 4 -28 C 11 -24, 18 -23, 22 -16 C 29 -11, 29 2, 22 9 C 16 15, 8 13, 2 17 C -5 13, -14 15, -22 8 Z" fill="${ctx.petalFill}"/>` +
			`<path d="M-16 5 C -18 -3, -12 -10, -7 -12 C -5 -18, 2 -17, 5 -20 C 10 -17, 15 -15, 17 -9 C 21 -5, 20 3, 16 7 C 11 11, 5 10, 1 13 C -4 10, -10 11, -16 5 Z" fill="${ctx.fLight}" opacity="0.72"/>` +
			`<path d="M-17 4 C -11 -2, -8 2, -3 -3 C 2 -7, 6 -2, 11 -5 C 15 -7, 18 -2, 13 3 C 8 8, 3 5, -2 9 C -7 12, -12 8, -17 4 Z" fill="none" stroke="${ctx.fDark}" stroke-width="1.4" opacity="0.5"/>` +
			`<path d="M-9 -7 C -5 -11, 0 -9, 3 -13 M0 -4 C 5 -7, 8 -4, 12 -8" fill="none" stroke="${ctx.fDark}" stroke-width="1" opacity="0.35"/>`;
	} else if (sub === 'eustoma') {
		g =
			ring(5, 19, 9.5, 0, ctx.petalFill, 0) +
			ring(5, 13, 7.2, 36, ctx.fLight, 0) +
			`<circle r="5.2" fill="${ctx.centerLight}" opacity="0.85"/><circle r="2.4" fill="${ctx.center}"/>`;
	} else if (sub === 'sweetpea') {
		g =
			`<g transform="translate(0 -3)">
				<path d="M0 6 C -13 3, -18 -10, -7 -16 C -1 -18, 8 -15, 10 -8 C 11 -1, 6 5, 0 6 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.2"/>
				<path d="M-7 0 C -19 -3, -21 9, -11 11 C -5 12, 0 8, 0 4 Z" fill="${ctx.fLight}" stroke="${ctx.petalStroke}" stroke-width="1"/>
				<path d="M7 0 C 19 -3, 21 9, 11 11 C 5 12, 0 8, 0 4 Z" fill="${ctx.fLight}" stroke="${ctx.petalStroke}" stroke-width="1"/>
				<path d="M-3 4 C -5 10, -2 15, 0 17 C 2 15, 5 10, 3 4 Z" fill="${ctx.fDark}" opacity="0.8"/>
				<circle cx="0" cy="3" r="2.2" fill="${ctx.centerLight}"/>
			</g>`;
	} else if (sub === 'dianthus') {
		const dianthusPetal = (a: number) =>
			`<g transform="rotate(${n(a)})"><path d="M0 0 C -7 -3, -8 -11, -6 -16 L -4.5 -13.5 L -3 -17 L -1.5 -13.5 L 0 -17.5 L 1.5 -13.5 L 3 -17 L 4.5 -13.5 L 6 -16 C 8 -11, 7 -3, 0 0 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1"/></g>`;
		g = [0, 72, 144, 216, 288].map(dianthusPetal).join('') + `<circle r="4.6" fill="${ctx.fDark}" opacity="0.5"/><circle r="2.8" fill="${ctx.centerLight}"/><circle r="1.3" fill="${ctx.fDark}" opacity="0.6"/>${ss ? speckleDots(ctx, [[-5, -8], [5, -7], [0, -13]], 1.2) : ''}`;
	} else if (sub === 'strawflower') {
		g =
			ring(12, 17, 5.2, 0, ctx.fDark, 1) +
			ring(11, 14, 4.8, 15, ctx.petalFill, 1) +
			ring(9, 10, 4.3, 8, ctx.fLight, 0) +
			ring(6, 6.5, 3.5, 22, ctx.f, 0) +
			`<circle r="2.6" fill="${ctx.center}"/>`;
	} else if (sub === 'globe' || sub === 'milkweed') {
		const isMilk = sub === 'milkweed';
		const pts: [number, number, number][] = [[0, 0, isMilk ? 5.4 : 5.2]];
		for (let i = 0; i < 6; i++) pts.push([Math.cos((i * Math.PI) / 3) * (isMilk ? 8 : 7.5), Math.sin((i * Math.PI) / 3) * (isMilk ? 8 : 7.5), isMilk ? 4.6 : 4.4]);
		for (let i = 0; i < 10; i++) pts.push([Math.cos((i * Math.PI) / 5) * (isMilk ? 13.5 : 13), Math.sin((i * Math.PI) / 5) * (isMilk ? 13.5 : 13), isMilk ? 4.1 : 3.9]);
		g =
			(isMilk ? '' : `<circle r="15.5" fill="${ctx.fDark}" opacity="0.38"/>`) +
			pts.map(([cx, cy, r], i) => `<g transform="translate(${n(cx)} ${n(cy)})"><circle r="${n(r * 0.45)}" fill="${i % 3 === 0 ? ctx.fLight : i % 3 === 1 ? ctx.petalFill : ctx.f}"/>${Array.from({ length: 5 }, (_, k) => `<ellipse cx="0" cy="${n(-r * 0.55)}" rx="${n(r * 0.32)}" ry="${n(r * 0.55)}" transform="rotate(${k * 72})" fill="${i % 3 === 0 ? ctx.fLight : i % 3 === 1 ? ctx.petalFill : ctx.f}"/>`).join('')}</g>`).join('') +
			`<ellipse cx="-5" cy="-6" rx="4" ry="2.4" fill="#fff" opacity="0.15"/>` +
			(ss ? speckleDots(ctx, [[-8, -5], [7, -6], [0, 7]], 1.2) : '');
	} else if (sub === 'umbel') {
		const rays = [-64, -44, -23, 0, 23, 44, 64];
		let u = `<path d="M0 10 L 0 0" stroke="${ctx.stem}" stroke-width="2" stroke-linecap="round"/>`;
		rays.forEach((a) => {
			const rad = (a * Math.PI) / 180;
			const ex = Math.sin(rad) * 24;
			const ey = -Math.cos(rad) * 18 - 1;
			u += `<path d="M0 2 Q ${n(ex * 0.5)} ${n(ey * 0.5 - 2)} ${n(ex)} ${n(ey)}" fill="none" stroke="${ctx.stem}" stroke-width="1.1" opacity="0.8"/>`;
			for (let k = 0; k < 3; k++) {
				const ox = ex + (k - 1) * 4.1;
				const oy = ey + (k % 2 === 0 ? -1.4 : 1.6);
				u += `<circle cx="${n(ox)}" cy="${n(oy)}" r="3.1" fill="${ctx.petalFill}"/><circle cx="${n(ox)}" cy="${n(oy)}" r="1.1" fill="${ctx.centerLight}"/>`;
			}
		});
		g = u + `<circle cx="0" cy="0" r="3.4" fill="${ctx.petalFill}"/><circle cx="0" cy="0" r="1.2" fill="${ctx.centerLight}"/>`;
	} else if (sub === 'trumpet') {
		g =
			ring(5, 14, 8, 0, ctx.petalFill, 2) +
			ring(5, 9, 5.8, 36, ctx.fLight, 0) +
			`<circle r="5.2" fill="${ctx.centerLight}" opacity="0.85"/><circle r="2.6" fill="${ctx.center}"/>` +
			(ss ? speckleDots(ctx, [[-5, -6], [5, -5], [0, -10]], 1.2) : '');
	} else if (sub === 'nasturtium') {
		g =
			`<path d="M3 13 C 3 20, -2 23, -5 26" fill="none" stroke="${ctx.stem}" stroke-width="2" stroke-linecap="round"/>` +
			ring(5, 14, 8.2, 0, ctx.petalFill, 1) +
			ring(5, 9, 5.6, 36, ctx.fLight, 0) +
			`<circle r="4.2" fill="${ctx.center}"/><circle r="1.8" fill="${ctx.centerLight}" opacity="0.9"/>` +
			(ss ? speckleDots(ctx, [[-5, -7], [5, -6]], 1.2) : '');
	} else if (sub === 'hibiscus') {
		g = hibiscusHeadSvg(ctx, 0, 0, 1, 0);
	} else if (sub === 'iris') {
		const falls = [60, 180, 300].map((a) => `<g transform="rotate(${a})"><path d="M0 0 C 8 4, 13 17, 2 24 C -8 17, -5 4, 0 0 Z" fill="${ctx.fLight}" stroke="${ctx.petalStroke}" stroke-width="1.2"/><path d="M0 3 Q 2 11 1 19" fill="none" stroke="#f0c64f" stroke-width="2.2" stroke-linecap="round" opacity="0.9"/></g>`).join('');
		const standards = [0, 120, 240].map((a) => `<ellipse cx="0" cy="-14" rx="7.2" ry="14" transform="rotate(${a})" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.2"/>`).join('');
		g = falls + standards + `<circle r="3.2" fill="${ctx.centerLight}"/>`;
	} else if (sub === 'columbine') {
		g =
			Array.from({ length: 5 }, (_, i) => {
				const a = i * 72;
				return `<g transform="rotate(${n(a)})"><path d="M0 0 C -7 -5, -9 -15, -3 -21 C 2 -17, 2 -14, 3 -20 C 5 -13, 7 -5, 0 0 Z" fill="${i % 2 === 0 ? ctx.petalFill : ctx.fLight}" stroke="${ctx.petalStroke}" stroke-width="1.1"/><path d="M0 -3 C 1 -9, 3 -13, 5 -17" fill="none" stroke="${ctx.fDark}" stroke-width="1.1" opacity="0.55"/></g>`;
			}).join('') + `<circle r="3.2" fill="#f4d76a"/><circle r="1.4" fill="#c99a2e"/>`;
	} else if (sub === 'trillium') {
		g =
			Array.from({ length: 3 }, (_, i) => `<ellipse cx="0" cy="-8" rx="4" ry="10" transform="rotate(${i * 120 + 60})" fill="${ctx.l}"/>`).join('') +
			ring(3, 22, 11, 0, ctx.petalFill, 1) +
			`<circle r="5.4" fill="${ctx.centerDark}"/><circle r="3.4" fill="${ctx.centerLight}"/>`;
	} else if (sub === 'geranium') {
		g =
			ring(5, 16, 9.5, 0, ctx.petalFill) +
			Array.from({ length: 5 }, (_, i) => `<path d="M0 0 L 0 -10" transform="rotate(${i * 72})" stroke="${ctx.fDark}" stroke-width="1.2" opacity="0.5"/>`).join('') +
			`<circle r="3.6" fill="${ctx.center}"/><circle r="1.6" fill="${ctx.centerLight}"/>` + (ss ? speckleDots(ctx, [[-5, -8], [5, -7], [0, -13]], 1.2) : '');
	} else if (sub === 'thistle') {
		g =
			pointedRing(18, 17, 4.4, 0, ctx.petalFill) +
			pointedRing(12, 12, 3.8, 15, ctx.fLight) +
			`<circle r="6.2" fill="${ctx.center}"/><circle r="3" fill="${ctx.centerLight}"/>`;
	} else if (sub === 'bleedingheart') {
		g = `<g transform="translate(0 4)"><path d="M0 0 C -11 -8, -15 2, -6 10 C -2 14, 0 19, 0 21 C 0 19, 2 14, 6 10 C 15 2, 11 -8, 0 0 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.2"/><path d="M0 19 C -1 14, 1 12, 0 9 C -3 12, -4 16, 0 19 Z" fill="#fff" opacity="0.85"/><circle cx="-6" cy="4" r="2" fill="#fff" opacity="0.35"/></g>`;
	} else if (sub === 'fourpetal') {
		g = ring(4, 15, 7, 0, ctx.petalFill) + `<circle r="3.6" fill="${ctx.center}"/><circle r="1.6" fill="${ctx.centerLight}"/>`;
	} else if (sub === 'fivepetal') {
		g = ring(5, 14, 8, 0, ctx.petalFill) + `<circle r="3.6" fill="${ctx.center}"/><circle r="1.6" fill="${ctx.centerLight}"/>`;
	} else if (sub === 'sixpetal') {
		g = ring(6, 16, 6.5, 0, ctx.petalFill) + `<circle r="3.2" fill="${ctx.center}"/><circle r="1.4" fill="${ctx.centerLight}"/>`;
	} else if (sub === 'cosmos') {
		g = ring(8, 22, 8, 0, ctx.petalFill, 4) + ring(8, 12, 4.8, 22.5, ctx.fLight, 2) + `<circle r="7.4" fill="${ctx.center}"/><circle r="4.2" fill="${ctx.centerLight}" opacity="0.9"/>` + (ss ? speckleDots(ctx, [[-6, -8], [6, -7], [0, -14]], 1.3) : '');
	} else if (sub === 'aster') {
		g = ring(20, 19, 3.2, 0, ctx.petalFill, 4) + ring(14, 13, 2.8, 9, ctx.fLight, 2) + `<circle r="6.4" fill="${ctx.center}"/><circle r="3.6" fill="${ctx.centerLight}" opacity="0.9"/>`;
	} else if (sub === 'coneflower') {
		g =
			ring(14, 18, 4.5, 0, ctx.petalFill, 2) +
			ring(12, 13, 3.8, 12, ctx.fLight, 1) +
			`<circle r="8.2" fill="${ctx.centerDark}"/><circle r="6" fill="${ctx.center}"/>` +
			Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return `<circle cx="${n(Math.cos(a) * 4)}" cy="${n(Math.sin(a) * 4)}" r="1.2" fill="${ctx.centerLight}" opacity="0.7"/>`; }).join('');
	} else if (sub === 'calendula') {
		g =
			ring(16, 22, 8, 0, ctx.petalFill, 1) +
			ring(12, 16, 6.5, 15, ctx.fLight, 0) +
			ring(8, 10, 5, 8, ctx.fDark, 0) +
			`<circle r="4.2" fill="${ctx.center}"/><circle r="1.8" fill="${ctx.centerLight}"/>`;
	} else if (sub === 'scabiosa') {
		g =
			ring(10, 14, 6.2, 0, ctx.petalFill, 2) +
			ring(8, 9, 4.6, 18, ctx.fLight, 1) +
			`<circle r="6.5" fill="${ctx.centerDark}"/><circle r="5" fill="${ctx.center}"/>` +
			Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return `<circle cx="${n(Math.cos(a) * 3.2)}" cy="${n(Math.sin(a) * 3.2)}" r="1" fill="${ctx.centerLight}" opacity="0.8"/>`; }).join('');
	} else if (sub === 'spiderwort') {
		g =
			ring(3, 15, 8.5, 0, ctx.petalFill) +
			[0, 120, 240].map((a) => `<path d="M0 0 Q ${n(Math.sin((a * Math.PI) / 180) * 8)} ${n(-Math.cos((a * Math.PI) / 180) * 8)} ${n(Math.sin((a * Math.PI) / 180) * 12)} ${n(-Math.cos((a * Math.PI) / 180) * 12)}" fill="none" stroke="${ctx.centerDark}" stroke-width="1.4"/><circle cx="${n(Math.sin((a * Math.PI) / 180) * 12)}" cy="${n(-Math.cos((a * Math.PI) / 180) * 12)}" r="1.8" fill="#f4d76a"/>`).join('') +
			`<circle r="2.6" fill="${ctx.center}"/>`;
	} else if (sub === 'hydrangea') {
		const pts: [number, number, number][] = [[0, -6, 1], [-13, -9, 0.92], [13, -8, 0.94], [-8, -19, 0.86], [9, -18, 0.88], [0, 3, 0.9], [-17, 3, 0.8], [17, 2, 0.82]];
		g = pts.map(([cx, cy, s]) =>
			`<g transform="translate(${cx} ${cy}) scale(${s})">${[0, 90, 180, 270].map((a) => `<ellipse cx="0" cy="-5" rx="4.2" ry="5" transform="rotate(${a + 45})" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="0.9"/>`).join('')}<circle r="2.2" fill="${ctx.centerLight}"/></g>`
		).join('');
	} else {
		g =
			ring(12, 16, 5.2, 0, ctx.petalFill, 3) +
			ring(10, 10, 4.2, 18, ctx.fLight, 1) +
			`${ss ? speckleDots(ctx, [[-6, -6], [6, -7], [0, -14]], 1.3) : ''}${budCore}`;
	}
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})">${g}</g>`;
}

function budSvg(ctx: Ctx, x: number, y: number, sc: number, rot = 0, color?: string): string {
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})"><path d="M0 8 C -8 2, -7 -9, 0 -16 C 7 -9, 8 2, 0 8 Z" fill="${color ?? ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.4"/><path d="M0 8 C -6 11, -10 6, -6 2 M0 8 C 6 11, 10 6, 6 2" fill="none" stroke="${ctx.lDark}" stroke-width="2" stroke-linecap="round"/>${ctx.pattern === 'speckled' ? `<circle cx="-2" cy="-4" r="1.2" fill="${ctx.patternColor}"/>` : ''}</g>`;
}

interface FruitOpts { calyx?: boolean; stem?: boolean; highlight?: boolean; pod?: boolean; }

function fruitSvg(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot: number, o: FruitOpts = {}): string {
	const calyx = o.calyx ? `<path d="M0 ${n(-ry + 1)} L -5 ${n(-ry - 2)} L -2 ${n(-ry + 3)} L 0 ${n(-ry - 5)} L 2 ${n(-ry + 3)} L 5 ${n(-ry - 2)} Z" fill="${ctx.lDark}"/>` : '';
	const stem = o.stem ? `<path d="M0 ${n(-ry)} C 1 ${n(-ry - 5)}, 3 ${n(-ry - 8)}, 4 ${n(-ry - 10)}" fill="none" stroke="${ctx.stem}" stroke-width="2.4" stroke-linecap="round"/>` : '';
	const hi = o.highlight === false ? '' : `<ellipse cx="${n(-rx * 0.3)}" cy="${n(-ry * 0.36)}" rx="${n(rx * 0.28)}" ry="${n(ry * 0.2)}" fill="#ffffff" opacity="0.3"/>`;
	const sp = ctx.pattern === 'speckled' ? `<circle cx="${n(-rx * 0.3)}" r="${n(Math.max(1, rx * 0.13))}" fill="${ctx.patternColor}"/><circle cx="${n(rx * 0.25)}" cy="${n(-ry * 0.3)}" r="${n(Math.max(1, rx * 0.12))}" fill="${ctx.patternColor}"/><circle cx="${n(rx * 0.2)}" cy="${n(ry * 0.35)}" r="${n(Math.max(1, rx * 0.11))}" fill="${ctx.patternColor}"/>` : '';
	const pod = o.pod ? `<path d="M0 ${n(-ry * 0.65)} C ${n(rx * 0.35)} ${n(-ry * 0.2)}, ${n(rx * 0.35)} ${n(ry * 0.2)}, 0 ${n(ry * 0.65)}" fill="none" stroke="${ctx.aDark}" stroke-width="1.2" opacity="0.45"/>` : '';
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)})">${stem}<ellipse rx="${n(rx)}" ry="${n(ry)}" fill="${ctx.fruitFill}" stroke="${ctx.fruitStroke}" stroke-width="1.5"/>${pod}${hi}${sp}${calyx}</g>`;
}

function sparkleSvg(ctx: Ctx, x: number, y: number, sc: number, color = '#fff4cc'): string {
	return `<g class="${ctx.animate ? 'anim-sparkle' : ''}" style="transform-origin:${n(x)}px ${n(y)}px"><path d="M0 -8 Q1 -1 8 0 Q1 1 0 8 Q-1 1 -8 0 Q-1 -1 0 -8 Z" transform="translate(${n(x)} ${n(y)}) scale(${n(sc)})" fill="${color}" opacity="0.9"/></g>`;
}

/* ------------------------------ 种子、嫩芽与入口 ------------------------------ */

function renderSeed(ctx: Ctx): string {
	return `<g class="${ctx.animate ? 'anim-sway-soft' : ''}" style="transform-origin:100px 200px"><ellipse cx="84" cy="190" rx="7" ry="4.8" transform="rotate(-20 84 190)" fill="#b08a60"/><ellipse cx="82" cy="188.5" rx="2.4" ry="1.3" transform="rotate(-20 84 190)" fill="#e3cda9" opacity="0.7"/><ellipse cx="112" cy="189" rx="6.4" ry="4.4" transform="rotate(24 112 189)" fill="#a9855b"/><ellipse cx="99" cy="193" rx="6.8" ry="4.8" transform="rotate(-6 99 193)" fill="#9c7a52"/><path d="M100 192 Q100 183 106 179" fill="none" stroke="${ctx.l}" stroke-width="2.6" stroke-linecap="round"/><path d="M106 179 C 102 174, 95 175, 93 180 C 98 183, 104 183, 106 179 Z" fill="${ctx.l}"/></g>`;
}

function renderSprout(ctx: Ctx): string {
	const big = ctx.visual.h === 'l' || ctx.visual.h === 't';
	const extra = big ? `<g transform="translate(100 181)">${leafSvg(ctx, 0, 0, 210, 0.5, ctx.lLight, ctx.d)}${leafSvg(ctx, 0, 0, -30, 0.5, ctx.lLight, ctx.d)}</g>` : '';
	return `<g class="${ctx.animate ? 'anim-sway-soft' : ''}" style="transform-origin:100px 200px"><ellipse cx="100" cy="193" rx="8" ry="4.6" fill="#9c7a52" opacity="0.9"/><path d="M100 194 C 100 184, 99 176, 100 168" fill="none" stroke="${ctx.stem}" stroke-width="3.4" stroke-linecap="round"/>${leafSvg(ctx, 100, 170, 204, 0.78, ctx.l, ctx.d)}${leafSvg(ctx, 100, 170, -24, 0.78, ctx.l, ctx.d)}${extra}<circle cx="100" cy="164" r="2.2" fill="${ctx.lLight}"/></g>`;
}

export function renderPlant(visual: SpeciesVisual, opts: PlantRenderOptions = {}): string {
	const ctx = createCtx(visual, opts);
	let inner = '';
	if (ctx.rank === 0) inner = renderSeed(ctx);
	else if (ctx.rank === 1) inner = renderSprout(ctx);
	else {
		switch (visual.arch) {
			case 'tree': inner = renderTree(ctx); break;
			case 'bush': inner = renderBush(ctx); break;
			case 'vine': inner = renderVine(ctx); break;
			case 'groundvine': inner = renderGroundvine(ctx); break;
			case 'rosette': inner = renderRosette(ctx); break;
			case 'stalk': inner = renderStalk(ctx); break;
			case 'tuft': inner = renderTuft(ctx); break;
			case 'microgreen': inner = renderMicrogreen(ctx); break;
			case 'flower': inner = renderFlower(ctx); break;
			case 'rose': inner = renderRose(ctx); break;
			case 'grass': inner = renderGrass(ctx); break;
			case 'groundcover': inner = renderGroundcover(ctx); break;
			case 'houseplant': inner = renderHouseplant(ctx); break;
			case 'succulent': inner = renderSucculent(ctx); break;
			case 'tropical': inner = renderTropical(ctx); break;
			case 'shrub': inner = renderShrub(ctx); break;
			default: inner = renderBush(ctx);
		}
		inner = `<g class="${ctx.animate ? 'anim-sway' : ''}" style="transform-origin:100px 202px"><g transform="translate(100 200) scale(${n(ctx.scale)}) translate(-100 -200)">${inner}</g></g>`;
	}
	const shadow = ctx.showShadow ? `<ellipse cx="100" cy="197" rx="${ctx.rank <= 1 ? 28 : 56}" ry="${ctx.rank <= 1 ? 4.5 : 9}" fill="#2d3a2f" opacity="0.1"/>` : '';
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 210" role="img" aria-label="${escAttr(opts.label ?? '植物')}" style="width:100%;height:100%;display:block;overflow:visible"><defs>${gradientDefs(ctx)}</defs>${shadow}${inner}</svg>`;
}

/* ------------------------------ 乔木 ------------------------------ */

function renderTree(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 31);
	const sub = ctx.visual.sub;
	let s = `<path d="M68 196 Q 64 187 58 183 M78 197 Q 76 189 72 185 M132 196 Q 136 187 142 183" fill="none" stroke="${ctx.l}" stroke-width="2.4" stroke-linecap="round" opacity="0.75"/>`;
	s += `<path d="M83 197 C 89 174, 88 152, 94 128 L 106 128 C 112 152, 111 176, 117 197 Z" fill="${ctx.bark}"/><path d="M106 148 C 112 172, 113 184, 117 197 L 109 197 C 106 178, 103 160, 101 144 Z" fill="${ctx.barkDark}" opacity="0.45"/><path d="M100 132 C 100 122, 100 114, 100 104 M100 142 C 86 132, 78 122, 72 110 M100 138 C 114 128, 122 120, 130 106" fill="none" stroke="${ctx.barkDark}" stroke-width="5" stroke-linecap="round"/><ellipse cx="100" cy="127" rx="10" ry="4" fill="${ctx.barkDark}" opacity="0.35"/>`;
	const base: [number, number, number][] = [[100, 90, 44], [72, 104, 29], [128, 102, 30], [86, 71, 27], [114, 69, 26], [99, 118, 26]];
	const blobs = base.map(([x, y, rad]) => ({ x: x + rr(r, -4, 4), y: y + rr(r, -3, 3), rad: rad + rr(r, -2, 2) }));
	if (ctx.winterBare) {
		for (const b of blobs) {
			s += `<path d="M100 128 Q ${n((100 + b.x) / 2)} ${n((128 + b.y) / 2 - 8)} ${n(b.x)} ${n(b.y)}" fill="none" stroke="${ctx.barkDark}" stroke-width="3" stroke-linecap="round" opacity="0.85"/><ellipse cx="${n(b.x)}" cy="${n(b.y - 2)}" rx="14" ry="7" fill="${ctx.snow}" opacity="0.95"/><path d="M${n(b.x - 14)} ${n(b.y - 2)} Q ${n(b.x)} ${n(b.y + 4)} ${n(b.x + 14)} ${n(b.y - 2)}" fill="none" stroke="#dbe7ea" stroke-width="2" opacity="0.8"/>`;
		}
	} else {
		const cols = [ctx.canopyD, ctx.canopyL, ctx.canopyL, ctx.canopyL, ctx.canopyLight, ctx.canopyD];
		blobs.forEach((b, i) => s += `<circle cx="${n(b.x)}" cy="${n(b.y)}" r="${n(b.rad)}" fill="${cols[i]}"/>`);
		s += `<ellipse cx="${n(blobs[3].x - 6)}" cy="${n(blobs[3].y - 6)}" rx="${n(blobs[3].rad * 0.5)}" ry="${n(blobs[3].rad * 0.36)}" fill="${ctx.canopyLight}" opacity="0.55"/><ellipse cx="${n(blobs[4].x + 4)}" cy="${n(blobs[4].y - 3)}" rx="${n(blobs[4].rad * 0.42)}" ry="${n(blobs[4].rad * 0.3)}" fill="${ctx.canopyLight}" opacity="0.45"/>`;
		// 树冠内部叶簇与斑驳光影，避免只看到几个大圆球
		const clumps: [number, number, number][] = [[84, 86, 11], [112, 80, 12], [96, 64, 9], [70, 108, 8], [128, 104, 8], [100, 108, 10], [86, 96, 7], [114, 96, 8], [100, 80, 7]];
		clumps.forEach(([x, y, rad], i) => {
			s += `<ellipse cx="${n(x + rr(r, -3, 3))}" cy="${n(y + rr(r, -3, 3))}" rx="${n(rad)}" ry="${n(rad * 0.72)}" fill="${i % 3 === 0 ? ctx.canopyLight : i % 3 === 1 ? ctx.canopyL : ctx.canopyD}" opacity="${i % 3 === 0 ? 0.55 : 0.42}"/>`;
		});
		[[64, 108, 198, 0.62, 0], [136, 106, -22, 0.62, 1], [76, 82, 208, 0.56, 0], [124, 78, -32, 0.56, 1], [92, 62, 226, 0.5, 0], [108, 62, -40, 0.5, 1], [100, 132, 250, 0.5, 1]].forEach(([x, y, rot, sc, ci]) => {
			s += leafSvg(ctx, x + rr(r, -2, 2), y + rr(r, -2, 2), rot + rr(r, -5, 5), sc, ci === 0 ? ctx.canopyL : ctx.canopyLight, ctx.canopyD);
		});
		// 树干高光与纹理
		s += `<path d="M90 190 C 92 170, 92 152, 96 134" fill="none" stroke="#ffffff" stroke-width="1.6" opacity="0.14" stroke-linecap="round"/><path d="M96 190 C 98 172, 99 158, 101 146 M104 188 C 105 172, 106 160, 105 148" fill="none" stroke="${ctx.barkDark}" stroke-width="1" opacity="0.35" stroke-linecap="round"/>`;
	}
	const blooms: [number, number, number][] = [[74, 92, 0.62], [98, 68, 0.68], [124, 88, 0.6], [86, 112, 0.55], [116, 112, 0.58], [102, 96, 0.55]];
	const fruits: [number, number, number][] = [[76, 100, 0.95], [99, 78, 1], [122, 96, 0.9], [88, 118, 0.85], [112, 120, 0.88], [101, 100, 0.8]];
	if (sub === 'fruit_tree') {
		if (ctx.showBloom) {
			blooms.slice(0, 4).forEach(([x, y, sc]) => s += bloom5Svg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), sc * 0.85, rr(r, -15, 15)));
			fruits.slice(0, ctx.rank === 5 ? 7 : 5).forEach(([x, y, sc], i) => {
				const pear = (ctx.visual.seed + i) % 3 === 0;
				s += fruitSvg(ctx, x, y + 2, (pear ? 5.6 : 6.6) * sc, (pear ? 7.8 : 6.6) * sc, pear ? 0 : rr(r, -12, 12), { stem: true, highlight: true });
			});
		} else if (ctx.showBuds) blooms.slice(0, 4).forEach(([x, y, sc]) => s += budSvg(ctx, x, y, sc * 0.85, rr(r, -12, 12), ctx.fLight));
	} else if (sub === 'nut_tree') {
		if (ctx.showBloom) {
			fruits.slice(0, ctx.rank === 5 ? 7 : 5).forEach(([x, y, sc]) => s += fruitSvg(ctx, x, y + 4, 5.4 * sc, 6.2 * sc, rr(r, -10, 10), { calyx: true }));
			s += `<path d="M72 98 q -4 8 0 15 M124 92 q 4 8 1 14 M98 72 q -3 7 0 13" fill="none" stroke="${ctx.center}" stroke-width="2.4" stroke-linecap="round" opacity="0.75"/>`;
		} else if (ctx.showBuds) s += `<path d="M72 104 q -4 8 0 15 M124 98 q 4 8 1 14 M98 78 q -3 7 0 13" fill="none" stroke="${ctx.center}" stroke-width="2.6" stroke-linecap="round" opacity="0.8"/>`;
	} else if (sub === 'ornamental_tree' && ctx.visual.role === 'flower') {
		if (ctx.showBloom) blooms.forEach(([x, y, sc], i) => {
			s += bloom5Svg(ctx, x + rr(r, -4, 4), y + rr(r, -4, 4), sc * (ctx.rank === 5 ? 1.05 : 0.95), rr(r, -20, 20));
			if (i % 2 === 0) s += budSvg(ctx, x + 6, y + 10, 0.45, 15, ctx.fLight);
		});
		else if (ctx.showBuds) blooms.slice(0, 5).forEach(([x, y, sc]) => s += budSvg(ctx, x, y, sc * 0.9, rr(r, -10, 10), ctx.fLight));
	} else if (sub === 'ornamental_tree') {
		if (ctx.showBloom && ctx.visual.role === 'leaf') blooms.slice(0, 3).forEach(([x, y, sc]) => s += bloom5Svg(ctx, x, y, sc * 0.55, rr(r, -15, 15)));
	} else if (ctx.showBloom) {
		blooms.slice(0, 4).forEach(([x, y]) => s += `<circle cx="${n(x + rr(r, -4, 4))}" cy="${n(y + rr(r, -4, 4))}" r="3.2" fill="${ctx.center}" opacity="0.65"/>`);
	}
	if (ctx.rank === 5) s += sparkleSvg(ctx, 62, 84, 0.8) + sparkleSvg(ctx, 138, 74, 0.65);
	return s;
}

/* ------------------------------ 灌木 / 丛生草本 ------------------------------ */

function renderBush(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 17);
	const sub = ctx.visual.sub;
	let s = '';
	if (sub === 'herb_spike') {
		// 薰衣草、迷迭香、百里香、牛至等：窄叶小灌木 + 穗状小花
		s += `<path d="M100 195 C 98 170, 102 142, 100 108 M100 170 C 84 158, 74 144, 66 126 M100 158 C 116 146, 127 132, 134 114 M100 144 C 90 132, 84 120, 84 108" fill="none" stroke="${ctx.d}" stroke-width="3.4" stroke-linecap="round"/>`;
		for (let i = 0; i < 12; i++) {
			const side = i % 2 === 0 ? -1 : 1;
			const yy = 176 - i * 6;
			s += strapLeafSvg(ctx, 100 + side * (3 + i * 0.8), yy, side * (36 + (i % 3) * 7) + rr(r, -6, 6), rr(r, 20, 32), rr(r, 1.5, 2.1), i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
		}
		const spikes: [number, number, number][] = [[74, 88, 0.84], [100, 56, 0.96], [126, 84, 0.86], [88, 104, 0.7]];
		spikes.forEach(([x, topY, sc]) => {
			s += `<path d="M100 174 C 100 146, ${n((x + 100) / 2)} ${n(topY + 38)}, ${n(x)} ${n(topY + 12)}" fill="none" stroke="${ctx.stem}" stroke-width="2.2" stroke-linecap="round"/>`;
			if (ctx.rank === 3) {
				for (let i = 0; i < 4; i++) s += budSvg(ctx, x + (i % 2 === 0 ? -2 : 2) * sc, topY + 8 + i * 6 * sc, 0.34 * sc, 0, ctx.fLight);
			} else if (ctx.showBloom) {
				for (let i = 0; i < 9; i++) {
					const yy = topY + 5 + i * 4.6 * sc;
					const xx = x + (i % 2 === 0 ? -1.6 : 1.6) * sc + rr(r, -0.6, 0.6);
					s += spikeFloretSvg(ctx, 'lavender', xx, yy, sc * 0.7, rr(r, -8, 8));
				}
				s += `<ellipse cx="${n(x)}" cy="${n(topY + 1)}" rx="${n(1.8 * sc)}" ry="${n(3.2 * sc)}" fill="${ctx.fLight}"/>`;
			}
		});
		if (ctx.rank === 5) s += sparkleSvg(ctx, 64, 104, 0.75) + sparkleSvg(ctx, 136, 92, 0.6);
		return s;
	}
	if (sub === 'herb_feathery') {
		// 欧芹、香菜、莳萝、茴香等：羽状细裂叶 + 伞形花序
		s += `<path d="M100 195 C 98 170, 102 142, 100 108 M100 170 C 84 158, 74 146, 66 128 M100 158 C 116 148, 127 136, 133 118 M100 144 C 91 132, 85 120, 88 104" fill="none" stroke="${ctx.d}" stroke-width="4" stroke-linecap="round"/>`;
		[[78, 176, 200, 0.78], [122, 166, -20, 0.78], [68, 152, 208, 0.7], [132, 142, -28, 0.7], [84, 132, 202, 0.62], [116, 120, -24, 0.62], [96, 102, 220, 0.55]].forEach(([x, y, rot, sc], i) => {
			s += featheryLeafSvg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), rot + rr(r, -6, 6), sc, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
		});
		const umbels: [number, number, number][] = [[78, 108, 0.46], [118, 98, 0.46], [100, 76, 0.52], [68, 132, 0.38], [132, 124, 0.38]];
		if (ctx.rank === 3) {
			umbels.slice(0, 4).forEach(([x, y, sc]) => (s += budSvg(ctx, x, y, sc * 1.1, rr(r, -12, 12), ctx.fLight)));
		} else if (ctx.showBloom) {
			umbels.forEach(([x, y, sc], i) => {
				if (i >= 4 && ctx.rank < 5) return;
				s += flowerHeadSvg(ctx, 'umbel', x + rr(r, -2, 2), y + rr(r, -2, 2), sc * 1.45, rr(r, -8, 8));
			});
		}
		if (ctx.rank === 5) s += sparkleSvg(ctx, 64, 104, 0.75) + sparkleSvg(ctx, 136, 92, 0.6);
		return s;
	}
	if (sub === 'bramble') s += `<path d="M92 194 C 70 172, 58 146, 62 120 M108 194 C 132 174, 146 150, 144 124" fill="none" stroke="${ctx.d}" stroke-width="3.6" stroke-linecap="round"/>`;
	s += `<path d="M100 195 C 98 170, 102 142, 100 108 M100 170 C 84 158, 74 146, 66 128 M100 158 C 116 148, 127 136, 133 118 M100 144 C 91 132, 85 120, 88 104" fill="none" stroke="${ctx.d}" stroke-width="4.4" stroke-linecap="round"/><path d="M100 195 C 100 176, 100 164, 100 152" fill="none" stroke="${ctx.lDark}" stroke-width="5" stroke-linecap="round" opacity="0.45"/>`;
	const leafSpots: [number, number, number][] = [[80, 172, 206], [120, 166, -26], [69, 150, 214], [129, 142, -34], [84, 124, 202], [119, 116, -22], [91, 99, 210], [112, 92, -38], [100, 150, 235]];
	const leafScale = sub === 'herb_spike' || sub === 'herb_feathery' ? 0.58 : 0.72;
	const colors = [ctx.l, ctx.lDark, ctx.lLight];
	leafSpots.forEach(([x, y, rot], i) => s += leafSvg(ctx, x + rr(r, -4, 4), y + rr(r, -4, 4), rot + rr(r, -8, 8), rr(r, leafScale * 0.88, leafScale * 1.12), colors[i % 3], ctx.d));
	if (sub === 'herb_feathery') for (let i = 0; i < 5; i++) s += leafSvg(ctx, rr(r, 78, 122), rr(r, 104, 142), rr(r, -60, 60) - 90, rr(r, 0.36, 0.48), ctx.lLight, ctx.d);
	const blooms: [number, number, number][] = [[76, 116, 0.64], [123, 108, 0.62], [99, 78, 0.72], [65, 134, 0.52], [135, 126, 0.52], [88, 92, 0.5]];
	if (ctx.rank === 3) {
		blooms.slice(0, 4).forEach(([x, y, sc]) => s += budSvg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), sc * 0.85, rr(r, -14, 14), ctx.fLight));
	} else if (ctx.showBloom) {
		if (sub === 'pepper') {
			([[80, 138, 8.5, 15, -12], [121, 126, 9, 16, 12], [100, 106, 7.5, 13, 2], [64, 122, 7, 12, -20]] as [number, number, number, number, number][]).slice(0, ctx.rank === 5 ? 4 : 3).forEach(([x, y, rx, ry, rot]) => s += fruitSvg(ctx, x, y, rx, ry, rot, { calyx: true, stem: true }));
			s += starFlowerSvg(ctx, 72, 154, 0.58, 0) + starFlowerSvg(ctx, 128, 146, 0.56, 15);
		} else if (sub === 'eggplant') {
			([[82, 140, 11.5, 16, -10], [119, 124, 12.5, 17, 10], [100, 104, 10, 14, 2]] as [number, number, number, number, number][]).slice(0, ctx.rank === 5 ? 3 : 2).forEach(([x, y, rx, ry, rot]) => s += fruitSvg(ctx, x, y, rx, ry, rot, { calyx: true, stem: true }));
			s += starFlowerSvg(ctx, 66, 148, 0.62, 0) + starFlowerSvg(ctx, 132, 140, 0.6, 12);
		} else if (sub === 'bean_bush' || sub === 'pea_bush') {
			const p = sub === 'pea_bush';
			([[78, 146, p ? 5.4 : 4.6, p ? 11.5 : 15, -14], [122, 134, p ? 5.2 : 4.6, p ? 12 : 15.5, 16], [92, 116, p ? 5 : 4.2, p ? 11 : 14, -8], [114, 106, p ? 4.8 : 4.2, p ? 10.5 : 13.5, 10]] as [number, number, number, number, number][]).slice(0, ctx.rank === 5 ? 4 : 3).forEach(([x, y, rx, ry, rot]) => s += fruitSvg(ctx, x, y, rx, ry, rot, { pod: true, highlight: true, stem: true }));
			s += flowerHeadSvg(ctx, 'sweetpea', 70, 160, 0.48, -6) + flowerHeadSvg(ctx, 'sweetpea', 130, 152, 0.48, 8);
		} else if (sub === 'berry_bush' || sub === 'bramble') {
			([[72, 140], [86, 128], [100, 136], [114, 122], [128, 138], [78, 112], [92, 104], [110, 100], [126, 112], [100, 88]] as [number, number][]).slice(0, ctx.rank === 5 ? 10 : 7).forEach(([x, y]) => s += fruitSvg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), 5.1, 5.1, 0, { highlight: true }));
			s += flowerHeadSvg(ctx, 'fivepetal', 68, 152, 0.55, 0) + flowerHeadSvg(ctx, 'fivepetal', 133, 146, 0.55, 10);
		} else if (sub === 'herb_daisy') {
			([[76, 112, 0.68], [122, 104, 0.66], [100, 82, 0.78], [86, 92, 0.52]] as [number, number, number][]).forEach(([x, y, sc]) => s += flowerHeadSvg(ctx, 'daisy', x, y, sc * 1.12, rr(r, 0, 72)));
		} else if (sub === 'herb_feathery') {
			([[78, 108, 0.42], [118, 98, 0.42], [100, 78, 0.48], [68, 132, 0.35], [132, 124, 0.35]] as [number, number, number][]).forEach(([x, y, sc]) => s += flowerHeadSvg(ctx, 'umbel', x, y, sc * 1.35, rr(r, 0, 72)));
		} else if (sub === 'herb_leafy' || sub === 'generic') {
			blooms.slice(0, ctx.rank === 5 ? 6 : 4).forEach(([x, y, sc]) => s += flowerHeadSvg(ctx, 'cluster', x, y, sc * 0.5, rr(r, 0, 72)));
		} else {
			blooms.slice(0, 5).forEach(([x, y, sc]) => s += flowerHeadSvg(ctx, 'fivepetal', x, y, sc * 0.9, rr(r, 0, 72)));
		}
		if (sub === 'bramble') s += leafSvg(ctx, 56, 126, 200, 0.52, ctx.lLight, ctx.d) + leafSvg(ctx, 146, 130, -20, 0.52, ctx.lLight, ctx.d);
	}
	if (ctx.rank === 5) s += sparkleSvg(ctx, 64, 104, 0.75) + sparkleSvg(ctx, 136, 92, 0.6);
	return s;
}

/* ------------------------------ 攀援藤本 ------------------------------ */

function renderVine(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 19);
	const sub = ctx.visual.sub;
	const trellisOpacity = sub === 'clematis' ? '0.55' : '0.9';
	let s = `<g opacity="${trellisOpacity}"><path d="M68 196 L 68 58 M132 196 L 132 58" stroke="#c9ad84" stroke-width="3.6" stroke-linecap="round"/><path d="M64 158 L 136 158 M64 120 L 136 120 M64 82 L 136 82" stroke="#c9ad84" stroke-width="3" stroke-linecap="round" opacity="0.85"/><path d="M68 58 L 55 48 M68 58 L 82 50 M132 58 L 118 50 M132 58 L 145 48" stroke="#c9ad84" stroke-width="2.4" stroke-linecap="round" opacity="0.7"/></g>`;
	s += `<path d="M100 195 C 92 172, 108 152, 100 128 C 94 108, 106 88, 100 62" fill="none" stroke="${ctx.d}" stroke-width="4.2" stroke-linecap="round"/><path d="M101 154 C 84 146, 76 132, 74 116 M100 130 C 116 122, 124 110, 128 96 M100 106 C 86 98, 80 88, 80 78" fill="none" stroke="${ctx.stem}" stroke-width="3" stroke-linecap="round"/>`;
	const buds: [number, number, number][] = [[76, 140, 0.62], [124, 124, 0.62], [88, 100, 0.58], [116, 86, 0.6], [100, 72, 0.62]];

	if (sub === 'tomato') {
		// 番茄：羽状复叶、黄色星形花、带萼片的果穗
		const leafSpots: [number, number, number][] = [[80, 176, 202], [120, 166, -22], [78, 150, 208], [124, 138, -28], [82, 122, 200], [122, 108, -26], [88, 92, 202], [114, 80, -30]];
		leafSpots.forEach(([x, y, rot], i) => {
			s += compoundLeafSvg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), rot + rr(r, -6, 6), rr(r, 0.62, 0.76), i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d, 2);
		});
		if (ctx.rank === 3) {
			buds.forEach(([x, y, sc]) => (s += budSvg(ctx, x, y, sc, rr(r, -12, 12), ctx.fLight)));
		} else if (ctx.showBloom) {
			([[84, 148, 11, 10.2, -8], [118, 132, 12, 11, 6], [86, 114, 9.8, 9.4, -6], [114, 98, 10.6, 9.8, 8], [100, 82, 8.8, 8.6, 0]] as [number, number, number, number, number][]).slice(0, ctx.rank === 5 ? 5 : 4).forEach(([x, y, rx, ry, rot]) => {
				s += fruitSvg(ctx, x, y, rx, ry, rot, { calyx: true, stem: true });
			});
			s += starFlowerSvg(ctx, 72, 158, 0.6, 0) + starFlowerSvg(ctx, 130, 148, 0.58, 15) + starFlowerSvg(ctx, 98, 66, 0.52, 0);
		}
	} else if (sub === 'cucumber') {
		// 黄瓜：掌状裂叶、卷须、黄色五瓣花与细长果实
		const leafSpots: [number, number, number, number][] = [[80, 174, 204, 0.86], [120, 164, -24, 0.86], [78, 148, 212, 0.78], [124, 136, -30, 0.78], [84, 120, 202, 0.7], [120, 106, -26, 0.7], [92, 86, 204, 0.62]];
		leafSpots.forEach(([x, y, rot, sc], i) => {
			s += lobedLeafSvg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), rot + rr(r, -6, 6), sc, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
		});
		s += tendrilSvg(ctx, 90, 154, 30, 0.85) + tendrilSvg(ctx, 118, 116, -35, 0.82) + tendrilSvg(ctx, 86, 100, 28, 0.72);
		if (ctx.rank === 3) {
			buds.forEach(([x, y, sc]) => (s += budSvg(ctx, x, y, sc, rr(r, -12, 12), ctx.fLight)));
		} else if (ctx.showBloom) {
			([[88, 148, 8.2, 23, -10], [116, 130, 8.4, 22, 12], [100, 104, 7, 18, 4]] as [number, number, number, number, number][]).slice(0, ctx.rank === 5 ? 3 : 2).forEach(([x, y, rx, ry, rot]) => {
				s += fruitSvg(ctx, x, y, rx, ry, rot, { highlight: true, stem: true });
			});
			s += bloom5Svg(ctx, 70, 152, 0.62, 0) + bloom5Svg(ctx, 130, 140, 0.6, 12);
		}
	} else if (sub === 'bean' || sub === 'pea') {
		// 豆类：羽状复叶与蝶形花
		const p = sub === 'pea';
		const leafSpots: [number, number, number][] = [[80, 176, 202], [120, 166, -22], [78, 150, 208], [124, 136, -28], [84, 120, 200], [120, 106, -26], [90, 90, 202], [112, 78, -30]];
		leafSpots.forEach(([x, y, rot], i) => {
			s += compoundLeafSvg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), rot + rr(r, -6, 6), p ? rr(r, 0.52, 0.6) : rr(r, 0.62, 0.7), i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d, 2);
		});
		s += tendrilSvg(ctx, 86, 148, 28, 0.9) + tendrilSvg(ctx, 118, 124, -34, 0.86) + tendrilSvg(ctx, 92, 96, 30, 0.8);
		if (ctx.rank === 3) {
			buds.forEach(([x, y, sc]) => (s += budSvg(ctx, x, y, sc, rr(r, -12, 12), ctx.fLight)));
		} else if (ctx.showBloom) {
			([[82, 142, p ? 5.8 : 5.2, p ? 13 : 16, -14], [120, 126, p ? 5.6 : 5, p ? 13 : 16.5, 14], [86, 108, p ? 5.2 : 4.6, p ? 12 : 15, -6], [114, 94, p ? 5 : 4.6, p ? 11.5 : 14.5, 10], [100, 76, p ? 4.8 : 4.4, p ? 11 : 13.5, 0]] as [number, number, number, number, number][]).slice(0, ctx.rank === 5 ? 5 : 4).forEach(([x, y, rx, ry, rot]) => {
				s += fruitSvg(ctx, x, y, rx, ry, rot, { pod: true, highlight: true, stem: true });
			});
			s += flowerHeadSvg(ctx, 'sweetpea', 72, 158, 0.5, -8) + flowerHeadSvg(ctx, 'sweetpea', 128, 144, 0.5, 10) + flowerHeadSvg(ctx, 'sweetpea', 98, 68, 0.45, 0);
		}
	} else if (sub === 'clematis') {
		// 铁线莲：对生复叶、卷须与六瓣大花
		const leafSpots: [number, number, number][] = [[80, 174, 202], [120, 164, -22], [78, 146, 208], [124, 132, -28], [86, 114, 200], [118, 100, -26]];
		leafSpots.forEach(([x, y, rot], i) => {
			s += compoundLeafSvg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), rot + rr(r, -6, 6), rr(r, 0.58, 0.7), i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d, 2);
		});
		s += tendrilSvg(ctx, 88, 150, 32, 0.95) + tendrilSvg(ctx, 118, 118, -36, 0.9);
		if (ctx.rank === 3) {
			buds.forEach(([x, y, sc]) => (s += budSvg(ctx, x, y, sc, rr(r, -12, 12), ctx.fLight)));
		} else if (ctx.showBloom) {
			([[74, 134, 0.86, -10], [126, 118, 0.9, 8], [86, 96, 0.78, -6], [114, 78, 0.82, 10], [100, 62, 0.7, 0]] as [number, number, number, number][]).slice(0, ctx.rank === 5 ? 5 : 4).forEach(([x, y, sc, rot]) => {
				s += flowerHeadSvg(ctx, 'sixpetal', x, y, sc, rot + rr(r, -8, 8));
			});
		}
	} else {
		const leafSpots: [number, number, number][] = [[80, 174, 206], [120, 164, -26], [78, 148, 212], [124, 136, -32], [82, 120, 204], [122, 108, -24], [88, 94, 200], [113, 82, -36], [94, 72, 208], [108, 64, -30]];
		leafSpots.forEach(([x, y, rot], i) => s += leafSvg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), rot + rr(r, -6, 6), rr(r, 0.55, 0.74), i % 3 === 0 ? ctx.l : i % 3 === 1 ? ctx.lLight : ctx.lDark, ctx.d));
		if (ctx.rank === 3) {
			buds.forEach(([x, y, sc]) => (s += budSvg(ctx, x, y, sc, rr(r, -12, 12), ctx.fLight)));
		} else if (ctx.showBloom) {
			([[74, 132, 0.78], [126, 116, 0.82], [86, 96, 0.72], [114, 80, 0.75], [100, 66, 0.66]] as [number, number, number][]).slice(0, ctx.rank === 5 ? 5 : 4).forEach(([x, y, sc]) => s += flowerHeadSvg(ctx, 'lily', x, y, sc, rr(r, -8, 8)));
		}
	}
	if (ctx.rank === 5) s += sparkleSvg(ctx, 60, 100, 0.75) + sparkleSvg(ctx, 142, 88, 0.65);
	return s;
}

/* ------------------------------ 匍匐瓜藤 ------------------------------ */

function renderGroundvine(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 23);
	const sub = ctx.visual.sub;
	let s = `<ellipse cx="100" cy="192" rx="52" ry="8" fill="${ctx.soilDark}" opacity="0.28"/><path d="M100 192 C 76 190, 60 180, 56 170 M100 192 C 124 190, 140 180, 144 168 M100 190 C 96 174, 102 160, 100 150" fill="none" stroke="${ctx.d}" stroke-width="4" stroke-linecap="round"/>`;
	const leafSpots: [number, number, number, number][] = [[72, 174, 204, 1.02], [130, 170, -24, 1.02], [82, 152, 214, 0.88], [120, 146, -30, 0.88], [100, 184, 250, 0.84], [60, 156, 190, 0.74], [140, 150, -14, 0.74]];
	leafSpots.forEach(([x, y, rot, sc], i) => {
		s += lobedLeafSvg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), rot + rr(r, -6, 6), sc, i % 2 === 0 ? ctx.l : ctx.lDark, ctx.d);
	});
	s += tendrilSvg(ctx, 58, 160, -36, 0.92) + tendrilSvg(ctx, 143, 152, 30, 0.88) + tendrilSvg(ctx, 118, 176, 26, 0.7);

	if (sub === 'squash') {
		if (ctx.rank === 3) s += budSvg(ctx, 68, 158, 1.2, -8, ctx.fLight) + budSvg(ctx, 132, 148, 1.0, 10, ctx.fLight);
		else if (ctx.showBloom) {
			s += flowerHeadSvg(ctx, 'trumpet', 68, 152, 1.85, -8) + flowerHeadSvg(ctx, 'trumpet', 134, 144, 1.15, 14);
			s += `<g transform="translate(122 174) rotate(-8) scale(${n(ctx.rank === 5 ? 1.12 : 1)})"><ellipse rx="22" ry="15.5" fill="${ctx.fruitFill}" stroke="${ctx.fruitStroke}" stroke-width="1.8"/><path d="M-14 -10 Q -6 0 -14 11 M0 -15 Q 4 0 0 15 M14 -10 Q 6 0 14 11" fill="none" stroke="${ctx.aDark}" stroke-width="1.6" opacity="0.4"/><ellipse cx="-7" cy="-6" rx="6" ry="3.4" fill="#fff" opacity="0.26"/><path d="M0 -14 C 1 -20, 4 -23, 8 -24" fill="none" stroke="${ctx.stem}" stroke-width="2.6" stroke-linecap="round"/></g><g transform="translate(60 168) rotate(-15) scale(0.55)"><ellipse rx="18" ry="12" fill="${ctx.fruitFill}" opacity="0.9"/></g>`;
		}
	} else if (sub === 'watermelon') {
		if (ctx.rank === 3) s += budSvg(ctx, 64, 162, 0.95, -6, ctx.fLight) + `<ellipse cx="104" cy="176" rx="10" ry="8" fill="${ctx.lLight}" opacity="0.85"/>`;
		else if (ctx.showBloom) {
			s += bloom5Svg(ctx, 64, 158, 1.0, 0) + bloom5Svg(ctx, 142, 150, 0.9, 12);
			const stripe = ctx.pattern === 'bicolor' ? ctx.f : ctx.aDark;
			s += `<g transform="translate(102 171) scale(${n(ctx.rank === 5 ? 1.12 : 1)})"><ellipse rx="27" ry="24" fill="${ctx.fruitFill}" stroke="${ctx.fruitStroke}" stroke-width="1.8"/><path d="M-20 -10 C -12 -18, -4 -20, 0 -22 C 4 -20, 12 -18, 20 -10 M-24 0 C -16 -8, -8 -12, 0 -13 C 8 -12, 16 -8, 24 0 M-22 10 C -14 4, -7 1, 0 0 C 7 1, 14 4, 22 10 M-14 18 C -8 14, -4 12, 0 12 C 4 12, 8 14, 14 18" fill="none" stroke="${stripe}" stroke-width="2.6" opacity="0.58" stroke-linecap="round"/><path d="M-10 -18 C -18 -8, -18 8, -10 18" fill="none" stroke="${ctx.aDark}" stroke-width="1.5" opacity="0.28"/><ellipse cx="-9" cy="-10" rx="7" ry="3.8" fill="#fff" opacity="0.28"/><path d="M0 -23 C 1 -29, 5 -32, 10 -33" fill="none" stroke="${ctx.stem}" stroke-width="2.6" stroke-linecap="round"/><path d="M9 -28 q 10 -3 10 5" fill="none" stroke="${ctx.stem}" stroke-width="1.8" stroke-linecap="round" opacity="0.85"/></g><g transform="translate(136 184) rotate(8) scale(0.62)"><ellipse rx="20" ry="17" fill="${ctx.fruitFill}" stroke="${ctx.fruitStroke}" stroke-width="1.6" opacity="0.95"/><path d="M-13 0 C -8 -5, -4 -6, 0 -7 C 4 -6, 8 -5, 13 0" fill="none" stroke="${stripe}" stroke-width="2" opacity="0.5"/></g>`;
		}
	} else {
		if (ctx.rank === 3) s += budSvg(ctx, 64, 162, 0.95, -6, ctx.fLight) + `<ellipse cx="104" cy="176" rx="10" ry="8" fill="${ctx.lLight}" opacity="0.85"/>`;
		else if (ctx.showBloom) {
			s += bloom5Svg(ctx, 64, 158, 1.0, 0) + bloom5Svg(ctx, 142, 150, 0.9, 12);
			s += `<g transform="translate(100 172) scale(${n(ctx.rank === 5 ? 1.1 : 1)})"><ellipse rx="25" ry="22" fill="${ctx.fruitFill}" stroke="${ctx.fruitStroke}" stroke-width="1.8"/><path d="M-8 -21 C -4 -10, -4 10, -8 21 M8 -21 C 4 -10, 4 10, 8 21 M-17 -14 C -8 -8, -8 8, -17 14 M17 -14 C 8 -8, 8 8, 17 14" fill="none" stroke="${ctx.aDark}" stroke-width="1.2" opacity="0.35"/><path d="M-18 -8 C -10 -12, -2 -14, 6 -12 M8 -12 C 14 -10, 18 -6, 20 -2 M-16 6 C -10 10, -2 13, 6 12 M10 12 C 15 10, 19 6, 21 2" fill="none" stroke="${ctx.aLight}" stroke-width="1.2" opacity="0.55"/><ellipse cx="-9" cy="-10" rx="7" ry="3.8" fill="#fff" opacity="0.28"/><path d="M0 -21 C 0 -27, 4 -30, 9 -31" fill="none" stroke="${ctx.stem}" stroke-width="2.6" stroke-linecap="round"/></g><g transform="translate(134 184) rotate(8) scale(0.62)"><ellipse rx="20" ry="17" fill="${ctx.fruitFill}" stroke="${ctx.fruitStroke}" stroke-width="1.6" opacity="0.95"/></g>`;
		}
	}
	if (ctx.rank === 5) s += sparkleSvg(ctx, 62, 140, 0.7) + sparkleSvg(ctx, 140, 132, 0.6);
	return s;
}
/* ------------------------------ 莲座 / 叶菜 / 根菜 ------------------------------ */

function renderRosette(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 29);
	const sub = ctx.visual.sub;
	let s = `<ellipse cx="100" cy="193" rx="46" ry="7" fill="${ctx.soilDark}" opacity="0.3"/>`;
	if (sub === 'root') {
		([-158, -128, -98, -68, -38, -12] as number[]).forEach((angle, i) => s += wavyLeafSvg(ctx, 100 + rr(r, -3, 3), 183, angle + rr(r, -6, 6), rr(r, 0.62, 0.8), i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d));
		const shape = ctx.visual.seed % 3;
		s += `<g transform="translate(100 187)">${shape === 0 ? `<path d="M-13 -12 C -12 4, -5 12, 0 17 C 5 12, 12 4, 13 -12 C 6 -19, -6 -19, -13 -12 Z" fill="${ctx.fruitFill}" stroke="${ctx.fruitStroke}" stroke-width="1.6"/>` : shape === 1 ? `<ellipse rx="18" ry="16" cy="-2" fill="${ctx.fruitFill}" stroke="${ctx.fruitStroke}" stroke-width="1.6"/>` : `<ellipse rx="14" ry="19" cy="-1" fill="${ctx.fruitFill}" stroke="${ctx.fruitStroke}" stroke-width="1.6"/>`}<ellipse cx="-5" cy="-7" rx="4" ry="2.4" fill="#fff" opacity="0.28"/></g><path d="M72 190 Q 100 200 128 190 L 126 196 Q 100 204 74 196 Z" fill="${ctx.soilTop}" opacity="0.85"/>`;
		if (ctx.rank === 3) s += budSvg(ctx, 100, 112, 0.72, 0, ctx.fLight);
		else if (ctx.showBloom) {
			s += `<path d="M100 166 C 100 140, 98 124, 100 112" fill="none" stroke="${ctx.stem}" stroke-width="2.4" stroke-linecap="round"/>` + bloom5Svg(ctx, 100, 110, 0.72, 0) + bloom5Svg(ctx, 84, 120, 0.46, -12);
			if (ctx.rank === 5) s += sparkleSvg(ctx, 120, 126, 0.6);
		}
		return s;
	}
	if (sub === 'allium_bulb') {
		// 洋葱 / 红葱：中空管状叶 + 地下鳞茎 + 球形伞形花序
		const green = isGreenHue(ctx.palette.l) ? ctx.l : '#6d9b5c';
		const greenL = isGreenHue(ctx.palette.l) ? ctx.lLight : '#8bb979';
		const bulb = isGreenHue(ctx.palette.l) ? '#d9a441' : ctx.l;
		const cols = [green, greenL, ctx.d];
		for (let i = 0; i < 8; i++) {
			const side = i - 3.5;
			s += strapLeafSvg(ctx, 100 + side * 2.1, 193, side * 10.5 + rr(r, -4, 4), rr(r, 46, 68), rr(r, 2.3, 3.1), cols[i % 3], ctx.d);
		}
		s += `<ellipse cx="100" cy="188" rx="18" ry="15" fill="${bulb}" stroke="${ctx.d}" stroke-width="1.4"/><path d="M87 179 C 93 175, 107 175, 113 179 M85 187 C 92 183, 108 183, 115 187 M88 196 C 94 192, 106 192, 112 196" fill="none" stroke="${ctx.aDark}" stroke-width="1.2" opacity="0.32"/><ellipse cx="93" cy="182" rx="5" ry="3" fill="#fff" opacity="0.3"/><path d="M96 203 Q 100 206 104 203" fill="none" stroke="${ctx.d}" stroke-width="1.4" opacity="0.55"/>`;
		if (ctx.rank === 3) {
			s += `<path d="M100 177 C 100 152, 99 134, 100 120" fill="none" stroke="${green}" stroke-width="2.6" stroke-linecap="round"/>` + budSvg(ctx, 100, 114, 1.05, 0, ctx.fLight);
		} else if (ctx.showBloom) {
			s += `<path d="M100 177 C 100 148, 99 130, 100 114" fill="none" stroke="${green}" stroke-width="2.8" stroke-linecap="round"/>` + flowerHeadSvg(ctx, 'globe', 100, 104, 1.18, 0) + budSvg(ctx, 82, 126, 0.58, -20, ctx.fLight);
			if (ctx.rank === 5) s += sparkleSvg(ctx, 122, 118, 0.6);
		}
		return s;
	}
	if (sub === 'allium_garlic') {
		// 大蒜 / 韭葱：扁平带状叶 + 蒜头 + 弯垂花葶
		const green = isGreenHue(ctx.palette.l) ? ctx.l : '#6d9b5c';
		const greenL = isGreenHue(ctx.palette.l) ? ctx.lLight : '#8bb979';
		const bulb = isGreenHue(ctx.palette.l) ? '#e8dfcd' : ctx.l;
		for (let i = 0; i < 7; i++) {
			const side = i - 3;
			s += strapLeafSvg(ctx, 100 + side * 2.3, 193, side * 13 + rr(r, -4, 4), rr(r, 44, 64), rr(r, 3.5, 4.5), i % 2 === 0 ? green : greenL, ctx.d);
		}
		s += `<ellipse cx="100" cy="188" rx="17" ry="14" fill="${bulb}" stroke="${ctx.d}" stroke-width="1.4"/><path d="M91 178 C 94 187, 94 194, 92 199 M100 177 C 100 186, 100 194, 100 201 M109 178 C 106 187, 106 194, 108 199" fill="none" stroke="${ctx.d}" stroke-width="1.1" opacity="0.35"/><ellipse cx="93" cy="182" rx="4.6" ry="2.8" fill="#fff" opacity="0.3"/>`;
		if (ctx.rank === 3) {
			s += `<path d="M100 177 C 100 150, 101 132, 100 118" fill="none" stroke="${green}" stroke-width="2.7" stroke-linecap="round"/>` + budSvg(ctx, 100, 112, 1.0, 0, ctx.fLight);
		} else if (ctx.showBloom) {
			s += `<path d="M100 177 C 100 146, 101 124, 100 110 C 99 102, 106 96, 112 98" fill="none" stroke="${green}" stroke-width="2.8" stroke-linecap="round"/>` + flowerHeadSvg(ctx, 'globe', 112, 98, 1.06, 0) + budSvg(ctx, 88, 124, 0.54, -24, ctx.fLight);
			if (ctx.rank === 5) s += sparkleSvg(ctx, 124, 110, 0.6);
		}
		return s;
	}
	if (sub === 'broccoli') {
		([-162, -130, -98, -66, -34, -6] as number[]).forEach((angle, i) => s += leafSvg(ctx, 100, 190, angle + rr(r, -5, 5), rr(r, 0.75, 0.95), i % 2 === 0 ? ctx.lDark : ctx.l, ctx.d));
		s += `<path d="M91 193 C 93 174, 94 160, 98 148 L 108 148 C 112 162, 112 178, 114 193 Z" fill="${ctx.lLight}"/>`;
		([[100, 128, 23], [78, 130, 14], [122, 130, 14], [88, 108, 14], [112, 108, 14], [100, 146, 13]] as [number, number, number][]).forEach(([x, y, rad], i) => {
			s += `<circle cx="${x}" cy="${y}" r="${rad}" fill="${i % 2 === 0 ? ctx.l : ctx.lDark}"/>`;
			for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + i; s += `<circle cx="${n(x + Math.cos(a) * rad * 0.62)}" cy="${n(y + Math.sin(a) * rad * 0.62)}" r="${n(rad * 0.34)}" fill="${k % 2 === 0 ? ctx.lLight : ctx.l}"/>`; }
		});
		s += `<ellipse cx="92" cy="116" rx="9" ry="5" fill="${ctx.lLight}" opacity="0.65"/>`;
		if (ctx.rank === 3) s += budSvg(ctx, 100, 96, 0.7, 0, ctx.fLight);
		else if (ctx.showBloom) s += bloom5Svg(ctx, 84, 104, 0.5, 0) + bloom5Svg(ctx, 116, 102, 0.5, 12);
		return s;
	}
	if (sub === 'cabbage') {
		([-166, -138, -110, -70, -42, -14] as number[]).forEach((angle, i) => s += leafSvg(ctx, 100, 190, angle + rr(r, -5, 5), rr(r, 0.92, 1.1), i % 2 === 0 ? ctx.lDark : ctx.l, ctx.d));
		s += `<circle cx="100" cy="158" r="27" fill="${ctx.l}"/><circle cx="96" cy="152" r="23" fill="${ctx.lLight}" opacity="0.55"/><path d="M78 148 C 88 138, 112 138, 122 148 M78 166 C 90 158, 110 158, 122 166 M90 136 C 96 150, 96 170, 92 182 M110 136 C 104 150, 104 170, 108 182" fill="none" stroke="${ctx.lDark}" stroke-width="1.8" opacity="0.45"/><ellipse cx="88" cy="142" rx="9" ry="5" fill="#fff" opacity="0.24"/>`;
		if (ctx.rank === 3) s += budSvg(ctx, 100, 122, 0.68, 0, ctx.fLight);
		else if (ctx.showBloom) s += `<path d="M100 132 C 100 118, 99 112, 100 104" fill="none" stroke="${ctx.stem}" stroke-width="2.4" stroke-linecap="round"/>` + bloom5Svg(ctx, 100, 102, 0.62, 0) + leafSvg(ctx, 70, 168, 206, 0.55, ctx.l, ctx.d) + leafSvg(ctx, 130, 168, -26, 0.55, ctx.l, ctx.d);
		if (ctx.rank === 5) s += sparkleSvg(ctx, 130, 128, 0.65);
		return s;
	}
	const isKale = sub === 'kale';
	([[7, isKale ? 0.82 : 0.9, 2], [6, isKale ? 0.68 : 0.74, 0], [4, isKale ? 0.52 : 0.56, 1]] as [number, number, number][]).forEach(([count, sc, mode], ri) => {
		for (let i = 0; i < count; i++) {
			const t = i / (count - 1);
			const angle = (-168 + ri * 8) + ((-12 - ri * 8) - (-168 + ri * 8)) * t + rr(r, -4, 4);
			s += wavyLeafSvg(ctx, 100 + rr(r, -3, 3), 193 - ri * 4, angle, sc * rr(r, 0.94, 1.08), mode === 2 ? ctx.lDark : mode === 0 ? ctx.l : ctx.lLight, ctx.d);
		}
	});
	s += `<ellipse cx="100" cy="176" rx="13" ry="9" fill="${ctx.lLight}" opacity="0.85"/><path d="M92 176 C 96 170, 104 170, 108 176 C 104 182, 96 182, 92 176 Z" fill="${ctx.l}" opacity="0.7"/>`;
	if (ctx.rank === 3) s += `<path d="M100 168 C 100 150, 99 138, 100 126" fill="none" stroke="${ctx.stem}" stroke-width="2.4" stroke-linecap="round"/>` + budSvg(ctx, 100, 120, 0.8, 0, ctx.fLight);
	else if (ctx.showBloom) s += `<path d="M100 168 C 100 148, 99 134, 100 120" fill="none" stroke="${ctx.stem}" stroke-width="2.6" stroke-linecap="round"/>` + bloom5Svg(ctx, 100, 114, 0.82, 0) + bloom5Svg(ctx, 82, 130, 0.54, -12) + bloom5Svg(ctx, 119, 128, 0.54, 12);
	if (ctx.rank === 5) s += sparkleSvg(ctx, 66, 148, 0.65) + sparkleSvg(ctx, 136, 142, 0.6);
	return s;
}

/* ------------------------------ 高秆 ------------------------------ */

function renderStalk(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 37);
	const sub = ctx.visual.sub;
	let s = `<ellipse cx="100" cy="193" rx="44" ry="6.5" fill="${ctx.soilDark}" opacity="0.28"/>`;
	const lc = isGreenHue(ctx.palette.l) ? ctx.l : '#6d9b5c';
	const ll = isGreenHue(ctx.palette.l) ? ctx.lLight : '#8bb979';
	if (sub === 'allium_globe') {
		// 观赏葱：宽带状叶 + 高大花葶 + 大型球状伞形花序
		[-152, -128, -102, -72, -40, -10].forEach((angle, i) => {
			s += strapLeafSvg(ctx, 100 + (i - 2.5) * 1.6, 192, angle + rr(r, -4, 4), rr(r, 34, 54), rr(r, 4.4, 6.2), i % 2 === 0 ? lc : ll, ctx.d);
		});
		([[80, 78, 0.95], [102, 54, 1.08], [124, 80, 0.9]] as [number, number, number][]).forEach(([x, topY, sc]) => {
			s += `<path d="M100 193 C 100 160, ${n(100 + (x - 100) * 0.4)} ${n(topY + 58)}, ${n(x)} ${n(topY + 14)}" fill="none" stroke="${lc}" stroke-width="3" stroke-linecap="round"/>`;
			if (ctx.rank === 3) s += budSvg(ctx, x, topY + 8, sc * 1.2, 0, ctx.fLight);
			else if (ctx.showBloom) s += flowerHeadSvg(ctx, 'globe', x, topY, sc * 1.42, 0);
		});
		if (ctx.rank === 5) s += sparkleSvg(ctx, 60, 92, 0.7) + sparkleSvg(ctx, 142, 80, 0.65);
		return s;
	}
	if (sub === 'allium_chive') {
		// 细香葱 / 韭菜：细管状叶 + 星花小球
		const cols = [lc, ll, ctx.d];
		for (let i = 0; i < 10; i++) {
			const x = 100 + (i - 4.5) * 2.1;
			s += strapLeafSvg(ctx, x, 193, (i - 4.5) * 8 + rr(r, -4, 4), rr(r, 34, 56), rr(r, 1.6, 2.2), cols[i % 3], ctx.d);
		}
		([[82, 84, 0.86], [100, 62, 1.0], [118, 84, 0.88], [68, 112, 0.72], [132, 108, 0.72]] as [number, number, number][]).forEach(([x, topY, sc]) => {
			s += `<path d="M100 193 C 100 164, ${n((x + 100) / 2)} ${n(topY + 52)}, ${n(x)} ${n(topY + 10)}" fill="none" stroke="${lc}" stroke-width="2.2" stroke-linecap="round"/>`;
			if (ctx.rank === 3) s += budSvg(ctx, x, topY + 8, sc * 0.78, 0, ctx.fLight);
			else if (ctx.showBloom) s += flowerHeadSvg(ctx, 'globe', x, topY, sc * 0.95, 0);
		});
		if (ctx.rank === 5) s += sparkleSvg(ctx, 60, 92, 0.7) + sparkleSvg(ctx, 142, 80, 0.65);
		return s;
	}
	if (sub === 'brussels') {
		s += `<path d="M98 194 C 97 160, 100 120, 100 84" fill="none" stroke="${ctx.stem}" stroke-width="5" stroke-linecap="round"/>`;
		for (let i = 0; i < 5; i++) {
			const y = 168 - i * 20, side = i % 2 === 0 ? -1 : 1;
			s += leafSvg(ctx, 100, y, side > 0 ? -30 : 210, rr(r, 0.62, 0.76), ctx.l, ctx.d) + `<circle cx="${n(100 + side * 10)}" cy="${n(y + 12)}" r="${n(rr(r, 7, 9))}" fill="${ctx.lLight}" stroke="${ctx.lDark}" stroke-width="1.2"/>`;
		}
		s += `<circle cx="100" cy="78" r="16" fill="${ctx.l}"/><circle cx="96" cy="74" r="12" fill="${ctx.lLight}" opacity="0.6"/>`;
		if (ctx.showBloom) s += bloom5Svg(ctx, 88, 66, 0.55, 0) + bloom5Svg(ctx, 112, 64, 0.55, 12);
		else if (ctx.rank === 3) s += budSvg(ctx, 100, 58, 0.62, 0, ctx.fLight);
		return s;
	}
	s += `<path d="M88 194 C 86 150, 90 102, 86 54 M112 194 C 114 150, 110 100, 114 58" fill="none" stroke="${lc}" stroke-width="4.6" stroke-linecap="round"/>`;
	([[88, 174, 206, 1.35], [88, 156, -28, 1.3], [88, 132, 204, 1.25], [88, 112, -32, 1.15], [112, 170, 28, 1.28], [112, 150, -24, 1.35], [112, 126, 30, 1.22], [112, 106, -26, 1.12]] as [number, number, number, number][]).forEach(([x, y, rot, sc], i) => s += leafSvg(ctx, x, y, rot + rr(r, -4, 4), sc, i % 2 === 0 ? lc : ll, ctx.d));
	if (ctx.showBuds) s += `<path d="M86 52 L 78 36 M86 52 L 86 34 M86 52 L 95 38 M114 56 L 106 40 M114 56 L 114 38 M114 56 L 123 42" fill="none" stroke="${ctx.center}" stroke-width="2.4" stroke-linecap="round" opacity="0.9"/><circle cx="86" cy="34" r="2.6" fill="${ctx.center}"/><circle cx="114" cy="38" r="2.6" fill="${ctx.center}"/>`;
	if (ctx.showBloom) {
		([[100, 138, 13, 0.95], [110, 112, 16, 0.86]] as [number, number, number, number][]).slice(0, ctx.rank === 5 ? 2 : 1).forEach(([x, y, rot, sc]) => {
			s += `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})"><path d="M-7 -12 C -16 -22, -18 -6, -10 6 C -8 -2, -6 -8, -4 -10 Z" fill="${lc}"/><path d="M7 -12 C 16 -22, 18 -6, 10 6 C 8 -2, 6 -8, 4 -10 Z" fill="${ll}"/>${fruitSvg(ctx, 0, 0, 7.4, 17, 0, { stem: false, highlight: true })}<path d="M-4 -9 Q 0 -6 4 -9 M-4 -2 Q 0 1 4 -2 M-4 5 Q 0 8 4 5" fill="none" stroke="${ctx.aDark}" stroke-width="1" opacity="0.45"/></g>`;
		});
	}
	if (ctx.rank === 5) s += sparkleSvg(ctx, 60, 86, 0.7) + sparkleSvg(ctx, 142, 74, 0.65);
	return s;
}

/* ------------------------------ 葱丛 / 芽苗菜 ------------------------------ */

function renderTuft(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 41);
	const lc = isGreenHue(ctx.palette.l) ? ctx.l : '#6d9b5c', ll = isGreenHue(ctx.palette.l) ? ctx.lLight : '#8bb979', ld = isGreenHue(ctx.palette.l) ? ctx.d : '#4e7543';
	let s = `<ellipse cx="100" cy="193" rx="34" ry="5.5" fill="${ctx.soilDark}" opacity="0.28"/>`;
	for (let i = 0; i < 8; i++) {
		const x = 74 + (i / 7) * 52, h = rr(r, 44, 66), lean = (x - 100) * 0.34 + rr(r, -4, 4);
		s += `<path d="M${n(x)} 193 C ${n(x + lean * 0.2)} ${n(193 - h * 0.45)}, ${n(x + lean * 0.6)} ${n(193 - h * 0.8)}, ${n(x + lean)} ${n(193 - h)}" fill="none" stroke="${i % 3 === 0 ? ll : i % 3 === 1 ? lc : ld}" stroke-width="${n(rr(r, 4.4, 6))}" stroke-linecap="round"/><ellipse cx="${n(x)}" cy="191" rx="3.4" ry="2.6" fill="#f4efe2" opacity="0.9"/>`;
		if (ctx.showBloom && i % 2 === 0) s += `<circle cx="${n(x + lean)}" cy="${n(193 - h - 4)}" r="8.6" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.2"/><circle cx="${n(x + lean - 2)}" cy="${n(193 - h - 6)}" r="2.2" fill="${ctx.centerLight}" opacity="0.85"/>`;
	}
	if (ctx.rank === 3) s += budSvg(ctx, 94, 132, 0.8, -10, ctx.fLight) + budSvg(ctx, 110, 126, 0.8, 10, ctx.fLight);
	return s;
}

function renderMicrogreen(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 43);
	const lc = isGreenHue(ctx.palette.l) ? ctx.l : '#6d9b5c', ll = isGreenHue(ctx.palette.l) ? ctx.lLight : '#8bb979', sc0 = isGreenHue(ctx.palette.l) ? ctx.lLight : '#9ac48a';
	let s = `<ellipse cx="100" cy="193" rx="40" ry="6" fill="${ctx.soilDark}" opacity="0.32"/>`;
	const count = ctx.rank === 5 ? 13 : 11;
	for (let i = 0; i < count; i++) {
		const x = 70 + (i / (count - 1)) * 60 + rr(r, -3, 3), h = rr(r, 28, 56) * (ctx.rank === 5 ? 1.12 : 1), lean = (x - 100) * 0.2 + rr(r, -4, 4);
		const tx = x + lean, ty = 193 - h;
		s += `<path d="M${n(x)} 193 Q ${n(x + lean * 0.3)} ${n(193 - h * 0.5)} ${n(tx)} ${n(ty)}" fill="none" stroke="${i % 3 === 0 ? lc : sc0}" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="${n(tx - 5)}" cy="${n(ty - 1)}" rx="6" ry="3.4" transform="rotate(-28 ${n(tx - 5)} ${n(ty - 1)})" fill="${i % 2 === 0 ? lc : ll}"/><ellipse cx="${n(tx + 5)}" cy="${n(ty - 2)}" rx="6" ry="3.4" transform="rotate(24 ${n(tx + 5)} ${n(ty - 2)})" fill="${i % 2 === 0 ? ll : lc}"/>`;
		if (i % 4 === 0) s += `<circle cx="${n(tx)}" cy="${n(ty + 4)}" r="1.6" fill="#9c7a52" opacity="0.55"/>`;
	}
	if (ctx.rank === 5) s += sparkleSvg(ctx, 66, 150, 0.6) + sparkleSvg(ctx, 136, 144, 0.55);
	return s;
}

/* ------------------------------ 观赏花卉 ------------------------------ */

const SPIKE_FLOWER_SUBS = new Set([
	'spike', 'snapdragon', 'stock', 'lavender', 'delphinium', 'lupine', 'liatris',
	'hollyhock', 'solidago', 'amaranth', 'celosia_plume', 'bleedingheart', 'verbena', 'salvia', 'foxglove'
]);
const LOW_FLOWER_SUBS = new Set(['pansy', 'geranium', 'nasturtium', 'fourpetal', 'fivepetal', 'sixpetal', 'trillium', 'spiderwort']);

/** 穗状 / 总状花序上的单朵小花 */
function spikeFloretSvg(ctx: Ctx, kind: string, x: number, y: number, sc: number, rot = 0): string {
	const t = `translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})`;
	if (kind === 'snapdragon' || kind === 'salvia') {
		return `<g transform="${t}"><path d="M0 -5 C -6 -7, -7 -1, -1 2 C 4 4, 9 2, 10 -2 C 6 -1, 1 -2, -1 -5 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="0.9"/><path d="M-1 2 C -6 4, -5 9, 0 8 C 5 7, 6 3, 2 1 Z" fill="${ctx.fLight}" stroke="${ctx.petalStroke}" stroke-width="0.8"/><circle cx="2" cy="1" r="1.2" fill="${ctx.centerLight}"/></g>`;
	}
	if (kind === 'stock') {
		const petals = [0, 90, 180, 270].map((a) => `<ellipse cx="0" cy="-5.5" rx="3.2" ry="5.2" transform="rotate(${a})" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="0.8"/>`).join('');
		return `<g transform="${t}">${petals}<circle r="2" fill="${ctx.centerLight}"/></g>`;
	}
	if (kind === 'lavender') {
		const petals = [0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-4.6" rx="2.4" ry="4" transform="rotate(${a})" fill="${ctx.petalFill}" opacity="0.95"/>`).join('');
		return `<g transform="${t}"><ellipse rx="6" ry="4.2" fill="${ctx.fDark}" opacity="0.35"/>${petals}<circle r="1.6" fill="${ctx.centerLight}"/></g>`;
	}
	if (kind === 'foxglove') {
		return `<g transform="${t}"><path d="M-5 -6 C -8 0, -6 9, 0 11 C 6 9, 8 0, 5 -6 C 2 -3, -2 -3, -5 -6 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="0.9"/><path d="M0 2 C -2 5, -1 8, 0 9 C 1 8, 2 5, 0 2 Z" fill="${ctx.fLight}" opacity="0.9"/><circle cx="0" cy="11" r="1.6" fill="${ctx.centerLight}"/></g>`;
	}
	if (kind === 'delphinium') {
		return `<g transform="${t}"><path d="M-7 -3 C -10 -10, -4 -13, 0 -8 C 4 -13, 10 -10, 7 -3 C 4 2, -4 2, -7 -3 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="0.9"/><path d="M0 -8 C 2 -14, 6 -16, 9 -14 C 6 -11, 4 -9, 2 -6 Z" fill="${ctx.fDark}" opacity="0.7"/><circle r="2.2" fill="${ctx.centerLight}"/></g>`;
	}
	if (kind === 'lupine') {
		return `<g transform="${t}"><path d="M-7 0 C -10 -6, -5 -10, 0 -7 C 5 -10, 10 -6, 7 0 C 5 4, -5 4, -7 0 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="0.9"/><path d="M0 -7 C 4 -8, 8 -6, 8 -2 C 4 -1, 1 -2, 0 -4 Z" fill="${ctx.fLight}" opacity="0.9"/><path d="M0 -1 C 2 -3, 5 -2, 5 1 C 3 3, 0 3, 0 -1 Z" fill="${ctx.fDark}" opacity="0.8"/></g>`;
	}
	if (kind === 'hollyhock') {
		const petals = [0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-9" rx="6.4" ry="9.5" transform="rotate(${a})" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1"/>`).join('');
		return `<g transform="${t}">${petals}<circle r="3" fill="${ctx.centerLight}" opacity="0.9"/><path d="M0 2 L 0 -6" stroke="${ctx.center}" stroke-width="1.4" stroke-linecap="round"/></g>`;
	}
	if (kind === 'liatris') {
		return `<g transform="${t}"><path d="M-5 -14 L -2 4 L 0 -2 L 2 4 L 5 -14 L 0 -20 Z" fill="${ctx.petalFill}" opacity="0.92"/><path d="M-2 -10 L 0 2 M2 -10 L 0 2" stroke="${ctx.fLight}" stroke-width="1.2" opacity="0.7"/></g>`;
	}
	if (kind === 'solidago') {
		return `<g transform="${t}"><circle cx="-4" cy="0" r="3" fill="${ctx.petalFill}"/><circle cx="3" cy="-2" r="3.4" fill="${ctx.petalFill}"/><circle cx="1" cy="4" r="2.8" fill="${ctx.fLight}"/><circle cx="-2" cy="-4" r="2.2" fill="${ctx.fLight}"/></g>`;
	}
	if (kind === 'amaranth') {
		return `<g transform="${t}"><ellipse rx="3.2" ry="7" fill="${ctx.petalFill}"/><ellipse cx="-2.4" cy="4" rx="2" ry="5" fill="${ctx.fLight}" opacity="0.9"/><ellipse cx="2.4" cy="4" rx="2" ry="5" fill="${ctx.fDark}" opacity="0.85"/></g>`;
	}
	if (kind === 'celosia_plume') {
		return `<g transform="${t}"><path d="M-5 6 C -8 -4, -3 -10, -5 -18 C -1 -14, 1 -20, 3 -14 C 7 -18, 8 -8, 5 6 Z" fill="${ctx.petalFill}"/><path d="M0 4 C -2 -4, 1 -10, 0 -16" fill="none" stroke="${ctx.fDark}" stroke-width="1" opacity="0.55"/></g>`;
	}
	if (kind === 'bleedingheart') {
		return `<g transform="${t}"><path d="M0 0 C -9 -6, -12 3, -5 9 C -1 12, 0 17, 0 19 C 0 17, 1 12, 5 9 C 12 3, 9 -6, 0 0 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1"/><path d="M0 17 C -1 12, 1 10, 0 7 C -3 10, -4 13, 0 17 Z" fill="#fff" opacity="0.88"/></g>`;
	}
	if (kind === 'verbena') {
		return `<g transform="${t}"><circle cx="-3.5" cy="0" r="3.2" fill="${ctx.petalFill}"/><circle cx="3" cy="-2" r="3.6" fill="${ctx.fLight}"/><circle cx="1" cy="3.6" r="3" fill="${ctx.petalFill}"/><circle cx="-2" cy="-4" r="2.4" fill="${ctx.fLight}"/></g>`;
	}
	const petals = [0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-5" rx="2.8" ry="4.8" transform="rotate(${a})" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="0.8"/>`).join('');
	return `<g transform="${t}">${petals}<circle r="1.8" fill="${ctx.centerLight}"/></g>`;
}

/** 穗状花植物：金鱼草、紫罗兰、薰衣草、飞燕草、羽扇豆、蜀葵、一枝黄花、苋等 */
function renderSpikePlant(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 57);
	const kind = ctx.visual.sub;
	let s = '';
	if (kind === 'lavender' || kind === 'liatris') {
		const cols = [ctx.l, ctx.lDark, ctx.lLight];
		for (let i = 0; i < 9; i++) {
			const x = 100 + (i - 4) * 2.2;
			s += strapLeafSvg(ctx, x, 193, (i - 4) * 14 + rr(r, -4, 4), rr(r, 34, 52), rr(r, 2.1, 2.9), cols[i % 3], ctx.d);
		}
	} else if (kind === 'celosia_plume') {
		s += leafSvg(ctx, 90, 186, 204, 0.95, ctx.l, ctx.d) + leafSvg(ctx, 110, 184, -26, 0.95, ctx.lDark, ctx.d) + leafSvg(ctx, 96, 178, 228, 0.8, ctx.lLight, ctx.d);
	} else if (kind === 'bleedingheart') {
		for (let i = 0; i < 5; i++) {
			const side = i % 2 === 0 ? -1 : 1;
			s += compoundLeafSvg(ctx, 100, 178 - i * 12, side > 0 ? -24 : 204, 0.48, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d, 2);
		}
	} else if (kind === 'amaranth') {
		s += leafSvg(ctx, 88, 184, 204, 1.05, ctx.l, ctx.d) + leafSvg(ctx, 112, 182, -26, 1.05, ctx.lDark, ctx.d) + leafSvg(ctx, 96, 170, 232, 0.85, ctx.lLight, ctx.d);
	} else {
		const leafSpots: [number, number, number, number][] = [[86, 178, 206, 0.72], [114, 172, -24, 0.72], [80, 154, 212, 0.62], [120, 148, -30, 0.62], [90, 132, 204, 0.52], [112, 126, -28, 0.52]];
		leafSpots.forEach(([x, y, rot, sc], i) => {
			s += leafSvg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), rot + rr(r, -5, 5), sc, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
		});
	}

	const stems: [number, number, number][] =
		kind === 'lavender' ? [[82, 88, 0.92], [100, 64, 1.04], [118, 86, 0.94], [68, 112, 0.76], [132, 108, 0.76]]
			: kind === 'hollyhock' ? [[88, 52, 1.02], [114, 80, 0.86]]
				: kind === 'celosia_plume' ? [[100, 50, 1.13], [76, 110, 0.72]]
					: kind === 'bleedingheart' ? [[84, 82, 1], [116, 86, 0.92]]
						: kind === 'amaranth' ? [[100, 50, 1.05], [72, 108, 0.72], [128, 100, 0.72]]
							: kind === 'liatris' ? [[78, 92, 0.9], [100, 56, 1.06], [122, 88, 0.88]]
								: [[76, 78, 0.95], [100, 52, 1.06], [124, 76, 0.94], [64, 110, 0.78], [136, 106, 0.78]];
	const counts: Record<string, number> = {
		hollyhock: 5, lavender: 14, snapdragon: 10, stock: 10, delphinium: 8, lupine: 11,
		liatris: 14, solidago: 9, amaranth: 11, celosia_plume: 16, bleedingheart: 5, verbena: 9, spike: 9, salvia: 9, foxglove: 9
	};
	const spacings: Record<string, number> = {
		hollyhock: 13.5, lavender: 4.2, snapdragon: 6.4, stock: 5.4, delphinium: 7.6, lupine: 5.4,
		liatris: 4.2, solidago: 5.2, amaranth: 5.2, celosia_plume: 4.2, verbena: 6.2, spike: 5.2, salvia: 6, foxglove: 8
	};
	const offsets: Record<string, number> = {
		hollyhock: 0, lavender: 1.4, snapdragon: 3.2, stock: 2.4, delphinium: 2.2, lupine: 0,
		liatris: 0, solidago: 4, amaranth: 2.2, celosia_plume: 0.8, verbena: 1.6, spike: 3.6, salvia: 2.4, foxglove: 2.4
	};
	const scales: Record<string, number> = {
		hollyhock: 0.9, lavender: 0.76, snapdragon: 0.95, stock: 0.9, delphinium: 0.95, lupine: 0.85,
		liatris: 0.9, solidago: 0.88, amaranth: 0.9, celosia_plume: 0.82, verbena: 0.86, spike: 0.9, salvia: 0.95, foxglove: 1.0
	};

	stems.forEach(([x, topY, sc]) => {
		const stemColor = kind === 'bleedingheart' ? ctx.d : ctx.stem;
		if (kind === 'bleedingheart') {
			s += `<path d="M100 193 C 92 160, ${n(x - 10)} 110, ${n(x)} ${n(topY)} C ${n(x + 14)} ${n(topY - 16)}, ${n(x + 42)} ${n(topY - 18)}, ${n(x + 52)} ${n(topY + 2)}" fill="none" stroke="${stemColor}" stroke-width="2.6" stroke-linecap="round"/>`;
		} else {
			s += `<path d="M100 193 C 100 162, ${n((x + 100) / 2)} ${n(topY + 56)}, ${n(x)} ${n(topY + 8)}" fill="none" stroke="${stemColor}" stroke-width="${kind === 'hollyhock' ? 3.6 : 2.6}" stroke-linecap="round"/>`;
		}
		if (ctx.rank === 3) {
			for (let i = 0; i < 4; i++) s += budSvg(ctx, x + (i % 2 === 0 ? -2.2 : 2.2) * sc, topY + 10 + i * 6.5 * sc, 0.4 * sc, 0, ctx.fLight);
			return;
		}
		if (!ctx.showBloom) return;
		const count = counts[kind] ?? 9;
		if (kind === 'bleedingheart') {
			for (let i = 0; i < count; i++) {
				const t = (i + 0.5) / count;
				const hx = x - 4 + t * 30 + rr(r, -2, 2);
				const hy = topY - 6 + Math.sin(t * Math.PI) * 4 + i * 5;
				s += `<path d="M${n(x + t * 38)} ${n(topY - 10 + Math.sin(t * Math.PI) * 4)} Q ${n(hx)} ${n(hy - 5)} ${n(hx)} ${n(hy)}" fill="none" stroke="${stemColor}" stroke-width="1.2" opacity="0.8"/>`;
				s += spikeFloretSvg(ctx, kind, hx, hy + 10, sc * 0.92, 180 + rr(r, -12, 12));
			}
			return;
		}
		const spacing = spacings[kind] ?? 5.2;
		const offset = offsets[kind] ?? 3;
		const fscale = scales[kind] ?? 0.9;
		for (let i = 0; i < count; i++) {
			const yy = topY + 6 + i * spacing * sc;
			const xx = x + (offset === 0 ? 0 : (i % 2 === 0 ? -offset : offset) * sc) + rr(r, -0.7, 0.7);
			s += spikeFloretSvg(ctx, kind, xx, yy, sc * fscale, (i % 2 === 0 ? -8 : 8) + rr(r, -4, 4));
		}
		if (!['celosia_plume', 'liatris', 'solidago', 'amaranth'].includes(kind)) {
			s += `<ellipse cx="${n(x)}" cy="${n(topY + 1)}" rx="${n(2.2 * sc)}" ry="${n(4 * sc)}" fill="${ctx.fLight}" opacity="0.95"/>`;
		}
	});
	if (ctx.rank === 5) s += sparkleSvg(ctx, 60, 92, 0.7) + sparkleSvg(ctx, 142, 88, 0.65);
	return s;
}

function renderFlower(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 53);
	const sub = ctx.visual.sub;
	let s = `<ellipse cx="100" cy="193" rx="34" ry="5.5" fill="${ctx.soilDark}" opacity="0.28"/>`;

	if (SPIKE_FLOWER_SUBS.has(sub)) return s + renderSpikePlant(ctx);

	const low = LOW_FLOWER_SUBS.has(sub);
	const flowerSpots: [number, number, number, number][] =
		sub === 'sunflower'
			? [[100, 92, 1.24, 0], [140, 134, 0.64, 10]]
			: low
				? [[76, 160, 0.78, -8], [104, 142, 0.92, 0], [130, 162, 0.76, 8]]
				: sub === 'tulip'
					? [[74, 116, 0.82, -5], [100, 90, 0.98, 0], [126, 118, 0.82, 5]]
					: sub === 'lily'
						? [[100, 92, 0.95, 0], [72, 128, 0.72, -8], [128, 122, 0.72, 8]]
						: sub === 'cluster' || sub === 'hydrangea'
							? [[76, 126, 0.9, 0], [102, 96, 1.08, 0], [128, 122, 0.88, 0]]
							: sub === 'poppy' || sub === 'anemone'
								? [[72, 128, 0.86, -5], [102, 102, 1.0, 0], [130, 130, 0.82, 5]]
								: sub === 'bell'
									? [[74, 96, 0.8, -6], [102, 78, 0.92, 0], [128, 98, 0.78, 6]]
									: sub === 'rose'
										? [[100, 96, 0.98, 0], [70, 132, 0.72, -10], [132, 124, 0.76, 10]]
										: sub === 'peony'
											? [[100, 96, 1.16, 0], [70, 132, 0.72, -10]]
											: sub === 'celosia_crest'
												? [[100, 92, 1.18, 0], [70, 138, 0.68, -8]]
												: sub === 'eustoma' || sub === 'sweetpea'
													? [[100, 94, 0.94, 0], [72, 130, 0.74, -8], [128, 124, 0.74, 8]]
													: sub === 'umbel'
														? [[100, 78, 0.95, 0], [72, 112, 0.72, -6], [128, 108, 0.72, 6]]
														: sub === 'globe' || sub === 'milkweed' || sub === 'thistle' || sub === 'scabiosa' || sub === 'strawflower'
															? [[100, 90, 1.12, 0], [70, 126, 0.84, -8], [130, 120, 0.86, 8], [58, 154, 0.62, -12], [146, 148, 0.62, 12]]
															: sub === 'marigold'
																? [[100, 92, 1.02, 0], [70, 128, 0.78, -8], [130, 122, 0.8, 8], [58, 156, 0.58, -12], [146, 150, 0.58, 12]]
																: sub === 'dahlia'
																	? [[100, 90, 1.32, 0], [72, 132, 0.74, -8], [130, 128, 0.72, 8]]
																	: [[100, 92, 0.9, 0], [70, 128, 0.68, -8], [130, 122, 0.72, 8], [56, 158, 0.52, -12], [146, 152, 0.52, 12]];

	if (!low) {
		flowerSpots.forEach(([x, y]) => {
			const stemTop = sub === 'bell' ? y - 6 : y + 4;
			s += `<path d="M100 193 Q ${n(100 + (x - 100) * 0.35)} ${n((193 + stemTop) / 2)} ${n(x)} ${n(stemTop)}" fill="none" stroke="${ctx.stem}" stroke-width="${sub === 'sunflower' ? 4 : 2.8}" stroke-linecap="round"/>`;
		});
	} else {
		flowerSpots.slice(0, 2).forEach(([x, y]) => {
			s += `<path d="M100 193 Q ${n((100 + x) / 2)} ${n(y + 16)} ${n(x)} ${n(y + 8)}" fill="none" stroke="${ctx.stem}" stroke-width="2.6" stroke-linecap="round"/>`;
		});
	}

	// 叶片：按花型使用羽状复叶、掌状裂叶、盾状圆叶或窄叶
	if (sub === 'nasturtium') {
		const leaves: [number, number, number][] = [[76, 180, 0], [124, 176, 0], [100, 186, 0], [64, 166, 0], [136, 162, 0]];
		leaves.forEach(([x, y, rot], i) => {
			s += `<path d="M100 190 Q ${n((100 + x) / 2)} ${n(y + 10)} ${x} ${y}" fill="none" stroke="${ctx.stem}" stroke-width="1.8" opacity="0.75"/>`;
			s += roundLeafSvg(ctx, x, y, (i - 2) * 24 + rr(r, -6, 6), i < 2 ? 0.8 : 0.68, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
		});
	} else if (sub === 'rose') {
		[[78, 170, 200, 0.56], [122, 164, -20, 0.56], [68, 146, 208, 0.52], [132, 138, -28, 0.52], [84, 120, 200, 0.46], [116, 112, -28, 0.46]].forEach(([x, y, rot, sc], i) => {
			s += compoundLeafSvg(ctx, x + rr(r, -2, 2), y + rr(r, -2, 2), rot + rr(r, -6, 6), sc, i % 2 === 0 ? ctx.lDark : ctx.l, ctx.d, 2);
		});
		s += `<path d="M98 180 l -5 -3 M104 168 l 5 -3 M96 154 l -5 -3 M106 142 l 5 -3" fill="none" stroke="${ctx.d}" stroke-width="1.8" stroke-linecap="round"/>`;
	} else if (sub === 'poppy' || sub === 'anemone') {
		[[86, 182, 204, 0.82], [116, 176, -24, 0.82], [78, 164, 212, 0.7], [122, 156, -30, 0.7]].forEach(([x, y, rot, sc], i) => {
			s += lobedLeafSvg(ctx, x, y, rot + rr(r, -4, 4), sc, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
		});
	} else if (sub === 'iris') {
		[-58, -42, -27, -12, 4, 19, 34, 50].forEach((a, i) => {
			s += strapLeafSvg(ctx, 100 + (i - 3.5) * 2.4, 193, a + rr(r, -4, 4), rr(r, 44, 62), 5.2, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
		});
	} else if (low && sub === 'trillium') {
		[0, 120, 240].forEach((a) => {
			s += leafSvg(ctx, 100, 188, a + 180, 0.82, ctx.l, ctx.d);
		});
	} else if (sub === 'dianthus') {
		const cols = [ctx.l, ctx.lLight, ctx.lDark];
		for (let i = 0; i < 7; i++) s += strapLeafSvg(ctx, 100 + (i - 3) * 3, 193, (i - 3) * 12 + rr(r, -4, 4), rr(r, 26, 42), 2.2, cols[i % 3], ctx.d);
	} else if (sub === 'marigold' || sub === 'dahlia' || sub === 'peony' || sub === 'sweetpea' || sub === 'calendula') {
		[[86, 178, 206, 0.76], [116, 172, -24, 0.76], [78, 160, 212, 0.68], [122, 152, -30, 0.68], [88, 140, 204, 0.58], [114, 132, -28, 0.58]].forEach(([x, y, rot, sc], i) => {
			if (sub === 'sweetpea' || sub === 'peony') s += compoundLeafSvg(ctx, x, y, rot, sc * 0.9, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d, 2);
			else s += leafSvg(ctx, x, y, rot, sc, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
		});
	} else {
		const leafSpots: [number, number, number, number][] = low
			? [[82, 188, 202, 0.72], [118, 188, -22, 0.72], [72, 180, 214, 0.62], [128, 180, -34, 0.62], [100, 186, 250, 0.58]]
			: sub === 'sunflower'
				? [[86, 166, 206, 1.05], [114, 150, -24, 1.05], [86, 140, 208, 0.9], [116, 124, -28, 0.86]]
				: [[86, 178, 206, 0.78], [114, 174, -24, 0.78], [80, 160, 212, 0.7], [120, 152, -30, 0.7], [90, 142, 204, 0.6], [112, 132, -28, 0.6]];
		leafSpots.forEach(([x, y, rot, sc], i) => {
			s += leafSvg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), rot + rr(r, -5, 5), sc, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
		});
	}
	if (sub === 'sweetpea') s += tendrilSvg(ctx, 92, 168, 35, 0.9) + tendrilSvg(ctx, 114, 160, -40, 0.8);
	if (sub === 'celosia_crest') {
		s += leafSvg(ctx, 84, 186, 204, 0.86, ctx.lDark, ctx.d) + leafSvg(ctx, 116, 184, -24, 0.86, ctx.lDark, ctx.d);
	}

	if (ctx.rank === 3) {
		flowerSpots.slice(0, 4).forEach(([x, y, sc]) => {
			const anchorY = sub === 'bell' ? y + 8 : y + 4;
			s += budSvg(ctx, x, anchorY + 2, sc * 0.84, rr(r, -10, 10), ctx.fLight);
		});
	} else if (ctx.showBloom) {
		flowerSpots.forEach(([x, y, sc, rot], i) => {
			if (sub === 'sunflower' && i === 1 && ctx.rank < 5) return;
			s += flowerHeadSvg(ctx, sub, x + rr(r, -2, 2), y + rr(r, -2, 2), sc, rot + rr(r, -6, 6));
		});
		if (sub === 'sunflower' && ctx.rank === 5) s += sparkleSvg(ctx, 66, 68, 0.8);
	}
	if (ctx.rank === 5 && sub !== 'sunflower') {
		s += sparkleSvg(ctx, 62, 108, 0.7) + sparkleSvg(ctx, 140, 96, 0.62);
	}
	return s;
}

/* ------------------------------ 月季 ------------------------------ */

function roseBudSvg(ctx: Ctx, x: number, y: number, sc: number, rot: number): string {
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})">
		<path d="M0 10 C -9 4, -9 -10, 0 -19 C 9 -10, 9 4, 0 10 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.3"/>
		<path d="M0 11 C -7 10, -11 5, -7 -1 C -4 4, -2 7, 0 11 Z" fill="${ctx.lDark}"/>
		<path d="M0 11 C 7 10, 11 5, 7 -1 C 4 4, 2 7, 0 11 Z" fill="${ctx.lDark}"/>
		<path d="M0 8 C -4 2, -4 -6, 0 -12 C 4 -6, 4 2, 0 8 Z" fill="${ctx.fLight}" opacity="0.65"/>
	</g>`;
}

function renderRose(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 59);
	let s = `<ellipse cx="100" cy="193" rx="43" ry="6" fill="${ctx.soilDark}" opacity="0.28"/>`;
	s += `<path d="M100 195 C 97 168, 103 138, 100 106 M100 174 C 84 164, 72 152, 64 130 M100 160 C 118 150, 130 138, 137 118 M100 146 C 90 134, 84 122, 84 108" fill="none" stroke="${ctx.d}" stroke-width="4.2" stroke-linecap="round"/>`;
	s += `<path d="M92 178 l -6 -3 M108 170 l 6 -3 M90 154 l -6 -3 M112 146 l 6 -3 M94 132 l -5 -3 M108 126 l 5 -3" fill="none" stroke="${ctx.d}" stroke-width="2" stroke-linecap="round"/>`;
	[[78, 170, 200, 0.56], [122, 164, -20, 0.56], [68, 146, 208, 0.52], [132, 138, -28, 0.52], [84, 120, 200, 0.46], [116, 112, -28, 0.46]].forEach(([x, y, rot, sc], i) => {
		s += compoundLeafSvg(ctx, x + rr(r, -2, 2), y + rr(r, -2, 2), rot + rr(r, -6, 6), sc, i % 2 === 0 ? ctx.lDark : ctx.l, ctx.d, 2);
	});
	const blooms: [number, number, number, number][] = [[100, 96, 1.04, 0], [66, 130, 0.76, -10], [134, 122, 0.8, 10], [86, 148, 0.56, -6]];
	if (ctx.rank === 3) {
		blooms.slice(0, 3).forEach(([x, y, sc]) => s += roseBudSvg(ctx, x, y + 4, sc * 0.9, rr(r, -10, 10)));
	} else if (ctx.showBloom) {
		blooms.forEach(([x, y, sc, rot], i) => {
			if (i === 3 && ctx.rank < 5) return;
			s += roseHeadSvg(ctx, x + rr(r, -2, 2), y + rr(r, -2, 2), sc * 1.45, rot + rr(r, -6, 6));
			// 半重瓣花心露出的黄色雄蕊
			s += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(2.3 * sc)}" fill="#f6d56a" opacity="0.8"/>`;
		});
		if (ctx.rank === 5) s += sparkleSvg(ctx, 60, 96, 0.75) + sparkleSvg(ctx, 142, 88, 0.65);
	}
	return s;
}

/* ------------------------------ 观赏草 ------------------------------ */

function renderGrass(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 61);
	const sub = ctx.visual.sub;
	let s = `<ellipse cx="100" cy="193" rx="40" ry="5.5" fill="${ctx.soilDark}" opacity="0.28"/>`;
	if (sub === 'bamboo') {
		[86, 100, 114].forEach((x, i) => {
			const topY = 60 + i * 8;
			s += `<path d="M${x} 194 C ${x + (i - 1) * 3} 150, ${x - (i - 1) * 2} 100, ${x + (i - 1) * 4} ${topY}" fill="none" stroke="${ctx.l}" stroke-width="5.4" stroke-linecap="round"/>`;
			for (let y = 176; y > topY + 12; y -= 26) {
				s += `<path d="M${x - 4} ${y} L ${x + 4} ${y}" stroke="${ctx.d}" stroke-width="1.8" opacity="0.55"/>`;
				const side = (Math.floor((176 - y) / 26) + i) % 2 === 0 ? -1 : 1;
				s += leafSvg(ctx, x, y, side > 0 ? -28 : 206, rr(r, 0.45, 0.58), ctx.lLight, ctx.d);
			}
		});
		return s;
	}
	const bladeColors = ctx.grassWinter ? ['#d9c59c', '#c8b184', '#e8d9b7'] : [ctx.l, ctx.lDark, ctx.lLight];
	for (let i = 0; i < 13; i++) {
		const t = i / 12;
		const angle = -62 + t * 124 + rr(r, -5, 5);
		const len = rr(r, 36, 68) * (sub === 'plume' ? 1.08 : 1);
		const width = rr(r, 2.6, 4.2);
		s += `<g transform="translate(${n(100 + (t - 0.5) * 20)} 194) rotate(${n(angle)})"><path d="M0 0 C ${n(-width * 1.2)} ${n(-len * 0.38)}, ${n(-width * 0.4)} ${n(-len * 0.74)}, ${n(width * 0.9)} ${n(-len)} C ${n(width * 1.3)} ${n(-len * 0.6)}, ${n(width * 1.1)} ${n(-len * 0.24)}, ${n(width * 0.7)} 0 Z" fill="${bladeColors[i % 3]}"/></g>`;
	}
	if (sub === 'plume' || ctx.showBloom) {
		for (let i = 0; i < (sub === 'plume' ? 3 : 2); i++) {
			const x = 84 + i * 16;
			const topY = 78 + i * 8;
			const plumeCol = ctx.grassWinter ? '#eadcbc' : ctx.f;
			const plumeLight = ctx.grassWinter ? '#f5ecd6' : ctx.fLight;
			const bx = x + (i - 1) * 4;
			s += `<path d="M${x} 194 Q ${x + (i - 1) * 10} 130 ${bx} ${topY + 16}" fill="none" stroke="${bladeColors[0]}" stroke-width="2.4" stroke-linecap="round"/>`;
			if (ctx.rank === 3) s += budSvg(ctx, bx, topY + 14, 0.8, 0, plumeLight);
			else if (ctx.showBloom) {
				for (let k = 0; k < 7; k++) {
					const yy = topY + k * 3.6;
					const xx = bx + (k % 2 === 0 ? -3 : 3);
					s += `<ellipse cx="${n(xx)}" cy="${n(yy)}" rx="3.6" ry="8" transform="rotate(${k % 2 === 0 ? -18 : 18} ${n(xx)} ${n(yy)})" fill="${k % 2 === 0 ? plumeCol : plumeLight}" opacity="0.92"/>`;
				}
				s += `<ellipse cx="${n(bx)}" cy="${n(topY - 6)}" rx="4" ry="9" fill="${plumeLight}" opacity="0.9"/>`;
			}
		}
	}
	if (ctx.rank === 5) s += sparkleSvg(ctx, 60, 120, 0.6) + sparkleSvg(ctx, 140, 110, 0.6);
	return s;
}

/* ------------------------------ 地被植物 ------------------------------ */

function renderGroundcover(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 67);
	const sub = ctx.visual.sub;
	let s = `<ellipse cx="100" cy="193" rx="58" ry="7" fill="${ctx.soilDark}" opacity="0.28"/>`;
	if (sub === 'strawberry') {
		[[70, 174], [128, 170], [88, 184], [116, 186], [100, 164]].forEach(([cx, cy]) => {
			for (let k = -1; k <= 1; k++) s += leafSvg(ctx, cx, cy, k * 46 + rr(r, -6, 6), rr(r, 0.42, 0.52), k === 0 ? ctx.l : ctx.lLight, ctx.d);
		});
		s += `<path d="M100 190 Q 78 178 66 160 M100 190 Q 122 176 136 158" fill="none" stroke="${ctx.stem}" stroke-width="2.4" stroke-linecap="round" opacity="0.7"/>`;
		const flowerSpots: [number, number, number][] = [[74, 156, 0.6], [124, 150, 0.58], [100, 138, 0.64]];
		if (ctx.rank === 3) flowerSpots.forEach(([x, y, sc]) => s += budSvg(ctx, x, y + 12, sc, 0, ctx.fLight));
		else if (ctx.showBloom) {
			flowerSpots.forEach(([x, y, sc]) => s += bloom5Svg(ctx, x, y, sc, rr(r, 0, 72)));
			[[78, 180, 6.4], [122, 176, 6.2], [98, 186, 5.8], [136, 176, 5.2]].slice(0, ctx.rank === 5 ? 4 : 3).forEach(([x, y, rad]) => s += fruitSvg(ctx, x, y, rad, rad * 1.08, 0, { calyx: true, stem: true }));
		}
		if (ctx.rank === 5) s += sparkleSvg(ctx, 56, 144, 0.6) + sparkleSvg(ctx, 142, 138, 0.6);
		return s;
	}
	[[100, 190, 54, 172], [100, 190, 146, 170], [100, 190, 70, 186], [100, 190, 132, 184], [100, 190, 100, 166]].forEach(([x1, y1, x2, y2]) => {
		s += `<path d="M${x1} ${y1} Q ${n((x1 + x2) / 2)} ${n(Math.min(y1, y2) - 7)} ${x2} ${y2}" fill="none" stroke="${ctx.stem}" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>`;
	});
	[[64, 176, 200, 0.45], [84, 180, 190, 0.4], [114, 180, -12, 0.4], [136, 174, -20, 0.45], [74, 166, 205, 0.38], [124, 162, -25, 0.38], [98, 168, 230, 0.36]]
		.forEach(([x, y, rot, sc], i) => s += leafSvg(ctx, x, y, rot + rr(r, -6, 6), sc, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d));
	const flowers: [number, number, number][] = [[58, 168, 0.58], [82, 160, 0.62], [102, 150, 0.56], [124, 154, 0.6], [144, 166, 0.56], [90, 178, 0.48], [118, 178, 0.48]];
	if (ctx.rank === 3) flowers.slice(0, 5).forEach(([x, y, sc]) => s += budSvg(ctx, x, y + 6, sc, 0, ctx.fLight));
	else if (ctx.showBloom) flowers.slice(0, ctx.rank === 5 ? 7 : 5).forEach(([x, y, sc]) => s += bloom5Svg(ctx, x, y, sc, rr(r, 0, 72)));
	if (ctx.rank === 5) s += sparkleSvg(ctx, 48, 152, 0.6) + sparkleSvg(ctx, 150, 146, 0.6);
	return s;
}

/* ------------------------------ 盆栽观叶 ------------------------------ */

function potSvg(ctx: Ctx, style = 0): string {
	const palettes = [
		['#d9b28c', '#bd9169', '#e7c9a8'],
		['#b9cdb8', '#93b092', '#d3e2d2'],
		['#d8c7b4', '#b9a58f', '#eadfd1']
	];
	const [main, dark, light] = palettes[style % palettes.length];
	return `<g>
		<ellipse cx="100" cy="198" rx="35" ry="5" fill="#2d3a2f" opacity="0.14"/>
		<path d="M70 197 L 76 164 Q 100 158 124 164 L 130 197 Z" fill="${main}" stroke="${dark}" stroke-width="1.6"/>
		<path d="M104 164 L 110 197 L 130 197 L 124 164 Z" fill="${dark}" opacity="0.25"/>
		<path d="M76 181 Q 100 189 124 181" fill="none" stroke="${light}" stroke-width="4" stroke-linecap="round" opacity="0.7"/>
		<rect x="68" y="157" width="64" height="12" rx="6" fill="${light}" stroke="${dark}" stroke-width="1.4"/>
		<ellipse cx="100" cy="160" rx="26" ry="4.4" fill="#7d5a3a"/>
	</g>`;
}

function monsteraLeafSvg(ctx: Ctx, x: number, y: number, rot: number, sc: number, color: string, dark: string): string {
	const variegated =
		ctx.pattern === 'variegated'
			? `<path d="M18 -18 C 28 -26, 40 -28, 50 -22 C 42 -14, 30 -10, 18 -18 Z" fill="#f6ecc0" opacity="0.8"/>`
			: '';
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})">
		<path fill-rule="evenodd" d="M0 0 C 10 -20, 34 -34, 56 -26 C 68 -20, 70 -4, 58 8 C 46 20, 22 22, 0 0 Z M 26 -12 a 4.4 6.4 0 1 0 8.8 0 a 4.4 6.4 0 1 0 -8.8 0 Z M 43 -5 a 4.2 5.4 0 1 0 8.4 0 a 4.2 5.4 0 1 0 -8.4 0 Z" fill="${color}"/>
		<path d="M4 -1 C 20 -8, 40 -14, 58 -10" fill="none" stroke="${dark}" stroke-width="1.8" stroke-linecap="round" opacity="0.55"/>
		<path d="M20 -6 L 27 -12 M 36 2 L 43 -3 M 48 8 L 54 4" fill="none" stroke="${dark}" stroke-width="1.3" stroke-linecap="round" opacity="0.4"/>
		${variegated}
	</g>`;
}

function renderHouseplant(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 71);
	const sub = ctx.visual.sub;
	const potStyle = ctx.visual.seed % 3;
	let s = '';
	let body = '';

	if (sub === 'monstera') {
		body += `<path d="M100 160 C 100 144, 96 132, 92 122 M100 158 C 104 140, 110 132, 114 126 M100 158 C 96 148, 88 142, 82 140 M100 158 C 108 152, 114 152, 120 152" fill="none" stroke="${ctx.stem}" stroke-width="3.4" stroke-linecap="round"/>`;
		body += monsteraLeafSvg(ctx, 90, 124, -140, 0.95, ctx.lDark, ctx.d);
		body += monsteraLeafSvg(ctx, 112, 128, -42, 0.95, ctx.l, ctx.d);
		body += monsteraLeafSvg(ctx, 80, 142, -158, 0.78, ctx.l, ctx.d);
		body += monsteraLeafSvg(ctx, 122, 154, 8, 0.78, ctx.lLight, ctx.d);
	} else if (sub === 'fiddle') {
		body += `<path d="M100 160 C 99 130, 101 100, 100 68" fill="none" stroke="${ctx.bark}" stroke-width="5" stroke-linecap="round"/>`;
		body += leafSvg(ctx, 100, 136, 204, 0.92, ctx.lDark, ctx.d);
		body += leafSvg(ctx, 100, 118, -24, 0.9, ctx.l, ctx.d);
		body += leafSvg(ctx, 100, 98, 200, 0.82, ctx.l, ctx.d);
		body += leafSvg(ctx, 100, 80, -30, 0.78, ctx.lLight, ctx.d);
		body += leafSvg(ctx, 100, 68, -90, 0.64, ctx.lLight, ctx.d);
	} else if (sub === 'trailing') {
		// 顶部叶
		body += leafSvg(ctx, 100, 158, 204, 0.7, ctx.l, ctx.d);
		body += leafSvg(ctx, 100, 158, -24, 0.7, ctx.l, ctx.d);
		body += leafSvg(ctx, 100, 144, 215, 0.56, ctx.lLight, ctx.d);
		body += leafSvg(ctx, 100, 142, -35, 0.56, ctx.lLight, ctx.d);
		// 垂下的藤蔓
		const vines: [number, number, number][] = [
			[78, 160, 62], [122, 160, 138], [86, 162, 52], [114, 162, 148]
		];
		vines.forEach(([x0, y0, xEnd], vi) => {
			const yEnd = 202 - (vi % 2) * 6;
			body += `<path d="M${x0} ${y0} C ${x0 + (xEnd - x0) * 0.7} ${y0 + 16}, ${xEnd} ${y0 + 24}, ${xEnd} ${yEnd}" fill="none" stroke="${ctx.stem}" stroke-width="2.4" stroke-linecap="round"/>`;
			for (let k = 0; k < 4; k++) {
				const t = 0.18 + k * 0.22;
				const xx = x0 + (xEnd - x0) * t + rr(r, -2, 2);
				const yy = y0 + 8 + k * 11;
				const side = k % 2 === 0 ? 1 : -1;
				body += leafSvg(ctx, xx, yy, side > 0 ? 20 : 170, 0.34, k % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
			}
		});
	} else if (sub === 'snake') {
		const blades: [number, number, number, number][] = [
			[80, 160, -10, 0.95], [92, 160, -4, 1.08], [104, 160, 5, 1.05], [116, 160, 12, 0.92], [98, 160, 180, 0.82]
		];
		blades.forEach(([x, y, rot, sc], i) => {
			body += `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${sc})">
				<path d="M-5 0 C -8 -30, -5 -66, 0 -88 C 5 -66, 8 -30, 5 0 Z" fill="${i % 2 === 0 ? ctx.l : ctx.lDark}"/>
				<path d="M-3 -6 C -5 -32, -3 -60, 0 -80 C 3 -60, 5 -32, 3 -6" fill="none" stroke="${ctx.lLight}" stroke-width="2.2" opacity="0.7"/>
				<path d="M-5 0 C -8 -30, -5 -66, 0 -88 C 5 -66, 8 -30, 5 0 Z" fill="none" stroke="#e3d38a" stroke-width="1.6" opacity="0.8"/>
			</g>`;
		});
	} else if (sub === 'zz') {
		body += `<path d="M100 160 C 97 142, 96 120, 98 96 M100 160 C 104 144, 108 132, 114 120 M100 160 C 96 150, 88 142, 80 136" fill="none" stroke="${ctx.stem}" stroke-width="3.2" stroke-linecap="round"/>`;
		const spots: [number, number, number][] = [
			[100, 146, 8.5], [100, 128, 9], [100, 110, 9.4], [100, 94, 8], [86, 136, 7.4], [114, 130, 8],
			[80, 124, 7], [120, 114, 7.6], [114, 148, 6.8], [86, 150, 6.6]
		];
		spots.forEach(([x, y, rad], i) => {
			body += `<ellipse cx="${x + (i % 2 === 0 ? -4 : 4)}" cy="${y}" rx="${rad}" ry="${rad * 1.18}" fill="${i % 3 === 0 ? ctx.lLight : i % 3 === 1 ? ctx.l : ctx.lDark}"/>`;
			body += `<ellipse cx="${x + (i % 2 === 0 ? -6 : 2)}" cy="${y - rad * 0.35}" rx="${rad * 0.32}" ry="${rad * 0.2}" fill="#fff" opacity="0.24"/>`;
		});
	} else if (sub === 'fern') {
		const fronds: [number, number, number][] = [
			[64, 84, 0.95], [136, 82, 0.95], [82, 64, 1.02], [118, 62, 1.02], [100, 56, 0.9]
		];
		fronds.forEach(([xEnd, yEnd, sc], fi) => {
			body += `<path d="M100 160 Q ${n((100 + xEnd) / 2 + (fi % 2 === 0 ? -8 : 8))} ${n(yEnd + 30)} ${xEnd} ${yEnd}" fill="none" stroke="${ctx.stem}" stroke-width="2.4" stroke-linecap="round"/>`;
			for (let k = 1; k <= 7; k++) {
				const t = k / 8;
				const xx = 100 + (xEnd - 100) * t;
				const yy = 160 + (yEnd - 160) * t - Math.sin(t * Math.PI) * 10;
				const len = 10 - k * 0.8;
				body += `<ellipse cx="${n(xx - len * 0.8)}" cy="${n(yy)}" rx="${n(len * 0.8)}" ry="3" transform="rotate(-28 ${n(xx)} ${n(yy)})" fill="${k % 2 === 0 ? ctx.l : ctx.lLight}"/>`;
				body += `<ellipse cx="${n(xx + len * 0.8)}" cy="${n(yy)}" rx="${n(len * 0.8)}" ry="3" transform="rotate(28 ${n(xx)} ${n(yy)})" fill="${k % 2 === 0 ? ctx.lLight : ctx.l}"/>`;
			}
		});
	} else if (sub === 'palm') {
		body += `<path d="M100 160 C 97 140, 102 120, 100 100" fill="none" stroke="${ctx.bark}" stroke-width="5" stroke-linecap="round"/>`;
		const fronds: [number, number, number][] = [
			[58, 82, -28], [142, 80, 28], [76, 58, -10], [124, 56, 10], [100, 50, 0]
		];
		fronds.forEach(([xEnd, yEnd, rot], fi) => {
			body += `<g transform="translate(100 100) rotate(${rot})">${leafSvg(ctx, 0, 0, -90 + (fi - 2) * 8, 1.0, fi % 2 === 0 ? ctx.l : ctx.lLight, ctx.d)}</g>`;
			for (let k = 0; k < 3; k++) {
				body += `<ellipse cx="${n(xEnd + (k - 1) * 6)}" cy="${n(yEnd + 8 + k * 5)}" rx="3" ry="7" fill="${ctx.lDark}" opacity="0.5"/>`;
			}
		});
	} else if (sub === 'lily') {
		body += leafSvg(ctx, 100, 160, 204, 0.9, ctx.lDark, ctx.d);
		body += leafSvg(ctx, 100, 160, -24, 0.9, ctx.l, ctx.d);
		body += leafSvg(ctx, 100, 156, 220, 0.7, ctx.l, ctx.d);
		body += leafSvg(ctx, 100, 156, -40, 0.7, ctx.lLight, ctx.d);
		body += `<path d="M100 158 C 100 136, 99 122, 100 108" fill="none" stroke="${ctx.stem}" stroke-width="2.6" stroke-linecap="round"/>`;
		if (ctx.rank === 3) {
			body += budSvg(ctx, 100, 104, 1.0, 0, ctx.fLight);
		} else if (ctx.showBloom) {
			body += `<path d="M100 108 C 82 96, 82 74, 100 64 C 118 74, 118 96, 100 108 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.5"/>`;
			body += `<path d="M100 84 C 100 96, 101 106, 100 116" fill="none" stroke="${ctx.center}" stroke-width="3" stroke-linecap="round"/>`;
			body += `<ellipse cx="96" cy="78" rx="4" ry="7" fill="#fff" opacity="0.32" transform="rotate(-24 96 78)"/>`;
		}
	} else {
		// leafy
		body += leafSvg(ctx, 100, 158, 204, 0.95, ctx.l, ctx.d);
		body += leafSvg(ctx, 100, 158, -24, 0.95, ctx.lDark, ctx.d);
		body += leafSvg(ctx, 100, 150, 222, 0.82, ctx.lLight, ctx.d);
		body += leafSvg(ctx, 100, 150, -42, 0.82, ctx.l, ctx.d);
		body += leafSvg(ctx, 100, 146, 260, 0.7, ctx.lLight, ctx.d);
	}

	s += potSvg(ctx, potStyle);
	s += body;

	// 小佛焰/花朵：非白掌类在花期点缀
	if (sub !== 'lily' && sub !== 'fern' && sub !== 'snake') {
		if (ctx.rank === 3) {
			s += budSvg(ctx, 82, 94, 0.62, -8, ctx.fLight);
		} else if (ctx.showBloom) {
			s += bloom5Svg(ctx, 82, 86, 0.66, 0);
			if (ctx.rank === 5) s += bloom5Svg(ctx, 122, 92, 0.56, 12);
		}
	}
	if (ctx.rank === 5) {
		s += sparkleSvg(ctx, 56, 82, 0.65);
		s += sparkleSvg(ctx, 144, 76, 0.6);
	}
	return s;
}

/* ------------------------------ 多肉植物 ------------------------------ */

function succLeafSvg(
	ctx: Ctx,
	x: number,
	y: number,
	rot: number,
	sc: number,
	color: string,
	dark: string,
	tip: string
): string {
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})">
		<path d="M0 0 C 9 2, 12 -10, 0 -30 C -12 -10, -9 2, 0 0 Z" fill="${color}"/>
		<path d="M0 -4 C 3 -9, 3 -17, 0 -24" fill="none" stroke="${dark}" stroke-width="1.3" stroke-linecap="round" opacity="0.4"/>
		<ellipse cx="0" cy="-27" rx="2.8" ry="3.4" fill="${tip}" opacity="0.78"/>
		${ctx.pattern === 'variegated' ? `<path d="M-2 -8 C 2 -14, 2 -20, 0 -24 C -1 -18, -2 -13, -2 -8 Z" fill="#f6ecc0" opacity="0.75"/>` : ''}
	</g>`;
}

function renderSucculent(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 73);
	const sub = ctx.visual.sub;
	const tipColor = isGreenHue(ctx.palette.f) ? ctx.lLight : ctx.f;
	let s = `<ellipse cx="100" cy="192" rx="44" ry="7" fill="${ctx.soilDark}" opacity="0.3"/>`;
	// 小石子
	s += `<circle cx="64" cy="188" r="4" fill="#d8cbb6"/><circle cx="138" cy="190" r="3.4" fill="#c9b9a2"/><circle cx="128" cy="196" r="2.6" fill="#e0d4c2"/>`;

	if (sub === 'desert_rose') {
		// 沙漠玫瑰：膨大茎干 + 少量肉质叶 + 粉红喇叭花
		s += `<path d="M88 193 C 90 168, 92 146, 86 124 C 82 112, 86 102, 98 100 C 110 98, 114 108, 112 120 C 108 142, 112 168, 114 193 Z" fill="${ctx.bark}" stroke="${ctx.barkDark}" stroke-width="1.4"/><path d="M102 193 C 104 168, 107 144, 104 122" fill="none" stroke="${ctx.barkDark}" stroke-width="2" opacity="0.35"/><path d="M94 122 C 92 140, 94 162, 92 182 M108 120 C 107 144, 109 166, 108 184" fill="none" stroke="${ctx.barkDark}" stroke-width="1.1" opacity="0.25"/>`;
		[[86, 104, 204, 0.55], [114, 106, -24, 0.55], [92, 90, 208, 0.5], [108, 90, -28, 0.5], [100, 78, 260, 0.46]].forEach(([x, y, rot, sc], i) => {
			s += leafSvg(ctx, x, y, rot, sc, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
		});
		if (ctx.rank === 3) {
			s += budSvg(ctx, 100, 72, 0.8, 0, ctx.fLight);
		} else if (ctx.showBloom) {
			s += `<path d="M100 90 C 100 76, 99 68, 100 60" fill="none" stroke="${ctx.stem}" stroke-width="2.4" stroke-linecap="round"/>` + flowerHeadSvg(ctx, 'trumpet', 100, 58, 1.12, 0) + flowerHeadSvg(ctx, 'trumpet', 78, 76, 0.72, -10) + flowerHeadSvg(ctx, 'trumpet', 122, 74, 0.72, 10);
		}
		if (ctx.rank === 5) s += sparkleSvg(ctx, 60, 110, 0.6) + sparkleSvg(ctx, 142, 104, 0.6);
		return s;
	}
	if (sub === 'rosette') {
		const outer = [-78, -58, -38, -18, 2, 22, 42, 62, 82];
		const mid = [-64, -40, -16, 8, 32, 56];
		const inner = [-45, -15, 15, 45];
		outer.forEach((angle, i) => {
			s += succLeafSvg(ctx, 100, 188, angle + rr(r, -4, 4), rr(r, 0.95, 1.08), i % 2 === 0 ? ctx.l : ctx.lDark, ctx.d, tipColor);
		});
		mid.forEach((angle, i) => {
			s += succLeafSvg(ctx, 100, 180, angle + rr(r, -4, 4), rr(r, 0.72, 0.84), i % 2 === 0 ? ctx.lLight : ctx.l, ctx.d, tipColor);
		});
		inner.forEach((angle, i) => {
			s += succLeafSvg(ctx, 100, 170, angle + rr(r, -4, 4), rr(r, 0.5, 0.6), ctx.lLight, ctx.d, tipColor);
		});
		s += `<circle cx="100" cy="168" r="5" fill="${ctx.lLight}"/><circle cx="100" cy="168" r="2.2" fill="${tipColor}" opacity="0.7"/>`;
		if (ctx.rank === 3) {
			s += `<path d="M100 168 C 102 148, 102 132, 100 122" fill="none" stroke="${ctx.stem}" stroke-width="2.4" stroke-linecap="round"/>`;
			s += budSvg(ctx, 100, 116, 0.8, 0, ctx.fLight);
		} else if (ctx.showBloom) {
			s += `<path d="M100 168 C 104 146, 104 130, 100 120" fill="none" stroke="${ctx.stem}" stroke-width="2.6" stroke-linecap="round"/>`;
			s += flowerHeadSvg(ctx, 'cluster', 100, 112, 0.88, 0);
		}
	} else if (sub === 'cactus') {
		s += `<ellipse cx="100" cy="164" rx="26" ry="38" fill="${ctx.l}"/>`;
		s += `<path d="M82 132 C 76 158, 78 184, 88 198 M100 126 C 98 154, 98 180, 100 202 M118 132 C 124 158, 122 184, 112 198" fill="none" stroke="${ctx.d}" stroke-width="2.4" opacity="0.4"/>`;
		s += `<ellipse cx="90" cy="146" rx="7" ry="14" fill="${ctx.lLight}" opacity="0.4" transform="rotate(-12 90 146)"/>`;
		// 小刺
		for (let i = 0; i < 12; i++) {
			const xx = 80 + (i % 4) * 13 + rr(r, -2, 2);
			const yy = 136 + Math.floor(i / 4) * 20 + rr(r, -3, 3);
			s += `<path d="M${n(xx)} ${n(yy)} l ${i % 2 === 0 ? -4 : 4} -3" stroke="${ctx.lLight}" stroke-width="1.4" stroke-linecap="round"/>`;
		}
		if (ctx.rank === 3) {
			s += budSvg(ctx, 100, 122, 0.9, 0, ctx.fLight);
		} else if (ctx.showBloom) {
			s += flowerHeadSvg(ctx, 'cluster', 100, 118, 0.92, 0);
		}
	} else if (sub === 'jade') {
		s += `<path d="M100 192 C 98 166, 100 142, 100 116 M100 158 C 120 148, 128 132, 132 112 M100 146 C 80 138, 72 124, 68 108" fill="none" stroke="${ctx.bark}" stroke-width="4.6" stroke-linecap="round"/>`;
		const leaves: [number, number, number][] = [
			[100, 164, 0], [82, 170, 0], [118, 158, 0], [100, 140, 0], [74, 140, 0], [126, 132, 0],
			[100, 116, 0], [66, 114, 0], [134, 116, 0], [88, 128, 0], [112, 126, 0], [100, 96, 0]
		];
		leaves.forEach(([x, y], i) => {
			s += `<ellipse cx="${x}" cy="${y}" rx="8.4" ry="11" transform="rotate(${i % 2 === 0 ? -16 : 16} ${x} ${y})" fill="${i % 3 === 0 ? ctx.lLight : ctx.l}"/>`;
			s += `<ellipse cx="${x - 2}" cy="${y - 4}" rx="2.6" ry="3.6" fill="#fff" opacity="0.28"/>`;
		});
		if (ctx.rank === 3) {
			s += budSvg(ctx, 100, 88, 0.66, 0, ctx.fLight);
		} else if (ctx.showBloom) {
			s += bloom5Svg(ctx, 100, 86, 0.72, 0);
			s += bloom5Svg(ctx, 68, 98, 0.55, 12);
			s += bloom5Svg(ctx, 132, 102, 0.55, -12);
		}
	} else if (sub === 'pearls') {
		// 小盆 + 垂珠
		s += `<ellipse cx="100" cy="198" rx="28" ry="4.5" fill="#2d3a2f" opacity="0.13"/>`;
		s += `<path d="M80 196 L 84 176 Q 100 172 116 176 L 120 196 Z" fill="#d9b28c" stroke="#bd9169" stroke-width="1.4"/>`;
		s += `<rect x="78" y="170" width="44" height="9" rx="4.5" fill="#e7c9a8" stroke="#bd9169" stroke-width="1.2"/>`;
		const strands: [number, number, number, number][] = [
			[90, 172, 66, 196], [100, 172, 100, 198], [110, 172, 134, 198], [84, 172, 56, 180], [116, 172, 144, 182]
		];
		strands.forEach(([x0, y0, xEnd, yEnd], si) => {
			s += `<path d="M${x0} ${y0} C ${n(x0 + (xEnd - x0) * 0.4)} ${y0 + 12}, ${n(xEnd)} ${y0 + 8}, ${n(xEnd)} ${yEnd}" fill="none" stroke="${ctx.stem}" stroke-width="1.8"/>`;
			for (let k = 0; k < 6; k++) {
				const t = k / 5;
				const xx = x0 + (xEnd - x0) * t + rr(r, -1.5, 1.5);
				const yy = y0 + 6 + (yEnd - y0 - 4) * t;
				s += `<circle cx="${n(xx)}" cy="${n(yy)}" r="${n(4.4 - k * 0.15)}" fill="${k % 2 === 0 ? ctx.l : ctx.lLight}"/>`;
				s += `<circle cx="${n(xx - 1.2)}" cy="${n(yy - 1.4)}" r="1.3" fill="#fff" opacity="0.3"/>`;
			}
			void si;
		});
		if (ctx.showBloom) {
			s += bloom5Svg(ctx, 84, 162, 0.5, 0);
			s += bloom5Svg(ctx, 118, 158, 0.5, 12);
		} else if (ctx.rank === 3) {
			s += budSvg(ctx, 100, 158, 0.56, 0, ctx.fLight);
		}
	} else if (sub === 'lithops') {
		s += `<ellipse cx="88" cy="182" rx="17" ry="15" fill="${ctx.l}"/>`;
		s += `<ellipse cx="112" cy="182" rx="17" ry="15" fill="${ctx.lDark}"/>`;
		s += `<path d="M100 168 C 98 180, 98 190, 100 198" fill="none" stroke="${ctx.d}" stroke-width="2" opacity="0.6"/>`;
		s += `<ellipse cx="82" cy="178" rx="5" ry="3" fill="#fff" opacity="0.25" transform="rotate(-20 82 178)"/>`;
		s += `<path d="M74 176 l 8 3 M126 176 l -8 3 M100 170 l 0 8" stroke="${ctx.d}" stroke-width="1.4" opacity="0.5" stroke-linecap="round"/>`;
		if (ctx.rank === 3) {
			s += budSvg(ctx, 100, 156, 0.7, 0, ctx.fLight);
		} else if (ctx.showBloom) {
			s += bloom5Svg(ctx, 100, 150, 0.92, 0);
		}
	} else {
		// spiky (芦荟/十二卷)
		const angles = [-70, -48, -25, 0, 25, 48, 70];
		angles.forEach((angle, i) => {
			const sc = i === 3 ? 1.32 : 1 - Math.abs(i - 3) * 0.08;
			s += `<g transform="translate(100 192) rotate(${n(angle)}) scale(${n(sc)})">
				<path d="M0 0 C 7 2, 9 -12, 0 -46 C -9 -12, -7 2, 0 0 Z" fill="${i % 2 === 0 ? ctx.l : ctx.lDark}"/>
				<path d="M-3 -8 C -2 -20, -1 -32, 0 -40 C 1 -32, 2 -20, 3 -8" fill="none" stroke="${ctx.lLight}" stroke-width="1.6" opacity="0.75"/>
				${ctx.pattern === 'variegated' ? `<path d="M-2 -10 C 0 -22, 0 -30, 0 -38" stroke="#f6ecc0" stroke-width="2" opacity="0.8" fill="none"/>` : ''}
			</g>`;
		});
		if (ctx.rank === 3) {
			s += `<path d="M100 170 C 100 146, 100 130, 100 118" fill="none" stroke="${ctx.stem}" stroke-width="2.4" stroke-linecap="round"/>`;
			s += budSvg(ctx, 100, 112, 0.8, 0, ctx.fLight);
		} else if (ctx.showBloom) {
			s += `<path d="M100 170 C 102 146, 102 130, 100 118" fill="none" stroke="${ctx.stem}" stroke-width="2.6" stroke-linecap="round"/>`;
			s += flowerHeadSvg(ctx, 'bell', 100, 106, 0.9, 0);
		}
	}
	if (ctx.rank === 5) {
		s += sparkleSvg(ctx, 58, 128, 0.65);
		s += sparkleSvg(ctx, 142, 120, 0.6);
	}
	return s;
}

/* ------------------------------ 热带植物 ------------------------------ */

function hibiscusHeadSvg(ctx: Ctx, x: number, y: number, sc: number, rot: number): string {
	const petals = [0, 72, 144, 216, 288]
		.map(
			(angle) =>
				`<ellipse cx="0" cy="-13" rx="15" ry="14" transform="rotate(${angle})" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.6"/>`
		)
		.join('');
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(sc)})">
		${petals}
		<circle r="5.5" fill="${ctx.centerDark}" opacity="0.55"/>
		<path d="M0 0 C 2 -12, 8 -20, 14 -26" fill="none" stroke="${ctx.center}" stroke-width="3" stroke-linecap="round"/>
		<circle cx="14" cy="-26" r="4" fill="${ctx.center}"/>
		<circle cx="10" cy="-20" r="2" fill="${ctx.centerLight}"/><circle cx="18" cy="-22" r="2" fill="${ctx.centerLight}"/><circle cx="12" cy="-29" r="2" fill="${ctx.centerLight}"/>
		${speckleDots(ctx, [[-8, -8], [8, -6], [0, -16]], 1.4)}
	</g>`;
}

function renderTropical(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 79);
	const sub = ctx.visual.sub;
	let s = `<ellipse cx="100" cy="193" rx="46" ry="7" fill="${ctx.soilDark}" opacity="0.28"/>`;

	if (sub === 'banana') {
		s += `<path d="M88 196 C 92 166, 92 136, 96 106 L 108 106 C 112 136, 112 168, 116 196 Z" fill="${isGreenHue(ctx.palette.l) ? ctx.stem : '#8ba866'}"/>`;
		s += `<path d="M104 196 C 106 166, 108 140, 110 112 L 108 106 C 112 136, 112 168, 116 196 Z" fill="${ctx.d}" opacity="0.3"/>`;
		const leafAnchors: [number, number, number, number][] = [
			[98, 106, -155, 1.25], [104, 104, -25, 1.3], [98, 110, -115, 1.1], [106, 110, -65, 1.1], [102, 100, -90, 0.95]
		];
		leafAnchors.forEach(([x, y, rot, sc], i) => {
			s += leafSvg(ctx, x, y, rot + rr(r, -4, 4), sc, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
		});
		if (ctx.rank === 3) {
			s += budSvg(ctx, 116, 118, 0.7, 30, ctx.fLight);
		} else if (ctx.showBloom) {
			const bunch: [number, number][] = [[112, 122], [120, 132], [108, 136], [118, 144], [104, 150]];
			bunch.forEach(([x, y], i) => {
				s += fruitSvg(ctx, x + i * 1.6, y, 4.4, 10.5, 22 + i * 4, { stem: false, highlight: true });
			});
		}
	} else if (sub === 'palm') {
		s += `<path d="M96 196 C 94 160, 100 128, 100 94" fill="none" stroke="${ctx.bark}" stroke-width="10" stroke-linecap="round"/>`;
		for (let k = 0; k < 4; k++) {
			s += `<path d="M${92 + k * 1.2} ${168 - k * 20} L ${104 + k * 0.4} ${168 - k * 20}" stroke="${ctx.barkDark}" stroke-width="2" opacity="0.55"/>`;
		}
		const fronds = [-150, -110, -70, -30, -90];
		fronds.forEach((rot, i) => {
			s += leafSvg(ctx, 100, 96, rot + rr(r, -4, 4), i === 4 ? 0.95 : 1.22, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
		});
		if (ctx.showBloom) {
			s += fruitSvg(ctx, 92, 108, 7, 7.4, 0, { stem: false });
			if (ctx.rank === 5) s += fruitSvg(ctx, 106, 112, 6.4, 6.8, 0, { stem: false });
		} else if (ctx.rank === 3) {
			s += `<circle cx="92" cy="106" r="5" fill="${ctx.lDark}"/>`;
		}
	} else if (sub === 'hibiscus') {
		s += `<path d="M100 196 C 98 170, 102 144, 100 116 M100 168 C 82 158, 72 144, 68 126 M100 156 C 118 146, 128 132, 132 114" fill="none" stroke="${ctx.d}" stroke-width="4.4" stroke-linecap="round"/>`;
		[[80, 170, 204, 0.68], [120, 164, -24, 0.68], [70, 148, 212, 0.62], [130, 140, -30, 0.62], [86, 124, 202, 0.56], [116, 112, -24, 0.56], [100, 136, 240, 0.52]].forEach(([x, y, rot, sc], i) => {
			s += leafSvg(ctx, x, y, rot + rr(r, -4, 4), sc, i % 2 === 0 ? ctx.l : ctx.lDark, ctx.d);
		});
		if (ctx.rank === 3) {
			s += budSvg(ctx, 88, 108, 0.9, -8, ctx.fLight);
			s += budSvg(ctx, 120, 104, 0.8, 10, ctx.fLight);
		} else if (ctx.showBloom) {
			s += hibiscusHeadSvg(ctx, 100, 100, 0.98, 0);
			s += hibiscusHeadSvg(ctx, 66, 126, 0.68, -10);
			if (ctx.rank === 5) s += hibiscusHeadSvg(ctx, 134, 118, 0.68, 12);
		}
	} else if (sub === 'pineapple') {
		// 冠叶
		const crown = [-65, -45, -25, -5, 15, 35, 55];
		crown.forEach((angle, i) => {
			s += `<g transform="translate(100 106) rotate(${n(angle)})">
				<path d="M0 0 C 6 4, 8 -14, 0 -40 C -8 -14, -6 4, 0 0 Z" fill="${i % 2 === 0 ? ctx.l : ctx.lDark}"/>
				<path d="M0 -6 L 0 -34" stroke="${ctx.lLight}" stroke-width="1.6" opacity="0.6"/>
			</g>`;
		});
		s += `<ellipse cx="100" cy="150" rx="22" ry="27" fill="${ctx.fruitFill}" stroke="${ctx.fruitStroke}" stroke-width="1.8"/>`;
		s += `<path d="M80 134 L 120 150 M80 150 L 120 166 M80 166 L 120 182 M120 134 L 80 150 M120 150 L 80 166 M120 166 L 80 182" stroke="${ctx.aDark}" stroke-width="1.4" opacity="0.35"/>`;
		s += `<ellipse cx="90" cy="136" rx="6" ry="9" fill="#fff" opacity="0.24" transform="rotate(-18 90 136)"/>`;
		if (ctx.rank === 3) {
			s += budSvg(ctx, 100, 96, 0.7, 0, ctx.fLight);
		} else if (ctx.showBloom) {
			s += bloom5Svg(ctx, 100, 92, 0.72, 0);
		}
		s += leafSvg(ctx, 100, 186, 205, 0.62, ctx.lDark, ctx.d);
		s += leafSvg(ctx, 100, 186, -25, 0.62, ctx.lDark, ctx.d);
	} else if (sub === 'bird') {
		s += leafSvg(ctx, 100, 190, 204, 1.12, ctx.l, ctx.d);
		s += leafSvg(ctx, 100, 190, -24, 1.12, ctx.lDark, ctx.d);
		s += leafSvg(ctx, 100, 184, 232, 0.86, ctx.lLight, ctx.d);
		s += `<path d="M100 190 C 100 160, 98 130, 102 100" fill="none" stroke="${ctx.stem}" stroke-width="3.2" stroke-linecap="round"/>`;
		if (ctx.rank === 3) {
			s += budSvg(ctx, 106, 96, 0.9, 20, ctx.fLight);
		} else if (ctx.showBloom) {
			// 鹤望兰：尖瓣 + 蓝色舌瓣
			s += `<g transform="translate(104 96) rotate(14)">
				<path d="M0 0 C -10 -18, -16 -34, -6 -44 C 4 -34, 4 -16, 0 0 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.3"/>
				<path d="M0 0 C 12 -16, 24 -28, 32 -24 C 26 -12, 14 -4, 0 0 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.3"/>
				<path d="M0 0 C -16 -8, -30 -12, -34 -4 C -24 2, -10 4, 0 0 Z" fill="${ctx.petalFill}" stroke="${ctx.petalStroke}" stroke-width="1.3"/>
				<path d="M0 0 C 4 -10, 12 -14, 18 -10 C 12 -4, 6 0, 0 0 Z" fill="${ctx.a}"/>
				<circle cx="14" cy="-10" r="2" fill="${ctx.centerLight}"/>
			</g>`;
		}
	} else {
		// broadleaf
		s += leafSvg(ctx, 100, 188, 204, 1.12, ctx.l, ctx.d);
		s += leafSvg(ctx, 100, 188, -24, 1.12, ctx.lLight, ctx.d);
		s += leafSvg(ctx, 100, 180, 230, 0.9, ctx.lDark, ctx.d);
		s += leafSvg(ctx, 100, 178, -50, 0.9, ctx.l, ctx.d);
		if (ctx.rank === 3) {
			s += budSvg(ctx, 100, 124, 0.8, 0, ctx.fLight);
		} else if (ctx.showBloom) {
			s += bloom5Svg(ctx, 100, 116, 0.96, 0);
			s += bloom5Svg(ctx, 72, 136, 0.62, -12);
			s += bloom5Svg(ctx, 128, 132, 0.62, 12);
		}
	}
	if (ctx.rank === 5) {
		s += sparkleSvg(ctx, 58, 108, 0.7);
		s += sparkleSvg(ctx, 142, 100, 0.65);
	}
	return s;
}

/* ------------------------------ 灌木 ------------------------------ */

function renderShrub(ctx: Ctx): string {
	const r = rngFrom(ctx.visual.seed + 83);
	const sub = ctx.visual.sub;
	let s = '';
	s += `<ellipse cx="100" cy="193" rx="44" ry="6" fill="${ctx.soilDark}" opacity="0.28"/>`;
	// 枝干
	s += `<path d="M100 194 C 98 176, 102 158, 100 140 M100 168 C 82 160, 72 148, 68 136 M100 160 C 118 152, 128 140, 132 128" fill="none" stroke="${ctx.barkDark}" stroke-width="3.8" stroke-linecap="round"/>`;
	// 圆润树冠
	const blobs: [number, number, number][] = [
		[100, 132, 36], [76, 142, 24], [124, 140, 25], [88, 114, 24], [114, 112, 23], [100, 152, 22]
	];
	const cols = [ctx.lDark, ctx.l, ctx.l, ctx.lLight, ctx.l, ctx.lDark];
	blobs.forEach(([x, y, rad], i) => {
		s += `<circle cx="${x + rr(r, -3, 3)}" cy="${y + rr(r, -3, 3)}" r="${rad}" fill="${cols[i]}"/>`;
	});
	s += `<ellipse cx="88" cy="110" rx="13" ry="9" fill="${ctx.lLight}" opacity="0.45"/>`;
	// 叶片点缀
	[
		[70, 154, 204, 0.55], [130, 150, -24, 0.55], [82, 128, 210, 0.5], [118, 124, -30, 0.5],
		[90, 104, 200, 0.46], [110, 102, -34, 0.46]
	].forEach(([x, y, rot, sc], i) => {
		s += leafSvg(ctx, x, y, rot, sc, i % 2 === 0 ? ctx.l : ctx.lLight, ctx.d);
	});

	const bloomSpots: [number, number, number][] = [
		[70, 136, 0.66], [124, 132, 0.68], [98, 104, 0.74], [84, 154, 0.56], [120, 152, 0.56], [102, 134, 0.58]
	];
	if (sub === 'berry_bush') {
		if (ctx.rank === 3) {
			bloomSpots.slice(0, 3).forEach(([x, y, sc]) => {
				s += bloom5Svg(ctx, x, y, sc * 0.8, rr(r, 0, 72));
			});
		} else if (ctx.showBloom) {
			const berries: [number, number][] = [
				[68, 134], [82, 122], [100, 112], [118, 120], [132, 136], [88, 146], [110, 148], [100, 132], [76, 112], [124, 108]
			];
			berries.slice(0, ctx.rank === 5 ? 10 : 7).forEach(([x, y]) => {
				s += fruitSvg(ctx, x + rr(r, -3, 3), y + rr(r, -3, 3), 4.8, 4.8, 0, { highlight: true });
			});
			s += bloom5Svg(ctx, 64, 156, 0.46, 0);
			s += bloom5Svg(ctx, 136, 152, 0.46, 10);
		}
	} else {
		if (ctx.rank === 3) {
			bloomSpots.slice(0, 4).forEach(([x, y, sc]) => {
				s += budSvg(ctx, x, y, sc, rr(r, -10, 10), ctx.fLight);
			});
		} else if (ctx.showBloom) {
			bloomSpots.forEach(([x, y, sc], i) => {
				if (i === 5 && ctx.rank < 5) return;
				if (sub === 'hydrangea' && i >= 4 && ctx.rank < 5) return;
				const px = x + rr(r, -3, 3), py = y + rr(r, -3, 3), pr = rr(r, 0, 72);
				const ss = sc * 1.08;
				if (sub === 'hydrangea') s += flowerHeadSvg(ctx, 'hydrangea', px, py, ss * 1.12, pr);
				else if (sub === 'hibiscus') s += flowerHeadSvg(ctx, 'hibiscus', px, py, ss * 1.04, pr);
				else if (sub === 'lilac') s += flowerHeadSvg(ctx, 'cluster', px, py, ss * 0.96, pr);
				else if (sub === 'rhodo') s += flowerHeadSvg(ctx, 'trumpet', px, py, ss * 0.96, pr);
				else s += bloom5Svg(ctx, px, py, ss, pr);
			});
		}
	}
	if (ctx.rank === 5) {
		s += sparkleSvg(ctx, 60, 108, 0.68);
		s += sparkleSvg(ctx, 142, 96, 0.62);
	}
	return s;
}
