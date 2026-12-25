/**
 * 花园核心引擎（纯逻辑，不直接读写文件）
 *
 * 所有操作都在状态对象上原地修改，方便测试与持久化。
 */
import type {
	ActiveFocusSession,
	ColorVariantId,
	DiscoveryEntry,
	FertilizerId,
	FocusReward,
	FocusSessionRecord,
	GardenState,
	HarvestReward,
	PlantState,
	PlotView,
	Rarity,
	SeedPack,
	SpeciesCompact,
	SpeciesIndexEntry,
	StageKey,
	ViewState
} from '#lib/types';
import speciesIndexRaw from '../data/species-index.json';
import {
	applyVariant,
	BLOOM_THRESHOLD,
	clamp,
	CURRENT_STATE_VERSION,
	DAILY_TASK_META,
	DAILY_TASK_REWARD_SUN,
	DEFAULT_TIME_SCALE,
	FERTILIZER_MAP,
	FOCUS_DAILY_BONUS,
	FOCUS_PROTECTION_MAX,
	FOCUS_PROTECTION_MIN_MINUTES,
	FOCUS_STREAK_CAP,
	FOCUS_STREAK_STEP,
	getFocusTier,
	focusSunBase,
	GARDENER_AMBIENT_LOGS,
	GARDENER_NAME,
	GREENHOUSE_LEVELS,
	greenhouseInfo,
	MATURE_THRESHOLD,
	MUTATION_BASE_CHANCE,
	MUTATION_VARIANTS,
	nextStageThreshold,
	RARITY_META,
	SEASON_MODS,
	STAGE_META,
	STARTER_FERTILIZERS,
	STARTER_PLANTS,
	STARTER_SEEDS,
	STARTER_SUN,
	stageForGrowth,
	stageLabel,
	VARIANT_MAP,
	WEATHER_META
} from './config';
import { addDays, dayKeyOf, deriveWeatherView, getDayWeather, getSeasonId } from './weather';

const SPECIES_LIST = speciesIndexRaw as unknown as SpeciesIndexEntry[];
const SPECIES_MAP = new Map<string, SpeciesIndexEntry>(SPECIES_LIST.map((s) => [s.slug, s]));
const SPECIES_BY_RARITY: Record<Rarity, SpeciesIndexEntry[]> = {
	common: [],
	uncommon: [],
	rare: [],
	legendary: []
};
for (const s of SPECIES_LIST) {
	if (SPECIES_BY_RARITY[s.rarity]) SPECIES_BY_RARITY[s.rarity].push(s);
}

let idCounter = 0;
function makeId(prefix: string): string {
	idCounter = (idCounter + 1) % 1_000_000;
	return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export class GameError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'GameError';
	}
}

export interface EngineOptions {
	timeScale?: number;
	rng?: () => number;
	appVersion?: string;
}

function resolveOpts(opts?: EngineOptions) {
	return {
		timeScale: opts?.timeScale ?? DEFAULT_TIME_SCALE,
		rng: opts?.rng ?? Math.random,
		appVersion: opts?.appVersion ?? '0.1.0'
	};
}

export function getSpecies(slug: string): SpeciesIndexEntry | undefined {
	return SPECIES_MAP.get(slug);
}

export function requireSpecies(slug: string): SpeciesIndexEntry {
	const s = SPECIES_MAP.get(slug);
	if (!s) throw new GameError(`数据库里没有找到物种「${slug}」。`);
	return s;
}

export interface EngineEvents {
	blooms: {
		plotIndex: number;
		slug: string;
		variantId: ColorVariantId;
		variantNameZh: string;
		isNew: boolean;
		mutated: boolean;
	}[];
	matured: { plotIndex: number; slug: string; nameZh: string }[];
}

function emptyEvents(): EngineEvents {
	return { blooms: [], matured: [] };
}

function nextSunForRarity(rarity: Rarity): number {
	return 8 + ({ common: 4, uncommon: 8, rare: 14, legendary: 24 } as Record<Rarity, number>)[rarity];
}

export function addLog(state: GardenState, now: number, text: string, kind: GardenState['log'][number]['kind']): void {
	state.log.unshift({ id: makeId('log'), at: now, text, kind });
	if (state.log.length > 40) state.log.length = 40;
}

function touch(state: GardenState): void {
	state.revision += 1;
}

/** 按日期重置每日小任务（跨天时自动回到未完成状态） */
function syncDailyTasks(state: GardenState, now: number): void {
	const today = dayKeyOf(new Date(now));
	if (!state.dailyTasks || state.dailyTasks.dayKey !== today) {
		state.dailyTasks = {
			dayKey: today,
			visited: false,
			harvested: false,
			focused: false,
			claimedAt: null
		};
	}
}

function dayKeyToUtc(key: string): number {
	const [y, m, d] = key.split('-').map(Number);
	return Date.UTC(y, m - 1, d);
}

function daysBetweenKeys(fromKey: string, toKey: string): number {
	return Math.round((dayKeyToUtc(toKey) - dayKeyToUtc(fromKey)) / 86_400_000);
}

function plantDisplayName(plant: PlantState, species: SpeciesIndexEntry): string {
	return plant.nickname ?? species.nameZh;
}

/* ------------------------------ 初始状态 ------------------------------ */

