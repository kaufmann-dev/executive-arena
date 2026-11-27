import { error } from '@sveltejs/kit';
import { and, eq, gt } from 'drizzle-orm';
import { isTrustedActivityRequest, sessionExpiresAt } from '#lib/server/auth/session-policy.js';
import { getAuthSettings } from '#lib/server/auth/settings.js';
import { db } from '#lib/server/db/index.js';
import { session } from '#lib/server/db/schema.js';
import type { RequestHandler } from './$types';

/** Explicit user interaction is the only thing that extends a browser session's idle deadline. */
export const POST: RequestHandler = async ({ locals, request, url }) => {
	if (!isTrustedActivityRequest(request, url, getAuthSettings().origin.origin)) {
		error(403, 'Invalid activity signal');
	}
	if (!locals.session) error(401, 'Authentication required');

	const now = new Date();
	const [touched] = await db
		.update(session)
		.set({ expiresAt: sessionExpiresAt(locals.session.createdAt, now) })
		.where(and(eq(session.id, locals.session.id), gt(session.expiresAt, now)))
		.returning({ id: session.id });
	if (!touched) error(401, 'Authentication required');
	return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
