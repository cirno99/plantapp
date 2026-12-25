#!/usr/bin/env node
/**
 * PPBC 植物参考图抓取脚本
 *
 * 用途：
 *   - 用真实 Chromium（通过 DevTools Protocol）打开中国植物图像库搜索页；
 *   - 抓取物种对应的参考图，供重绘 SVG 插画时核对形态与配色；
 *   - 默认每次页面请求间隔 12 秒并带随机抖动，持久化最近请求时间，避免频率过快被封禁。
 *
 * 用法示例：
 *   node scripts/fetch-ppbc-refs.mjs --slug knock-out-rose --slug garlic-chives
 *   node scripts/fetch-ppbc-refs.mjs --query "月季" --dry-run
 *   node scripts/fetch-ppbc-refs.mjs --category rose --limit 20
 *
 * 常用参数：
 *   --slug <slug>        从 species-detail.json 取物种信息（可重复）
 *   --query <关键词>     直接搜索关键词（可重复）
 *   --category <类别>    批量处理某个类别（建议配合 --limit）
 *   --limit <n>          最多处理多少个目标
 *   --delay <ms>         两次页面请求的最小间隔（默认 12000，也可用 PPBC_DELAY_MS）
 *   --jitter <0-1>       间隔随机抖动比例（默认 0.25）
 *   --index <n>          指定采用搜索结果中的第 n 个（从 0 开始）
 *   --keyword-mode <auto|scientific|name>  搜索关键词策略（默认 auto）
 *   --dry-run            只列出搜索结果，不下载图片
 *   --force              已有参考图时也重新抓取
 *   --out <dir>          输出目录（默认 .consult/ppbc-refs）
 *
 * 说明：PPBC 页面里的图片链接是 http://imgX.iplant.cn/image2/236/<HASH>.jpg，
 * 详情页大图位于 http://imgX.iplant.cn/image61/b/<HASH>.jpg；脚本会优先尝试大图。
 */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DETAIL_PATH = path.join(ROOT, 'src/lib/data/species-detail.json');
const DEFAULT_OUT = path.join(ROOT, '.consult/ppbc-refs');
const BASE_URL = 'https://ppbc.iplant.cn';
const UA =
	'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
const IMAGE_HEADERS = {
	Referer: `${BASE_URL}/`,
	'User-Agent': UA,
	Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ */
/* 参数解析                                                            */
/* ------------------------------------------------------------------ */

function parseArgs(argv) {
	const opts = {
		slugs: [],
		queries: [],
		category: null,
		limit: 0,
		delay: Number(process.env.PPBC_DELAY_MS || 12000),
		jitter: 0.25,
		index: null,
		keywordMode: 'auto',
		out: DEFAULT_OUT,
		dryRun: false,
		force: false,
		help: false
	};
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		const next = () => {
			const v = argv[++i];
			if (v == null) throw new Error(`参数 ${arg} 缺少取值`);
			return v;
		};
		const readValue = () => {
			if (arg.includes('=')) return arg.slice(arg.indexOf('=') + 1);
			return next();
		};
		const name = arg.split('=')[0];
		switch (name) {
			case '--slug':
				opts.slugs.push(...readValue().split(',').map((s) => s.trim()).filter(Boolean));
				break;
			case '--query':
				opts.queries.push(readValue());
				break;
			case '--category':
				opts.category = readValue();
				break;
			case '--limit':
				opts.limit = Math.max(0, Number(readValue()));
				break;
			case '--delay':
				opts.delay = Math.max(1500, Number(readValue()));
				break;
			case '--jitter':
				opts.jitter = Math.min(0.8, Math.max(0, Number(readValue())));
				break;
			case '--index':
				opts.index = Math.max(0, Number(readValue()));
				break;
			case '--keyword-mode':
				opts.keywordMode = readValue();
				break;
			case '--out':
				opts.out = path.resolve(readValue());
				break;
			case '--dry-run':
				opts.dryRun = true;
				break;
			case '--force':
				opts.force = true;
				break;
			case '-h':
			case '--help':
				opts.help = true;
				break;
			default:
				throw new Error(`未知参数：${arg}（使用 --help 查看用法）`);
		}
	}
	if (!Number.isFinite(opts.delay)) opts.delay = 12000;
	if (!Number.isFinite(opts.jitter)) opts.jitter = 0.25;
	if (!['auto', 'scientific', 'name'].includes(opts.keywordMode)) opts.keywordMode = 'auto';
	return opts;
}

