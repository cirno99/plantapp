/**
 * SQLite 数据库层：使用 Drizzle ORM + better-sqlite3
 *
 * 表结构：
 *   - garden_state  单行状态（id = 1），保存整个游戏状态 JSON
 *   - species       1,972 个物种的索引 + 详情，用于服务端搜索、筛选与详情查询
 *   - meta          数据库元信息（数据版本、初始化时间）
 */
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { and, asc, count, eq, inArray, sql, type SQL } from 'drizzle-orm';
import speciesIndexRaw from '../data/species-index.json';
import speciesDetailRaw from '../data/species-detail.json';
import dbMetaRaw from '../data/db-meta.json';
import type { DbMeta, Rarity, SpeciesDetail, SpeciesIndexEntry } from '#lib/types';
import { CATEGORIES, type CategoryMeta } from '#lib/game/config';
import { gardenState, meta, species as speciesTable } from './schema';

const DATA_DIR = process.env.DATA_DIR
	? path.resolve(process.env.DATA_DIR)
	: path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'plantapp.db');
const LEGACY_JSON = path.join(DATA_DIR, 'garden.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_KEEP = 7;
const BACKUP_PATTERN = /^plantapp-\d{4}-\d{2}-\d{2}\.db$/;
let lastBackupDay = '';

const SPECIES_INDEX = speciesIndexRaw as unknown as SpeciesIndexEntry[];
const SPECIES_DETAIL = speciesDetailRaw as unknown as Record<string, SpeciesDetail>;
const DB_META = dbMetaRaw as unknown as DbMeta;

type DbClient = BetterSQLite3Database;

interface DbHolder {
	sqlite: Database.Database;
	db: DbClient;
	path: string;
}

const g = globalThis as typeof globalThis & { __plantappDb?: DbHolder };

export function getDataDir(): string {
	return DATA_DIR;
}

function createSchema(sqlite: Database.Database): void {
	sqlite.exec(`
		CREATE TABLE IF NOT EXISTS meta (
			key TEXT PRIMARY KEY,
			value TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS garden_state (
			id INTEGER PRIMARY KEY CHECK (id = 1),
			json TEXT NOT NULL,
			updated_at INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS species (
			slug TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			name_zh TEXT NOT NULL,
			genus_zh TEXT NOT NULL,
			scientific_name TEXT NOT NULL,
			category TEXT NOT NULL,
			category_zh TEXT NOT NULL,
			category_group TEXT NOT NULL,
			rarity TEXT NOT NULL,
			color_label TEXT NOT NULL,
			total_days INTEGER NOT NULL,
			index_json TEXT NOT NULL,
			detail_json TEXT NOT NULL
		);
		CREATE INDEX IF NOT EXISTS idx_species_category ON species(category);
		CREATE INDEX IF NOT EXISTS idx_species_rarity ON species(rarity);
		CREATE INDEX IF NOT EXISTS idx_species_name_zh ON species(name_zh);
	`);
}

function seedSpeciesIfNeeded(db: DbClient): void {
	const row = db
		.select({ value: meta.value })
		.from(meta)
		.where(eq(meta.key, 'species_generated_at'))
		.get();
	if (row?.value === DB_META.generatedAt) return;

	const categoryMeta = new Map<string, CategoryMeta>(CATEGORIES.map((c) => [c.slug, c]));
	db.transaction((tx) => {
		tx.delete(speciesTable).run();
		for (const entry of SPECIES_INDEX) {
			const detail = SPECIES_DETAIL[entry.slug];
			tx.insert(speciesTable)
				.values({
					slug: entry.slug,
					name: entry.name,
					nameZh: entry.nameZh,
					genusZh: entry.genusZh,
					scientificName: detail?.scientificName ?? '',
					category: entry.category,
					categoryZh: entry.categoryZh,
					categoryGroup: categoryMeta.get(entry.category)?.group ?? '花果',
					rarity: entry.rarity,
					colorLabel: entry.colorLabel,
					totalDays: entry.visual.totalDays,
					indexJson: JSON.stringify(entry),
					detailJson: detail ? JSON.stringify(detail) : '{}'
				})
				.onConflictDoUpdate({
					target: speciesTable.slug,
					set: {
						name: sql`excluded.name`,
						nameZh: sql`excluded.name_zh`,
						genusZh: sql`excluded.genus_zh`,
						scientificName: sql`excluded.scientific_name`,
						category: sql`excluded.category`,
						categoryZh: sql`excluded.category_zh`,
						categoryGroup: sql`excluded.category_group`,
						rarity: sql`excluded.rarity`,
						colorLabel: sql`excluded.color_label`,
						totalDays: sql`excluded.total_days`,
						indexJson: sql`excluded.index_json`,
						detailJson: sql`excluded.detail_json`
					}
				})
				.run();
		}
		tx.insert(meta)
			.values({ key: 'species_generated_at', value: DB_META.generatedAt })
			.onConflictDoUpdate({ target: meta.key, set: { value: sql`excluded.value` } })
			.run();
		tx.insert(meta)
			.values({ key: 'species_count', value: String(SPECIES_INDEX.length) })
			.onConflictDoUpdate({ target: meta.key, set: { value: sql`excluded.value` } })
			.run();
	});
}

function migrateLegacyJson(db: DbClient): void {
	const existing = db.select({ id: gardenState.id }).from(gardenState).where(eq(gardenState.id, 1)).get();
	if (existing) return;
	if (!fs.existsSync(LEGACY_JSON)) return;
	try {
		const raw = fs.readFileSync(LEGACY_JSON, 'utf8');
		JSON.parse(raw);
		db.insert(gardenState)
			.values({ id: 1, json: raw, updatedAt: Date.now() })
			.onConflictDoNothing()
			.run();
		console.log('[db] 已从旧版 garden.json 迁移花园状态');
	} catch (err) {
		console.warn('[db] 旧版 garden.json 无法迁移，已忽略：', err);
	}
}

function initDatabase(): DbHolder {
	fs.mkdirSync(DATA_DIR, { recursive: true });
	const sqlite = new Database(DB_FILE);
	sqlite.pragma('journal_mode = WAL');
	sqlite.pragma('synchronous = NORMAL');
	sqlite.pragma('busy_timeout = 3000');
	createSchema(sqlite);
	const db = drizzle(sqlite);
	seedSpeciesIfNeeded(db);
	migrateLegacyJson(db);
	return { sqlite, db, path: DB_FILE };
}

function holder(): DbHolder {
	if (!g.__plantappDb) {
		g.__plantappDb = initDatabase();
	}
	return g.__plantappDb;
}

export function getDb(): DbClient {
	return holder().db;
}

export function getDbMeta(): DbMeta {
	return DB_META;
}

/* ------------------------------ 花园状态存取 ------------------------------ */

export function readGardenStateJson(): string | null {
	const row = getDb()
		.select({ json: gardenState.json })
		.from(gardenState)
		.where(eq(gardenState.id, 1))
		.get();
	return row?.json ?? null;
}

function dayKeyOf(now: number): string {
	const d = new Date(now);
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, '0');
	const day = String(d.getDate()).padStart(2, '0');
	return `${y}-${m}-${day}`;
}