export function createInitialState(now: number, rng: () => number = Math.random): GardenState {
	const today = dayKeyOf(new Date(now));
	const state: GardenState = {
		version: CURRENT_STATE_VERSION,
		createdAt: now,
		lastTickAt: now,
		sun: STARTER_SUN,
		greenhouseLevel: 0,
		plots: new Array(6).fill(null),
		seeds: [],
		fertilizers: { ...STARTER_FERTILIZERS },
		gardener: { enabled: true, autoFertilize: true },
		focus: {
			active: null,
			sessions: [],
			streak: 0,
			bestStreak: 0,
			lastFocusDay: null,
			abandonedCount: 0,
			protectionCards: 0
		},
		discovered: {},
		codex: { planted: {}, bloomed: {}, harvested: {} },
		log: [],
		lastAmbientDay: today,
		lastAutoFertilizedDay: null,
		dailyTasks: {
			dayKey: today,
			visited: false,
			harvested: false,
			focused: false,
			claimedAt: null
		},
		revision: 1
	};

	for (const starter of STARTER_PLANTS) {
		const species = SPECIES_MAP.get(starter.slug);
		if (!species) continue;
		const variantId = starter.variantId ?? null;
		const plant: PlantState = {
			id: makeId('plant'),
			slug: starter.slug,
			plantedAt: now - (starter.bloomedHoursAgo ?? 0) * 3_600_000,
			growth: starter.growth,
			ageGameDays: Math.round(starter.growth * species.visual.totalDays),
			variantId,
			bloomedAt: starter.bloomedHoursAgo ? now - starter.bloomedHoursAgo * 3_600_000 : null,
			harvestedAt: null,
			fertilizer: null,
			matureLogged: false,
			nickname: null,
			favorite: false,
			locked: false
		};
		state.plots[starter.plot] = plant;
		state.codex.planted[starter.slug] = (state.codex.planted[starter.slug] ?? 0) + 1;
		if (variantId) {
			state.codex.bloomed[starter.slug] = 1;
			const key = `${starter.slug}:${variantId}`;
			state.discovered[key] = {
				slug: starter.slug,
				variantId,
				nameZh: species.nameZh,
				at: now - (starter.bloomedHoursAgo ?? 0) * 3_600_000
			};
		}
	}

	for (const starter of STARTER_SEEDS) {
		const species = SPECIES_MAP.get(starter.slug);
		if (!species) continue;
		state.seeds.push({
			id: makeId('seed'),
			slug: starter.slug,
			bonus: starter.bonus,
			source: 'starter',
			acquiredAt: now
		});
	}

	addLog(
		state,
		now,
		`欢迎来到花间。花园会以现实时间的 10 倍速生长，园丁${GARDENER_NAME}会替你照料日常。`,
		'info'
	);
	addLog(state, now, `「${SPECIES_MAP.get('knock-out-rose')?.nameZh ?? '月季'}」已经绽放啦，去花园里看看吧。`, 'bloom');

	// 抽掉随机性，保证初始状态稳定
	void rng;
	return state;
}

/* ------------------------------ 生长速率与花色 ------------------------------ */

export function computeGrowthRate(
	state: GardenState,
	plant: PlantState,
	species: SpeciesIndexEntry,
	now: number
): number {
	const date = new Date(now);
	const season = getSeasonId(date);
	const weather = getDayWeather(date);
	const climate = species.visual.climate;
	const gh = greenhouseInfo(state.greenhouseLevel);

	let seasonMod = SEASON_MODS[climate][season];
	if (climate === 'indoor') {
		seasonMod += gh.growthBonus * 0.3;
	} else {
		seasonMod += season === 'winter' ? gh.winterBonus : gh.growthBonus;
	}

	let weatherMod = weather.growthMod;
	if (climate === 'indoor') {
		weatherMod = 1 + (weatherMod - 1) * 0.2;
	} else if (gh.level > 0 && weatherMod < 1) {
		weatherMod = 1 - (1 - weatherMod) * (1 - gh.weatherShield);
	}

	const gardenerMod = state.gardener.enabled ? 1.08 : 1;
	let fertilizerMod = 1;
	if (plant.fertilizer && plant.fertilizer.until > now) {
		fertilizerMod = FERTILIZER_MAP[plant.fertilizer.type]?.growth ?? 1;
	}

	return clamp(seasonMod * weatherMod * gardenerMod * fertilizerMod, 0.35, 2.4);
}

export function computeMutationChance(
	state: GardenState,
	plant: PlantState,
	now: number
): number {
	const date = new Date(now);
	const weather = getDayWeather(date);
	const gh = greenhouseInfo(state.greenhouseLevel);
	let chance = MUTATION_BASE_CHANCE + gh.mutationBonus + weather.mutationBonus;
	if (state.gardener.enabled) chance += 0.02;
	if (plant.fertilizer && plant.fertilizer.until > now) {
		chance += FERTILIZER_MAP[plant.fertilizer.type]?.mutation ?? 0;
	}
	return clamp(chance, 0.05, 0.85);
}

function pickMutationVariant(state: GardenState, rng: () => number): ColorVariantId {
	const gh = greenhouseInfo(state.greenhouseLevel);
	const weighted = MUTATION_VARIANTS.map((v) => ({
		id: v.id,
		weight: v.weight * (v.rarityRank >= 3 ? gh.rareBoost : 1)
	}));
	const total = weighted.reduce((sum, v) => sum + v.weight, 0);
	let roll = rng() * total;
	for (const v of weighted) {
		roll -= v.weight;
		if (roll <= 0) return v.id;
	}
	return weighted[0].id;
}

