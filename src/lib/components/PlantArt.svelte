<script lang="ts">
	import { renderPlant } from '#lib/art/plant';
	import type { ColorVariantId, SeasonId, SpeciesVisual, StageKey } from '#lib/types';

	interface Props {
		visual: SpeciesVisual;
		variantId?: ColorVariantId | null;
		stage?: StageKey;
		season?: SeasonId;
		protectedByGreenhouse?: boolean;
		animate?: boolean;
		showShadow?: boolean;
		label?: string;
		class?: string;
	}

	let {
		visual,
		variantId = null,
		stage = 'bloom',
		season = 'spring',
		protectedByGreenhouse = false,
		animate = true,
		showShadow = true,
		label,
		class: className = ''
	}: Props = $props();

	const html = $derived(
		renderPlant(visual, {
			variantId,
			stage,
			season,
			protectedByGreenhouse,
			animate,
			showShadow,
			label
		})
	);
</script>

<span class="plant-art {className}" style="display:block;width:100%;height:100%">{@html html}</span>
