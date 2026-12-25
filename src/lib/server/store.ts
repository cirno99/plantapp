/**
 * 服务端持久化存储：花园状态以 JSON 保存在 SQLite（Drizzle ORM）中。
 * 数据库位于 $DATA_DIR/plantapp.db，可通过 DATA_DIR 环境变量修改。
 */
import type {
	ApiResponse,
	CodexResult,
	ColorVariantId,
	FertilizerId,
	GardenState,
	ViewState
} from '#lib/types';
import {
	abandonFocus,
	advanceState,
	buildViewState,
	claimDailyTasks,
	completeFocus,
	createInitialState,
	fertilizePlant,
	GameError,
	getSpecies,
	harvestAll,
	harvestPlant,
	markDailyVisit,
	plantSeed,
	removePlant,
	resetGarden,
	setGardener,
	startFocus,
	updatePlant,
	upgradeGreenhouse,
	type EngineOptions,
	type PlantUpdatePatch
} from '#lib/game/engine';
import {
	migrateGardenState,
	parseSaveForImport,
	SaveValidationError
} from '#lib/game/migrate';
import { clamp, DEFAULT_TIME_SCALE } from '#lib/game/config';
import { getDataDir, querySpecies, readGardenStateJson, writeGardenStateJson, type SpeciesQuery } from './db';

const TIME_SCALE = clamp(
	Number(process.env.PLANT_TIME_SCALE ?? DEFAULT_TIME_SCALE) || DEFAULT_TIME_SCALE,
	1,
	120
);
const APP_VERSION = process.env.PLANTAPP_VERSION ?? '0.1.0';

interface StoreHolder {
	state: GardenState | null;
}

const g = globalThis as typeof globalThis & { __plantappStore?: StoreHolder };
const holder: StoreHolder = (g.__plantappStore ??= { state: null });

function baseOpts(extra?: Partial<EngineOptions>): EngineOptions {
	return {
		timeScale: TIME_SCALE,
		appVersion: APP_VERSION,
		...extra
	};
}

function readStateFromDb(now: number): GardenState {
	try {
		const raw = readGardenStateJson();
		if (raw) {
			const parsed = JSON.parse(raw) as unknown;
			// 自动迁移旧版本存档并补齐缺失字段
			return migrateGardenState(parsed, now);
		}
	} catch (err) {
		console.error('[store] 读取花园数据失败，将重新开始：', err);
	}
	return createInitialState(now);
}

function ensureState(): GardenState {
	if (!holder.state) {
		holder.state = readStateFromDb(Date.now());
	}
	return holder.state;
}

function saveState(): void {
	try {
		writeGardenStateJson(JSON.stringify(holder.state), Date.now());
	} catch (err) {
		console.error('[store] 保存花园数据失败：', err);
	}
}

/** 在状态上执行操作并持久化，返回操作结果 */
async function mutate<T>(fn: (state: GardenState, now: number, opts: EngineOptions) => T): Promise<T> {
	const state = ensureState();
	const now = Date.now();
	const opts = baseOpts();
	let result: T;
	try {
		result = fn(state, now, opts);
	} finally {
		saveState();
	}
	return result!;
}

export async function getViewState(): Promise<ViewState> {
	return mutate((state, now, opts) => buildViewState(state, now, opts));
}

export async function actPlant(slug: string, plotIndex?: number, packetId?: string): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			const res = plantSeed(state, slug, plotIndex, now, opts, packetId);
			return { ok: true, view: buildViewState(state, now, opts), message: res.message } satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export async function actFertilize(plotIndex: number, type: FertilizerId): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			const message = fertilizePlant(state, plotIndex, type, now, opts);
			return { ok: true, view: buildViewState(state, now, opts), message } satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export async function actHarvest(plotIndex: number): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			const harvest = harvestPlant(state, plotIndex, now, opts);
			return {
				ok: true,
				view: buildViewState(state, now, opts),
				harvest,
				message: `采收「${harvest.seedNameZh}」，获得 ${harvest.sun} 阳光`
			} satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export async function actHarvestAll(): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			const res = harvestAll(state, now, opts);
			return {
				ok: true,
				view: buildViewState(state, now, opts),
				message: res.message
			} satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export async function actRemove(plotIndex: number): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			const message = removePlant(state, plotIndex, now, opts);
			return { ok: true, view: buildViewState(state, now, opts), message } satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export async function actUpdatePlant(
	plotIndex: number,
	patch: PlantUpdatePatch
): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			const message = updatePlant(state, plotIndex, patch, now, opts);
			return { ok: true, view: buildViewState(state, now, opts), message } satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export async function actVisitPlant(plotIndex: number): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			markDailyVisit(state, plotIndex, now, opts);
			return { ok: true, view: buildViewState(state, now, opts) } satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export async function actClaimDailyTasks(): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			const reward = claimDailyTasks(state, now, opts);
			return {
				ok: true,
				view: buildViewState(state, now, opts),
				message: `领取每日小任务奖励 +${reward} 阳光`
			} satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export async function actUpgradeGreenhouse(): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			const level = upgradeGreenhouse(state, now, opts);
			return {
				ok: true,
				view: buildViewState(state, now, opts),
				upgraded: level,
				message: `温室升级成功，现在是 ${level} 级温室`
			} satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export async function actGardener(patch: { enabled?: boolean; autoFertilize?: boolean }): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			setGardener(state, patch, now, opts);
			const message =
				typeof patch.enabled === 'boolean'
					? patch.enabled
						? '园丁阿禾继续照料花园'
						: '园丁阿禾去休息了'
					: '已更新园丁照料设置';
			return { ok: true, view: buildViewState(state, now, opts), message } satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export async function actFocusStart(minutes: number): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			const { active, species } = startFocus(state, minutes, now, opts);
			return {
				ok: true,
				view: buildViewState(state, now, opts),
				message: `开始 ${active.minutes} 分钟专注，守护花种是「${species.nameZh}」`
			} satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export async function actFocusComplete(): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			const { reward } = completeFocus(state, now, opts);
			return {
				ok: true,
				view: buildViewState(state, now, opts),
				reward,
				message: `专注完成！获得 ${reward.sunTotal} 阳光与「${reward.seedNameZh}」种子`
			} satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export async function actFocusAbandon(): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			const message = abandonFocus(state, now, opts);
			return { ok: true, view: buildViewState(state, now, opts), message } satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

