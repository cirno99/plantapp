/**
 * 服务端钩子：可选的访问口令保护。
 *
 * 设置环境变量 PLANTAPP_PASSCODE 后，除登录页、健康检查和静态资源外，
 * 所有页面与 API 都需要先输入口令。未设置时完全关闭，不影响本地使用。
 */
import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { COOKIE_NAME, getPasscode, isPublicPath, safeEqual, sessionToken } from '#lib/server/auth';

export const handle: Handle = async ({ event, resolve }) => {
	const passcode = getPasscode();
	if (!passcode) return resolve(event);

	const { pathname, search } = event.url;
	if (isPublicPath(pathname)) return resolve(event);

	const expected = sessionToken(passcode);
	const cookie = event.cookies.get(COOKIE_NAME) ?? '';
	if (cookie && safeEqual(cookie, expected)) {
		return resolve(event);
	}

	if (pathname.startsWith('/api/')) {
		return new Response(JSON.stringify({ ok: false, error: '需要访问口令，请先登录。' }), {
			status: 401,
			headers: { 'Content-Type': 'application/json; charset=utf-8' }
		});
	}

	const redirectTo = `${pathname}${search}`;
	const target =
		redirectTo && redirectTo !== '/'
			? `/login?redirectTo=${encodeURIComponent(redirectTo)}`
			: '/login';
	throw redirect(303, target);
};
