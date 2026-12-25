import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { actFocusStart } from '#lib/server/store';

export const POST: RequestHandler = async ({ request }) => {
	let body: { minutes?: number } = {};
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: '请求格式不正确。' }, { status: 400 });
	}
	const res = await actFocusStart(Number(body.minutes));
	return json(res, { status: res.ok ? 200 : 400 });
};
