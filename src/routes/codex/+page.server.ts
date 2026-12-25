import type { PageServerLoad } from './$types';
import { querySpeciesForClient } from '#lib/server/store';

export const load: PageServerLoad = async () => {
	const initialResult = await querySpeciesForClient({ page: 1, perPage: 24 });
	return { initialResult };
};