export function resolveBloom(
	state: GardenState,
	plotIndex: number,
	plant: PlantState,
	species: SpeciesIndexEntry,
	now: number,
	rng: () => number,
	events: EngineEvents
): void {
	const chance = computeMutationChance(state, plant, now);
	const mutated = rng() < chance;
	const variantId: ColorVariantId = mutated ? pickMutationVariant(state, rng) : 'classic';
	const variant = VARIANT_MAP[variantId];
	plant.variantId = variantId;
	plant.bloomedAt = now;

	const key = `${species.slug}:${variantId}`;
	const isNewDiscovery = !state.discovered[key];
	if (isNewDiscovery) {
		state.discovered[key] = {
			slug: species.slug,
			variantId,
			nameZh: species.nameZh,
			at: now
		};
	}
	const firstBloom = !state.codex.bloomed[species.slug];
	state.codex.bloomed[species.slug] = (state.codex.bloomed[species.slug] ?? 0) + 1;

	if (mutated) {
		if (isNewDiscovery) {
			addLog(
				state,
				now,
				`「${species.nameZh}」绽放了！发现新花色「${variant.nameZh}」，已收入花色图鉴。`,
				'bloom'
			);
		} else {
			addLog(state, now, `「${species.nameZh}」开出了「${variant.nameZh}」花色。`, 'bloom');
		}
	} else if (isNewDiscovery) {
		addLog(state, now, `「${species.nameZh}」静静绽放了，保持着原本的花色。`, 'bloom');
	}

	if (firstBloom) {
		state.sun += 6;
		addLog(state, now, `「${species.nameZh}」首次绽放，花神赠予 6 阳光。`, 'bloom');
	}
	events.blooms.push({
		plotIndex,
		slug: species.slug,
		variantId,
		variantNameZh: variant.nameZh,
		isNew: isNewDiscovery,
		mutated
	});
}

/* ------------------------------ 时间推进 ------------------------------ */

export function advanceState(
	state: GardenState,
	now: number,
	opts?: EngineOptions
): EngineEvents {
	const { timeScale, rng } = resolveOpts(opts);
	const events = emptyEvents();
	const previousTick = state.lastTickAt;
	const elapsedMs = Math.max(0, now - previousTick);
	const capacity = greenhouseInfo(state.greenhouseLevel).plots;
	while (state.plots.length < capacity) state.plots.push(null);

	const todayKey = dayKeyOf(new Date(now));
	syncDailyTasks(state, now);

	if (elapsedMs > 0) {
		const elapsedHours = elapsedMs / 3_600_000;
		const gameDays = (elapsedHours * timeScale) / 24;

		for (let i = 0; i < state.plots.length; i++) {
			const plant = state.plots[i];
			if (!plant) continue;
			const species = SPECIES_MAP.get(plant.slug);
			if (!species) continue;

			const rate = computeGrowthRate(state, plant, species, now);
			const before = plant.growth;
			const delta = (gameDays * rate) / species.visual.totalDays;
			plant.growth = clamp(plant.growth + delta, 0, 1);
			plant.ageGameDays += gameDays;

			if (plant.variantId === null && plant.growth >= BLOOM_THRESHOLD) {
				resolveBloom(state, i, plant, species, now, rng, events);
			}
			if (!plant.matureLogged && before < MATURE_THRESHOLD && plant.growth >= MATURE_THRESHOLD) {
				plant.matureLogged = true;
				addLog(state, now, `「${species.nameZh}」成熟了，可以采收种子与果实啦。`, 'info');
				events.matured.push({ plotIndex: i, slug: plant.slug, nameZh: species.nameZh });
			}
		}
		state.lastTickAt = now;
	}

	// 园丁每天会自动选一株植物施肥（消耗背包里的堆肥/均衡肥）
	if (
		elapsedMs > 0 &&
		state.gardener.enabled &&
		state.gardener.autoFertilize &&
		state.lastAutoFertilizedDay !== todayKey
	) {
		const fertType: FertilizerId | null =
			state.fertilizers.compost > 0 ? 'compost' : state.fertilizers.balanced > 0 ? 'balanced' : null;
		if (fertType) {
			let bestIndex = -1;
			let bestGrowth = -1;
			for (let i = 0; i < state.plots.length; i++) {
				const p = state.plots[i];
				if (!p) continue;
				if (p.growth >= 0.95) continue;
				if (p.fertilizer && p.fertilizer.until > now) continue;
				if (p.growth > bestGrowth) {
					bestGrowth = p.growth;
					bestIndex = i;
				}
			}
			if (bestIndex >= 0) {
				const plant = state.plots[bestIndex]!;
				const species = SPECIES_MAP.get(plant.slug);
				const meta = FERTILIZER_MAP[fertType];
				state.fertilizers[fertType] -= 1;
				plant.fertilizer = { type: fertType, until: now + meta.hours * 3_600_000 };
				state.lastAutoFertilizedDay = todayKey;
				addLog(
					state,
					now,
					`园丁${GARDENER_NAME}给「${species?.nameZh ?? '植物'}」施了${meta.nameZh}，替你把照料做在了前头。`,
					'fertilize'
				);
			}
		}
	}

	// 每日 garden 小记
	if (elapsedMs > 0 && state.lastAmbientDay !== todayKey) {
		state.lastAmbientDay = todayKey;
		const weather = getDayWeather(new Date(now));
		const gh = greenhouseInfo(state.greenhouseLevel);
		let text: string;
		if (weather.weatherId === 'storm' || weather.weatherId === 'snow' || weather.weatherId === 'cold_wave') {
			text =
				gh.level > 0
					? `园丁${GARDENER_NAME}检查了${gh.nameZh}的门窗，把风雨和寒气挡在了外面。`
					: `天气${weather.nameZh}，园丁${GARDENER_NAME}给露天的小苗们盖了一层干草保温。`;
		} else if (weather.weatherId === 'rain' || weather.weatherId === 'drizzle') {
			text = `园丁${GARDENER_NAME}搬出了雨水桶，接了一桶软绵绵的雨水留着浇花。`;
		} else if (weather.weatherId === 'heatwave' || weather.weatherId === 'sunny') {
			text = `园丁${GARDENER_NAME}在清晨给花圃浇了透水，又搭了一层遮阳的小帘子。`;
		} else {
			const idx = (weather.dateKey.charCodeAt(weather.dateKey.length - 1) + weather.dateKey.length) % GARDENER_AMBIENT_LOGS.length;
			text = GARDENER_AMBIENT_LOGS[idx];
		}
		addLog(state, now, text, 'weather');
	}

	return events;
}

