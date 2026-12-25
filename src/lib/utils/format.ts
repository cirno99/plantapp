/** 展示格式化工具（中文） */
import type { SpeciesVisual } from '#lib/types';
import { hslColor } from '#lib/game/config';

export function formatHours(hours: number | null | undefined): string {
	if (hours === null || hours === undefined) return '即将完成';
	if (hours <= 0) return '即将完成';
	if (hours < 1) return `约 ${Math.max(1, Math.round(hours * 60))} 分钟`;
	if (hours < 24) return `约 ${hours.toFixed(1)} 小时`;
	return `约 ${(hours / 24).toFixed(1)} 天`;
}

export function formatMinutes(minutes: number): string {
	if (minutes < 60) return `${minutes} 分钟`;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return m === 0 ? `${h} 小时` : `${h} 小时 ${m} 分`;
}

export function formatCountdown(ms: number): string {
	const total = Math.max(0, Math.ceil(ms / 1000));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
	return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function relativeTime(timestamp: number, now: number): string {
	const diff = Math.max(0, now - timestamp);
	const mins = Math.floor(diff / 60_000);
	if (mins < 1) return '刚刚';
	if (mins < 60) return `${mins} 分钟前`;
	const hours = Math.floor(mins / 60);
	if (hours < 24) return `${hours} 小时前`;
	const days = Math.floor(hours / 24);
	if (days < 30) return `${days} 天前`;
	return new Date(timestamp).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
}

export function formatDayLabel(timestamp: number): string {
	return new Date(timestamp).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
}

export function formatTimeLabel(timestamp: number): string {
	return new Date(timestamp).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

export function percent(v: number, digits = 0): string {
	return `${(v * 100).toFixed(digits)}%`;
}

/** 根据植物主色生成柔和的卡片背景渐变 */
export function speciesTint(visual: SpeciesVisual, strength = 1): string {
	const baseHue = visual.role === 'leaf' ? visual.l[0] : visual.f[0];
	const h2 = (baseHue + 38) % 360;
	const s = Math.round(42 * strength);
	const l1 = Math.round(95 - (1 - strength) * 2);
	return `linear-gradient(150deg, hsl(${baseHue} ${s}% ${l1}%), hsl(${h2} 38% 96%) 62%, #fffdf7)`;
}

export function speciesAccent(visual: SpeciesVisual): string {
	const hsl = visual.role === 'leaf' ? visual.l : visual.role === 'fruit' ? visual.a : visual.f;
	return hslColor(hsl);
}

export function seasonsZh(seasons: string[]): string {
	return seasons.join('、');
}

export function greetingZh(date: Date): string {
	const h = date.getHours();
	if (h < 5) return '夜深了';
	if (h < 9) return '早上好';
	if (h < 12) return '上午好';
	if (h < 14) return '中午好';
	if (h < 18) return '下午好';
	return '晚上好';
}

export function weekdayShort(date: Date): string {
	return ['日', '一', '二', '三', '四', '五', '六'][date.getDay()];
}
