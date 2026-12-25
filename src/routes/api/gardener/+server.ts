import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { actGardener } from '#lib/server/store';

export const POST: RequestHandler = async ({ request }) => {
	let body: { enabled?: boolean; autoFertilize?: boolean } = {};
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: '请求格式不正确。' }, { status: 400 });
	}
	const patch: { enabled?: boolean; autoFertilize?: boolean } = {};
	if (typeof body.enabled === 'boolean') patch.enabled = body.enabled;
	if (typeof body.autoFertilize === 'boolean') patch.autoFertilize = body.autoFertilize;
	const res = await actGardener(patch);
	return json(res, { status: res.ok ? 200 : 400 });
};
