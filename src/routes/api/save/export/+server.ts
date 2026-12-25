import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { exportSave } from '#lib/server/store';

export const GET: RequestHandler = async () => {
	const save = await exportSave();
	const stamp = new Date(save.exportedAt).toISOString().slice(0, 10).replace(/-/g, '');
	return json(save, {
		headers: {
			'Cache-Control': 'no-store',
			'Content-Disposition': `attachment; filename="plantapp-save-${stamp}.json"`
		}
	});
};
