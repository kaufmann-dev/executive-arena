import { describe, expect, it } from 'vitest';
import { withInferredApplicationType } from './oauth-registration';

describe('withInferredApplicationType', () => {
	it.each(['http://localhost:3334/callback', 'http://127.0.0.1:8765/cb', 'http://[::1]:9/cb'])(
		'treats the loopback-only redirect %s as a native app',
		(uri) => {
			expect(withInferredApplicationType({ redirect_uris: [uri] }).application_type).toBe('native');
		}
	);

	it('treats several loopback redirects as a native app', () => {
		const body = { redirect_uris: ['http://localhost:1/cb', 'http://127.0.0.1:2/cb'] };
		expect(withInferredApplicationType(body).application_type).toBe('native');
	});

	it('keeps web, explicit, mixed, empty, non-HTTP, and malformed registrations unchanged', () => {
		const unchanged: Record<string, unknown>[] = [
			{ redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] },
			{ redirect_uris: ['http://localhost:1/cb'], application_type: 'web' },
			{ redirect_uris: ['http://localhost:1/cb', 'https://example.com/cb'] },
			{ redirect_uris: [] },
			{ redirect_uris: ['https://localhost/cb'] },
			{ redirect_uris: ['not a url'] },
			{ redirect_uris: 'http://localhost:1/cb' },
			{}
		];
		for (const body of unchanged) expect(withInferredApplicationType(body)).toBe(body);
	});
});
