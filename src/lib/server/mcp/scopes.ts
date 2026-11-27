import type { McpScope } from '#lib/mcp-scopes.js';

/** Tokens only see and call the tools their scopes allow. */
export const TOOL_SCOPES: Record<string, McpScope> = {
	get_cohort_status: 'research:read',
	list_companies: 'research:read',
	get_company_profile: 'research:read',
	get_company_profiles: 'research:read',
	validate_portrait_candidate: 'research:read',
	validate_portrait_candidates: 'research:read',
	claim_companies: 'research:write',
	renew_company_claim: 'research:write',
	release_company_claim: 'research:write',
	publish_executive_profile: 'research:write',
	publish_executive_profiles: 'research:write',
	sync_massive_universe: 'cohort:manage',
	exclude_companies: 'cohort:manage',
	freeze_cohort: 'cohort:manage'
};

/** The verified user and OAuth client behind an MCP request. */
export interface McpActor {
	userId: string;
	clientId: string;
}

/** Scopes needed by the tool calls in a JSON-RPC message or batch. Unknown tools need none. */
export function requiredToolScopes(body: unknown): McpScope[] {
	const messages = Array.isArray(body) ? body : [body];
	const scopes = new Set<McpScope>();
	for (const message of messages) {
		if (!isRecord(message) || message.method !== 'tools/call') continue;
		const name = isRecord(message.params) ? message.params.name : undefined;
		const scope = typeof name === 'string' ? TOOL_SCOPES[name] : undefined;
		if (scope) scopes.add(scope);
	}
	return [...scopes].sort();
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}
