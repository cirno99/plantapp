/**
 * 可选的访问口令会话工具（仅在设置 PLANTAPP_PASSCODE 时启用）。
 */
import { createHash, timingSafeEqual } from 'node:crypto';

export const COOKIE_NAME = 'plantapp_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

export function getPasscode(): string | null {
	const passcode = process.env.PLANTAPP_PASSCODE?.trim();
	return passcode ? passcode : null;
}

export function sessionToken(passcode: string): string {
	return createHash('sha256').update(`plantapp-session-v1:${passcode}`).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
	const ba = Buffer.from(a);
	const bb = Buffer.from(b);
	if (ba.length !== bb.length) return false;
	return timingSafeEqual(ba, bb);
}

export function isPublicPath(pathname: string): boolean {
	if (
		pathname === '/login' ||
		pathname === '/api/auth/login' ||
		pathname === '/api/auth/logout' ||
		pathname === '/api/health' ||
		pathname === '/offline.html' ||
		pathname === '/favicon.svg' ||
		pathname === '/apple-touch-icon.png' ||
		pathname === '/manifest.webmanifest' ||
		pathname === '/robots.txt'
	) {
		return true;
	}
	if (
		pathname.startsWith('/_app/') ||
		pathname.startsWith('/icons/') ||
		pathname.startsWith('/sw.js') ||
		pathname.startsWith('/registerSW.js') ||
		pathname.startsWith('/workbox-')
	) {
		return true;
	}
	return false;
}
