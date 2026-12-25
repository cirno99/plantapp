/**
 * 前端全局状态（Svelte 5 runes）
 * 服务端状态以 API 返回为准，同时写入 localStorage 供离线时展示最近画面。
 */
import type {
	ApiResponse,
	FertilizerId,
	FocusReward,
	ViewState
} from '#lib/types';

interface BeforeInstallPromptEvent extends Event {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface ToastState {
	id: number;
	message: string;
	tone: 'success' | 'error' | 'info';
}

const CACHE_KEY = 'plantapp:last-view';
const SOUND_KEY = 'plantapp:sound';

class AppStore {
	view = $state<ViewState | null>(null);
	serverOffset = $state(0);
	offline = $state(false);
	cached = $state(false);
	busy = $state(false);
	toast = $state<ToastState | null>(null);
	reward = $state<FocusReward | null>(null);
	installPrompt = $state<BeforeInstallPromptEvent | null>(null);
	soundEnabled = $state(true);
	initialized = $state(false);
	syncing = $state(false);

	private toastTimer: ReturnType<typeof setTimeout> | null = null;
	private toastSeq = 0;
	private pollTimer: ReturnType<typeof setInterval> | null = null;
	private completionsInFlight = false;
	private lastCompleteAttempt = 0;
	private onlineHandler: (() => void) | null = null;
	private offlineHandler: (() => void) | null = null;

	init(initial: ViewState | null): void {
		if (this.initialized) {
			if (initial) this.applyView(initial);
			return;
		}
		this.initialized = true;
		if (typeof window !== 'undefined') {
			try {
				this.soundEnabled = localStorage.getItem(SOUND_KEY) !== 'off';
			} catch {
				// ignore
			}
		}
		if (initial) {
			this.applyView(initial);
		} else {
			this.restoreCache();
		}
		if (typeof window !== 'undefined') {
			this.offline = !navigator.onLine;
			this.onlineHandler = () => {
				this.offline = false;
				void this.sync();
			};
			this.offlineHandler = () => {
				this.offline = true;
			};
			window.addEventListener('online', this.onlineHandler);
			window.addEventListener('offline', this.offlineHandler);
			window.addEventListener('beforeinstallprompt', (e) => {
				e.preventDefault();
				this.installPrompt = e as BeforeInstallPromptEvent;
			});
			window.addEventListener('appinstalled', () => {
				this.installPrompt = null;
			});
		}
	}

	/** 当前服务器时间（毫秒） */
	now(): number {
		return Date.now() + this.serverOffset;
	}

	applyView(view: ViewState): void {
		this.view = view;
		this.serverOffset = view.serverNow - Date.now();
		this.offline = false;
		this.cached = false;
		this.persistCache(view);
	}

	private persistCache(view: ViewState): void {
		if (typeof window === 'undefined') return;
		try {
			localStorage.setItem(CACHE_KEY, JSON.stringify(view));
		} catch {
			// 存储满或被禁用时忽略
		}
	}

	private restoreCache(): void {
		if (typeof window === 'undefined') return;
		try {
			const raw = localStorage.getItem(CACHE_KEY);
			if (!raw) return;
			const view = JSON.parse(raw) as ViewState;
			if (view && view.plots) {
				this.view = view;
				this.serverOffset = view.serverNow - Date.now();
				this.cached = true;
			}
		} catch {
			// ignore
		}
	}

	async sync(): Promise<void> {
		if (this.syncing) return;
		this.syncing = true;
		try {
			const res = await fetch('/api/state', { cache: 'no-store' });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const data = (await res.json()) as ApiResponse;
			if (data.ok && data.view) {
				this.applyView(data.view);
			}
		} catch {
			if (typeof navigator !== 'undefined' && !navigator.onLine) {
				this.offline = true;
			}
		} finally {
			this.syncing = false;
		}
	}

	startPolling(intervalMs = 20000): void {
		if (this.pollTimer || typeof document === 'undefined') return;
		this.pollTimer = setInterval(() => {
			if (document.visibilityState === 'visible' && !this.offline) {
				void this.sync();
			}
		}, intervalMs);
	}

	private async post(path: string, body: unknown = {}): Promise<ApiResponse> {
		if (this.busy) {
			return { ok: false, error: '操作正在进行中，稍等一下下。' };
		}
		this.busy = true;
		try {
			const res = await fetch(path, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});
			let data: ApiResponse;
			try {
				data = (await res.json()) as ApiResponse;
			} catch {
				data = { ok: false, error: `请求失败（${res.status}）` };
			}
			if (data.view) this.applyView(data.view);
			if (!data.ok) {
				this.showToast(data.error ?? '操作失败', 'error');
			} else if (data.message) {
				this.showToast(data.message, 'success');
			}
			if (data.ok && data.reward) {
				this.reward = data.reward;
				this.celebrate(data.reward);
			}
			return data;
		} catch {
			this.offline = true;
			this.showToast('网络似乎断开了，联网后再试试。', 'error');
			return { ok: false, error: 'offline' };
		} finally {
			this.busy = false;
		}
	}

	plant(slug: string, plotIndex?: number, packetId?: string): Promise<ApiResponse> {
		return this.post('/api/garden/plant', { slug, plotIndex, packetId });
	}

	fertilize(plotIndex: number, type: FertilizerId): Promise<ApiResponse> {
		return this.post('/api/garden/fertilize', { plotIndex, type });
	}

	harvest(plotIndex: number): Promise<ApiResponse> {
		return this.post('/api/garden/harvest', { plotIndex });
	}

	harvestAll(): Promise<ApiResponse> {
		return this.post('/api/garden/harvest-all');
	}

	remove(plotIndex: number): Promise<ApiResponse> {
		return this.post('/api/garden/remove', { plotIndex });
	}

