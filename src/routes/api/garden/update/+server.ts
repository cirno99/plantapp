import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { actUpdatePlant } from '#lib/server/store';

export const POST: RequestHandler = async ({ request }) => {
	let body: { plotIndex?: number; nickname?: string | null; favorite?: boolean; locked?: boolean } = {};
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: '请求格式不正确。' }, { status: 400 });
	}
	if (typeof body.plotIndex !== 'number') {
		return json({ ok: false, error: '缺少花圃编号。' }, { status: 400 });
	}
	const patch: { nickname?: string | null; favorite?: boolean; locked?: boolean } = {};
	if ('nickname' in body) patch.nickname = typeof body.nickname === 'string' ? body.nickname : null;
	if (typeof body.favorite === 'boolean') patch.favorite = body.favorite;
	if (typeof body.locked === 'boolean') patch.locked = body.locked;
	if (Object.keys(patch).length === 0) {
		return json({ ok: false, error: '没有需要修改的内容。' }, { status: 400 });
	}
	const res = await actUpdatePlant(body.plotIndex, patch);
	return json(res, { status: res.ok ? 200 : 400 });
};