function helpText() {
	return `PPBC 植物参考图抓取脚本

用法：
  node scripts/fetch-ppbc-refs.mjs --slug knock-out-rose --slug garlic-chives
  node scripts/fetch-ppbc-refs.mjs --query "月季" --dry-run
  node scripts/fetch-ppbc-refs.mjs --category rose --limit 20

参数：
  --slug <slug>        物种 slug，可重复或逗号分隔
  --query <关键词>     直接搜索关键词，可重复
  --category <类别>    批量处理某类别（建议配合 --limit）
  --limit <n>          最多处理多少个目标
  --delay <ms>         页面请求最小间隔（默认 12000）
  --jitter <0-1>       随机抖动比例（默认 0.25）
  --index <n>          指定搜索结果序号（从 0 开始）
  --keyword-mode <auto|scientific|name>
  --dry-run            只列搜索结果，不下载图片
  --force              忽略已有缓存重新抓取
  --out <dir>          输出目录（默认 .consult/ppbc-refs）
`;
}

/* ------------------------------------------------------------------ */
/* 目标与关键词                                                        */
/* ------------------------------------------------------------------ */

function slugify(value) {
	return String(value)
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 80);
}

function cleanScientific(scientificName) {
	return String(scientificName || '')
		.replace(/\s*['‘’"“”][^'‘’"“”]*['‘’"“”]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function scientificBinomial(scientificName) {
	const clean = cleanScientific(scientificName);
	const tokens = clean.split(' ');
	if (!tokens.length) return '';
	const genus = tokens[0];
	const species = tokens[1];
	if (!species || species === 'x' || species === '×' || species === 'sp.' || species === 'spp.') return genus;
	return `${genus} ${species}`;
}

function buildTargets(opts, details) {
	const targets = [];
	const seen = new Set();
	const add = (target) => {
		if (!target.key || seen.has(target.key)) return;
		seen.add(target.key);
		targets.push(target);
	};
	for (const slug of opts.slugs) {
		const d = details[slug];
		if (!d) {
			console.warn(`[跳过] 未找到物种 slug：${slug}`);
			continue;
		}
		add(targetFromSpecies(d, opts.keywordMode));
	}
	for (const query of opts.queries) {
		const q = query.trim();
		if (!q) continue;
		add({
			key: `query-${slugify(q)}`,
			kind: 'query',
			query: q,
			displayName: q,
			genus: q.split(/\s+/)[0],
			binomial: q.split(/\s+/).length >= 2 ? q.split(/\s+/).slice(0, 2).join(' ') : '',
			nameZh: q
		});
	}
	if (opts.category) {
		for (const d of Object.values(details)) {
			if (d.category === opts.category) add(targetFromSpecies(d, opts.keywordMode));
		}
	}
	let result = targets;
	if (opts.limit > 0) result = result.slice(0, opts.limit);
	return result;
}

function targetFromSpecies(d, keywordMode) {
	const scientific = cleanScientific(d.scientificName);
	const binomial = scientificBinomial(d.scientificName);
	const genus = scientific.split(/\s+/)[0] || '';
	let query;
	if (keywordMode === 'scientific') query = binomial || scientific || d.nameZh;
	else if (keywordMode === 'name') query = d.nameZh || binomial || scientific;
	else query = binomial && binomial.includes(' ') ? binomial : d.nameZh || binomial || scientific;
	return {
		key: d.slug,
		kind: 'species',
		slug: d.slug,
		displayName: d.nameZh || d.name,
		name: d.name,
		nameZh: d.nameZh,
		scientificName: d.scientificName,
		genus,
		binomial,
		query,
		fallbackQueries: [...new Set([d.nameZh, binomial, genus].filter(Boolean))].filter((q) => q !== query)
	};
}

/* ------------------------------------------------------------------ */
/* 限速：跨进程持久化最近请求时间                                      */
/* ------------------------------------------------------------------ */

function createPacer(outDir, delay, jitter) {
	const lastFile = path.join(outDir, '.last-request');
	let last = 0;
	const load = () => {
		try {
			const v = Number(fs.readFileSync(lastFile, 'utf8').trim());
			if (Number.isFinite(v)) last = Math.max(last, v);
		} catch {
			// 首次运行没有记录
		}
	};
	const wait = async () => {
		load();
		const targetGap = delay + delay * jitter * (Math.random() * 2 - 1);
		const elapsed = Date.now() - last;
		const remaining = Math.ceil(targetGap - elapsed);
		if (remaining > 0) {
			console.log(`  · 等待 ${(remaining / 1000).toFixed(1)} 秒，保持礼貌抓取频率`);
			await sleep(remaining);
		}
		last = Date.now();
		try {
			fs.mkdirSync(outDir, { recursive: true });
			fs.writeFileSync(lastFile, String(last));
		} catch {
			// 忽略写入失败
		}
	};
	return { wait, touch: () => { last = Date.now(); } };
}

/* ------------------------------------------------------------------ */
/* 轻量 CDP 客户端                                                     */
/* ------------------------------------------------------------------ */

class CdpConnection {
	constructor(wsUrl) {
		this.wsUrl = wsUrl;
		this.ws = null;
		this.nextId = 1;
		this.pending = new Map();
		this.listeners = [];
	}

	async connect() {
		await new Promise((resolve, reject) => {
			const ws = new WebSocket(this.wsUrl);
			this.ws = ws;
			const timer = setTimeout(() => reject(new Error('连接 Chromium DevTools 超时')), 15000);
			ws.onopen = () => {
				clearTimeout(timer);
				resolve();
			};
			ws.onerror = (ev) => {
				clearTimeout(timer);
				reject(new Error(`连接 Chromium DevTools 失败：${ev?.message || 'websocket error'}`));
			};
			ws.onmessage = (ev) => this.onMessage(ev.data);
		});
	}

	onMessage(raw) {
		let msg;
		try {
			msg = JSON.parse(typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8'));
		} catch {
			return;
		}
		if (msg.id) {
			const item = this.pending.get(msg.id);
			if (item) {
				this.pending.delete(msg.id);
				if (msg.error) item.reject(new Error(`${item.method}: ${msg.error.message || JSON.stringify(msg.error)}`));
				else item.resolve(msg.result);
			}
			return;
		}
		if (msg.method) {
			const matched = [];
			this.listeners = this.listeners.filter((l) => {
				if (l.method === msg.method && (!l.sessionId || l.sessionId === msg.sessionId)) {
					matched.push(l);
					return false;
				}
				return true;
			});
			for (const l of matched) l.resolve(msg.params);
		}
	}

	send(method, params = {}, sessionId) {
		const id = this.nextId++;
		const payload = { id, method, params };
		if (sessionId) payload.sessionId = sessionId;
		return new Promise((resolve, reject) => {
			this.pending.set(id, { resolve, reject, method });
			try {
				this.ws.send(JSON.stringify(payload));
			} catch (error) {
				this.pending.delete(id);
				reject(error);
			}
		});
	}

	waitForEvent(method, sessionId, timeout = 45000) {
		return new Promise((resolve, reject) => {
			const listener = {
				method,
				sessionId,
				resolve: (params) => {
					clearTimeout(timer);
					resolve(params);
				}
			};
			const timer = setTimeout(() => {
				this.listeners = this.listeners.filter((l) => l !== listener);
				reject(new Error(`等待事件 ${method} 超时`));
			}, timeout);
			this.listeners.push(listener);
		});
	}

	close() {
		try {
			this.ws?.close();
		} catch {
			// 忽略
		}
		this.pending.clear();
		this.listeners = [];
	}
}

function findChromium() {
	const candidates = [
		process.env.CHROMIUM_PATH,
		process.env.CHROME_PATH,
		'chromium',
		'chromium-browser',
		'google-chrome',
		'google-chrome-stable',
		'/run/current-system/sw/bin/chromium',
		'/usr/bin/chromium',
		'/usr/bin/chromium-browser',
		'/usr/bin/google-chrome'
	].filter(Boolean);
	for (const candidate of candidates) {
		try {
			const resolved = candidate.startsWith('/') ? candidate : findInPath(candidate);
			if (resolved && fs.existsSync(resolved)) return resolved;
		} catch {
			// 继续尝试下一个
		}
	}
	throw new Error('找不到 Chromium，请设置 CHROMIUM_PATH 环境变量');
}

function findInPath(bin) {
	const parts = (process.env.PATH || '').split(path.delimiter);
	for (const dir of parts) {
		const p = path.join(dir, bin);
		if (fs.existsSync(p)) return p;
	}
	return null;
}

class RealBrowser {
	constructor() {
		this.proc = null;
		this.cdp = null;
		this.sessionId = null;
		this.stderrTail = '';
	}

	async start() {
		const chromium = findChromium();
		const profileDir = path.join(os.tmpdir(), 'plantapp-ppbc-profile');
		fs.mkdirSync(profileDir, { recursive: true });
		const portFile = path.join(profileDir, 'DevToolsActivePort');
		try {
			fs.rmSync(portFile, { force: true });
		} catch {
			// 忽略
		}
		const args = [
			'--headless=new',
			'--no-sandbox',
			'--disable-gpu',
			'--disable-dev-shm-usage',
			'--no-proxy-server',
			'--lang=zh-CN',
			'--window-size=1280,900',
			'--disable-blink-features=AutomationControlled',
			`--user-agent=${UA}`,
			`--user-data-dir=${profileDir}`,
			'--remote-debugging-port=0',
			'about:blank'
		];
		this.proc = spawn(chromium, args, { stdio: ['ignore', 'ignore', 'pipe'] });
		this.proc.stderr?.on('data', (chunk) => {
			this.stderrTail = (this.stderrTail + chunk.toString()).slice(-2000);
		});
		this.proc.on('exit', (code) => {
			if (this.cdp) console.error(`[chromium] 进程退出，code=${code}`);
		});
		const deadline = Date.now() + 20000;
		let port = null;
		let browserPath = null;
		while (Date.now() < deadline) {
			if (fs.existsSync(portFile)) {
				const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
				if (lines.length >= 2) {
					port = Number(lines[0]);
					browserPath = lines[1];
					break;
				}
			}
			await sleep(150);
		}
		if (!port || !browserPath) {
			throw new Error(`Chromium 启动失败：${this.stderrTail.slice(-500)}`);
		}
		this.cdp = new CdpConnection(`ws://127.0.0.1:${port}${browserPath}`);
		await this.cdp.connect();
		const { targetId } = await this.cdp.send('Target.createTarget', { url: 'about:blank' });
		const attached = await this.cdp.send('Target.attachToTarget', { targetId, flatten: true });
		this.sessionId = attached.sessionId;
		await this.cdp.send('Page.enable', {}, this.sessionId);
		await this.cdp.send('Runtime.enable', {}, this.sessionId);
		await this.cdp.send('Network.enable', {}, this.sessionId);
		await this.cdp.send(
			'Network.setExtraHTTPHeaders',
			{ headers: { 'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.6' } },
			this.sessionId
		);
	}

	async goto(url) {
		const loaded = this.cdp.waitForEvent('Page.loadEventFired', this.sessionId, 45000);
		const res = await this.cdp.send('Page.navigate', { url }, this.sessionId);
		if (res.errorText) throw new Error(`页面加载失败：${res.errorText}`);
		let loadedOk = true;
		try {
			await loaded;
		} catch {
			loadedOk = false;
		}
		// 等 readyState 完成，防止某些页面在 load 后被脚本继续改写
		for (let i = 0; i < 30; i++) {
			try {
				const state = await this.evaluate('document.readyState');
				if (state === 'complete') break;
			} catch {
				// 忽略
			}
			await sleep(250);
		}
		if (!loadedOk) {
			const state = await this.evaluate('document.readyState').catch(() => 'unknown');
			if (state !== 'complete') throw new Error(`页面加载超时：${url}`);
		}
		await sleep(1200);
	}

	async evaluate(expression) {
		const res = await this.cdp.send(
			'Runtime.evaluate',
			{ expression, returnByValue: true, awaitPromise: true, userGesture: false },
			this.sessionId
		);
		if (res.exceptionDetails) {
			const message = res.exceptionDetails.text || res.exceptionDetails.exception?.description || '页面脚本异常';
			throw new Error(message);
		}
		return res.result?.value;
	}

	async close() {
		try {
			await this.cdp?.send('Browser.close');
		} catch {
			// 忽略
		}
		this.cdp?.close();
		if (this.proc) {
			const proc = this.proc;
			await new Promise((resolve) => {
				const timer = setTimeout(() => {
					try {
						proc.kill('SIGKILL');
					} catch {
						// 忽略
					}
					resolve();
				}, 3000);
				proc.once('exit', () => {
					clearTimeout(timer);
					resolve();
				});
			});
		}
	}
}

/* ------------------------------------------------------------------ */
/* 搜索与选图                                                          */
/* ------------------------------------------------------------------ */

async function search(browser, keyword) {
	const url = `${BASE_URL}/list21?keyword=${encodeURIComponent(keyword)}&sel=like`;
	await browser.goto(url);
	const data = await browser.evaluate(`(() => {
		const items = [...document.querySelectorAll('.item_list .masonry_brick, .item_list .item, .item_list .item3, #photoList .item')];
		const rows = items.map((el) => {
			const a = el.querySelector('.img a[href*="/tu/"]') || el.querySelector('a[href*="/tu/"]');
			const img = el.querySelector('img');
			const titleEl = el.querySelector('.title a') || a;
			return {
				href: a ? a.getAttribute('href') : null,
				alt: img ? (img.getAttribute('alt') || '').trim() : '',
				src: img ? (img.getAttribute('src') || '') : '',
				title: titleEl ? (titleEl.textContent || '').replace(/\\s+/g, ' ').trim() : ''
			};
		}).filter((row) => row.href && row.src);
		if (rows.length) return { rows, blocked: false };
		const body = (document.body && document.body.innerText || '').replace(/\\s+/g, ' ');
		const blocked = /访问过于频繁|请稍后再试|安全验证|验证码|人机验证|forbidden/i.test(body);
		return { rows: [], blocked, title: document.title, body: body.slice(0, 300) };
	})()`);
	if (!data || data.blocked) {
		throw new Error(`搜索页疑似被限流/拦截：${data?.body || '无结果'}`);
	}
	return { url, rows: data.rows || [] };
}

function scoreRow(row, target, index) {
	const text = `${row.alt} ${row.title}`.toLowerCase();
	let score = 0;
	if (/ppbc|qrcode|sitelogo/.test(text)) score -= 100;
	const binomial = (target.binomial || '').toLowerCase();
	const genus = (target.genus || '').toLowerCase();
	const nameZh = (target.nameZh || '').toLowerCase();
	const query = (target.query || '').toLowerCase();
	if (binomial && binomial.includes(' ') && text.includes(binomial)) score += 8;
	if (genus && text.includes(genus)) score += 5;
	if (nameZh && text.includes(nameZh)) score += 4;
	if (query && text.includes(query)) score += 2;
	if (row.alt) score += 0.5;
	// 同分时优先搜索结果靠前的图片
	return score - index * 0.001;
}

function pickRow(rows, target, forcedIndex) {
	if (!rows.length) return null;
	if (forcedIndex != null) return rows[Math.min(forcedIndex, rows.length - 1)];
	let best = rows[0];
	let bestScore = -Infinity;
	rows.forEach((row, index) => {
		const score = scoreRow(row, target, index);
		if (score > bestScore) {
			best = row;
			bestScore = score;
		}
	});
	return best;
}

function imageCandidates(src) {
	const out = [];
	if (!src) return out;
	let url = src.trim();
	if (url.startsWith('//')) url = `http:${url}`;
	else if (url.startsWith('/')) url = `http://ppbc.iplant.cn${url}`;
	if (url.startsWith('https://img')) url = `http://${url.slice('https://'.length)}`;
	// 详情页大图：/image2/236/<HASH>.jpg -> /image61/b/<HASH>.jpg
	const high = url.replace(/\/image2\/\d+\//, '/image61/b/');
	if (high !== url) out.push(high);
	out.push(url);
	return [...new Set(out)];
}

function looksLikeImage(buf, contentType) {
	if (contentType && /^image\//i.test(contentType)) return true;
	if (!buf || buf.length < 16) return false;
	const magic = buf.subarray(0, 4).toString('hex');
	return magic.startsWith('ffd8ff') || magic.startsWith('89504e47') || magic.startsWith('52494646');
}

async function downloadImage(src) {
	const candidates = imageCandidates(src);
	const errors = [];
	for (const url of candidates) {
		try {
			const res = await fetch(url, {
				headers: IMAGE_HEADERS,
				redirect: 'follow',
				signal: AbortSignal.timeout(30000)
			});
			if (!res.ok) {
				errors.push(`${url} -> HTTP ${res.status}`);
				continue;
			}
			const buf = Buffer.from(await res.arrayBuffer());
			const type = res.headers.get('content-type') || '';
			if (!looksLikeImage(buf, type)) {
				errors.push(`${url} -> 非图片响应 (${type || 'unknown'})`);
				continue;
			}
			return { url, buf, contentType: type };
		} catch (error) {
			errors.push(`${url} -> ${error.message}`);
		}
	}
	throw new Error(`图片下载失败：${errors.join('；')}`);
}

/* ------------------------------------------------------------------ */
/* 输出与索引                                                          */
/* ------------------------------------------------------------------ */

function loadIndex(file) {
	try {
		return JSON.parse(fs.readFileSync(file, 'utf8'));
	} catch {
		return { generatedAt: null, entries: {} };
	}
}

function saveIndex(file, index) {
	index.generatedAt = new Date().toISOString();
	const tmp = `${file}.tmp`;
	fs.writeFileSync(tmp, JSON.stringify(index, null, 2));
	fs.renameSync(tmp, file);
}

function extensionFor(buf, contentType) {
	if (contentType?.includes('png') || buf.subarray(0, 4).toString('hex') === '89504e47') return 'png';
	if (contentType?.includes('webp')) return 'webp';
	return 'jpg';
}

/* ------------------------------------------------------------------ */
/* 主流程                                                              */
/* ------------------------------------------------------------------ */

async function main() {
	const opts = parseArgs(process.argv.slice(2));
	if (opts.help) {
		console.log(helpText());
		return;
	}
	const details = JSON.parse(fs.readFileSync(DETAIL_PATH, 'utf8'));
	const targets = buildTargets(opts, details);
	if (!targets.length) {
		console.log(helpText());
		return;
	}
	opts.out = path.resolve(opts.out);
	fs.mkdirSync(opts.out, { recursive: true });
	const indexFile = path.join(opts.out, 'index.json');
	const index = loadIndex(indexFile);
	const pacer = createPacer(opts.out, opts.delay, opts.jitter);
	console.log(`共 ${targets.length} 个目标；页面请求最小间隔 ${(opts.delay / 1000).toFixed(1)} 秒 ± ${(opts.jitter * 100).toFixed(0)}%`);

	let browser = null;
	try {
		browser = new RealBrowser();
		await browser.start();
		console.log(`已启动真实浏览器 Chromium，输出目录：${path.relative(ROOT, opts.out)}`);

		for (let ti = 0; ti < targets.length; ti++) {
			const target = targets[ti];
			const label = `[${ti + 1}/${targets.length}] ${target.key}`;
			const existing = index.entries[target.key];
			const coverPath = existing?.file ? path.join(opts.out, existing.file) : null;
			if (!opts.force && coverPath && fs.existsSync(coverPath)) {
				console.log(`${label} 已有参考图，跳过（${existing.matched?.alt || existing.query}）`);
				continue;
			}
			console.log(`${label} 搜索关键词：${target.query}`);
			let searchRes = null;
			let usedQuery = target.query;
			const queries = [target.query, ...(target.fallbackQueries || [])];
			let lastError = null;
			for (const q of queries) {
				try {
					await pacer.wait();
					usedQuery = q;
					searchRes = await search(browser, q);
					if (searchRes.rows.length) break;
					console.log(`  · “${q}” 没有结果${q !== queries[queries.length - 1] ? '，尝试下一个关键词' : ''}`);
					searchRes = null;
				} catch (error) {
					lastError = error;
					console.error(`  · “${q}” 搜索失败：${error.message}`);
					// 被限流时多等一会儿再试下一个
					await sleep(Math.max(5000, opts.delay));
				}
			}
			if (!searchRes || !searchRes.rows.length) {
				console.error(`  ✗ 搜索失败：${lastError?.message || '无搜索结果'}`);
				continue;
			}
			const picked = pickRow(searchRes.rows, target, opts.index);
			const rowIndex = searchRes.rows.indexOf(picked);
			console.log(`  · 命中第 ${rowIndex + 1}/${searchRes.rows.length} 张：${picked.alt || picked.title}`);
			console.log(`  · 图片：${picked.src}`);
			if (opts.dryRun) {
				console.log('  · dry-run，仅展示前 5 个候选：');
				searchRes.rows.slice(0, 5).forEach((row, i) => console.log(`      ${i}. ${row.alt || row.title} | ${row.src}`));
				continue;
			}
			// 下载图片前稍作停顿，避免对图片 CDN 造成突发压力
			await sleep(1200 + Math.random() * 1200);
			let image;
			try {
				image = await downloadImage(picked.src);
			} catch (error) {
				console.error(`  ✗ ${error.message}`);
				continue;
			}
			const ext = extensionFor(image.buf, image.contentType);
			const safeKey = slugify(target.key) || crypto.createHash('sha1').update(target.key).digest('hex').slice(0, 10);
			const dir = path.join(opts.out, safeKey);
			fs.mkdirSync(dir, { recursive: true });
			const filename = path.join(safeKey, `cover.${ext}`);
			const fullPath = path.join(opts.out, filename);
			fs.writeFileSync(fullPath, image.buf);
			const record = {
				key: target.key,
				slug: target.slug || null,
				name: target.name || null,
				nameZh: target.nameZh || null,
				scientificName: target.scientificName || null,
				query: usedQuery,
				matched: {
					ppbcId: (picked.href.match(/\/tu\/(\d+)/) || [])[1] || null,
					pageUrl: picked.href.startsWith('http') ? picked.href : `${BASE_URL}${picked.href}`,
					alt: picked.alt,
					title: picked.title,
					originalSrc: picked.src,
					imageUrl: image.url
				},
				file: filename,
				bytes: image.buf.length,
				contentType: image.contentType,
				fetchedAt: new Date().toISOString()
			};
			index.entries[target.key] = record;
			saveIndex(indexFile, index);
			console.log(`  ✓ 已保存 ${filename}（${(image.buf.length / 1024).toFixed(1)} KB）`);
		}
	} finally {
		if (browser) await browser.close();
	}
	console.log(`完成。索引文件：${path.relative(ROOT, indexFile)}`);
}

main().catch((error) => {
	console.error(`\n执行失败：${error.message}`);
	process.exitCode = 1;
});
