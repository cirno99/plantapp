import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { actPlant } from '#lib/server/store';

export const POST: RequestHandler = async ({ request }) => {
	let body: { slug?: string; plotIndex?: number; packetId?: string } = {};
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: '请求格式不正确。' }, { status: 400 });
	}
	const plotIndex = typeof body.plotIndex === 'number' ? body.plotIndex : undefined;
	const res = await actPlant(String(body.slug ?? ''), plotIndex, body.packetId);
	return json(res, { status: res.ok ? 200 : 400 });
};
