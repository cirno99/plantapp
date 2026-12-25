/**
 * 花园存档迁移与校验（纯逻辑，可在浏览器和 Node 中共用）
 *
 * 当前版本：2
 * - v1 → v2：植物增加昵称 / 收藏 / 锁定；专注增加连击保护卡；新增每日小任务。
 */
import type {
	ColorVariantId,
	DailyTaskState,
	DiscoveryEntry,
	FertilizerId,
	FocusSessionRecord,
	GardenState,
	LogEntry,
	PlantState,
	SeedPack
} from '#lib/types';
import speciesIndexRaw from '../data/species-index.json';
import {
	CURRENT_STATE_VERSION,
	GREENHOUSE_LEVELS,
	VARIANT_MAP,
	getFocusTier
} from './config';
import { dayKeyOf } from './weather';

const KNOWN_SLUGS = new Set(
	(speciesIndexRaw as unknown as { slug: string }[]).map((s) => s.slug)
);
const FERTILIZER_IDS: FertilizerId[] = ['compost', 'balanced', 'bloom', 'rare'];
const VARIANT_IDS = new Set(Object.keys(VARIANT_MAP));

export class SaveValidationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'SaveValidationError';
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === 'object' && !Array.isArray(value);
}

function asNumber(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asInt(value: unknown, fallback: number, min: number, max: number): number {
	const n = Math.round(asNumber(value, fallback));
	return Math.min(max, Math.max(min, n));
}

function asBool(value: unknown, fallback: boolean): boolean {
	return typeof value === 'boolean' ? value : fallback;
}

function normalizeNickname(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim().slice(0, 24);
	return trimmed.length > 0 ? trimmed : null;
}

function normalizePlant(raw: unknown, now: number): PlantState | null {
	if (!isRecord(raw)) return null;
	const slug = typeof raw.slug === 'string' ? raw.slug : '';
	if (!slug) return null;
	const growth = Math.min(1, Math.max(0, asNumber(raw.growth, 0)));
	const fertilizerRaw = isRecord(raw.fertilizer) ? raw.fertilizer : null;
	const fertilizer =
		fertilizerRaw && FERTILIZER_IDS.includes(fertilizerRaw.type as FertilizerId)
			? {
					type: fertilizerRaw.type as FertilizerId,
					until: asNumber(fertilizerRaw.until, now)
				}
			: null;
	return {
		id: typeof raw.id === 'string' && raw.id ? raw.id : `plant-${slug}-${Math.round(now)}`,
		slug,
		plantedAt: asNumber(raw.plantedAt, now),
		growth,
		ageGameDays: Math.max(0, asNumber(raw.ageGameDays, growth * 30)),
		variantId:
			typeof raw.variantId === 'string' && VARIANT_IDS.has(raw.variantId)
				? (raw.variantId as ColorVariantId)
				: null,
		bloomedAt: typeof raw.bloomedAt === 'number' && Number.isFinite(raw.bloomedAt) ? raw.bloomedAt : null,
		harvestedAt:
			typeof raw.harvestedAt === 'number' && Number.isFinite(raw.harvestedAt) ? raw.harvestedAt : null,
		fertilizer,
		matureLogged: asBool(raw.matureLogged, growth >= 0.995),
		nickname: normalizeNickname(raw.nickname),
		favorite: asBool(raw.favorite, false),
		locked: asBool(raw.locked, false)
	};
}

function normalizeSeed(raw: unknown, now: number): SeedPack | null {
	if (!isRecord(raw)) return null;
	const slug = typeof raw.slug === 'string' ? raw.slug : '';
	if (!slug) return null;
	const source =
		raw.source === 'starter' || raw.source === 'focus' || raw.source === 'harvest' ? raw.source : 'starter';
	return {
		id: typeof raw.id === 'string' && raw.id ? raw.id : `seed-${slug}-${Math.round(now)}`,
		slug,
		bonus: Math.min(1, Math.max(0, asNumber(raw.bonus, 0))),
		source,
		acquiredAt: asNumber(raw.acquiredAt, now)
	};
}

function normalizeFocusSession(raw: unknown, now: number): FocusSessionRecord | null {
	if (!isRecord(raw)) return null;
	const slug = typeof raw.seedSlug === 'string' ? raw.seedSlug : '';
	if (!slug) return null;
	const minutes = asInt(raw.minutes, 25, 10, 240);
	const tier = getFocusTier(minutes);
	const completedAt = asNumber(raw.completedAt, now);
	return {
		id: typeof raw.id === 'string' && raw.id ? raw.id : `focus-${Math.round(completedAt)}`,
		minutes,
		startedAt: asNumber(raw.startedAt, completedAt - minutes * 60_000),
		completedAt,
		dayKey:
			typeof raw.dayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dayKey)
				? raw.dayKey
				: dayKeyOf(new Date(completedAt)),
		sunBase: Math.max(0, asNumber(raw.sunBase, minutes)),
		sunTotal: Math.max(0, asNumber(raw.sunTotal, minutes)),
		seedSlug: slug,
		seedNameZh: typeof raw.seedNameZh === 'string' ? raw.seedNameZh : slug,
		seedBonus: Math.min(1, Math.max(0, asNumber(raw.seedBonus, tier.sproutBonus))),
		fertilizer:
			typeof raw.fertilizer === 'string' && FERTILIZER_IDS.includes(raw.fertilizer as FertilizerId)
				? (raw.fertilizer as FertilizerId)
				: null,
		tierName: typeof raw.tierName === 'string' && raw.tierName ? raw.tierName : tier.nameZh,
		streak: Math.max(0, Math.round(asNumber(raw.streak, 0))),
		dailyBonus: asBool(raw.dailyBonus, false),
		streakBonus: Math.max(0, asNumber(raw.streakBonus, 0)),
		protectionUsed: Math.max(0, Math.round(asNumber(raw.protectionUsed, 0))),
		protectionCardEarned: asBool(raw.protectionCardEarned, false)
	};
}