/* ------------------------------ 花园操作 ------------------------------ */

export interface PlantResult {
	plotIndex: number;
	slug: string;
	nameZh: string;
	message: string;
}

export function plantSeed(
	state: GardenState,
	slug: string,
	plotIndex: number | undefined,
	now: number,
	opts?: EngineOptions,
	packetId?: string
): PlantResult {
	advanceState(state, now, opts);
	const species = requireSpecies(slug);
	let packIndex = -1;
	if (packetId) {
		packIndex = state.seeds.findIndex((p) => p.id === packetId && p.slug === slug);
	} else {
		let bestBonus = -1;
		state.seeds.forEach((p, i) => {
			if (p.slug === slug && p.bonus > bestBonus) {
				bestBonus = p.bonus;
				packIndex = i;
			}
		});
	}
	if (packIndex < 0) {
		throw new GameError(`你还没有「${species.nameZh}」的种子，可以通过专注奖励或采收获得。`);
	}

	const capacity = greenhouseInfo(state.greenhouseLevel).plots;
	while (state.plots.length < capacity) state.plots.push(null);
	let target = typeof plotIndex === 'number' && Number.isInteger(plotIndex) ? plotIndex : -1;
	if (target >= 0) {
		if (target >= capacity) {
			throw new GameError(`这块花圃还没有解锁，先在温室升级获得更多花圃吧。`);
		}
		if (state.plots[target]) {
			throw new GameError(`${target + 1} 号花圃已经有一株植物啦，换一块空地试试。`);
		}
	} else {
		target = state.plots.findIndex((p, i) => i < capacity && !p);
		if (target < 0) {
			throw new GameError('花圃已经种满啦。可以先采收、清理，或者去温室升级更多花圃。');
		}
	}

	const pack = state.seeds.splice(packIndex, 1)[0];
	const plant: PlantState = {
		id: makeId('plant'),
		slug,
		plantedAt: now,
		growth: clamp(pack.bonus, 0, 0.7),
		ageGameDays: 0,
		variantId: null,
		bloomedAt: null,
		harvestedAt: null,
		fertilizer: null,
		matureLogged: false,
		nickname: null,
		favorite: false,
		locked: false
	};
	state.plots[target] = plant;
	state.codex.planted[slug] = (state.codex.planted[slug] ?? 0) + 1;
	const bonusZh = pack.bonus > 0 ? `（催芽 +${Math.round(pack.bonus * 100)}%）` : '';
	addLog(state, now, `在 ${target + 1} 号花圃种下了「${species.nameZh}」种子${bonusZh}。`, 'info');
	touch(state);
	return {
		plotIndex: target,
		slug,
		nameZh: species.nameZh,
		message: `已把「${species.nameZh}」种在 ${target + 1} 号花圃`
	};
}

export function fertilizePlant(
	state: GardenState,
	plotIndex: number,
	type: FertilizerId,
	now: number,
	opts?: EngineOptions
): string {
	advanceState(state, now, opts);
	const meta = FERTILIZER_MAP[type];
	if (!meta) throw new GameError('没有这种化肥。');
	const plant = state.plots[plotIndex];
	if (!plant) throw new GameError('这块花圃还是空的，先种下一株植物吧。');
	const species = requireSpecies(plant.slug);
	if ((state.fertilizers[type] ?? 0) <= 0) {
		throw new GameError(`背包里没有${meta.nameZh}了，完成专注可以获得更多。`);
	}
	if (plant.fertilizer && plant.fertilizer.until > now) {
		throw new GameError('这块花圃的肥效还没有结束，等一等再施肥吧。');
	}
	state.fertilizers[type] -= 1;
	plant.fertilizer = { type, until: now + meta.hours * 3_600_000 };
	addLog(state, now, `给「${species.nameZh}」施了${meta.nameZh}，${meta.short}。`, 'fertilize');
	touch(state);
	return `已给「${species.nameZh}」施${meta.nameZh}`;
}

function doHarvest(
	state: GardenState,
	plotIndex: number,
	now: number,
	rng: () => number
): HarvestReward {
	const plant = state.plots[plotIndex];
	if (!plant) throw new GameError('这块花圃是空的。');
	const species = requireSpecies(plant.slug);
	if (plant.growth < MATURE_THRESHOLD) {
		throw new GameError(`「${species.nameZh}」还没有完全成熟，再等它长长吧。`);
	}
	if (plant.harvestedAt) {
		throw new GameError(`「${species.nameZh}」已经采收过啦，就让它留在花园里继续绽放吧。`);
	}
	syncDailyTasks(state, now);
	state.dailyTasks.harvested = true;
	const firstHarvest = !state.codex.harvested[species.slug];
	let sun = nextSunForRarity(species.rarity);
	if (firstHarvest) sun += 10;
	state.sun += sun;
	state.codex.harvested[species.slug] = (state.codex.harvested[species.slug] ?? 0) + 1;
	plant.harvestedAt = now;

	const seedPack: SeedPack = {
		id: makeId('seed'),
		slug: species.slug,
		bonus: 0.05,
		source: 'harvest',
		acquiredAt: now
	};
	state.seeds.push(seedPack);

	let fertilizer: FertilizerId | null = null;
	if (rng() < 0.35) {
		fertilizer = rng() < 0.65 ? 'compost' : 'balanced';
		state.fertilizers[fertilizer] = (state.fertilizers[fertilizer] ?? 0) + 1;
	}
	const fertName = fertilizer ? FERTILIZER_MAP[fertilizer].nameZh : null;
	addLog(
		state,
		now,
		`采收了「${species.nameZh}」，获得 ${sun} 阳光与 1 颗种子${fertName ? `、${fertName}×1` : ''}。`,
		'harvest'
	);
	return {
		sun,
		seedSlug: species.slug,
		seedNameZh: species.nameZh,
		fertilizer,
		fertilizerNameZh: fertName,
		firstHarvest
	};
}