/**
 * 每日自动备份数据库到 $DATA_DIR/backups/plantapp-YYYY-MM-DD.db，只保留最近 7 份。
 * 使用 SQLite 的 VACUUM INTO 生成一致性快照，WAL 中尚未落盘的数据也会包含在内。
 */
export function runDailyBackup(now = Date.now()): void {
	const dayKey = dayKeyOf(now);
	if (lastBackupDay === dayKey) return;
	try {
		fs.mkdirSync(BACKUP_DIR, { recursive: true });
		const target = path.join(BACKUP_DIR, `plantapp-${dayKey}.db`);
		if (!fs.existsSync(target)) {
			const escaped = target.replace(/'/g, "''");
			holder().sqlite.exec(`VACUUM INTO '${escaped}'`);
		}
		const files = fs
			.readdirSync(BACKUP_DIR)
			.filter((name) => BACKUP_PATTERN.test(name))
			.sort();
		while (files.length > BACKUP_KEEP) {
			const old = files.shift();
			if (old) fs.rmSync(path.join(BACKUP_DIR, old), { force: true });
		}
		lastBackupDay = dayKey;
	} catch (err) {
		console.warn('[db] 每日备份失败（不影响正常运行）：', err);
	}
}

export function writeGardenStateJson(json: string, now: number): void {
	getDb()
		.insert(gardenState)
		.values({ id: 1, json, updatedAt: now })
		.onConflictDoUpdate({
			target: gardenState.id,
			set: { json: sql`excluded.json`, updatedAt: sql`excluded.updated_at` }
		})
		.run();
	runDailyBackup(now);
}

/* ------------------------------ 物种查询 ------------------------------ */

export function getSpeciesDetail(slug: string): SpeciesDetail | null {
	const row = getDb()
		.select({ detailJson: speciesTable.detailJson })
		.from(speciesTable)
		.where(eq(speciesTable.slug, slug))
		.get();
	if (!row) return null;
	try {
		return JSON.parse(row.detailJson) as SpeciesDetail;
	} catch {
		return null;
	}
}

export interface SpeciesQuery {
	q?: string;
	group?: string;
	category?: string;
	rarity?: string;
	status?: string; // all | owned | planted | bloomed | harvested
	sort?: string; // default | name | days | rarity | rarity_desc
	page?: number;
	perPage?: number;
}

export interface SpeciesQueryResult {
	ok: true;
	items: SpeciesIndexEntry[];
	total: number;
	page: number;
	pages: number;
	perPage: number;
	counts: {
		all: number;
		byGroup: Record<string, number>;
		byCategory: Record<string, number>;
	};
}

export interface SpeciesQueryContext {
	planted: Set<string>;
	bloomed: Set<string>;
	harvested: Set<string>;
	owned: Set<string>;
	discovered: Map<string, string[]>;
}

function escapeLike(q: string): string {
	return q.replace(/[\\%_]/g, (m) => `\\${m}`);
}

function searchCondition(q: string): SQL {
	const like = `%${escapeLike(q)}%`;
	return sql`(${speciesTable.name} LIKE ${like} ESCAPE '\\' OR ${speciesTable.nameZh} LIKE ${like} ESCAPE '\\' OR ${speciesTable.genusZh} LIKE ${like} ESCAPE '\\' OR ${speciesTable.scientificName} LIKE ${like} ESCAPE '\\' OR ${speciesTable.colorLabel} LIKE ${like} ESCAPE '\\')`;
}

function statusSet(
	status: string,
	ctx: SpeciesQueryContext
): Set<string> | null {
	switch (status) {
		case 'owned':
			return ctx.owned;
		case 'planted':
			return ctx.planted;
		case 'bloomed':
			return ctx.bloomed;
		case 'harvested':
			return ctx.harvested;
		default:
			return null;
	}
}

export function querySpecies(params: SpeciesQuery, ctx: SpeciesQueryContext): SpeciesQueryResult {
	const db = getDb();
	const conditions: SQL[] = [];
	const q = (params.q ?? '').trim();
	if (q) conditions.push(searchCondition(q));
	if (params.group && params.group !== 'all') {
		const slugs = CATEGORIES.filter((c) => c.group === params.group).map((c) => c.slug);
		if (slugs.length) conditions.push(inArray(speciesTable.category, slugs));
		else conditions.push(sql`1 = 0`);
	}
	if (params.category && params.category !== 'all') {
		conditions.push(eq(speciesTable.category, params.category));
	}
	if (params.rarity && params.rarity !== 'all') {
		conditions.push(eq(speciesTable.rarity, params.rarity));
	}
	const status = params.status ?? 'all';
	const set = statusSet(status, ctx);
	if (set) {
		const slugs = [...set];
		if (!slugs.length) conditions.push(sql`1 = 0`);
		else conditions.push(inArray(speciesTable.slug, slugs));
	}
	const whereExpr = conditions.length ? and(...conditions) : undefined;

	const totalRow = db.select({ c: count() }).from(speciesTable).where(whereExpr).get();
	const total = Number(totalRow?.c ?? 0);
	const perPage = Math.min(60, Math.max(6, Math.floor(params.perPage ?? 24)));
	const pages = Math.max(1, Math.ceil(total / perPage));
	const page = Math.min(pages, Math.max(1, Math.floor(params.page ?? 1)));
	const offset = (page - 1) * perPage;

	let orderExprs: SQL[];
	switch (params.sort) {
		case 'name':
			orderExprs = [asc(speciesTable.nameZh), asc(speciesTable.name)];
			break;
		case 'days':
			orderExprs = [asc(speciesTable.totalDays), asc(speciesTable.nameZh)];
			break;
		case 'rarity':
			orderExprs = [
				sql`CASE ${speciesTable.rarity} WHEN 'legendary' THEN 0 WHEN 'rare' THEN 1 WHEN 'uncommon' THEN 2 ELSE 3 END`,
				asc(speciesTable.nameZh)
			];
			break;
		case 'rarity_desc':
			orderExprs = [
				sql`CASE ${speciesTable.rarity} WHEN 'common' THEN 0 WHEN 'uncommon' THEN 1 WHEN 'rare' THEN 2 ELSE 3 END`,
				asc(speciesTable.nameZh)
			];
			break;
		default:
			orderExprs = [asc(speciesTable.category), asc(speciesTable.nameZh), asc(speciesTable.name)];
	}

	const rows = db
		.select({ indexJson: speciesTable.indexJson })
		.from(speciesTable)
		.where(whereExpr)
		.orderBy(...orderExprs)
		.limit(perPage)
		.offset(offset)
		.all();
	const items = rows.map((r) => JSON.parse(r.indexJson) as SpeciesIndexEntry);

	// 统计（基于搜索 + 稀有度 + 拥有状态，不含类别/分组，用于筛选条显示数量）
	const statsConditions: SQL[] = [];
	if (q) statsConditions.push(searchCondition(q));
	if (params.rarity && params.rarity !== 'all') statsConditions.push(eq(speciesTable.rarity, params.rarity));
	if (set) {
		const slugs = [...set];
		if (!slugs.length) statsConditions.push(sql`1 = 0`);
		else statsConditions.push(inArray(speciesTable.slug, slugs));
	}
	const statsWhere = statsConditions.length ? and(...statsConditions) : undefined;
	const catRows = db
		.select({
			category: speciesTable.category,
			categoryGroup: speciesTable.categoryGroup,
			c: count()
		})
		.from(speciesTable)
		.where(statsWhere)
		.groupBy(speciesTable.category, speciesTable.categoryGroup)
		.all();
	const byCategory: Record<string, number> = {};
	const byGroup: Record<string, number> = {};
	let allCount = 0;
	for (const r of catRows) {
		byCategory[r.category] = Number(r.c);
		byGroup[r.categoryGroup] = (byGroup[r.categoryGroup] ?? 0) + Number(r.c);
		allCount += Number(r.c);
	}

	return {
		ok: true,
		items,
		total,
		page,
		pages,
		perPage,
		counts: { all: allCount, byGroup, byCategory }
	};
}

export function getSpeciesRarityCounts(): Record<Rarity, number> {
	return DB_META.rarityCounts;
}

export function getDbStats(): { path: string; speciesCount: number } {
	return { path: holder().path, speciesCount: SPECIES_INDEX.length };
}
