import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	// A signed query means an MCP client's authorization sent the user here; sign-in resumes it.
	const oauthRequest = url.searchParams.has('sig');
	if (!oauthRequest && locals.session) redirect(303, '/');
	return { oauthRequest, failed: url.searchParams.has('error') };
};
