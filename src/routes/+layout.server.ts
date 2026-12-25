import type { LayoutServerLoad } from './$types';
import { getViewState } from '#lib/server/store';
import { getPasscode } from '#lib/server/auth';

export const load: LayoutServerLoad = async () => {
	const initialView = await getViewState();
	return { initialView, authRequired: !!getPasscode() };
};
