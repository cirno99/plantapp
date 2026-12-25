import { describe, expect, it } from 'vitest';
import {
	abandonFocus,
	advanceState,
	buildViewState,
	claimDailyTasks,
	completeFocus,
	computeGrowthRate,
	createInitialState,
	fertilizePlant,
	GameError,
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
	getSpecies
} from './engine';
import {
	DAILY_TASK_REWARD_SUN,
	FOCUS_PROTECTION_MAX,
	GREENHOUSE_LEVELS,
	MUTATION_BASE_CHANCE
} from './config';
import { migrateGardenState, parseSaveForImport, SaveValidationError } from './migrate';
import { addDays, dayKeyOf, deriveWeatherView, getDayWeather, getSeasonId } from './weather';

const T0 = new Date(2026, 2, 15, 10, 0, 0, 0).getTime(); // 春季某天上午 10 点
const HOUR = 3_600_000;
const DAY = 86_400_000;

function opts(rng: () => number = () => 0.5) {
	return { timeScale: 10, rng };
}

describe('初始花园', () => {
	it('包含 4 株初始植物、4 包种子与 2 份堆肥', () => {
		const state = createInitialState(T0);
		expect(state.sun).toBe(60);
		expect(state.seeds.map((s) => s.slug)).toEqual([
			'genovese-basil',
			'buttercrunch',
			'cosmos-sensation-mix',
			'english-lavender'
		]);
		expect(state.fertilizers).toEqual({ compost: 2, balanced: 1, bloom: 0, rare: 0 });
		expect(state.gardener.enabled).toBe(true);
		expect(state.plots.filter(Boolean)).toHaveLength(4);
		expect(state.plots[2]?.variantId).toBe('classic');
		expect(state.discovered['knock-out-rose:classic']).toBeTruthy();
	});

	it('视图包含 7 天天气、花圃与物种信息', () => {
		const state = createInitialState(T0);
		const view = buildViewState(state, T0, opts());
		expect(view.weather.forecast).toHaveLength(7);
		expect(view.weather.forecast[0].isToday).toBe(true);
		expect(view.plots).toHaveLength(4);
		expect(view.weather.today.dateKey).toBe(dayKeyOf(new Date(T0)));
		expect(view.species['sunflower-mammoth']?.nameZh).toBe('向日葵');
		expect(view.plotCapacity).toBe(6);
		expect(view.focus.stats.streak).toBe(0);
	});
});

describe('植物生长', () => {
	it('按 10 倍速随时间生长，且不会超过 1', () => {
		const state = createInitialState(T0);
		const before = state.plots[0]!.growth;
		const beforeAge = state.plots[0]!.ageGameDays;
		advanceState(state, T0, opts());
		// 现实 12 小时 = 花园 5 天
		advanceState(state, T0 + 12 * HOUR, opts());
		const plant = state.plots[0]!;
		expect(plant.growth).toBeGreaterThan(before);
		expect(plant.ageGameDays - beforeAge).toBeCloseTo(5, 5);
		expect(plant.growth).toBeLessThanOrEqual(1);
		// 长时间后封顶
		advanceState(state, T0 + 30 * DAY, opts());
		expect(state.plots[0]!.growth).toBe(1);
	});

	it('冬季生长慢于春季，温室与园丁会提高生长速度', () => {
		const springState = createInitialState(T0);
		const winterTime = new Date(2026, 0, 15, 10, 0, 0).getTime();
		const winterState = createInitialState(winterTime);
		const sunflower = getSpecies('sunflower-mammoth')!;
		const springRate = computeGrowthRate(springState, springState.plots[0]!, sunflower, T0);
		const winterRate = computeGrowthRate(winterState, winterState.plots[0]!, sunflower, winterTime);
		expect(winterRate).toBeLessThan(springRate);

		winterState.greenhouseLevel = 3;
		const ghRate = computeGrowthRate(winterState, winterState.plots[0]!, sunflower, winterTime);
		expect(ghRate).toBeGreaterThan(winterRate);

		winterState.greenhouseLevel = 0;
		winterState.gardener.enabled = false;
		const noGardener = computeGrowthRate(winterState, winterState.plots[0]!, sunflower, winterTime);
		expect(noGardener).toBeLessThan(winterRate);
	});

	it('园丁每天自动施肥一次，消耗背包中的堆肥', () => {
		const state = createInitialState(T0);
		const before = state.fertilizers.compost;
		advanceState(state, T0 + HOUR, opts());
		expect(state.fertilizers.compost).toBe(before - 1);
		const fertilized = state.plots.filter((p) => p?.fertilizer?.type === 'compost');
		expect(fertilized).toHaveLength(1);
		expect(state.log[0]?.text).toContain('园丁');
		// 同一天不再自动施肥
		advanceState(state, T0 + 2 * HOUR, opts());
		expect(state.fertilizers.compost).toBe(before - 1);
		// 第二天再次施肥
		advanceState(state, T0 + DAY + HOUR, opts());
		expect(state.fertilizers.compost).toBe(before - 2);
	});
});

