import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { actVisitPlant } from '#lib/server/store';

export const POST: RequestHandler = async ({ request }) => {
	let body: { plotIndex?: number } = {};
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: '请求格式不正确。' }, { status: 400 });
	}
	if (typeof body.plotIndex !== 'number') {
		return json({ ok: false, error: '缺少花圃编号。' }, { status: 400 });
	}
	const res = await actVisitPlant(body.plotIndex);
	return json(res, { status: res.ok ? 200 : 400 });
};
