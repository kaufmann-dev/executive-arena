import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { requireMcpAuth } from '@better-auth/mcp';
import type { RequestHandler } from './$types';
import { MCP_SCOPES } from '#lib/mcp-scopes.js';
import { auth } from '#lib/server/auth/auth.js';
import { getAuthSettings } from '#lib/server/auth/settings.js';
import { requiredToolScopes } from '#lib/server/mcp/scopes.js';
import { createExecutiveArenaMcpServer } from '#lib/server/mcp/server.js';

export const _MAX_MCP_REQUEST_BYTES = 2_000_000;

/** Scopes advertised in challenges, so clients request tool access and a refresh token at once. */
const CHALLENGE_SCOPES = [...Object.keys(MCP_SCOPES), 'offline_access'];

type AccessTokenClaims = Parameters<Parameters<typeof requireMcpAuth>[1]>[1];

/**
 * Tokens are verified (signature, issuer, `/mcp` audience, expiry) before any tool runs. Missing or
 * invalid tokens get a 401 pointing at the protected resource metadata; tokens lacking a called
 * tool's scope get a 403 `insufficient_scope` challenge so the client can step up.
 */
export const POST: RequestHandler = async ({ request }) => {
	const rejected = validateRequestOrigin(request);
	if (rejected) return rejected;

	let parsedBody: unknown;
	try {
		parsedBody = await _readLimitedJsonBody(request, _MAX_MCP_REQUEST_BYTES);
	} catch (cause) {
		if (cause instanceof RequestTooLargeError) {
			return jsonRpcError(413, -32_000, 'MCP request exceeds the 2 MB limit');
		}
		return jsonRpcError(400, -32_700, 'MCP request body must be valid JSON');
	}

	return requireMcpAuth(auth, (verified, claims) => serve(verified, claims, parsedBody), {
		resource: getAuthSettings().mcpResource,
		requiredScopes: requiredToolScopes(parsedBody),
		challengeScopes: CHALLENGE_SCOPES
	})(request);
};

async function serve(
	request: Request,
	claims: AccessTokenClaims,
	parsedBody: unknown
): Promise<Response> {
	const scopes = new Set(typeof claims.scope === 'string' ? claims.scope.split(' ') : []);
	const clientId = typeof claims.azp === 'string' ? claims.azp : String(claims.client_id ?? '');
	const userId = typeof claims.sub === 'string' ? claims.sub : '';
	if (!clientId || !userId) return jsonRpcError(401, -32_001, 'Unauthorized');

	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: false
	});
	const server = createExecutiveArenaMcpServer({ userId, clientId }, scopes);
	await server.connect(transport);
	try {
		const response = await transport.handleRequest(request, { parsedBody });
		if (response.body && response.headers.get('content-type')?.startsWith('text/event-stream')) {
			return _closeServerAfterStream(response, () => server.close());
		}
		await server.close();
		return response;
	} catch (cause) {
		await server.close();
		throw cause;
	}
}

/** The endpoint is stateless and POST-only; there is no server-to-client stream or session. */
const methodNotAllowed: RequestHandler = () =>
	new Response(null, { status: 405, headers: { allow: 'POST', 'cache-control': 'no-store' } });
export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;

export async function _readLimitedJsonBody(request: Request, limit: number): Promise<unknown> {
	const declaredLength = request.headers.get('content-length');
	if (
		declaredLength !== null &&
		(!/^\d+$/.test(declaredLength) || Number(declaredLength) > limit)
	) {
		throw new RequestTooLargeError();
	}
	if (!request.body) throw new SyntaxError('Missing request body');

	const chunks: Uint8Array[] = [];
	let byteLength = 0;
	const reader = request.body.getReader();
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			byteLength += value.byteLength;
			if (byteLength > limit) {
				await reader.cancel();
				throw new RequestTooLargeError();
			}
			chunks.push(value);
		}
	} finally {
		reader.releaseLock();
	}

	const body = new Uint8Array(byteLength);
	let offset = 0;
	for (const chunk of chunks) {
		body.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return JSON.parse(new TextDecoder().decode(body)) as unknown;
}

function validateRequestOrigin(request: Request): Response | null {
	const expected = getAuthSettings().origin;
	const host = request.headers.get('host') ?? new URL(request.url).host;
	if (host !== expected.host) return jsonRpcError(403, -32_003, 'Forbidden host');
	const origin = request.headers.get('origin');
	if (origin && origin !== expected.origin) return jsonRpcError(403, -32_003, 'Forbidden origin');
	return null;
}

function jsonRpcError(
	status: number,
	code: number,
	message: string,
	headers: Record<string, string> = {}
): Response {
	return Response.json(
		{ jsonrpc: '2.0', error: { code, message }, id: null },
		{ status, headers: { 'cache-control': 'no-store', ...headers } }
	);
}

class RequestTooLargeError extends Error {}

export function _closeServerAfterStream(response: Response, close: () => Promise<void>): Response {
	const reader = response.body!.getReader();
	let closed = false;
	const closeOnce = async () => {
		if (closed) return;
		closed = true;
		await close();
	};
	const body = new ReadableStream<Uint8Array>({
		async pull(controller) {
			try {
				const chunk = await reader.read();
				if (chunk.done) {
					controller.close();
					await closeOnce();
				} else {
					controller.enqueue(chunk.value);
				}
			} catch (cause) {
				controller.error(cause);
				await closeOnce();
			}
		},
		async cancel(reason) {
			await reader.cancel(reason);
			await closeOnce();
		}
	});
	return new Response(body, {
		status: response.status,
		statusText: response.statusText,
		headers: response.headers
	});
}
