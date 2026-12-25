import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type { DbMeta } from '#lib/types';
import { getSpeciesDetail } from '#lib/server/db';
import { getSpeciesOwned } from '#lib/server/store';
import dbMetaRaw from '#lib/data/db-meta.json';

const meta = dbMetaRaw as unknown as DbMeta;

export const load: PageServerLoad = async ({ params }) => {
	const detail = getSpeciesDetail(params.slug);
	if (!detail) {
		throw error(404, '没有找到这个物种的档案');
	}
	const owned = await getSpeciesOwned(params.slug);
	const defaultZone = String(
		Math.min(13, Math.max(1, Math.round((detail.zoneMin + detail.zoneMax) / 2)))
	);
	return {
		detail,
		owned,
		zones: meta.zones,
		defaultZone,
		attribution: meta.source
	};
};
