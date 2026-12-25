import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getViewState } from '#lib/server/store';

export const GET: RequestHandler = async () => {
	const view = await getViewState();
	return json({ ok: true, view });
};
