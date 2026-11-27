export const SESSION_IDLE_MS = 24 * 60 * 60 * 1000;
export const SESSION_ABSOLUTE_MS = 7 * 24 * 60 * 60 * 1000;
export const USER_ACTIVITY_PATH = '/auth/activity';
export const USER_ACTIVITY_HEADER = 'x-executive-arena-user-activity';
export const USER_ACTIVITY_HEADER_VALUE = 'true';

/**
 * Better Auth stores one `expiresAt` per session. It starts at the idle deadline and moves only on
 * explicit user activity, never past the fixed absolute lifetime measured from sign-in.
 */
export function sessionExpiresAt(createdAt: Date, activeAt: Date): Date {
	const idle = activeAt.getTime() + SESSION_IDLE_MS;
	const absolute = createdAt.getTime() + SESSION_ABSOLUTE_MS;
	return new Date(Math.min(idle, absolute));
}

export function isTrustedActivityRequest(
	request: Request,
	url: URL,
	expectedOrigin: string
): boolean {
	if (request.method !== 'POST' || url.pathname !== USER_ACTIVITY_PATH) return false;
	if (request.headers.get(USER_ACTIVITY_HEADER) !== USER_ACTIVITY_HEADER_VALUE) return false;
	if (request.headers.get('origin') !== expectedOrigin) return false;

	const fetchSite = request.headers.get('sec-fetch-site');
	return fetchSite === null || fetchSite === 'same-origin';
}