	updatePlant(
		plotIndex: number,
		patch: { nickname?: string | null; favorite?: boolean; locked?: boolean }
	): Promise<ApiResponse> {
		return this.post('/api/garden/update', { plotIndex, ...patch });
	}

	visitPlant(plotIndex: number): Promise<ApiResponse> {
		return this.post('/api/garden/visit', { plotIndex });
	}

	claimDailyTasks(): Promise<ApiResponse> {
		return this.post('/api/daily/claim');
	}

	async exportSave(): Promise<boolean> {
		try {
			const res = await fetch('/api/save/export', { cache: 'no-store' });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const blob = await res.blob();
			const disposition = res.headers.get('content-disposition') ?? '';
			const match = /filename="([^"]+)"/.exec(disposition);
			const filename = match?.[1] ?? 'plantapp-save.json';
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = filename;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
			this.showToast('存档已导出', 'success');
			return true;
		} catch {
			this.showToast('导出存档失败，请稍后再试。', 'error');
			return false;
		}
	}

	importSave(data: unknown): Promise<ApiResponse> {
		return this.post('/api/save/import', { data });
	}

	async logout(): Promise<void> {
		try {
			await fetch('/api/auth/logout', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: '{}'
			});
		} catch {
			// ignore
		}
		if (typeof window !== 'undefined') window.location.href = '/login';
	}

	upgradeGreenhouse(): Promise<ApiResponse> {
		return this.post('/api/greenhouse/upgrade');
	}

	setGardener(patch: { enabled?: boolean; autoFertilize?: boolean }): Promise<ApiResponse> {
		return this.post('/api/gardener', patch);
	}

	focusStart(minutes: number): Promise<ApiResponse> {
		return this.post('/api/focus/start', { minutes });
	}

	focusAbandon(): Promise<ApiResponse> {
		return this.post('/api/focus/abandon');
	}

	async focusComplete(showError = false): Promise<ApiResponse> {
		if (this.completionsInFlight) return { ok: false, error: '正在领取奖励' };
		this.completionsInFlight = true;
		const now = Date.now();
		this.lastCompleteAttempt = now;
		try {
			const res = await fetch('/api/focus/complete', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: '{}'
			});
			const data = (await res.json().catch(() => ({ ok: false, error: '请求失败' }))) as ApiResponse;
			if (data.view) this.applyView(data.view);
			if (data.ok && data.reward) {
				this.reward = data.reward;
				this.celebrate(data.reward);
			} else if (showError) {
				this.showToast(data.error ?? '暂时还不能领取奖励', 'error');
			}
			return data;
		} catch {
			this.offline = true;
			return { ok: false, error: 'offline' };
		} finally {
			this.completionsInFlight = false;
		}
	}

	/** 倒计时结束时由布局自动调用，失败时稍后重试 */
	async autoCompleteFocus(): Promise<void> {
		if (this.completionsInFlight) return;
		const now = Date.now();
		if (now - this.lastCompleteAttempt < 2000) return;
		await this.focusComplete(false);
	}

	resetGarden(): Promise<ApiResponse> {
		return this.post('/api/reset', { confirm: 'RESET' });
	}

	dismissReward(): void {
		this.reward = null;
	}

	toggleSound(): void {
		this.soundEnabled = !this.soundEnabled;
		try {
			if (typeof window !== 'undefined') localStorage.setItem(SOUND_KEY, this.soundEnabled ? 'on' : 'off');
		} catch {
			// ignore
		}
	}

	showToast(message: string, tone: ToastState['tone'] = 'info'): void {
		this.toastSeq += 1;
		this.toast = { id: this.toastSeq, message, tone };
		if (this.toastTimer) clearTimeout(this.toastTimer);
		this.toastTimer = setTimeout(() => {
			this.toast = null;
		}, 3200);
	}

	async installApp(): Promise<void> {
		if (!this.installPrompt) return;
		await this.installPrompt.prompt();
		const choice = await this.installPrompt.userChoice;
		if (choice.outcome === 'accepted') {
			this.installPrompt = null;
		}
	}

	/** 专注完成的庆祝：提示音 + 震动 + 后台通知 */
	private celebrate(reward: FocusReward): void {
		if (typeof window === 'undefined') return;
		if (this.soundEnabled) this.playChime();
		try {
			navigator.vibrate?.([90, 60, 140]);
		} catch {
			// ignore
		}
		if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
			try {
				if ('Notification' in window && Notification.permission === 'granted') {
					new Notification('花间 · 专注完成', {
						body: `获得 ${reward.sunTotal} 阳光与「${reward.seedNameZh}」种子（催芽 +${Math.round(reward.seedBonus * 100)}%）`,
						icon: '/icons/icon-192.png',
						tag: 'plantapp-focus'
					});
				}
			} catch {
				// ignore
			}
		}
	}

	private playChime(): void {
		try {
			const AudioCtx =
				window.AudioContext ||
				(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
			if (!AudioCtx) return;
			const ctx = new AudioCtx();
			const now = ctx.currentTime;
			const notes = [523.25, 659.25, 783.99, 1046.5];
			notes.forEach((freq, idx) => {
				const osc = ctx.createOscillator();
				const gain = ctx.createGain();
				osc.type = 'sine';
				osc.frequency.value = freq;
				const start = now + idx * 0.13;
				gain.gain.setValueAtTime(0.0001, start);
				gain.gain.exponentialRampToValueAtTime(0.16, start + 0.03);
				gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
				osc.connect(gain).connect(ctx.destination);
				osc.start(start);
				osc.stop(start + 1);
			});
			setTimeout(() => void ctx.close(), 1800);
		} catch {
			// 浏览器未授权播放时忽略
		}
	}
}

export const app = new AppStore();
