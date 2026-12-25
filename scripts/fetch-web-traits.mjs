#!/usr/bin/env node
/**
 * 物种网络特征补全脚本
 *
 * 通过网络检索（Wikipedia 摘要 + GBIF 分类）补全 CSV 中缺失的形态线索：
 *   - GBIF：科 / 目 / 属 / 匹配等级
 *   - Wikipedia：物种简介（株型、叶、花、果等关键词）
 *
 * 输出：src/lib/data/web-traits.json（按学名基名索引，构建脚本读取）
 * 生成结果会随仓库保存，因此构建应用本身不需要联网；只有重新抓取时才需要网络。
 *
 * 用法：
 *   NODE_USE_ENV_PROXY=1 node scripts/fetch-web-traits.mjs
 *   （npm run data:web 已带 --use-env-proxy）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CSV_DIR = process.env.PLANT_CSV_DIR
	? path.resolve(process.env.PLANT_CSV_DIR)
	: path.join(ROOT, '.consult/plant-variety-database/data');
const OUT_FILE = path.join(ROOT, 'src/lib/data/web-traits.json');

const GBIF_ENDPOINT = 'https://api.gbif.org/v1/species/match';
const WIKI_ENDPOINT = 'https://en.wikipedia.org/w/api.php';
const USER_AGENT = 'PlantApp/0.1 (self-hosted garden; https://plants.windrivergreens.com)';

function parseCSV(text) {
	const rows = [];
	let row = [];
	let cur = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c === '"') {
				if (text[i + 1] === '"') {
					cur += '"';
					i++;
				} else {
					quoted = false;
				}
			} else {
				cur += c;
			}
		} else if (c === '"') {
			quoted = true;
		} else if (c === ',') {
			row.push(cur);
			cur = '';
		} else if (c === '\n') {
			row.push(cur);
			rows.push(row);
			row = [];
			cur = '';
		} else if (c !== '\r') {
			cur += c;
		}
	}
	if (cur.length || row.length) {
		row.push(cur);
		rows.push(row);
	}
	const [header, ...body] = rows;
	return body
		.filter((r) => r.length > 1)
		.map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

function baseScientific(name) {
	return String(name || '')
		.replace(/\s+'[^']*'\s*$/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function binomialOf(name) {
	return baseScientific(name).split(/\s+/).slice(0, 2).join(' ');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJson(url, { retries = 3, timeout = 20000 } = {}) {
	let lastErr;
	for (let attempt = 0; attempt <= retries; attempt++) {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), timeout);
		try {
			const res = await fetch(url, {
				headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
				signal: controller.signal
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return await res.json();
		} catch (err) {
			lastErr = err;
			if (attempt < retries) await sleep(400 * 2 ** attempt);
		} finally {
			clearTimeout(timer);
		}
	}
	throw lastErr;
}

async function mapLimit(items, limit, worker, onProgress) {
	const results = new Array(items.length);
	let next = 0;
	let done = 0;
	async function run() {
		while (next < items.length) {
			const index = next++;
			try {
				results[index] = await worker(items[index], index);
			} catch (err) {
				results[index] = { error: String(err?.message || err) };
			}
			done++;
			if (onProgress && (done % 25 === 0 || done === items.length)) onProgress(done, items.length);
		}
	}
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
	return results;
}

function chunk(list, size) {
	const out = [];
	for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
	return out;
}

async function fetchGbif(name) {
	const url = `${GBIF_ENDPOINT}?name=${encodeURIComponent(name)}`;
	const data = await fetchJson(url);
	if (!data || data.matchType === 'NONE' || !data.family) return null;
	return {
		gbifKey: data.usageKey ?? null,
		rank: data.rank ?? '',
		status: data.status ?? '',
		matchType: data.matchType ?? '',
		confidence: data.confidence ?? null,
		family: data.family ?? '',
		order: data.order ?? '',
		genus: data.genus ?? '',
		canonicalName: data.canonicalName ?? ''
	};
}

function chunkKey(titles) {
	return titles.join('|');
}

async function fetchWikiBatch(titles) {
	const params = new URLSearchParams({
		action: 'query',
		format: 'json',
		formatversion: '2',
		prop: 'extracts',
		exintro: '1',
		explaintext: '1',
		exchars: '900',
		redirects: '1',
		titles: chunkKey(titles)
	});
	const data = await fetchJson(`${WIKI_ENDPOINT}?${params.toString()}`);
	const query = data?.query || {};
	const normalized = new Map((query.normalized || []).map((n) => [n.from, n.to]));
	const redirected = new Map((query.redirects || []).map((r) => [r.from, r.to]));
	const pages = new Map((query.pages || []).map((p) => [String(p.title).toLowerCase(), p]));
	const out = {};
	for (const original of titles) {
		let title = normalized.get(original) ?? original;
		title = redirected.get(title) ?? title;
		const page = pages.get(title.toLowerCase());
		if (page && page.missing !== true && page.extract) {
			out[original] = { title: page.title, extract: String(page.extract).replace(/\s+/g, ' ').trim() };
		}
	}
	return out;
}

async function main() {
	const varieties = parseCSV(fs.readFileSync(path.join(CSV_DIR, 'varieties.csv'), 'utf8'));
	// 去掉栽培品种名，只保留物种学名基名；同一基名只请求一次
	const names = [...new Set(varieties.map((v) => baseScientific(v.scientific_name)).filter(Boolean))].sort();
	const binomials = names.map((n) => binomialOf(n));
	const uniqueTitles = [...new Set([...names, ...binomials])].filter(Boolean);
	console.log(`学名基名 ${names.length} 个，待查 Wikipedia 标题 ${uniqueTitles.length} 个`);

	// ---- 1. GBIF 分类 ----
	console.log('查询 GBIF 分类信息...');
	const gbifByName = new Map();
	await mapLimit(
		names,
		6,
		async (name) => {
			await sleep(35);
			let info = await fetchGbif(name);
			if (!info) {
				const bin = binomialOf(name);
				if (bin && bin !== name) info = await fetchGbif(bin);
			}
			if (info) gbifByName.set(name, info);
			return info;
		},
		(done, total) => console.log(`  GBIF ${done}/${total}`)
	);
	console.log(`GBIF 命中 ${gbifByName.size}/${names.length}`);

	// ---- 2. Wikipedia 摘要（批量 20 个标题）----
	console.log('查询 Wikipedia 摘要...');
	const wikiByTitle = {};
	const batches = chunk(uniqueTitles, 20);
	let batchDone = 0;
	for (const batch of batches) {
		await sleep(120);
		try {
			const res = await fetchWikiBatch(batch);
			Object.assign(wikiByTitle, res);
		} catch (err) {
			console.warn(`  Wikipedia 批次失败（${batch.length} 个标题）：${err.message}`);
		}
		batchDone++;
		if (batchDone % 5 === 0 || batchDone === batches.length) {
			console.log(`  Wikipedia 批次 ${batchDone}/${batches.length}，已有摘要 ${Object.keys(wikiByTitle).length}`);
		}
	}

	// ---- 3. 合并输出 ----
	const traits = {};
	let withWiki = 0;
	let withFamily = 0;
	for (const name of names) {
		const gbif = gbifByName.get(name) || null;
		const bin = binomialOf(name);
		const wiki = wikiByTitle[name] || wikiByTitle[bin] || null;
		if (wiki) withWiki++;
		if (gbif?.family) withFamily++;
		traits[name] = {
			family: gbif?.family || '',
			order: gbif?.order || '',
			genus: gbif?.genus || name.split(/\s+/)[0] || '',
			rank: gbif?.rank || '',
			matchType: gbif?.matchType || '',
			confidence: gbif?.confidence ?? null,
			wikiTitle: wiki?.title || '',
			extract: wiki?.extract || ''
		};
	}

	const families = {};
	for (const t of Object.values(traits)) if (t.family) families[t.family] = (families[t.family] || 0) + 1;

	const output = {
		generatedAt: new Date().toISOString(),
		sources: {
			wikipedia: 'https://en.wikipedia.org/w/api.php',
			gbif: 'https://api.gbif.org/v1/species/match',
			licenseNote: 'Wikipedia 摘要为 CC BY-SA 4.0，仅用于推断形态特征；GBIF 分类为 CC0/CC BY 4.0'
		},
		stats: { total: names.length, withWiki, withFamily, families: Object.keys(families).length },
		traits
	};
	fs.writeFileSync(OUT_FILE, JSON.stringify(output));
	console.log(`完成：${OUT_FILE}`);
	console.log(`  Wikipedia 命中 ${withWiki}/${names.length}，GBIF 科级命中 ${withFamily}/${names.length}`);
	console.log('  常见科：', Object.entries(families).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k}(${v})`).join(' / '));
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
