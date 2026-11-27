import { redirect } from '@sveltejs/kit';
import { building } from '$app/env';
import { sequence, type Handle, type ServerInit } from '@sveltejs/kit/hooks';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { decideRouteAccess } from '#lib/server/auth/access-policy.js';
import { auth, initAuth } from '#lib/server/auth/auth.js';
import { isForbiddenCrossSiteForm } from '#lib/server/auth/csrf.js';
import { initializeCohortState, scheduleActiveRankingRefresh } from '#lib/server/arena/service.js';
import { runMigrations } from '#lib/server/db/migrate.js';

export const init: ServerInit = async () => {
	if (building) return;
	if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
	await runMigrations();
	await initAuth();
	await initializeCohortState();
	scheduleActiveRankingRefresh();
};

const handleSecurityHeaders: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	if (!event.url.pathname.startsWith('/media/portraits/')) {
		response.headers.set('cache-control', 'no-store');
	}
	response.headers.set('permissions-policy', 'camera=(), geolocation=(), microphone=()');
	response.headers.set('referrer-policy', 'same-origin');
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('x-frame-options', 'DENY');
	return response;
};

const handleCsrf: Handle = ({ event, resolve }) => {
	if (isForbiddenCrossSiteForm(event.request, event.url)) {
		return new Response('Cross-site POST form submissions are forbidden', { status: 403 });
	}
	return resolve(event);
};

const handleAuth: Handle = async ({ event, resolve }) => {
	// OAuth discovery (RFC 8414, RFC 9728, OpenID) lives at the origin root, outside /api/auth.
	if (event.url.pathname.startsWith('/.well-known/')) return auth.handler(event.request);

	const session = await auth.api.getSession({ headers: event.request.headers });
	event.locals.user = session?.user ?? null;
	event.locals.session = session?.session ?? null;

	const decision = decideRouteAccess(event.url.pathname, Boolean(session));
	if (decision.action === 'unauthorized') {
		return new Response(null, { status: 401, headers: { 'cache-control': 'no-store' } });
	}
	if (decision.action === 'redirect') redirect(303, decision.location);
	return svelteKitHandler({ event, resolve, auth, building });
};

export const handle: Handle = sequence(handleSecurityHeaders, handleCsrf, handleAuth);
