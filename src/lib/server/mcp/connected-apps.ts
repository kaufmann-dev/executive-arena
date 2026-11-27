import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import {
	oauthAccessToken,
	oauthClient,
	oauthConsent,
	oauthRefreshToken
} from '#lib/server/db/schema.js';

export interface ConnectedApp {
	clientId: string;
	name: string;
	uri: string | null;
	scopes: string[];
	authorizedAt: Date;
}

/** MCP clients the user has authorized, with the scopes they hold. */
export async function listConnectedApps(userId: string): Promise<ConnectedApp[]> {
	const rows = await db
		.select({
			clientId: oauthConsent.clientId,
			name: oauthClient.name,
			uri: oauthClient.uri,
			scopes: oauthConsent.scopes,
			authorizedAt: oauthConsent.updatedAt
		})
		.from(oauthConsent)
		.innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
		.where(eq(oauthConsent.userId, userId))
		.orderBy(asc(oauthClient.name), asc(oauthConsent.clientId));
	return rows.map((row) => ({ ...row, name: row.name || row.clientId }));
}

/**
 * Removes the user's consent and revokes the client's refresh tokens, so it must authorize again.
 * The shared client registration and other users' grants are untouched. Already-issued JWT access
 * tokens stay valid until they expire (15 minutes at most).
 */
export async function revokeConnectedApp(userId: string, clientId: string): Promise<boolean> {
	return db.transaction(async (tx) => {
		const removed = await tx
			.delete(oauthConsent)
			.where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.clientId, clientId)))
			.returning({ id: oauthConsent.id });
		await tx
			.update(oauthRefreshToken)
			.set({ revoked: new Date() })
			.where(
				and(
					eq(oauthRefreshToken.userId, userId),
					eq(oauthRefreshToken.clientId, clientId),
					isNull(oauthRefreshToken.revoked)
				)
			);
		await tx
			.delete(oauthAccessToken)
			.where(and(eq(oauthAccessToken.userId, userId), eq(oauthAccessToken.clientId, clientId)));
		return removed.length > 0;
	});
}
