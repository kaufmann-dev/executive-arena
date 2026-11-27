import {
	BETTER_AUTH_SECRET,
	OIDC_CLIENT_ID,
	OIDC_CLIENT_SECRET,
	OIDC_ISSUER,
	ORIGIN
} from '$app/env/private';

export interface AuthSettings {
	issuer: URL;
	clientId: string;
	clientSecret: string;
	origin: URL;
	/** Signs Better Auth cookies and encrypts stored OAuth signing keys. */
	secret: string;
	/** The MCP endpoint's protected resource identifier; issued access tokens carry it as `aud`. */
	mcpResource: string;
	postLogoutUrl: URL;
}

const MIN_SECRET_LENGTH = 32;

type AuthEnvironment = Readonly<Record<string, string | undefined>>;

function required(name: string, value: string | undefined): string {
	const normalized = value?.trim();
	if (!normalized) throw new Error(`${name} is not set`);
	return normalized;
}

function absoluteUrl(name: string, value: string): URL {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new Error(`${name} must be an absolute URL`);
	}

	const isLoopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
	if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopback)) {
		throw new Error(`${name} must use HTTPS outside local development`);
	}
	if (url.username || url.password || url.search || url.hash) {
		throw new Error(`${name} must not contain credentials, a query, or a fragment`);
	}
	return url;
}

export function parseAuthSettings(source: AuthEnvironment): AuthSettings {
	const issuer = absoluteUrl('OIDC_ISSUER', required('OIDC_ISSUER', source.OIDC_ISSUER));
	const origin = absoluteUrl('ORIGIN', required('ORIGIN', source.ORIGIN));
	if (origin.pathname !== '/') throw new Error('ORIGIN must not contain a path');
	const secret = required('BETTER_AUTH_SECRET', source.BETTER_AUTH_SECRET);
	if (secret.length < MIN_SECRET_LENGTH) {
		throw new Error(`BETTER_AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
	}

	return {
		issuer,
		clientId: required('OIDC_CLIENT_ID', source.OIDC_CLIENT_ID),
		clientSecret: required('OIDC_CLIENT_SECRET', source.OIDC_CLIENT_SECRET),
		origin,
		secret,
		mcpResource: new URL('/mcp', origin).href,
		postLogoutUrl: new URL('/auth/logged-out', origin)
	};
}

export function getAuthSettings(): AuthSettings {
	return parseAuthSettings({
		BETTER_AUTH_SECRET,
		OIDC_CLIENT_ID,
		OIDC_CLIENT_SECRET,
		OIDC_ISSUER,
		ORIGIN
	});
}
