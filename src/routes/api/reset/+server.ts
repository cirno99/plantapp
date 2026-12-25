import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { actReset } from '#lib/server/store';

export const POST: RequestHandler = async ({ request }) => {
	let body: { confirm?: string } = {};
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: '请求格式不正确。' }, { status: 400 });
	}
	if (body.confirm !== 'RESET') {
		return json({ ok: false, error: '需要确认后才能重新开始花园。' }, { status: 400 });
	}
	const res = await actReset();
	return json(res, { status: res.ok ? 200 : 400 });
};
