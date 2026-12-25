import type { PageServerLoad } from './$types';
import { getPasscode } from '#lib/server/auth';

export const load: PageServerLoad = async ({ url }) => {
	const raw = url.searchParams.get('redirectTo') ?? '/';
	const redirectTo = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
	return {
		redirectTo,
		authRequired: !!getPasscode()
	};
};
