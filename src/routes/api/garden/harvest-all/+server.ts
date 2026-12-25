import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { actHarvestAll } from '#lib/server/store';

export const POST: RequestHandler = async () => {
	const res = await actHarvestAll();
	return json(res, { status: res.ok ? 200 : 400 });
};
