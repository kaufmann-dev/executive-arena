import { describe, expect, test } from 'vitest';
import {
	isTrustedActivityRequest,
	SESSION_ABSOLUTE_MS,
	SESSION_IDLE_MS,
	sessionExpiresAt,
	USER_ACTIVITY_HEADER,
	USER_ACTIVITY_HEADER_VALUE
} from './session-policy';

const START = new Date('2026-07-20T08:00:00.000Z');
const ORIGIN = 'https://executives.example.com';

describe('application session expiry policy', () => {
	test('starts at the idle deadline after sign-in', () => {
		expect(sessionExpiresAt(START, START)).toEqual(new Date(START.getTime() + SESSION_IDLE_MS));
	});

	test('slides the idle deadline with explicit activity', () => {
		const activeAt = new Date(START.getTime() + SESSION_IDLE_MS - 1);
		expect(sessionExpiresAt(START, activeAt)).toEqual(
			new Date(activeAt.getTime() + SESSION_IDLE_MS)
		);
	});

	test('never extends past the fixed seven-day absolute lifetime', () => {
		const activeAt = new Date(START.getTime() + SESSION_ABSOLUTE_MS - 60_000);
		expect(sessionExpiresAt(START, activeAt)).toEqual(
			new Date(START.getTime() + SESSION_ABSOLUTE_MS)
		);
	});
});

describe('explicit authenticated user activity signal', () => {
	function activityRequest(headers: Record<string, string> = {}): Request {
		return new Request(`${ORIGIN}/auth/activity`, {
			method: 'POST',
			headers: {
				origin: ORIGIN,
				'sec-fetch-site': 'same-origin',
				[USER_ACTIVITY_HEADER]: USER_ACTIVITY_HEADER_VALUE,
				...headers
			}
		});
	}

	test('accepts the explicit same-origin activity POST', () => {
		const request = activityRequest();

		expect(isTrustedActivityRequest(request, new URL(request.url), ORIGIN)).toBe(true);
	});

	test('allows clients that omit Sec-Fetch-Site only when all explicit checks pass', () => {
		const request = new Request(`${ORIGIN}/auth/activity`, {
			method: 'POST',
			headers: {
				origin: ORIGIN,
				[USER_ACTIVITY_HEADER]: USER_ACTIVITY_HEADER_VALUE
			}
		});

		expect(isTrustedActivityRequest(request, new URL(request.url), ORIGIN)).toBe(true);
	});

	test('rejects passive requests and arbitrary authenticated mutations', () => {
		const requests = [
			new Request(`${ORIGIN}/`, { method: 'HEAD' }),
			new Request(`${ORIGIN}/api/search?q=bank`),
			new Request(`${ORIGIN}/leaderboard`, {
				headers: {
					accept: 'text/html',
					'sec-fetch-dest': 'document',
					'sec-fetch-mode': 'navigate'
				}
			}),
			new Request(`${ORIGIN}/compare`, {
				method: 'POST',
				headers: { origin: ORIGIN }
			})
		];

		for (const request of requests) {
			expect(isTrustedActivityRequest(request, new URL(request.url), ORIGIN)).toBe(false);
		}
	});

	test('rejects a wrong path, method, marker, origin, or fetch site', () => {
		const wrongPath = new Request(`${ORIGIN}/auth/activity/`, activityRequest());
		const wrongMethod = new Request(`${ORIGIN}/auth/activity`, {
			method: 'PUT',
			headers: activityRequest().headers
		});
		const wrongMarker = activityRequest({ [USER_ACTIVITY_HEADER]: 'false' });
		const wrongOrigin = activityRequest({ origin: 'https://attacker.example.com' });
		const wrongFetchSite = activityRequest({ 'sec-fetch-site': 'cross-site' });

		for (const request of [wrongPath, wrongMethod, wrongMarker, wrongOrigin, wrongFetchSite]) {
			expect(isTrustedActivityRequest(request, new URL(request.url), ORIGIN)).toBe(false);
		}
	});
});
