import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { getAuthSettings } from '#lib/server/auth/settings.js';
import { listConnectedApps, revokeConnectedApp } from '#lib/server/mcp/connected-apps.js';
import type { Actions, PageServerLoad } from './$types';

const revokeSchema = z.object({ clientId: z.string().trim().min(1).max(2_048) });

export const load: PageServerLoad = async ({ locals }) => ({
	apps: await listConnectedApps(locals.user!.id),
	mcpUrl: getAuthSettings().mcpResource
});

export const actions: Actions = {
	revoke: async ({ locals, request }) => {
		const parsed = revokeSchema.safeParse({ clientId: (await request.formData()).get('clientId') });
		if (!parsed.success) return fail(400, { message: 'Choose an app to revoke.' });
		const revoked = await revokeConnectedApp(locals.user!.id, parsed.data.clientId);
		if (!revoked) return fail(404, { message: 'That app is no longer connected.' });
		return { revoked: parsed.data.clientId };
	}
};
