export type RouteAccessDecision =
	| { action: 'allow' }
	| { action: 'redirect'; location: '/auth/login' }
	| { action: 'unauthorized' };

const PUBLIC_ROUTES = new Set(['/auth/login', '/auth/logged-out']);
/** The MCP endpoint verifies OAuth access tokens itself and answers with RFC 9728 challenges. */
const MACHINE_AUTH_ROUTES = new Set(['/mcp']);
/** Better Auth serves sign-in, the OAuth authorization server, and discovery under these prefixes. */
const AUTH_SERVER_PREFIXES = ['/api/auth/', '/.well-known/'];

export function decideRouteAccess(pathname: string, hasSession: boolean): RouteAccessDecision {
	if (pathname === '/auth/activity' && !hasSession) return { action: 'unauthorized' };
	if (MACHINE_AUTH_ROUTES.has(pathname)) return { action: 'allow' };
	if (AUTH_SERVER_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
		return { action: 'allow' };
	}
	if (!PUBLIC_ROUTES.has(pathname) && !hasSession) {
		return { action: 'redirect', location: '/auth/login' };
	}
	return { action: 'allow' };
}