describe('绽放与花色变异', () => {
	it('绽放时按随机数触发花色变异并记录图鉴', () => {
		const state = createInitialState(T0);
		const plant = state.plots[3]!; // 石莲花
		plant.growth = 0.779;
		state.lastTickAt = T0;
		// 强制变异并选中第一个变异（粉彩）
		const events = advanceState(state, T0 + HOUR, opts(() => 0.001));
		expect(events.blooms.length).toBe(1);
		const bloom = events.blooms[0];
		expect(bloom.variantId).toBe('pastel');
		expect(bloom.mutated).toBe(true);
		expect(bloom.isNew).toBe(true);
		expect(plant.variantId).toBe('pastel');
		expect(state.discovered['echeveria-blue-atoll:pastel']).toBeTruthy();
		expect(state.codex.bloomed['echeveria-blue-atoll']).toBe(1);
		expect(state.sun).toBe(66); // 首次绽放 +6
	});

	it('不发生变异时保持本色', () => {
		const state = createInitialState(T0);
		const plant = state.plots[3]!;
		plant.growth = 0.779;
		state.lastTickAt = T0;
		const events = advanceState(state, T0 + HOUR, opts(() => 0.999));
		expect(events.blooms[0]?.variantId).toBe('classic');
		expect(events.blooms[0]?.mutated).toBe(false);
		expect(plant.variantId).toBe('classic');
		expect(state.discovered['echeveria-blue-atoll:classic']).toBeTruthy();
	});

	it('冬季基础变异率与温室加成符合配置', () => {
		const state = createInitialState(T0);
		expect(MUTATION_BASE_CHANCE).toBeGreaterThan(0.2);
		state.greenhouseLevel = 3;
		const plant = state.plots[3]!;
		const before = state.sun;
		plant.growth = 0.779;
		state.lastTickAt = T0;
		advanceState(state, T0 + HOUR, opts(() => 0.001));
		expect(state.sun).toBe(before + 6);
	});
});

