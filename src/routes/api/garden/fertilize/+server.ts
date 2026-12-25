import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { actFertilize } from '#lib/server/store';
import type { FertilizerId } from '#lib/types';

const VALID: FertilizerId[] = ['compost', 'balanced', 'bloom', 'rare'];

export const POST: RequestHandler = async ({ request }) => {
	let body: { plotIndex?: number; type?: string } = {};
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: '请求格式不正确。' }, { status: 400 });
	}
	if (typeof body.plotIndex !== 'number' || !VALID.includes(body.type as FertilizerId)) {
		return json({ ok: false, error: '花圃或化肥参数不正确。' }, { status: 400 });
	}
	const res = await actFertilize(body.plotIndex, body.type as FertilizerId);
	return json(res, { status: res.ok ? 200 : 400 });
};
