import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { actImportSave } from '#lib/server/store';

export const POST: RequestHandler = async ({ request }) => {
	let body: unknown = null;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: '请求格式不正确，需要 JSON 存档文件。' }, { status: 400 });
	}
	const data =
		body && typeof body === 'object' && 'data' in body
			? (body as { data: unknown }).data
			: body;
	if (data === undefined || data === null) {
		return json({ ok: false, error: '缺少存档内容。' }, { status: 400 });
	}
	const res = await actImportSave(data);
	return json(res, { status: res.ok ? 200 : 400 });
};
