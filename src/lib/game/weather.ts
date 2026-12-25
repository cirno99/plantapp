/**
 * 确定性天气生成器：同一个日期永远得到同一种天气，今日与七日预报一致。
 * 使用服务器本地时区（Docker 中设置 TZ=Asia/Shanghai）。
 */
import type { DayWeatherView, SeasonId, WeatherId, WeatherView } from '#lib/types';
import { SEASON_BASE_TEMP, SEASON_META, WEATHER_META } from './config';

export const WEEKDAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function getSeasonId(date: Date): SeasonId {
	const m = date.getMonth() + 1;
	if (m >= 3 && m <= 5) return 'spring';
	if (m >= 6 && m <= 8) return 'summer';
	if (m >= 9 && m <= 11) return 'autumn';
	return 'winter';
}

export function dayKeyOf(date: Date): string {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, '0');
	const d = String(date.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export function addDays(date: Date, days: number): Date {
	const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
	d.setDate(d.getDate() + days);
	return d;
}

function hashString(str: string): number {
	let h = 2166136261;
	for (let i = 0; i < str.length; i++) {
		h ^= str.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a |= 0;
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const WEATHER_WEIGHTS: Record<SeasonId, [WeatherId, number][]> = {
	spring: [
		['sunny', 30],
		['partly_cloudy', 24],
		['cloudy', 10],
		['drizzle', 12],
		['rain', 14],
		['windy', 8],
		['storm', 2]
	],
	summer: [
		['sunny', 38],
		['partly_cloudy', 20],
		['cloudy', 6],
		['rain', 14],
		['storm', 8],
		['heatwave', 12],
		['windy', 2]
	],
	autumn: [
		['sunny', 30],
		['partly_cloudy', 22],
		['cloudy', 14],
		['drizzle', 8],
		['rain', 12],
		['windy', 10],
		['cold_wave', 4]
	],
	winter: [
		['sunny', 24],
		['partly_cloudy', 16],
		['cloudy', 16],
		['snow', 24],
		['cold_wave', 12],
		['windy', 8]
	]
};

function pickWeather(season: SeasonId, rng: () => number): WeatherId {
	const list = WEATHER_WEIGHTS[season];
	const total = list.reduce((sum, [, w]) => sum + w, 0);
	let roll = rng() * total;
	for (const [id, w] of list) {
		roll -= w;
		if (roll <= 0) return id;
	}
	return list[0][0];
}

/** 生成某一天的天气（纯函数，同一日期结果一致） */
export function getDayWeather(date: Date, isToday = false): DayWeatherView {
	const season = getSeasonId(date);
	const key = dayKeyOf(date);
	const rng = mulberry32(hashString(`plantapp-weather-v2:${key}`));
	const weatherId = pickWeather(season, rng);
	const meta = WEATHER_META[weatherId];
	const jitter = rng() * 6 - 3;
	let tempHigh = Math.round(SEASON_BASE_TEMP[season] + meta.tempOffset + jitter);
	// 让极端天气在温度上也有体现
	if (weatherId === 'heatwave') tempHigh = Math.max(33, tempHigh);
	if (weatherId === 'cold_wave') tempHigh = Math.min(4, tempHigh);
	if (weatherId === 'snow') tempHigh = Math.min(2, tempHigh);
	if (weatherId === 'storm') tempHigh = Math.min(tempHigh, 24);
	const swing = 5 + Math.round(rng() * 5);
	const tempLow = tempHigh - swing;

	return {
		dateKey: key,
		weekdayZh: WEEKDAY_ZH[date.getDay()],
		dateLabel: `${date.getMonth() + 1}月${date.getDate()}日`,
		weatherId,
		nameZh: meta.nameZh,
		tempHigh,
		tempLow,
		growthMod: meta.growthMod,
		mutationBonus: meta.mutationBonus,
		effectZh: meta.effectZh,
		isToday
	};
}

export function deriveWeatherView(date = new Date()): WeatherView {
	const seasonId = getSeasonId(date);
	const season = SEASON_META[seasonId];
	const today = getDayWeather(date, true);
	const forecast: DayWeatherView[] = [];
	for (let i = 0; i < 7; i++) {
		const d = addDays(date, i);
		forecast.push(getDayWeather(d, i === 0));
	}
	return {
		seasonId,
		seasonZh: season.nameZh,
		seasonDesc: season.descZh,
		seasonIcon: seasonId,
		today,
		forecast
	};
}
