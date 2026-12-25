import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { COOKIE_NAME, getPasscode, SESSION_MAX_AGE, sessionToken } from '#lib/server/auth';

export const POST: RequestHandler = async ({ request, cookies }) => {
	const passcode = getPasscode();
	if (!passcode) {
		return json({ ok: true, message: '当前未开启访问口令。' });
	}
	let body: { passcode?: string } = {};
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: '请求格式不正确。' }, { status: 400 });
	}
	const input = typeof body.passcode === 'string' ? body.passcode.trim() : '';
	if (!input || input !== passcode) {
		return json({ ok: false, error: '访问口令不正确。' }, { status: 401 });
	}
	cookies.set(COOKIE_NAME, sessionToken(passcode), {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: request.url.startsWith('https://'),
		maxAge: SESSION_MAX_AGE
	});
	return json({ ok: true, message: '已通过验证。' });
};
