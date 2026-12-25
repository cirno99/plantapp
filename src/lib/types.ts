/** 全局共享类型定义 */

export type HSL = [number, number, number];

export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export type StageKey = 'seed' | 'sprout' | 'leafy' | 'bud' | 'bloom' | 'mature';

export type Climate = 'warm' | 'cool' | 'temperate' | 'indoor';

export type ColorVariantId =
	| 'classic'
	| 'pastel'
	| 'deep'
	| 'bicolor'
	| 'picotee'
	| 'speckled'
	| 'variegated'
	| 'blue'
	| 'white'
	| 'golden'
	| 'iridescent';

export type FertilizerId = 'compost' | 'balanced' | 'bloom' | 'rare';

export type WeatherId =
	| 'sunny'
	| 'partly_cloudy'
	| 'cloudy'
	| 'drizzle'
	| 'rain'
	| 'storm'
	| 'heatwave'
	| 'cold_wave'
	| 'windy'
	| 'snow';

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

/** 渲染器使用的视觉特征 */
export interface SpeciesVisual {
	arch: string;
	sub: string;
	seed: number;
	f: HSL;
	a: HSL;
	l: HSL;
	d: HSL;
	h: 's' | 'm' | 'l' | 't';
	role: 'flower' | 'fruit' | 'leaf';
	climate: Climate;
	edible: boolean;
	totalDays: number;
	germFrac: number;
}

export interface SpeciesIndexEntry {
	slug: string;
	name: string;
	nameZh: string;
	genusZh: string;
	category: string;
	categoryZh: string;
	rarity: Rarity;
	colorLabel: string;
	visual: SpeciesVisual;
}

export interface CalendarEntry {
	indoor?: [number, number];
	transplant?: [number, number];
	direct?: [number, number];
	harvest?: [number, number];
}

export interface NutritionItem {
	label: string;
	value: number;
	unit: string;
}

export interface CompanionItem {
	name: string;
	nameZh: string;
	reason: string;
}

export interface SpeciesSource {
	label: string;
	url: string;
	type: string;
	typeZh: string;
}

export interface SpeciesDetail extends SpeciesIndexEntry {
	scientificName: string;
	description: string;
	daysToHarvestRaw: string;
	germDays: number;
	heightText: string;
	heightZh: string;
	spacing: string;
	spacingZh: string;
	sunLevel: 'full' | 'partial' | 'shade' | 'indoor';
	sunZh: string;
	waterLevel: 'low' | 'medium' | 'high';
	waterZh: string;
	difficulty: 'easy' | 'medium' | 'hard';
	difficultyZh: string;
	soilType: string;
	soilZh: string;
	soilPh: string;
	containerFriendly: boolean;
	sowingZh: string;
	growingSeasonRaw: string;
	climateZh: string;
	suitableSeasons: string[];
	colorRaw: string;
	sizeRaw: string;
	shapeRaw: string;
	flavor: string;
	culinary: string;
	isHeirloom: boolean;
	isHybrid: boolean;
	zoneMin: number;
	zoneMax: number;
	diseaseResistance: string;
	pestsZh: string[];
	diseasesZh: string[];
	companions: {
		beneficial: CompanionItem[];
		harmful: CompanionItem[];
	};
	calendar: Record<string, CalendarEntry>;
	nutrition: { per100g: string; items: NutritionItem[] } | null;
	sources: SpeciesSource[];
	originalUrl: string;
}

export interface ZoneInfo {
	number: number;
	minC: number;
	maxC: number;
	lastFrostZh: string;
	firstFrostZh: string;
	growingSeasonDays: number;
}

export interface DbMeta {
	generatedAt: string;
	speciesCount: number;
	rarityCounts: Record<Rarity, number>;
	zones: ZoneInfo[];
	source: {
		name: string;
		url: string;
		license: string;
		attribution: string;
	};
}

/* ------------------------------- 游戏状态 ------------------------------- */

export interface FertilizerBuff {
	type: FertilizerId;
	until: number;
}

export interface PlantState {
	id: string;
	slug: string;
	plantedAt: number;
	growth: number;
	ageGameDays: number;
	variantId: ColorVariantId | null;
	bloomedAt: number | null;
	harvestedAt: number | null;
	fertilizer: FertilizerBuff | null;
	matureLogged: boolean;
	/** 玩家自定义昵称，留空时显示物种中文名 */
	nickname: string | null;
	/** 是否收藏这株植物 */
	favorite: boolean;
	/** 锁定后禁止被清理花圃，避免误删 */
	locked: boolean;
}

export interface SeedPack {
	id: string;
	slug: string;
	bonus: number;
	source: 'starter' | 'focus' | 'harvest';
	acquiredAt: number;
}

export interface GardenerState {
	enabled: boolean;
	autoFertilize: boolean;
}

export interface ActiveFocusSession {
	id: string;
	minutes: number;
	startedAt: number;
	endsAt: number;
	tierId: string;
	tierName: string;
	seedSlug: string;
	seedBonus: number;
	sunBase: number;
	fertilizer: FertilizerId | null;
}

export interface FocusSessionRecord {
	id: string;
	minutes: number;
	startedAt: number;
	completedAt: number;
	dayKey: string;
	sunBase: number;
	sunTotal: number;
	seedSlug: string;
	seedNameZh: string;
	seedBonus: number;
	fertilizer: FertilizerId | null;
	tierName: string;
	streak: number;
	dailyBonus: boolean;
	streakBonus: number;
	/** 本次专注消耗的连击保护卡数量 */
	protectionUsed?: number;
	/** 本次专注是否获得连击保护卡 */
	protectionCardEarned?: boolean;
}