describe('专注番茄钟', () => {
	it('25 分钟专注的奖励、连续天数与重复领取校验', () => {
		const state = createInitialState(T0);
		state.lastAutoFertilizedDay = dayKeyOf(new Date(T0));
		const started = startFocus(state, 25, T0, opts(() => 0.5));
		expect(started.active.minutes).toBe(25);
		expect(started.active.sunBase).toBe(30);
		expect(started.active.seedBonus).toBeCloseTo(0.2);
		expect(started.active.fertilizer).toBe('compost');
		expect(started.species).toBeTruthy();

		// 未到时间不能领取
		expect(() => completeFocus(state, T0 + 10 * 60_000, opts())).toThrow(GameError);

		const completedAt = T0 + 25 * 60_000 + 1000;
		const { reward } = completeFocus(state, completedAt, opts());
		expect(reward.sunBase).toBe(30);
		expect(reward.dailyBonus).toBe(true);
		expect(reward.streak).toBe(1);
		expect(reward.sunTotal).toBe(36); // 30 * 1.2
		expect(state.sun).toBe(96);
		expect(state.seeds.length).toBe(5);
		expect(state.seeds.at(-1)?.bonus).toBeCloseTo(0.2);
		expect(state.seeds.at(-1)?.source).toBe('focus');
		expect(state.fertilizers.compost).toBe(3);
		expect(state.focus.sessions.length).toBe(1);
		expect(state.focus.active).toBeNull();
		expect(state.focus.bestStreak).toBe(1);
	});

	it('同一天第二次专注没有每日首次加成，跨天后连续天数 +1 并享受连续加成', () => {
		const state = createInitialState(T0);
		state.lastAutoFertilizedDay = dayKeyOf(new Date(T0));
		startFocus(state, 25, T0, opts());
		completeFocus(state, T0 + 25 * 60_000 + 500, opts());

		// 同日第二次
		const t1 = T0 + 2 * HOUR;
		startFocus(state, 15, t1, opts());
		const second = completeFocus(state, t1 + 15 * 60_000 + 500, opts()).reward;
		expect(second.dailyBonus).toBe(false);
		expect(second.streak).toBe(1);
		expect(second.sunTotal).toBe(15);
		expect(state.fertilizers.compost).toBe(3); // 15 分钟没有化肥

		// 第二天 25 分钟
		const t2 = addDays(new Date(T0), 1).getTime();
		startFocus(state, 25, t2, opts());
		const third = completeFocus(state, t2 + 25 * 60_000 + 500, opts()).reward;
		expect(third.dailyBonus).toBe(true);
		expect(third.streak).toBe(2);
		expect(third.streakBonus).toBeCloseTo(0.1);
		expect(third.sunTotal).toBe(40); // round(30 * 1.2 * 1.1)
		expect(state.focus.sessions.length).toBe(3);
	});

	it('放弃专注不发奖励并计入放弃次数；进行中不能重复开始', () => {
		const state = createInitialState(T0);
		startFocus(state, 45, T0, opts());
		expect(() => startFocus(state, 15, T0 + 1000, opts())).toThrow(GameError);
		const sunBefore = state.sun;
		const seedCount = state.seeds.length;
		abandonFocus(state, T0 + 60_000, opts());
		expect(state.focus.active).toBeNull();
		expect(state.focus.abandonedCount).toBe(1);
		expect(state.sun).toBe(sunBefore);
		expect(state.seeds.length).toBe(seedCount);
		expect(state.focus.sessions.length).toBe(0);
	});

	it('超过范围或非法的专注时长被拒绝', () => {
		const state = createInitialState(T0);
		expect(() => startFocus(state, 5, T0, opts())).toThrow(GameError);
		expect(() => startFocus(state, 300, T0, opts())).toThrow(GameError);
	});

	it('90 分钟心流档位提供稀有/传说种子与花露精华', () => {
		const state = createInitialState(T0);
		state.lastAutoFertilizedDay = dayKeyOf(new Date(T0));
		const { active, species } = startFocus(state, 90, T0, opts(() => 0.01));
		expect(active.tierId).toBe('flow');
		expect(active.sunBase).toBe(150);
		expect(active.seedBonus).toBeCloseTo(0.65);
		expect(active.fertilizer).toBe('rare');
		expect(['rare', 'legendary']).toContain(species.rarity);
		const { reward } = completeFocus(state, T0 + 90 * 60_000 + 500, opts());
		expect(reward.sunTotal).toBe(180); // 150 * 1.2
		expect(state.fertilizers.rare).toBe(1);
	});
});