export interface SaveFile {
	format: 'plantapp-save';
	version: number;
	exportedAt: number;
	appVersion: string;
	state: GardenState;
}

/** 导出当前花园存档（包含全部进度、发现与专注记录） */
export async function exportSave(): Promise<SaveFile> {
	const state = ensureState();
	const now = Date.now();
	advanceState(state, now, baseOpts());
	saveState();
	return {
		format: 'plantapp-save',
		version: state.version,
		exportedAt: now,
		appVersion: APP_VERSION,
		state
	};
}

/** 导入存档：校验并迁移后整份替换当前花园 */
export async function actImportSave(input: unknown): Promise<ApiResponse> {
	try {
		const state = ensureState();
		const now = Date.now();
		const imported = parseSaveForImport(input, now);
		imported.revision = Math.max(imported.revision, state.revision) + 1;
		Object.assign(state, imported);
		saveState();
		const view = buildViewState(state, now, baseOpts());
		return { ok: true, view, message: '已从存档恢复花园' } satisfies ApiResponse;
	} catch (err) {
		return fail(err);
	}
}

export async function actReset(): Promise<ApiResponse> {
	try {
		return await mutate((state, now, opts) => {
			const fresh = resetGarden(now, opts);
			Object.assign(state, fresh);
			return { ok: true, view: buildViewState(state, now, opts), message: '花园已重新开始' } satisfies ApiResponse;
		});
	} catch (err) {
		return fail(err);
	}
}

function fail(err: unknown): ApiResponse {
	if (err instanceof GameError || err instanceof SaveValidationError) {
		return { ok: false, error: err.message };
	}
	console.error('[store] 操作失败：', err);
	return { ok: false, error: '服务暂时开了个小差，请稍后再试。' };
}

/* 供物种详情页等服务端 load 使用 */
export async function getCodexSnapshot(): Promise<{
	planted: string[];
	bloomed: string[];
	harvested: string[];
	seeds: Record<string, number>;
	discovered: Record<string, string[]>;
	plots: string[];
}> {
	const state = ensureState();
	const seeds: Record<string, number> = {};
	for (const pack of state.seeds) seeds[pack.slug] = (seeds[pack.slug] ?? 0) + 1;
	const discovered: Record<string, string[]> = {};
	for (const d of Object.values(state.discovered)) {
		(discovered[d.slug] ??= []).push(d.variantId);
	}
	return {
		planted: Object.keys(state.codex.planted),
		bloomed: Object.keys(state.codex.bloomed),
		harvested: Object.keys(state.codex.harvested),
		seeds,
		discovered,
		plots: state.plots.filter((p): p is NonNullable<typeof p> => !!p).map((p) => p.slug)
	};
}

export async function getSpeciesOwned(slug: string): Promise<{
	seedPacks: number;
	bestBonus: number;
	plantedCount: number;
	discoveredVariants: string[];
}> {
	const state = ensureState();
	const packs = state.seeds.filter((s) => s.slug === slug);
	return {
		seedPacks: packs.length,
		bestBonus: packs.reduce((max, p) => Math.max(max, p.bonus), 0),
		plantedCount: state.plots.filter((p) => p?.slug === slug).length,
		discoveredVariants: Object.values(state.discovered)
			.filter((d) => d.slug === slug)
			.map((d) => d.variantId)
	};
}

export function getTimeScaleInfo(): { timeScale: number; version: string; dataDir: string } {
	return { timeScale: TIME_SCALE, version: APP_VERSION, dataDir: getDataDir() };
}


/** 供 /api/species 查询使用的状态快照 */
export function getSpeciesQueryContext(): {
	planted: Set<string>;
	bloomed: Set<string>;
	harvested: Set<string>;
	owned: Set<string>;
	discovered: Map<string, string[]>;
} {
	const state = ensureState();
	const discovered = new Map<string, string[]>();
	for (const d of Object.values(state.discovered)) {
		const list = discovered.get(d.slug) ?? [];
		list.push(d.variantId);
		discovered.set(d.slug, list);
	}
	return {
		planted: new Set(Object.keys(state.codex.planted)),
		bloomed: new Set(Object.keys(state.codex.bloomed)),
		harvested: new Set(Object.keys(state.codex.harvested)),
		owned: new Set([
			...state.seeds.map((s) => s.slug),
			...state.plots.filter((p): p is NonNullable<typeof p> => !!p).map((p) => p.slug)
		]),
		discovered
	};
}


/** 图鉴查询：合并 SQLite 物种表与当前花园拥有状态 */
export async function querySpeciesForClient(params: SpeciesQuery): Promise<CodexResult> {
	const ctx = getSpeciesQueryContext();
	const result = querySpecies(params, ctx);
	return {
		...result,
		items: result.items.map((entry) => ({
			...entry,
			isOwned: ctx.owned.has(entry.slug),
			isPlanted: ctx.planted.has(entry.slug),
			bloomed: ctx.bloomed.has(entry.slug),
			harvested: ctx.harvested.has(entry.slug),
			discoveredVariants: (ctx.discovered.get(entry.slug) ?? []) as ColorVariantId[]
		}))
	};
}

export { getSpecies };
