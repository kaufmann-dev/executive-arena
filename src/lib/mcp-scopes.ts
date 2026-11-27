/** OAuth scopes guarding the MCP tools, with the plain-language descriptions shown on consent. */
export const MCP_SCOPES = {
	'research:read': 'View research coverage, company profiles, and validate portrait candidates',
	'research:write': 'Claim companies for research and publish executive profiles to the live site',
	'cohort:manage': 'Sync the Massive company universe, exclude companies, and freeze the cohort'
} as const;

export type McpScope = keyof typeof MCP_SCOPES;

export function isMcpScope(scope: string): scope is McpScope {
	return Object.hasOwn(MCP_SCOPES, scope);
}