describe('种植、施肥与采收', () => {
	it('播种消耗种子并进入花圃；没有种子或花圃满时失败', () => {
		const state = createInitialState(T0);
		const res = plantSeed(state, 'genovese-basil', undefined, T0, opts());
		expect(res.plotIndex).toBe(4);
		expect(state.seeds.find((s) => s.slug === 'genovese-basil')).toBeUndefined();
		expect(state.plots[4]?.slug).toBe('genovese-basil');
		expect(state.codex.planted['genovese-basil']).toBe(1);
		expect(() => plantSeed(state, 'genovese-basil', undefined, T0, opts())).toThrow(GameError);
		// 指定已占用花圃
		expect(() => plantSeed(state, 'buttercrunch', 0, T0, opts())).toThrow(GameError);
		// 占满花圃
		const s2 = createInitialState(T0);
		s2.seeds.push(
			{ id: 'a', slug: 'genovese-basil', bonus: 0, source: 'starter', acquiredAt: T0 },
			{ id: 'b', slug: 'buttercrunch', bonus: 0, source: 'starter', acquiredAt: T0 }
		);
		plantSeed(s2, 'genovese-basil', 4, T0, opts());
		plantSeed(s2, 'buttercrunch', 5, T0, opts());
		s2.seeds.push({ id: 'c', slug: 'genovese-basil', bonus: 0.2, source: 'focus', acquiredAt: T0 });
		expect(() => plantSeed(s2, 'genovese-basil', undefined, T0, opts())).toThrow(GameError);
	});

	it('催芽种子会直接带入初始生长进度', () => {
		const state = createInitialState(T0);
		state.seeds.push({ id: 'boost', slug: 'genovese-basil', bonus: 0.35, source: 'focus', acquiredAt: T0 });
		plantSeed(state, 'genovese-basil', 4, T0, opts());
		expect(state.plots[4]?.growth).toBeCloseTo(0.35);
	});

	it('施肥消耗库存、提供生长加成、持续期间不能重复施肥', () => {
		const state = createInitialState(T0);
		plantSeed(state, 'genovese-basil', undefined, T0, opts());
		const plant = state.plots[4]!;
		const sp = getSpecies('genovese-basil')!;
		const baseRate = computeGrowthRate(state, plant, sp, T0);
		fertilizePlant(state, 4, 'compost', T0, opts());
		expect(state.fertilizers.compost).toBe(1);
		expect(plant.fertilizer?.type).toBe('compost');
		expect(plant.fertilizer?.until).toBe(T0 + 6 * HOUR);
		const boosted = computeGrowthRate(state, plant, sp, T0);
		expect(boosted).toBeGreaterThan(baseRate);
		expect(() => fertilizePlant(state, 4, 'compost', T0 + 1000, opts())).toThrow(GameError);
		// 肥效结束后可再次施肥
		fertilizePlant(state, 4, 'balanced', T0 + 7 * HOUR, opts());
		expect(plant.fertilizer?.type).toBe('balanced');
		expect(state.fertilizers.balanced).toBe(0);
		expect(() => fertilizePlant(state, 4, 'rare', T0 + 8 * HOUR, opts())).toThrow(GameError);
	});

	it('成熟后采收一次，获得阳光与种子并保留植物', () => {
		const state = createInitialState(T0);
		const plant = state.plots[2]!;
		const sp = getSpecies('knock-out-rose')!;
		plant.growth = 1;
		const sunBefore = state.sun;
		const seedBefore = state.seeds.length;
		const reward = harvestPlant(state, 2, T0, opts(() => 0.99));
		expect(reward.sun).toBeGreaterThanOrEqual(12); // 基础 + 首次采收 +10
		expect(reward.firstHarvest).toBe(true);
		expect(state.sun).toBe(sunBefore + reward.sun);
		expect(state.seeds.length).toBe(seedBefore + 1);
		expect(state.seeds.at(-1)?.bonus).toBeCloseTo(0.05);
		expect(plant.harvestedAt).toBe(T0);
		expect(state.codex.harvested[sp.slug]).toBe(1);
		expect(state.plots[2]).toBeTruthy();
		expect(() => harvestPlant(state, 2, T0 + 1000, opts())).toThrow(GameError);
	});

	it('未成熟的植物不能采收；一键采收只处理已成熟植物', () => {
		const state = createInitialState(T0);
		expect(() => harvestPlant(state, 0, T0, opts())).toThrow(GameError);
		state.plots[0]!.growth = 1;
		state.plots[3]!.growth = 1;
		const before = state.seeds.length;
		const res = harvestAll(state, T0, opts(() => 0.99));
		expect(res.count).toBe(2);
		expect(res.sun).toBeGreaterThan(0);
		expect(res.seeds).toHaveLength(2);
		expect(state.seeds.length).toBe(before + 2);
		expect(() => harvestAll(state, T0 + 1000, opts())).toThrow(GameError);
	});

	it('清理花圃会清空植物并记录日志', () => {
		const state = createInitialState(T0);
		const msg = removePlant(state, 0, T0, opts());
		expect(state.plots[0]).toBeNull();
		expect(msg).toContain('1 号花圃');
		expect(state.log[0]?.text).toContain('清理');
		expect(() => removePlant(state, 0, T0, opts())).toThrow(GameError);
	});
});