export function harvestPlant(
	state: GardenState,
	plotIndex: number,
	now: number,
	opts?: EngineOptions
): HarvestReward {
	const { rng } = resolveOpts(opts);
	advanceState(state, now, opts);
	const reward = doHarvest(state, plotIndex, now, rng);
	touch(state);
	return reward;
}

export interface HarvestAllResult {
	count: number;
	sun: number;
	seeds: { slug: string; nameZh: string }[];
	fertilizers: FertilizerId[];
	message: string;
}

export function harvestAll(state: GardenState, now: number, opts?: EngineOptions): HarvestAllResult {
	const { rng } = resolveOpts(opts);
	advanceState(state, now, opts);
	const result: HarvestAllResult = { count: 0, sun: 0, seeds: [], fertilizers: [], message: '' };
	for (let i = 0; i < state.plots.length; i++) {
		const plant = state.plots[i];
		if (!plant) continue;
		if (plant.growth < MATURE_THRESHOLD || plant.harvestedAt) continue;
		const reward = doHarvest(state, i, now, rng);
		result.count += 1;
		result.sun += reward.sun;
		result.seeds.push({ slug: reward.seedSlug, nameZh: reward.seedNameZh });
		if (reward.fertilizer) result.fertilizers.push(reward.fertilizer);
	}
	if (result.count === 0) throw new GameError('现在还没有可以采收的植物。');
	touch(state);
	result.message = `采收了 ${result.count} 株植物，获得 ${result.sun} 阳光与 ${result.seeds.length} 颗种子`;
	return result;
}

export interface PlantUpdatePatch {
	nickname?: string | null;
	favorite?: boolean;
	locked?: boolean;
}

export function updatePlant(
	state: GardenState,
	plotIndex: number,
	patch: PlantUpdatePatch,
	now: number,
	opts?: EngineOptions
): string {
	advanceState(state, now, opts);
	const plant = state.plots[plotIndex];
	if (!plant) throw new GameError('这块花圃还是空的，先种下一株植物吧。');
	const species = requireSpecies(plant.slug);
	let changed = false;
	let renamed = false;
	if ('nickname' in patch) {
		const next = typeof patch.nickname === 'string' ? patch.nickname.trim().slice(0, 24) || null : null;
		if (plant.nickname !== next) {
			plant.nickname = next;
			changed = true;
			renamed = true;
		}
	}
	if (typeof patch.favorite === 'boolean' && plant.favorite !== patch.favorite) {
		plant.favorite = patch.favorite;
		changed = true;
	}
	if (typeof patch.locked === 'boolean' && plant.locked !== patch.locked) {
		plant.locked = patch.locked;
		changed = true;
	}
	if (changed) {
		if (renamed) {
			addLog(
				state,
				now,
				plant.nickname
					? `把「${species.nameZh}」改名为「${plant.nickname}」了。`
					: `把「${species.nameZh}」的昵称改回了物种名。`,
				'info'
			);
		}
		touch(state);
	}
	const display = plantDisplayName(plant, species);
	if (renamed) return plant.nickname ? `已改名为「${display}」` : `已恢复显示「${display}」`;
	if (typeof patch.favorite === 'boolean') return patch.favorite ? `已收藏「${display}」` : `已取消收藏「${display}」`;
	if (typeof patch.locked === 'boolean') return patch.locked ? `已锁定「${display}」` : `已解锁「${display}」`;
	return '没有需要修改的内容';
}

/** 点开一株绽放或成熟的植物时标记每日「赏花」任务 */
export function markDailyVisit(
	state: GardenState,
	plotIndex: number,
	now: number,
	opts?: EngineOptions
): boolean {
	advanceState(state, now, opts);
	const plant = state.plots[plotIndex];
	if (!plant || plant.growth < BLOOM_THRESHOLD) return false;
	if (state.dailyTasks.visited) return false;
	state.dailyTasks.visited = true;
	touch(state);
	return true;
}

/** 领取每日小任务奖励 */
export function claimDailyTasks(
	state: GardenState,
	now: number,
	opts?: EngineOptions
): number {
	advanceState(state, now, opts);
	const tasks = state.dailyTasks;
	if (!tasks.visited || !tasks.harvested || !tasks.focused) {
		throw new GameError('今天的三个小任务还没有全部完成，先把它们做完吧。');
	}
	if (tasks.claimedAt) {
		throw new GameError('今天的每日奖励已经领取过啦，明天再来吧。');
	}
	tasks.claimedAt = now;
	state.sun += DAILY_TASK_REWARD_SUN;
	addLog(state, now, `完成了今天的赏花、采收与专注小任务，领取 ${DAILY_TASK_REWARD_SUN} 阳光。`, 'info');
	touch(state);
	return DAILY_TASK_REWARD_SUN;
}

export function removePlant(
	state: GardenState,
	plotIndex: number,
	now: number,
	opts?: EngineOptions
): string {
	advanceState(state, now, opts);
	const plant = state.plots[plotIndex];
	if (!plant) throw new GameError('这块花圃已经是空的了。');
	const species = requireSpecies(plant.slug);
	if (plant.locked) {
		throw new GameError(`「${plantDisplayName(plant, species)}」已经锁定，先解锁才能清理花圃。`);
	}
	state.plots[plotIndex] = null;
	addLog(
		state,
		now,
		`清理了 ${plotIndex + 1} 号花圃里的「${plantDisplayName(plant, species)}」。`,
		'info'
	);
	touch(state);
	return `已清理 ${plotIndex + 1} 号花圃`;
}

