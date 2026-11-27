import { describe, expect, it, vi } from 'vitest';

const requireMcpAuth = vi.hoisted(() => vi.fn());
const createExecutiveArenaMcpServer = vi.hoisted(() => vi.fn());

vi.mock('@better-auth/mcp', () => ({ requireMcpAuth }));
vi.mock('#lib/server/auth/auth.js', () => ({ auth: {} }));
vi.mock('#lib/server/auth/settings.js', () => ({
	getAuthSettings: () => ({
		origin: new URL('https://executives.example.com'),
		mcpResource: 'https://executives.example.com/mcp'
	})
}));
vi.mock('#lib/server/mcp/server.js', () => ({ createExecutiveArenaMcpServer }));

import {
	_closeServerAfterStream,
	DELETE,
	GET,
	_MAX_MCP_REQUEST_BYTES,
	_readLimitedJsonBody,
	POST
} from './+server';

function mcpPost(body: unknown, headers: Record<string, string> = {}) {
	return new Request('https://executives.example.com/mcp', {
		method: 'POST',
		headers: { host: 'executives.example.com', 'content-type': 'application/json', ...headers },
		body: typeof body === 'string' ? body : JSON.stringify(body)
	});
}

function toolCall(name: string, id = 1) {
	return { jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: {} } };
}

/** Simulates the verifier rejecting every token, as for a request without credentials. */
function rejectAllTokens() {
	requireMcpAuth.mockImplementation(
		() => async () =>
			new Response(null, {
				status: 401,
				headers: {
					'www-authenticate':
						'Bearer resource_metadata="https://executives.example.com/.well-known/oauth-protected-resource/mcp"'
				}
			})
	);
}

describe('hosted MCP HTTP boundary', () => {
	it('verifies tokens for the canonical resource and advertises tool and refresh scopes', async () => {
		rejectAllTokens();
		const response = await POST(eventFor(mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/list' })));

		expect(response.status).toBe(401);
		expect(response.headers.get('location')).toBeNull();
		const options = requireMcpAuth.mock.lastCall?.[2];
		expect(options).toMatchObject({
			resource: 'https://executives.example.com/mcp',
			requiredScopes: []
		});
		expect(options.challengeScopes).toEqual(
			expect.arrayContaining(['research:read', 'research:write', 'cohort:manage', 'offline_access'])
		);
	});

	it('requires the scope of every tool called in a message or batch', async () => {
		rejectAllTokens();
		await POST(eventFor(mcpPost(toolCall('publish_executive_profile'))));
		expect(requireMcpAuth.mock.lastCall?.[2].requiredScopes).toEqual(['research:write']);

		await POST(
			eventFor(
				mcpPost([toolCall('list_companies', 1), toolCall('freeze_cohort', 2), toolCall('x', 3)])
			)
		);
		expect(requireMcpAuth.mock.lastCall?.[2].requiredScopes).toEqual([
			'cohort:manage',
			'research:read'
		]);
	});

	it('builds the tool server from the verified user, client, and scopes', async () => {
		const server = {
			connect: vi.fn(async () => undefined),
			close: vi.fn(async () => undefined)
		};
		createExecutiveArenaMcpServer.mockReturnValue(server);
		requireMcpAuth.mockImplementation(
			(_auth, handler) => (request: Request) =>
				handler(request, { sub: 'user-1', azp: 'client-1', scope: 'openid research:read' })
		);

		await POST(eventFor(mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/list' })));

		expect(createExecutiveArenaMcpServer).toHaveBeenCalledWith(
			{ userId: 'user-1', clientId: 'client-1' },
			new Set(['openid', 'research:read'])
		);
		expect(server.close).toHaveBeenCalled();
	});

	it('rejects verified claims without a subject or client', async () => {
		createExecutiveArenaMcpServer.mockClear();
		requireMcpAuth.mockImplementation(
			(_auth, handler) => (request: Request) => handler(request, { scope: 'research:read' })
		);

		const response = await POST(eventFor(mcpPost({ jsonrpc: '2.0', id: 1, method: 'tools/list' })));

		expect(response.status).toBe(401);
		expect(createExecutiveArenaMcpServer).not.toHaveBeenCalled();
	});

	it.each([
		['GET', GET],
		['DELETE', DELETE]
	])('rejects unsupported %s requests on the stateless endpoint', async (method, handler) => {
		const response = await handler(
			eventFor(new Request('https://executives.example.com/mcp', { method }))
		);

		expect(response.status).toBe(405);
		expect(response.headers.get('allow')).toBe('POST');
	});

	it('rejects an unexpected host or malformed JSON before verifying credentials', async () => {
		requireMcpAuth.mockClear();
		const wrongHost = await POST(
			eventFor(
				new Request('https://attacker.example/mcp', {
					method: 'POST',
					headers: { host: 'attacker.example' },
					body: '{}'
				})
			)
		);
		const malformed = await POST(eventFor(mcpPost('{')));

		expect(wrongHost.status).toBe(403);
		expect(malformed.status).toBe(400);
		expect(requireMcpAuth).not.toHaveBeenCalled();
	});

	it('parses bounded JSON and rejects declared or streamed oversized bodies', async () => {
		await expect(
			_readLimitedJsonBody(
				new Request('https://executives.example.com/mcp', {
					method: 'POST',
					body: '{"ok":true}'
				}),
				20
			)
		).resolves.toEqual({ ok: true });

		await expect(
			_readLimitedJsonBody(
				new Request('https://executives.example.com/mcp', {
					method: 'POST',
					headers: { 'content-length': String(_MAX_MCP_REQUEST_BYTES + 1) },
					body: '{}'
				}),
				_MAX_MCP_REQUEST_BYTES
			)
		).rejects.toThrow();

		await expect(
			_readLimitedJsonBody(
				new Request('https://executives.example.com/mcp', {
					method: 'POST',
					body: '123456'
				}),
				5
			)
		).rejects.toThrow();
	});

	it('keeps an SSE request alive until its response stream closes', async () => {
		const close = vi.fn(async () => undefined);
		const response = _closeServerAfterStream(
			new Response(
				new ReadableStream({
					start(controller) {
						controller.enqueue(new TextEncoder().encode('event: message\ndata: {}\n\n'));
						controller.close();
					}
				}),
				{ headers: { 'content-type': 'text/event-stream' } }
			),
			close
		);

		await expect(response.text()).resolves.toContain('event: message');
		expect(close).toHaveBeenCalledOnce();
	});
});

function eventFor(request: Request) {
	return { request } as Parameters<typeof POST>[0];
}