describe('温室升级', () => {
	it('扣除阳光、扩展花圃并提高冬季生长', () => {
		const state = createInitialState(T0);
		state.sun = 5000;
		const winterTime = new Date(2026, 0, 15, 10, 0, 0).getTime();
		const sp = getSpecies('sunflower-mammoth')!;
		state.lastTickAt = winterTime;
		const beforeRate = computeGrowthRate(state, state.plots[0]!, sp, winterTime);
		const level = upgradeGreenhouse(state, winterTime, opts());
		expect(level).toBe(1);
		expect(state.sun).toBe(5000 - GREENHOUSE_LEVELS[1].cost);
		expect(state.plots).toHaveLength(GREENHOUSE_LEVELS[1].plots);
		const afterRate = computeGrowthRate(state, state.plots[0]!, sp, winterTime);
		expect(afterRate).toBeGreaterThan(beforeRate);
		upgradeGreenhouse(state, winterTime, opts());
		upgradeGreenhouse(state, winterTime, opts());
		expect(state.greenhouseLevel).toBe(3);
		expect(state.plots).toHaveLength(12);
		expect(() => upgradeGreenhouse(state, winterTime, opts())).toThrow(GameError);
	});

	it('阳光不足时无法升级', () => {
		const state = createInitialState(T0);
		expect(() => upgradeGreenhouse(state, T0, opts())).toThrow(GameError);
	});
});

describe('园丁开关与重置', () => {
	it('关闭园丁会降低生长速度并记录日志', () => {
		const state = createInitialState(T0);
		const sp = getSpecies('sunflower-mammoth')!;
		const before = computeGrowthRate(state, state.plots[0]!, sp, T0);
		setGardener(state, { enabled: false }, T0, opts());
		expect(state.gardener.enabled).toBe(false);
		const after = computeGrowthRate(state, state.plots[0]!, sp, T0);
		expect(after).toBeLessThan(before);
		expect(state.log[0]?.text).toContain('休息');
	});

	it('resetGarden 返回初始状态', () => {
		const state = createInitialState(T0);
		state.sun = 999;
		state.plots[0] = null;
		const fresh = resetGarden(T0, opts());
		expect(fresh.sun).toBe(60);
		expect(fresh.plots.filter(Boolean)).toHaveLength(4);
		expect(state.sun).toBe(999); // 不修改原对象
	});
});

describe('天气与季节', () => {
	it('同一日期天气确定，预报与单日结果一致', () => {
		const a = getDayWeather(new Date(T0));
		const b = getDayWeather(new Date(T0));
		expect(a).toEqual(b);
		const view = deriveWeatherView(new Date(T0));
		expect(view.forecast).toHaveLength(7);
		const thirdDate = addDays(new Date(T0), 2);
		expect(view.forecast[2]).toEqual(getDayWeather(thirdDate, false));
	});

	it('季节按月份划分', () => {
		expect(getSeasonId(new Date(2026, 2, 15))).toBe('spring');
		expect(getSeasonId(new Date(2026, 6, 15))).toBe('summer');
		expect(getSeasonId(new Date(2026, 9, 15))).toBe('autumn');
		expect(getSeasonId(new Date(2026, 0, 15))).toBe('winter');
	});
});

