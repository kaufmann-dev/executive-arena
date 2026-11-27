import { describe, expect, test } from 'vitest';
import { decideRouteAccess } from './access-policy';

describe('global authentication route policy', () => {
	test.each(['/auth/login', '/auth/logged-out'])(
		'allows the exact public route %s without a session',
		(pathname) => {
			expect(decideRouteAccess(pathname, false)).toEqual({ action: 'allow' });
		}
	);

	test.each([
		'/',
		'/compare',
		'/leaderboard',
		'/admin/coverage',
		'/admin/mcp',
		'/consent',
		'/media/portraits/id'
	])('redirects unauthenticated access to protected route %s', (pathname) => {
		expect(decideRouteAccess(pathname, false)).toEqual({
			action: 'redirect',
			location: '/auth/login'
		});
	});

	test('returns an API-style unauthorized decision for the activity endpoint', () => {
		expect(decideRouteAccess('/auth/activity', false)).toEqual({ action: 'unauthorized' });
	});

	test('allows the exact MCP route to perform bearer authentication without an OIDC redirect', () => {
		expect(decideRouteAccess('/mcp', false)).toEqual({ action: 'allow' });
		expect(decideRouteAccess('/mcp/extra', false)).toEqual({
			action: 'redirect',
			location: '/auth/login'
		});
	});

	test('lets OAuth discovery and Better Auth endpoints answer without a browser session', () => {
		for (const pathname of [
			'/.well-known/oauth-authorization-server',
			'/.well-known/oauth-protected-resource/mcp',
			'/api/auth/oauth2/token',
			'/api/auth/oauth2/register',
			'/api/auth/sign-in/social'
		]) {
			expect(decideRouteAccess(pathname, false)).toEqual({ action: 'allow' });
		}
	});

	test('does not make public-route prefixes public', () => {
		for (const pathname of [
			'/auth/login/extra',
			'/auth/logged-out/extra',
			'/api/auth',
			'/apiauth/x'
		]) {
			expect(decideRouteAccess(pathname, false)).toEqual({
				action: 'redirect',
				location: '/auth/login'
			});
		}
	});

	test.each([
		'/',
		'/compare',
		'/leaderboard',
		'/admin/coverage',
		'/media/portraits/id',
		'/auth/activity',
		'/auth/logout',
		'/auth/login',
		'/auth/logged-out',
		'/consent',
		'/mcp'
	])('allows authenticated access to %s', (pathname) => {
		expect(decideRouteAccess(pathname, true)).toEqual({ action: 'allow' });
	});
});
