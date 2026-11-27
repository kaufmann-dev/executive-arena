import { describe, expect, it } from 'vitest';
import { requiredToolScopes } from './scopes';

describe('requiredToolScopes', () => {
	it('requires nothing for discovery and protocol messages', () => {
		expect(requiredToolScopes({ method: 'initialize' })).toEqual([]);
		expect(requiredToolScopes({ method: 'tools/list' })).toEqual([]);
		expect(requiredToolScopes(null)).toEqual([]);
	});

	it('collects the sorted, de-duplicated scopes of every tool call in a batch', () => {
		const call = (name: unknown) => ({ method: 'tools/call', params: { name } });
		expect(
			requiredToolScopes([
				call('publish_executive_profile'),
				call('claim_companies'),
				call('sync_massive_universe'),
				call('get_cohort_status'),
				call('unknown_tool'),
				call(42)
			])
		).toEqual(['cohort:manage', 'research:read', 'research:write']);
	});
});