function normalizeLog(raw: unknown): LogEntry | null {
	if (!isRecord(raw)) return null;
	if (typeof raw.text !== 'string' || !raw.text) return null;
	const kinds: LogEntry['kind'][] = [
		'info',
		'water',
		'fertilize',
		'bloom',
		'harvest',
		'focus',
		'weather',
		'greenhouse'
	];
	return {
		id: typeof raw.id === 'string' && raw.id ? raw.id : `log-${Math.round(asNumber(raw.at, Date.now()))}`,
		at: asNumber(raw.at, Date.now()),
		text: raw.text.slice(0, 200),
		kind: kinds.includes(raw.kind as LogEntry['kind']) ? (raw.kind as LogEntry['kind']) : 'info'
	};
}

function normalizeDailyTasks(raw: unknown, today: string): DailyTaskState {
	const base: DailyTaskState = {
		dayKey: today,
		visited: false,
		harvested: false,
		focused: false,
		claimedAt: null
	};
	if (!isRecord(raw)) return base;
	const dayKey = typeof raw.dayKey === 'string' ? raw.dayKey : today;
	if (dayKey !== today) return base;
	return {
		dayKey,
		visited: asBool(raw.visited, false),
		harvested: asBool(raw.harvested, false),
		focused: asBool(raw.focused, false),
		claimedAt:
			typeof raw.claimedAt === 'number' && Number.isFinite(raw.claimedAt) ? raw.claimedAt : null
	};
}

/**
 * 将任意版本的存档对象迁移/规范化为当前版本。
 * 对缺少的字段补默认值，对非法结构抛出 SaveValidationError。
 */