export interface FocusState {
	active: ActiveFocusSession | null;
	sessions: FocusSessionRecord[];
	streak: number;
	bestStreak: number;
	lastFocusDay: string | null;
	abandonedCount: number;
	/** 连击保护卡：完成长专注获得，可抵消连续专注中漏掉的天数 */
	protectionCards: number;
}

export interface DailyTaskState {
	dayKey: string;
	visited: boolean;
	harvested: boolean;
	focused: boolean;
	claimedAt: number | null;
}

export interface DailyTaskViewItem {
	id: 'visit' | 'harvest' | 'focus';
	label: string;
	done: boolean;
	hint: string;
}

export interface DailyTasksView {
	dayKey: string;
	items: DailyTaskViewItem[];
	allDone: boolean;
	claimed: boolean;
	rewardSun: number;
}

export interface LogEntry {
	id: string;
	at: number;
	text: string;
	kind: 'info' | 'water' | 'fertilize' | 'bloom' | 'harvest' | 'focus' | 'weather' | 'greenhouse';
}

export interface DiscoveryEntry {
	slug: string;
	variantId: ColorVariantId;
	nameZh: string;
	at: number;
}

export interface GardenState {
	version: number;
	createdAt: number;
	lastTickAt: number;
	sun: number;
	greenhouseLevel: number;
	plots: (PlantState | null)[];
	seeds: SeedPack[];
	fertilizers: Record<FertilizerId, number>;
	gardener: GardenerState;
	focus: FocusState;
	discovered: Record<string, DiscoveryEntry>;
	codex: {
		planted: Record<string, number>;
		bloomed: Record<string, number>;
		harvested: Record<string, number>;
	};
	log: LogEntry[];
	lastAmbientDay: string | null;
	lastAutoFertilizedDay: string | null;
	dailyTasks: DailyTaskState;
	revision: number;
}

/* ------------------------------- 视图状态 ------------------------------- */

export interface DayWeatherView {
	dateKey: string;
	weekdayZh: string;
	dateLabel: string;
	weatherId: WeatherId;
	nameZh: string;
	tempHigh: number;
	tempLow: number;
	growthMod: number;
	mutationBonus: number;
	effectZh: string;
	isToday: boolean;
}

export interface WeatherView {
	seasonId: SeasonId;
	seasonZh: string;
	seasonDesc: string;
	seasonIcon: string;
	today: DayWeatherView;
	forecast: DayWeatherView[];
}

export interface PlotView {
	index: number;
	id: string;
	slug: string;
	plantedAt: number;
	growth: number;
	ageGameDays: number;
	stage: StageKey;
	stageLabel: string;
	stageProgress: number;
	variantId: ColorVariantId | null;
	variantKnown: boolean;
	variantNameZh: string | null;
	harvestedAt: number | null;
	fertilizer: { type: FertilizerId; nameZh: string; until: number } | null;
	ready: boolean;
	growthRate: number;
	nextStageInHours: number | null;
	nickname: string | null;
	favorite: boolean;
	locked: boolean;
	displayName: string;
}

export interface SpeciesCompact extends SpeciesIndexEntry {
	isPlanted: boolean;
	isOwned: boolean;
	bloomed: boolean;
	discoveredVariants: ColorVariantId[];
}

export interface FocusStats {
	todayMinutes: number;
	weekMinutes: number;
	totalMinutes: number;
	totalSessions: number;
	streak: number;
	bestStreak: number;
	abandonedCount: number;
	daily: { dateKey: string; label: string; minutes: number }[];
}

export interface ActiveFocusView {
	id: string;
	minutes: number;
	startedAt: number;
	endsAt: number;
	tierId: string;
	tierName: string;
	seedSlug: string;
	seedBonus: number;
	sunBase: number;
	fertilizer: FertilizerId | null;
}

export interface FocusView {
	active: ActiveFocusView | null;
	sessions: FocusSessionRecord[];
	stats: FocusStats;
	protectionCards: number;
}

export interface ViewState {
	serverNow: number;
	timeScale: number;
	appVersion: string;
	weather: WeatherView;
	species: Record<string, SpeciesCompact>;
	plots: PlotView[];
	plotCapacity: number;
	sun: number;
	greenhouseLevel: number;
	seeds: SeedPack[];
	fertilizers: Record<FertilizerId, number>;
	gardener: GardenerState;
	focus: FocusView;
	dailyTasks: DailyTasksView;
	discoveredCount: number;
	variantCounts: Record<string, number>;
	recentDiscoveries: DiscoveryEntry[];
	codex: {
		planted: string[];
		bloomed: string[];
		harvested: string[];
	};
	log: LogEntry[];
	createdAt: number;
	revision: number;
}

export interface FocusReward {
	sessionId: string;
	minutes: number;
	tierName: string;
	sunBase: number;
	sunTotal: number;
	dailyBonus: boolean;
	streakBonus: number;
	streak: number;
	protectionCardEarned: boolean;
	protectionUsed: number;
	protectionCards: number;
	seedSlug: string;
	seedNameZh: string;
	seedBonus: number;
	fertilizer: FertilizerId | null;
	fertilizerNameZh: string | null;
}

export interface HarvestReward {
	sun: number;
	seedSlug: string;
	seedNameZh: string;
	fertilizer: FertilizerId | null;
	fertilizerNameZh: string | null;
	firstHarvest: boolean;
}

export interface ApiResponse {
	ok: boolean;
	view?: ViewState;
	message?: string;
	error?: string;
	reward?: FocusReward;
	harvest?: HarvestReward;
	upgraded?: number;
}

export interface CodexItem extends SpeciesIndexEntry {
	isOwned: boolean;
	isPlanted: boolean;
	bloomed: boolean;
	harvested: boolean;
	discoveredVariants: ColorVariantId[];
}

export interface CodexResult {
	ok: true;
	items: CodexItem[];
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
