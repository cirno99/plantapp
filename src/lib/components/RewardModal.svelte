<script lang="ts">
	import type { FocusReward } from '#lib/types';
	import { applyVariant, FERTILIZER_MAP } from '#lib/game/config';
	import { speciesTint } from '#lib/utils/format';
	import Icon from './Icon.svelte';
	import PlantArt from './PlantArt.svelte';
	import type { SpeciesCompact } from '#lib/types';

	interface Props {
		reward: FocusReward;
		species?: SpeciesCompact;
		onClose: () => void;
		onGoGarden: () => void;
	}
	let { reward, species, onClose, onGoGarden }: Props = $props();

	const fert = $derived(reward.fertilizer ? FERTILIZER_MAP[reward.fertilizer] : null);
	const variant = $derived(species ? applyVariant(species.visual, 'pastel') : null);
	const bg = $derived(species ? speciesTint(species.visual) : '#fffdf7');
	const seedPct = $derived(Math.round(reward.seedBonus * 100));
</script>

<div
	class="overlay"
	role="dialog"
	aria-modal="true"
	aria-label="专注奖励"
	tabindex="-1"
	onclick={(e) => e.target === e.currentTarget && onClose()}
	onkeydown={(e) => {
		if (e.key === 'Escape') onClose();
	}}
>
	<div class="modal-panel reward-panel reward-rays">
		<div class="flex items-start justify-between gap-3">
			<div>
				<p class="eyebrow">专注完成</p>
				<h2 class="display-title text-2xl mt-1">你守护的花种发芽啦！</h2>
				<p class="text-sm muted mt-1">
					{reward.tierName} · 专注 {reward.minutes} 分钟
					{#if reward.streak > 0}· 连续 {reward.streak} 天{/if}
				</p>
			</div>
			<button class="icon-btn" onclick={onClose} aria-label="关闭">
				<Icon name="close" size={20} />
			</button>
		</div>

		{#if species}
			<div class="seed-showcase mt-4" style="background: {bg}">
				<div class="seed-glow" style="background:radial-gradient(circle, hsl({species.visual.role === 'flower' ? species.visual.f[0] : species.visual.a[0]} 70% 78% / 0.45), transparent 68%)"></div>
				<div class="seed-art anim-pop">
					<PlantArt visual={species.visual} variantId={null} stage="bloom" animate={true} showShadow={true} label={species.nameZh} />
				</div>
				{#if variant}
					<span class="chip chip-cream absolute bottom-2 right-2">花色可能变化哦</span>
				{/if}
			</div>
			<div class="flex flex-wrap items-center justify-center gap-2 mt-3">
				<span class="chip chip-moss">
					<Icon name="sprout" size={13} />
					{species.nameZh} · {species.categoryZh}
				</span>
				<span class="chip chip-sun">催芽 +{seedPct}%</span>
				<span class="chip chip-cream">{species.name}</span>
			</div>
			<p class="text-xs faint text-center mt-2">
				种子已经带着 +{seedPct}% 的进度放进背包，去花园里种下它吧。
			</p>
		{/if}

		<div class="reward-list mt-4">
			<div class="reward-row">
				<span class="reward-icon" style="background:#fdf3d7;color:#a26a22"><Icon name="sun" size={18} /></span>
				<div class="flex-1">
					<p class="font-semibold text-sm">阳光 +{reward.sunTotal}</p>
					<p class="text-xs faint">
						基础 {reward.sunBase}
						{#if reward.dailyBonus}· 今日首次 +20%{/if}
						{#if reward.streakBonus > 0}· 连续专注 +{Math.round(reward.streakBonus * 100)}%{/if}
					</p>
				</div>
			</div>
			{#if fert}
				<div class="reward-row">
					<span class="reward-icon" style="background:{fert.bg};color:{fert.color}"><Icon name="fertilizer" size={18} /></span>
					<div class="flex-1">
						<p class="font-semibold text-sm">{fert.nameZh} ×1</p>
						<p class="text-xs faint">{fert.short}</p>
					</div>
				</div>
			{/if}
			{#if reward.protectionCardEarned || reward.protectionUsed > 0}
				<div class="reward-row">
					<span class="reward-icon" style="background:#fdf3d7;color:#a26a22"><Icon name="shield" size={18} /></span>
					<div class="flex-1">
						{#if reward.protectionCardEarned}
							<p class="font-semibold text-sm">连击保护卡 +1</p>
							<p class="text-xs faint">
								长专注奖励，当前持有 {reward.protectionCards}/3 张
								{#if reward.protectionUsed > 0}· 本次已抵消 {reward.protectionUsed} 天断签{/if}
							</p>
						{:else}
							<p class="font-semibold text-sm">连击保护卡生效</p>
							<p class="text-xs faint">抵消了 {reward.protectionUsed} 天断签，连续专注保持在第 {reward.streak} 天</p>
						{/if}
					</div>
				</div>
			{/if}
		</div>

		<div class="flex gap-2 mt-5">
			<button class="btn btn-soft flex-1" onclick={onClose}>再看看</button>
			<button class="btn btn-primary flex-1" onclick={onGoGarden}>
				<Icon name="sprout" size={16} />
				去花园种下
			</button>
		</div>
	</div>
</div>

<style>
	.reward-panel {
		max-width: 28rem;
		position: relative;
		overflow: hidden;
	}
	.seed-showcase {
		position: relative;
		height: 11.5rem;
		border-radius: 22px;
		border: 1px solid rgba(88, 110, 78, 0.12);
		display: flex;
		align-items: flex-end;
		justify-content: center;
		overflow: hidden;
	}
	.seed-glow {
		position: absolute;
		inset: -20%;
		animation: breathe 4s ease-in-out infinite;
	}
	.seed-art {
		position: relative;
		width: 11rem;
		height: 11.5rem;
		margin-bottom: -0.4rem;
	}
	.reward-list {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
	}
	.reward-row {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		padding: 0.65rem 0.8rem;
		border-radius: 16px;
		background: rgba(255, 253, 247, 0.85);
		border: 1px solid rgba(88, 110, 78, 0.1);
	}
	.reward-icon {
		width: 2.2rem;
		height: 2.2rem;
		border-radius: 999px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
	}
</style>
