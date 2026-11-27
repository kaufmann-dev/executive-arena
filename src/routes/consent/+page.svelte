<script lang="ts">
	import { LoaderCircle, ShieldAlert, ShieldCheck } from '@lucide/svelte';
	import { resolve } from '$app/paths';
	import { authClient } from '#lib/auth-client.js';

	let { data } = $props();
	let pending = $state<'accept' | 'deny' | null>(null);
	let error = $state<string | null>(null);

	async function decide(accept: boolean) {
		pending = accept ? 'accept' : 'deny';
		error = null;
		const result = await authClient.oauth2.consent({ accept });
		if (result.error || !result.data?.url) {
			error =
				result.error?.message ?? 'The authorization request expired. Start again from the app.';
			pending = null;
			return;
		}
		window.location.assign(result.data.url);
	}
</script>

<svelte:head><title>Authorize {data.client.name} · Executive Arena</title></svelte:head>

<section class="panel consent">
	<p class="eyebrow"><ShieldCheck size={15} aria-hidden="true" /> MCP authorization</p>
	<h1>Allow {data.client.name} to access Executive Arena?</h1>
	{#if data.client.uri}
		<p class="client-uri">{data.client.uri}</p>
	{/if}
	{#if data.client.redirectHosts.length}
		<p class="muted">You will be returned to {data.client.redirectHosts.join(', ')}.</p>
	{/if}

	<h2>It will be able to:</h2>
	<ul>
		{#each data.scopes as item (item.scope)}
			<li>{item.description}</li>
		{/each}
	</ul>

	{#if error}
		<p class="consent-error" role="alert"><ShieldAlert size={16} aria-hidden="true" />{error}</p>
	{/if}

	<div class="actions">
		<button
			class="secondary-button"
			type="button"
			disabled={pending !== null}
			onclick={() => decide(false)}
		>
			{#if pending === 'deny'}<LoaderCircle class="spin" size={16} aria-label="Denying" />{/if}
			Deny
		</button>
		<button
			class="primary-button"
			type="button"
			disabled={pending !== null}
			onclick={() => decide(true)}
		>
			{#if pending === 'accept'}<LoaderCircle class="spin" size={16} aria-label="Allowing" />{/if}
			Allow
		</button>
	</div>
	<p class="muted small">
		You can review or revoke this access at any time under
		<a href={resolve('admin/mcp')}>MCP</a> → Connected apps.
	</p>
</section>

<style>
	.consent {
		max-width: 560px;
		margin: clamp(0rem, 6vw, 3rem) auto 0;
		padding: clamp(1.25rem, 5vw, 2rem);
	}

	.eyebrow {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}

	h1 {
		margin-bottom: 0.75rem;
		font-size: clamp(1.6rem, 5vw, 2.1rem);
		line-height: 1.12;
		overflow-wrap: anywhere;
	}

	h2 {
		margin: 1.5rem 0 0.5rem;
		font-size: 0.95rem;
		font-weight: 700;
	}

	ul {
		display: grid;
		gap: 0.4rem;
		margin: 0;
		padding-left: 1.2rem;
		line-height: 1.5;
	}

	.client-uri,
	.muted {
		color: var(--muted);
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}

	.client-uri {
		margin-bottom: 0.35rem;
	}

	.small {
		margin: 1.25rem 0 0;
		font-size: 0.78rem;
	}

	.consent-error {
		display: flex;
		align-items: flex-start;
		gap: 0.45rem;
		margin: 1.25rem 0 0;
		color: var(--danger);
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0.75rem;
		margin-top: 1.5rem;
	}

	.actions button {
		min-width: 7rem;
	}

	.actions button:disabled {
		cursor: progress;
		opacity: 0.75;
	}

	.actions :global(.spin) {
		animation: spin 0.9s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
