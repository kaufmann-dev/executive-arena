<script lang="ts">
	import { Check, Clipboard } from '@lucide/svelte';
	import { copyTextWithFallback, type CopyMethod } from '#lib/copy-to-clipboard.js';

	let { value, label }: { value: string; label: string } = $props();
	let field = $state<HTMLInputElement>();
	let result = $state<CopyMethod | 'copying' | null>(null);

	async function copy() {
		if (!field) return;
		result = 'copying';
		result = await copyTextWithFallback(value, field);
	}

	const buttonLabel = $derived(
		result === 'copying'
			? 'Copying…'
			: result === 'manual'
				? 'Press Ctrl+C'
				: result
					? 'Copied'
					: 'Copy'
	);
</script>

<div class="copy-field">
	<input
		bind:this={field}
		aria-label={label}
		readonly
		spellcheck="false"
		{value}
		onclick={(event) => event.currentTarget.select()}
	/>
	<button
		class="secondary-button"
		type="button"
		aria-label={`Copy ${label}`}
		disabled={result === 'copying'}
		onclick={copy}
	>
		{#if result === 'clipboard' || result === 'fallback'}
			<Check size={15} aria-hidden="true" />
		{:else}
			<Clipboard size={15} aria-hidden="true" />
		{/if}
		{buttonLabel}
	</button>
	<span class="sr-only" aria-live="polite">
		{#if result === 'manual'}
			Automatic copying was blocked. The text is selected; press Ctrl+C or ⌘C.
		{:else if result === 'clipboard' || result === 'fallback'}
			{label} copied.
		{/if}
	</span>
</div>

<style>
	.copy-field {
		display: flex;
		min-width: 0;
		gap: 0.5rem;
	}

	input {
		flex: 1;
		min-width: 0;
		min-height: 42px;
		padding: 0 0.75rem;
		overflow-x: auto;
		border: 1px solid #d8d8d8;
		border-radius: 6px;
		background: #fafafa;
		color: var(--ink);
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		font-size: 0.76rem;
		text-overflow: clip;
	}

	input:focus {
		border-color: var(--accent-ink);
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent-ink) 10%, transparent);
		outline: 0;
	}

	button {
		flex: none;
		min-width: 6.5rem;
	}
</style>