export function migrateGardenState(raw: unknown, now: number): GardenState {
	if (!isRecord(raw)) {
		throw new SaveValidationError('存档格式不正确，无法读取。');
	}
	if (!Array.isArray(raw.plots)) {
		throw new SaveValidationError('存档缺少花圃数据，无法读取。');
	}
	const version = asNumber(raw.version, 1);
	if (version > CURRENT_STATE_VERSION) {
		throw new SaveValidationError(`这份存档来自更新的版本（v${version}），当前应用暂时无法读取。`);
	}

	const today = dayKeyOf(new Date(now));
	const greenhouseLevel = asInt(raw.greenhouseLevel, 0, 0, GREENHOUSE_LEVELS.length - 1);
	const capacity = GREENHOUSE_LEVELS[greenhouseLevel].plots;
	const plots: (PlantState | null)[] = new Array(capacity).fill(null);
	for (let i = 0; i < Math.min(raw.plots.length, capacity); i++) {
		plots[i] = normalizePlant(raw.plots[i], now);
	}

	const seedsRaw = Array.isArray(raw.seeds) ? raw.seeds : [];
	const seeds = seedsRaw
		.map((s) => normalizeSeed(s, now))
		.filter((s): s is SeedPack => !!s)
		.slice(0, 500);

	const fertRaw = isRecord(raw.fertilizers) ? raw.fertilizers : {};
	const fertilizers: Record<FertilizerId, number> = {
		compost: 0,
		balanced: 0,
		bloom: 0,
		rare: 0
	};
	for (const id of FERTILIZER_IDS) {
		fertilizers[id] = asInt(fertRaw[id], 0, 0, 999);
	}

	const gardenerRaw = isRecord(raw.gardener) ? raw.gardener : {};
	const focusRaw = isRecord(raw.focus) ? raw.focus : {};
	const sessionsRaw = Array.isArray(focusRaw.sessions) ? focusRaw.sessions : [];
	const sessions = sessionsRaw
		.map((s) => normalizeFocusSession(s, now))
		.filter((s): s is FocusSessionRecord => !!s)
		.slice(-500);

	let active: GardenState['focus']['active'] = null;
	if (isRecord(focusRaw.active) && typeof focusRaw.active.seedSlug === 'string') {
		const minutes = asInt(focusRaw.active.minutes, 25, 10, 240);
		const startedAt = asNumber(focusRaw.active.startedAt, now);
		const tier = getFocusTier(minutes);
		active = {
			id:
				typeof focusRaw.active.id === 'string' && focusRaw.active.id
					? focusRaw.active.id
					: `focus-${Math.round(startedAt)}`,
			minutes,
			startedAt,
			endsAt: asNumber(focusRaw.active.endsAt, startedAt + minutes * 60_000),
			tierId: typeof focusRaw.active.tierId === 'string' ? focusRaw.active.tierId : tier.id,
			tierName:
				typeof focusRaw.active.tierName === 'string' && focusRaw.active.tierName
					? focusRaw.active.tierName
					: tier.nameZh,
			seedSlug: focusRaw.active.seedSlug,
			seedBonus: Math.min(1, Math.max(0, asNumber(focusRaw.active.seedBonus, tier.sproutBonus))),
			sunBase: Math.max(0, asNumber(focusRaw.active.sunBase, minutes)),
			fertilizer:
				typeof focusRaw.active.fertilizer === 'string' &&
				FERTILIZER_IDS.includes(focusRaw.active.fertilizer as FertilizerId)
					? (focusRaw.active.fertilizer as FertilizerId)
					: null
		};
	}

	const discoveredRaw = isRecord(raw.discovered) ? raw.discovered : {};
	const discovered: Record<string, DiscoveryEntry> = {};
	for (const [key, value] of Object.entries(discoveredRaw)) {
		if (!isRecord(value)) continue;
		const slug = typeof value.slug === 'string' ? value.slug : '';
		const variantId = typeof value.variantId === 'string' ? value.variantId : '';
		if (!slug || !VARIANT_IDS.has(variantId)) continue;
		discovered[key] = {
			slug,
			variantId: variantId as ColorVariantId,
			nameZh: typeof value.nameZh === 'string' ? value.nameZh : slug,
			at: asNumber(value.at, now)
		};
	}

	const codexRaw = isRecord(raw.codex) ? raw.codex : {};
	const normalizeCounts = (value: unknown): Record<string, number> => {
		const out: Record<string, number> = {};
		if (!isRecord(value)) return out;
		for (const [slug, count] of Object.entries(value)) {
			const n = Math.max(0, Math.round(asNumber(count, 0)));
			if (n > 0) out[slug] = n;
		}
		return out;
	};

	const logRaw = Array.isArray(raw.log) ? raw.log : [];
	const log = logRaw
		.map(normalizeLog)
		.filter((l): l is LogEntry => !!l)
		.slice(0, 40);

	const state: GardenState = {
		version: CURRENT_STATE_VERSION,
		createdAt: asNumber(raw.createdAt, now),
		lastTickAt: Math.min(now, asNumber(raw.lastTickAt, now)),
		sun: Math.max(0, Math.round(asNumber(raw.sun, 0))),
		greenhouseLevel,
		plots,
		seeds,
		fertilizers,
		gardener: {
			enabled: asBool(gardenerRaw.enabled, true),
			autoFertilize: asBool(gardenerRaw.autoFertilize, true)
		},
		focus: {
			active,
			sessions,
			streak: Math.max(0, Math.round(asNumber(focusRaw.streak, 0))),
			bestStreak: Math.max(0, Math.round(asNumber(focusRaw.bestStreak, 0))),
			lastFocusDay:
				typeof focusRaw.lastFocusDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(focusRaw.lastFocusDay)
					? focusRaw.lastFocusDay
					: null,
			abandonedCount: Math.max(0, Math.round(asNumber(focusRaw.abandonedCount, 0))),
			protectionCards: asInt(focusRaw.protectionCards, 0, 0, 3)
		},
		discovered,
		codex: {
			planted: normalizeCounts(codexRaw.planted),
			bloomed: normalizeCounts(codexRaw.bloomed),
			harvested: normalizeCounts(codexRaw.harvested)
		},
		log,
		lastAmbientDay:
			typeof raw.lastAmbientDay === 'string' ? raw.lastAmbientDay : today,
		lastAutoFertilizedDay:
			typeof raw.lastAutoFertilizedDay === 'string' ? raw.lastAutoFertilizedDay : null,
		dailyTasks: normalizeDailyTasks(raw.dailyTasks, today),
		revision: Math.max(1, Math.round(asNumber(raw.revision, 1)))
	};
	return state;
}

/** 供导入功能使用：允许传 JSON 字符串或对象 */
export function parseSaveForImport(input: unknown, now: number): GardenState {
	let raw = input;
	if (typeof raw === 'string') {
		try {
			raw = JSON.parse(raw);
		} catch {
			throw new SaveValidationError('存档文件不是合法的 JSON。');
		}
	}
	if (isRecord(raw) && isRecord(raw.state)) {
		raw = raw.state;
	}
	return migrateGardenState(raw, now);
}

export function isKnownSpecies(slug: string): boolean {
	return KNOWN_SLUGS.has(slug);
}
