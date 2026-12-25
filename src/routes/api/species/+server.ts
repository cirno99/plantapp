import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { querySpeciesForClient } from '#lib/server/store';

export const GET: RequestHandler = async ({ url }) => {
	const sp = url.searchParams;
	const result = await querySpeciesForClient({
		q: sp.get('q') ?? '',
		group: sp.get('group') ?? 'all',
		category: sp.get('category') ?? 'all',
		rarity: sp.get('rarity') ?? 'all',
		status: sp.get('status') ?? 'all',
		sort: sp.get('sort') ?? 'default',
		page: Number(sp.get('page') ?? 1),
		perPage: Number(sp.get('perPage') ?? 24)
	});
	return json(result);
};
