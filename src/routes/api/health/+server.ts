import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getTimeScaleInfo } from '#lib/server/store';

export const GET: RequestHandler = () => {
	const info = getTimeScaleInfo();
	return json({ ok: true, version: info.version, timeScale: info.timeScale });
};