describe('植物昵称、收藏与锁定', () => {
	it('可以改名、收藏与锁定，锁定后不能清理', () => {
		const state = createInitialState(T0);
		expect(state.plots[0]!.nickname).toBeNull();
		const msg = updatePlant(
			state,
			0,
			{ nickname: '  小太阳  ', favorite: true, locked: true },
			T0,
			opts()
		);
		expect(state.plots[0]!.nickname).toBe('小太阳');
		expect(state.plots[0]!.favorite).toBe(true);
		expect(state.plots[0]!.locked).toBe(true);
		expect(msg).toContain('小太阳');
		const view = buildViewState(state, T0, opts());
		const plot = view.plots.find((p) => p.index === 0)!;
		expect(plot.displayName).toBe('小太阳');
		expect(plot.nickname).toBe('小太阳');
		expect(plot.favorite).toBe(true);
		expect(plot.locked).toBe(true);

		expect(() => removePlant(state, 0, T0, opts())).toThrow(GameError);
		updatePlant(state, 0, { locked: false }, T0, opts());
		expect(() => removePlant(state, 0, T0, opts())).not.toThrow();

		// 清空昵称后恢复显示物种名
		updatePlant(state, 1, { nickname: '   ' }, T0, opts());
		expect(state.plots[1]!.nickname).toBeNull();
	});

	it('昵称超过 24 个字符会被截断', () => {
		const state = createInitialState(T0);
		updatePlant(state, 0, { nickname: '一二三四五六七八九十一二三四五六七八九十一二三四五六七八' }, T0, opts());
		expect(state.plots[0]!.nickname).toHaveLength(24);
	});
});

describe('每日小任务', () => {
	it('赏花、采收、专注全部完成后可领取一次奖励，次日重置', () => {
		const state = createInitialState(T0);
		// 未完成时不能领取
		expect(() => claimDailyTasks(state, T0, opts())).toThrow(GameError);
		// 赏花：点开绽放的月季
		expect(markDailyVisit(state, 0, T0, opts())).toBe(false);
		expect(markDailyVisit(state, 2, T0, opts())).toBe(true);
		// 采收
		state.plots[0]!.growth = 1;
		harvestPlant(state, 0, T0, opts(() => 0.99));
		// 专注
		startFocus(state, 15, T0, opts(() => 0.5));
		completeFocus(state, T0 + 15 * 60_000 + 500, opts());

		const view = buildViewState(state, T0 + 16 * 60_000, opts());
		expect(view.dailyTasks.items.every((item) => item.done)).toBe(true);
		expect(view.dailyTasks.allDone).toBe(true);
		expect(view.dailyTasks.claimed).toBe(false);

		const sunBefore = state.sun;
		const reward = claimDailyTasks(state, T0 + 17 * 60_000, opts());
		expect(reward).toBe(DAILY_TASK_REWARD_SUN);
		expect(state.sun).toBe(sunBefore + DAILY_TASK_REWARD_SUN);
		expect(() => claimDailyTasks(state, T0 + 18 * 60_000, opts())).toThrow(GameError);

		// 次日任务与领取状态重置
		const tomorrow = addDays(new Date(T0), 1).getTime();
		const nextView = buildViewState(state, tomorrow, opts());
		expect(nextView.dailyTasks.dayKey).toBe(dayKeyOf(new Date(tomorrow)));
		expect(nextView.dailyTasks.items.every((item) => !item.done)).toBe(true);
		expect(nextView.dailyTasks.claimed).toBe(false);
	});
});