export function upgradeGreenhouse(state: GardenState, now: number, opts?: EngineOptions): number {
	advanceState(state, now, opts);
	const current = greenhouseInfo(state.greenhouseLevel);
	if (current.level >= GREENHOUSE_LEVELS.length - 1) {
		throw new GameError('温室已经是最高的智能温室啦。');
	}
	const next = greenhouseInfo(current.level + 1);
	if (state.sun < next.cost) {
		throw new GameError(`阳光不足，升级${next.nameZh}还需要 ${next.cost - state.sun} 阳光。`);
	}
	state.sun -= next.cost;
	state.greenhouseLevel = next.level;
	while (state.plots.length < next.plots) state.plots.push(null);
	addLog(state, now, `温室升级为「${next.nameZh}」，花圃扩展到 ${next.plots} 块。`, 'greenhouse');
	touch(state);
	return next.level;
}

export function setGardener(
	state: GardenState,
	patch: { enabled?: boolean; autoFertilize?: boolean },
	now: number,
	opts?: EngineOptions
): void {
	advanceState(state, now, opts);
	if (typeof patch.enabled === 'boolean' && state.gardener.enabled !== patch.enabled) {
		state.gardener.enabled = patch.enabled;
		addLog(
			state,
			now,
			patch.enabled
				? `园丁${GARDENER_NAME}重新接管了日常照料，花园又恢复了元气。`
				: `你让园丁${GARDENER_NAME}先去休息了，植物们要自己努力生长啦。`,
			'info'
		);
	}
	if (typeof patch.autoFertilize === 'boolean') {
		state.gardener.autoFertilize = patch.autoFertilize;
	}
	touch(state);
}

/* ------------------------------ 专注番茄钟 ------------------------------ */

function pickSeedSlug(tierId: string, rng: () => number): { slug: string; rarity: Rarity } {
	const tier = getFocusTier(
		tierId === 'sprout'
			? 15
			: tierId === 'bud'
				? 25
				: tierId === 'bloom'
					? 45
					: tierId === 'deep'
						? 60
						: 90
	);
	const entries = Object.entries(tier.seedRarityWeights) as [Rarity, number][];
	const available = entries.filter(([r]) => (SPECIES_BY_RARITY[r]?.length ?? 0) > 0);
	const total = available.reduce((sum, [, w]) => sum + w, 0);
	let roll = rng() * total;
	let rarity: Rarity = available[0][0];
	for (const [r, w] of available) {
		roll -= w;
		if (roll <= 0) {
			rarity = r;
			break;
		}
	}
	const pool = SPECIES_BY_RARITY[rarity];
	const species = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
	return { slug: species.slug, rarity };
}

export function startFocus(
	state: GardenState,
	minutesInput: number,
	now: number,
	opts?: EngineOptions
): { active: ActiveFocusSession; species: SpeciesIndexEntry } {
	const { rng } = resolveOpts(opts);
	advanceState(state, now, opts);
	if (state.focus.active) {
		throw new GameError('已经有一段专注正在进行，先完成它或放弃它吧。');
	}
	const minutes = Math.round(Number(minutesInput));
	if (!Number.isFinite(minutes) || minutes < 10 || minutes > 240) {
		throw new GameError('专注时长需要在 10 到 240 分钟之间。');
	}
	const tier = getFocusTier(minutes);
	const picked = pickSeedSlug(tier.id, rng);
	const species = requireSpecies(picked.slug);
	const active: ActiveFocusSession = {
		id: makeId('focus'),
		minutes,
		startedAt: now,
		endsAt: now + minutes * 60_000,
		tierId: tier.id,
		tierName: tier.nameZh,
		seedSlug: species.slug,
		seedBonus: tier.sproutBonus,
		sunBase: focusSunBase(minutes),
		fertilizer: tier.fertilizer
	};
	state.focus.active = active;
	touch(state);
	return { active, species };
}

