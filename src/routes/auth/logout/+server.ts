import { error, redirect } from '@sveltejs/kit';
import { auth } from '#lib/server/auth/auth.js';
import { getAuthSettings } from '#lib/server/auth/settings.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request }) => {
	if (request.headers.get('origin') !== getAuthSettings().origin.origin) {
		error(403, 'Invalid logout origin');
	}
	if (!locals.session) redirect(303, '/auth/login');

	// Deletes the session and returns Pocket ID's end-session URL, which returns to /auth/logged-out.
	const result = await auth.api.signOut({
		headers: request.headers,
		body: { disableRedirect: true }
	});
	redirect(303, ('url' in result && result.url) || '/auth/logged-out');
};