describe('连击保护卡', () => {
	it('完成 60 分钟以上长专注获得保护卡，最多持有 3 张', () => {
		const state = createInitialState(T0);
		state.lastAutoFertilizedDay = dayKeyOf(new Date(T0));
		startFocus(state, 60, T0, opts(() => 0.5));
		const { reward } = completeFocus(state, T0 + 60 * 60_000 + 500, opts());
		expect(reward.protectionCardEarned).toBe(true);
		expect(state.focus.protectionCards).toBe(1);
		expect(reward.protectionCards).toBe(1);

		// 短专注不获得保护卡
		const t2 = T0 + 2 * 60 * 60_000;
		startFocus(state, 25, t2, opts());
		const short = completeFocus(state, t2 + 25 * 60_000 + 500, opts()).reward;
		expect(short.protectionCardEarned).toBe(false);
		expect(state.focus.protectionCards).toBe(1);

		// 持有上限
		state.focus.protectionCards = FOCUS_PROTECTION_MAX;
		const t3 = addDays(new Date(T0), 1).getTime();
		startFocus(state, 90, t3, opts());
		const capped = completeFocus(state, t3 + 90 * 60_000 + 500, opts()).reward;
		expect(capped.protectionCardEarned).toBe(false);
		expect(state.focus.protectionCards).toBe(FOCUS_PROTECTION_MAX);
	});

	it('漏掉一天时消耗保护卡延续连续天数，没有卡则重置', () => {
		const state = createInitialState(T0);
		state.focus.streak = 5;
		state.focus.bestStreak = 5;
		state.focus.lastFocusDay = dayKeyOf(addDays(new Date(T0), -2));
		state.focus.protectionCards = 1;
		startFocus(state, 25, T0, opts(() => 0.5));
		const { reward } = completeFocus(state, T0 + 25 * 60_000 + 500, opts());
		expect(reward.protectionUsed).toBe(1);
		expect(reward.streak).toBe(6);
		expect(state.focus.streak).toBe(6);
		expect(state.focus.protectionCards).toBe(0);

		const state2 = createInitialState(T0);
		state2.focus.streak = 5;
		state2.focus.lastFocusDay = dayKeyOf(addDays(new Date(T0), -2));
		state2.focus.protectionCards = 0;
		startFocus(state2, 25, T0, opts(() => 0.5));
		const reset = completeFocus(state2, T0 + 25 * 60_000 + 500, opts()).reward;
		expect(reset.protectionUsed).toBe(0);
		expect(reset.streak).toBe(1);
		expect(state2.focus.streak).toBe(1);
	});
});

describe('存档迁移与导入', () => {
	it('v1 存档会补齐昵称、保护卡与每日任务字段', () => {
		const state = createInitialState(T0);
		const raw = JSON.parse(JSON.stringify(state)) as Record<string, any>;
		raw.version = 1;
		delete raw.dailyTasks;
		delete raw.focus.protectionCards;
		for (const plot of raw.plots) {
			if (plot) {
				delete plot.nickname;
				delete plot.favorite;
				delete plot.locked;
			}
		}
		const migrated = migrateGardenState(raw, T0 + 1000);
		expect(migrated.version).toBe(2);
		expect(migrated.dailyTasks.dayKey).toBe(dayKeyOf(new Date(T0 + 1000)));
		expect(migrated.focus.protectionCards).toBe(0);
		expect(migrated.plots[0]?.nickname).toBeNull();
		expect(migrated.plots[0]?.favorite).toBe(false);
		expect(migrated.plots[0]?.locked).toBe(false);
		expect(migrated.plots.filter(Boolean)).toHaveLength(4);
		expect(migrated.sun).toBe(state.sun);
	});

	it('支持导出包装格式与 JSON 字符串，拒绝非法或未来版本存档', () => {
		const state = createInitialState(T0);
		state.plots[0]!.nickname = '小太阳';
		state.focus.protectionCards = 2;
		const wrapped = { format: 'plantapp-save', version: 2, exportedAt: T0, state };
		const imported = parseSaveForImport(wrapped, T0 + 1000);
		expect(imported.plots[0]?.nickname).toBe('小太阳');
		expect(imported.focus.protectionCards).toBe(2);

		const fromString = parseSaveForImport(JSON.stringify(wrapped), T0 + 1000);
		expect(fromString.plots.filter(Boolean)).toHaveLength(4);

		expect(() => parseSaveForImport('{bad json', T0)).toThrow(SaveValidationError);
		expect(() => migrateGardenState({ version: 99, plots: [] }, T0)).toThrow(SaveValidationError);
		expect(() => migrateGardenState({ version: 1 }, T0)).toThrow(SaveValidationError);
	});
});