export function completeFocus(
	state: GardenState,
	now: number,
	opts?: EngineOptions
): { reward: FocusReward; species: SpeciesIndexEntry } {
	const { rng } = resolveOpts(opts);
	advanceState(state, now, opts);
	const active = state.focus.active;
	if (!active) throw new GameError('当前没有正在进行中的专注。');
	if (now < active.endsAt - 1200) {
		const remainSec = Math.ceil((active.endsAt - now) / 1000);
		throw new GameError(`专注还没有结束，再坚持 ${Math.ceil(remainSec / 60)} 分钟吧。`);
	}
	const species = requireSpecies(active.seedSlug);
	syncDailyTasks(state, now);
	state.dailyTasks.focused = true;
	const today = dayKeyOf(new Date(now));
	const yesterday = dayKeyOf(addDays(new Date(now), -1));
	const dailyBonus = state.focus.lastFocusDay !== today;
	let protectionUsed = 0;
	if (state.focus.lastFocusDay === today) {
		// 同一天多次专注，连续天数不变
	} else if (state.focus.lastFocusDay === yesterday) {
		state.focus.streak += 1;
	} else if (state.focus.lastFocusDay && state.focus.streak > 0) {
		const gap = daysBetweenKeys(state.focus.lastFocusDay, today);
		const missed = Math.max(1, gap - 1);
		if (gap > 1 && state.focus.protectionCards >= missed) {
			state.focus.protectionCards -= missed;
			protectionUsed = missed;
			state.focus.streak += 1;
		} else {
			state.focus.streak = 1;
		}
	} else {
		state.focus.streak = 1;
	}
	if (protectionUsed > 0) {
		addLog(
			state,
			now,
			`连击保护卡生效，抵消了 ${protectionUsed} 天断签，连续专注保持在第 ${state.focus.streak} 天。`,
			'focus'
		);
	}
	state.focus.bestStreak = Math.max(state.focus.bestStreak, state.focus.streak);
	state.focus.lastFocusDay = today;
	let protectionCardEarned = false;
	if (
		active.minutes >= FOCUS_PROTECTION_MIN_MINUTES &&
		state.focus.protectionCards < FOCUS_PROTECTION_MAX
	) {
		state.focus.protectionCards += 1;
		protectionCardEarned = true;
		addLog(
			state,
			now,
			`完成了 ${active.minutes} 分钟长专注，获得 1 张连击保护卡（当前 ${state.focus.protectionCards}/${FOCUS_PROTECTION_MAX}）。`,
			'focus'
		);
	}
	const streak = state.focus.streak;
	const streakBonus = Math.min(FOCUS_STREAK_CAP, Math.max(0, streak - 1) * FOCUS_STREAK_STEP);
	const sunTotal = Math.round(active.sunBase * (dailyBonus ? 1 + FOCUS_DAILY_BONUS : 1) * (1 + streakBonus));
	state.sun += sunTotal;

	state.seeds.push({
		id: makeId('seed'),
		slug: active.seedSlug,
		bonus: active.seedBonus,
		source: 'focus',
		acquiredAt: now
	});
	if (active.fertilizer) {
		state.fertilizers[active.fertilizer] = (state.fertilizers[active.fertilizer] ?? 0) + 1;
	}

	const record: FocusSessionRecord = {
		id: active.id,
		minutes: active.minutes,
		startedAt: active.startedAt,
		completedAt: now,
		dayKey: today,
		sunBase: active.sunBase,
		sunTotal,
		seedSlug: active.seedSlug,
		seedNameZh: species.nameZh,
		seedBonus: active.seedBonus,
		fertilizer: active.fertilizer,
		tierName: active.tierName,
		streak,
		dailyBonus,
		streakBonus,
		protectionUsed,
		protectionCardEarned
	};
	state.focus.sessions.push(record);
	state.focus.active = null;

	addLog(
		state,
		now,
		`专注 ${active.minutes} 分钟完成！获得 ${sunTotal} 阳光和守护种子「${species.nameZh}」（催芽 +${Math.round(active.seedBonus * 100)}%）。`,
		'focus'
	);
	touch(state);
	void rng;
	const reward: FocusReward = {
		sessionId: active.id,
		minutes: active.minutes,
		tierName: active.tierName,
		sunBase: active.sunBase,
		sunTotal,
		dailyBonus,
		streakBonus,
		streak,
		protectionCardEarned,
		protectionUsed,
		protectionCards: state.focus.protectionCards,
		seedSlug: species.slug,
		seedNameZh: species.nameZh,
		seedBonus: active.seedBonus,
		fertilizer: active.fertilizer,
		fertilizerNameZh: active.fertilizer ? FERTILIZER_MAP[active.fertilizer].nameZh : null
	};
	return { reward, species };
}

export function abandonFocus(state: GardenState, now: number, opts?: EngineOptions): string {
	advanceState(state, now, opts);
	if (!state.focus.active) throw new GameError('当前没有正在进行中的专注。');
	const active = state.focus.active;
	state.focus.active = null;
	state.focus.abandonedCount += 1;
	addLog(state, now, `放弃了本次 ${active.minutes} 分钟专注，守护种子枯萎了。没关系，下次再来。`, 'info');
	touch(state);
	return '已放弃本次专注，守护种子枯萎了';
}

export function resetGarden(now: number, opts?: EngineOptions): GardenState {
	const { rng } = resolveOpts(opts);
	return createInitialState(now, rng);
}

/* ------------------------------ 视图序列化 ------------------------------ */

function speciesCompact(state: GardenState, slug: string): SpeciesCompact | undefined {
	const base = SPECIES_MAP.get(slug);
	if (!base) return undefined;
	const discoveredVariants: ColorVariantId[] = [];
	for (const entry of Object.values(state.discovered)) {
		if (entry.slug === slug) discoveredVariants.push(entry.variantId);
	}
	return {
		...base,
		isPlanted: state.plots.some((p) => p?.slug === slug),
		isOwned: state.seeds.some((s) => s.slug === slug),
		bloomed: (state.codex.bloomed[slug] ?? 0) > 0,
		discoveredVariants
	};
}

