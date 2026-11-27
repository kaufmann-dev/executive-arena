import { betterAuth } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { genericOAuth, jwt } from 'better-auth/plugins';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { cimd } from '@better-auth/cimd';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { mcp } from '@better-auth/mcp';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.js';
import * as schema from '#lib/server/db/schema.js';
import { MCP_SCOPES, type McpScope } from '#lib/mcp-scopes.js';
import { withInferredApplicationType } from './oauth-registration';
import { SESSION_ABSOLUTE_MS, sessionExpiresAt } from './session-policy';
import { getAuthSettings } from './settings';

export const POCKET_ID_PROVIDER = 'pocket-id';

/** Scopes MCP clients may request: identity, refresh tokens (`offline_access`), and tool scopes. */
export const OAUTH_SCOPES = [
	'openid',
	'profile',
	'email',
	'offline_access',
	...(Object.keys(MCP_SCOPES) as McpScope[])
];

function createAuth() {
	const settings = getAuthSettings();
	return betterAuth({
		baseURL: settings.origin.origin,
		secret: settings.secret,
		database: drizzleAdapter(db, { provider: 'pg', schema }),
		emailAndPassword: { enabled: false },
		// The cookie lives for the absolute lifetime; the stored expiry enforces the idle timeout and
		// only moves on explicit user activity (see /auth/activity), so page loads never extend it.
		session: { expiresIn: SESSION_ABSOLUTE_MS / 1000, disableSessionRefresh: true },
		databaseHooks: {
			session: {
				create: {
					before: async (session) => {
						const now = new Date();
						return { data: { ...session, expiresAt: sessionExpiresAt(now, now) } };
					}
				}
			}
		},
		// Coolify's proxy forwards the client address; rate limiting keys on it.
		advanced: { ipAddress: { ipAddressHeaders: ['x-forwarded-for'] } },
		// The OAuth provider issues tokens at /oauth2/token; the JWT plugin's session-token route is unused.
		disabledPaths: ['/token'],
		hooks: {
			before: createAuthMiddleware(async (ctx) => {
				if (ctx.path !== '/oauth2/register' || !ctx.body) return;
				return { context: { body: withInferredApplicationType(ctx.body) } };
			})
		},
		plugins: [
			genericOAuth({
				config: [
					{
						providerId: POCKET_ID_PROVIDER,
						clientId: settings.clientId,
						clientSecret: settings.clientSecret,
						discoveryUrl: discoveryUrl(settings.issuer),
						scopes: ['openid', 'email', 'profile'],
						pkce: true,
						// Sign-out also ends the Pocket ID session (RP-initiated logout).
						postLogoutRedirectURI: settings.postLogoutUrl.href
					}
				]
			}),
			jwt(),
			// OAuth 2.1 authorization server for MCP clients: authorization code with PKCE, rotating
			// refresh tokens, audience-bound JWT access tokens, and RFC 8414 / RFC 9728 discovery.
			mcp({
				loginPage: '/auth/login',
				consentPage: '/consent',
				resource: settings.mcpResource,
				scopes: OAUTH_SCOPES,
				clientRegistrationDefaultScopes: OAUTH_SCOPES,
				// Access tokens are stateless JWTs; a short lifetime bounds access after a revoke.
				accessTokenExpiresIn: 15 * 60,
				// Dynamic Client Registration for clients that predate Client ID Metadata Documents.
				allowDynamicClientRegistration: true,
				allowUnauthenticatedClientRegistration: true
			}),
			cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }),
			sveltekitCookies(getRequestEvent)
		]
	});
}

type Auth = ReturnType<typeof createAuth>;

/**
 * Better Auth initializes eagerly (provider discovery, OAuth resource seeding in the database), so
 * it is created by `initAuth` from the server `init` hook after migrations have run, never at
 * import time (which also happens during `vite build`, without runtime configuration).
 */
export let auth: Auth;

export async function initAuth(): Promise<void> {
	auth = createAuth();
	// Pocket ID's discovery document is read once. Refuse to start rather than serve a login that
	// can never work, so the platform restarts the app until Pocket ID is reachable.
	const context = await auth.$context;
	if (!context.socialProviders.some((provider) => provider.id === POCKET_ID_PROVIDER)) {
		throw new Error('Pocket ID discovery failed; check OIDC_ISSUER and that Pocket ID is up.');
	}
}

function discoveryUrl(issuer: URL): string {
	return `${issuer.href.replace(/\/$/, '')}/.well-known/openid-configuration`;
}