export function buildViewState(
	state: GardenState,
	now: number,
	opts?: EngineOptions
): ViewState {
	const { timeScale, appVersion } = resolveOpts(opts);
	advanceState(state, now, opts);
	const species: Record<string, SpeciesCompact> = {};
	const ensure = (slug: string) => {
		if (!species[slug]) {
			const compact = speciesCompact(state, slug);
			if (compact) species[slug] = compact;
		}
	};

	const capacity = greenhouseInfo(state.greenhouseLevel).plots;
	const plots: PlotView[] = [];
	for (let i = 0; i < capacity; i++) {
		const plant = state.plots[i];
		if (!plant) continue;
		const sp = SPECIES_MAP.get(plant.slug);
		if (!sp) continue;
		ensure(plant.slug);
		const stage = stageForGrowth(plant.growth);
		const meta = STAGE_META[stage];
		const stageProgress = clamp((plant.growth - meta.min) / Math.max(0.0001, meta.max - meta.min), 0, 1);
		const rate = computeGrowthRate(state, plant, sp, now);
		const nextThreshold = nextStageThreshold(stage);
		let nextStageInHours: number | null = null;
		if (nextThreshold !== null && rate > 0) {
			const neededGrowth = Math.max(0, nextThreshold - plant.growth);
			nextStageInHours = (neededGrowth * sp.visual.totalDays) / ((rate * timeScale) / 24);
		}
		plots.push({
			index: i,
			id: plant.id,
			slug: plant.slug,
			plantedAt: plant.plantedAt,
			growth: plant.growth,
			ageGameDays: plant.ageGameDays,
			stage,
			stageLabel: stageLabel(stage, sp.visual.edible),
			stageProgress,
			variantId: plant.variantId,
			variantKnown: plant.variantId !== null,
			variantNameZh: plant.variantId ? VARIANT_MAP[plant.variantId].nameZh : null,
			harvestedAt: plant.harvestedAt,
			fertilizer:
				plant.fertilizer && plant.fertilizer.until > now
					? {
							type: plant.fertilizer.type,
							nameZh: FERTILIZER_MAP[plant.fertilizer.type].nameZh,
							until: plant.fertilizer.until
						}
					: null,
			ready: plant.growth >= MATURE_THRESHOLD && plant.harvestedAt === null,
			growthRate: Math.round(rate * 100) / 100,
			nextStageInHours: nextStageInHours === null ? null : Math.round(nextStageInHours * 10) / 10,
			nickname: plant.nickname,
			favorite: plant.favorite,
			locked: plant.locked,
			displayName: plantDisplayName(plant, sp)
		});
	}

	for (const seed of state.seeds) ensure(seed.slug);
	if (state.focus.active) ensure(state.focus.active.seedSlug);

	const todayKey = dayKeyOf(new Date(now));
	const todayDate = new Date(now);
	const lastDays: { dateKey: string; label: string; minutes: number }[] = [];
	for (let i = 6; i >= 0; i--) {
		const d = addDays(todayDate, -i);
		const key = dayKeyOf(d);
		const label = i === 0 ? '今天' : ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
		const minutes = state.focus.sessions
			.filter((s) => s.dayKey === key)
			.reduce((sum, s) => sum + s.minutes, 0);
		lastDays.push({ dateKey: key, label, minutes });
	}
	const weekKeys = new Set(lastDays.map((d) => d.dateKey));
	const totalMinutes = state.focus.sessions.reduce((sum, s) => sum + s.minutes, 0);
	const todayMinutes = state.focus.sessions
		.filter((s) => s.dayKey === todayKey)
		.reduce((sum, s) => sum + s.minutes, 0);
	const weekMinutes = state.focus.sessions
		.filter((s) => weekKeys.has(s.dayKey))
		.reduce((sum, s) => sum + s.minutes, 0);
	const recentSessions = [...state.focus.sessions].slice(-20).reverse();

	const recentDiscoveries = Object.values(state.discovered)
		.sort((a, b) => b.at - a.at)
		.slice(0, 12) as DiscoveryEntry[];
	for (const d of recentDiscoveries) ensure(d.slug);
	const variantCounts: Record<string, number> = {};
	for (const d of Object.values(state.discovered)) {
		variantCounts[d.variantId] = (variantCounts[d.variantId] ?? 0) + 1;
	}

	const weather = deriveWeatherView(new Date(now));
	const gh = greenhouseInfo(state.greenhouseLevel);
	if (gh.level > 0 && weather.today.growthMod < 1 && state.gardener.enabled) {
		weather.today.effectZh = `${weather.today.effectZh}（${gh.nameZh}已减轻影响）`;
	}

	const activeView = state.focus.active
		? {
				id: state.focus.active.id,
				minutes: state.focus.active.minutes,
				startedAt: state.focus.active.startedAt,
				endsAt: state.focus.active.endsAt,
				tierId: state.focus.active.tierId,
				tierName: state.focus.active.tierName,
				seedSlug: state.focus.active.seedSlug,
				seedBonus: state.focus.active.seedBonus,
				sunBase: state.focus.active.sunBase,
				fertilizer: state.focus.active.fertilizer
			}
		: null;

	return {
		serverNow: now,
		timeScale,
		appVersion,
		weather,
		species,
		plots,
		plotCapacity: capacity,
		sun: state.sun,
		greenhouseLevel: state.greenhouseLevel,
		seeds: state.seeds,
		fertilizers: state.fertilizers,
		gardener: state.gardener,
		focus: {
			active: activeView,
			sessions: recentSessions,
			stats: {
				todayMinutes,
				weekMinutes,
				totalMinutes,
				totalSessions: state.focus.sessions.length,
				streak: state.focus.streak,
				bestStreak: state.focus.bestStreak,
				abandonedCount: state.focus.abandonedCount,
				daily: lastDays
			},
			protectionCards: state.focus.protectionCards
		},
		dailyTasks: {
			dayKey: state.dailyTasks.dayKey,
			items: DAILY_TASK_META.map((task) => ({
				id: task.id,
				label: task.label,
				done:
					task.id === 'visit'
						? state.dailyTasks.visited
						: task.id === 'harvest'
							? state.dailyTasks.harvested
							: state.dailyTasks.focused,
				hint: task.hint
			})),
			allDone: state.dailyTasks.visited && state.dailyTasks.harvested && state.dailyTasks.focused,
			claimed: state.dailyTasks.claimedAt !== null,
			rewardSun: DAILY_TASK_REWARD_SUN
		},
		discoveredCount: Object.keys(state.discovered).length,
		variantCounts,
		recentDiscoveries,
		codex: {
			planted: Object.keys(state.codex.planted),
			bloomed: Object.keys(state.codex.bloomed),
			harvested: Object.keys(state.codex.harvested)
		},
		log: state.log.slice(0, 30),
		createdAt: state.createdAt,
		revision: state.revision
	};
}

/* 导出供页面/测试使用的辅助函数 */
export { applyVariant, RARITY_META, WEATHER_META, greenhouseInfo };
