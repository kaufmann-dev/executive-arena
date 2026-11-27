<script lang="ts" module>
	function formatDate(value: Date | string): string {
		return new Intl.DateTimeFormat('en-US', {
			dateStyle: 'medium',
			timeStyle: 'short'
		}).format(new Date(value));
	}
</script>

<script lang="ts">
	import { CheckCircle2, ShieldAlert } from '@lucide/svelte';
	import { enhance } from '$app/forms';
	import CopyField from '#lib/components/copy-field.svelte';
	import { isMcpScope, MCP_SCOPES } from '#lib/mcp-scopes.js';

	const SERVER_NAME = 'executive-arena';

	let { data, form } = $props();
	let revoking = $state<string | null>(null);

	const claudeCode = $derived(
		`claude mcp add -s user --transport http ${SERVER_NAME} ${data.mcpUrl}`
	);
	const codex = $derived(`codex mcp add ${SERVER_NAME} --url ${data.mcpUrl}`);

	const toolScopes = (scopes: string[]) => scopes.filter(isMcpScope);
</script>

<svelte:head><title>MCP · Executive Arena</title></svelte:head>

<section class="page-heading">
	<div>
		<p class="eyebrow">Agent access</p>
		<h1>MCP server</h1>
		<p class="lede">
			Add this URL as a remote MCP server (Streamable HTTP). The app opens a browser window where
			you sign in with Pocket ID and approve its access. No API key is needed.
		</p>
	</div>
</section>

<section class="panel connect" aria-labelledby="connect-heading">
	<h2 id="connect-heading">Connect an app</h2>
	<CopyField value={data.mcpUrl} label="MCP URL" />
	<dl>
		<div>
			<dt>Claude Code</dt>
			<dd>
				<CopyField value={claudeCode} label="Claude Code command" />
				<p>Then run <code>/mcp</code> and choose Authenticate.</p>
			</dd>
		</div>
		<div>
			<dt>Codex</dt>
			<dd>
				<CopyField value={codex} label="Codex command" />
				<p>Then run <code>codex mcp login {SERVER_NAME}</code> to sign in.</p>
			</dd>
		</div>
		<div>
			<dt>Claude (web and desktop)</dt>
			<dd>
				<p>Settings → Connectors → Add custom connector, then paste the MCP URL.</p>
			</dd>
		</div>
		<div>
			<dt>ChatGPT</dt>
			<dd>
				<p>
					Settings → Apps &amp; Connectors → Advanced settings → enable Developer mode, then create
					a connector with the MCP URL and OAuth authentication.
				</p>
			</dd>
		</div>
	</dl>
</section>

<section class="panel apps" aria-labelledby="apps-heading">
	<header>
		<h2 id="apps-heading">Connected apps</h2>
		<p>
			Revoking stops the app from refreshing its access; any token it already holds expires within
			15 minutes.
		</p>
	</header>

	{#if form?.revoked}
		<p class="notice success" role="status">
			<CheckCircle2 size={17} aria-hidden="true" /> Access revoked. The app must be authorized again.
		</p>
	{/if}
	{#if form?.message}
		<p class="notice error" role="alert">
			<ShieldAlert size={17} aria-hidden="true" />
			{form.message}
		</p>
	{/if}

	{#if data.apps.length === 0}
		<div class="empty-state">
			<h3>No apps connected yet</h3>
			<p>Use the steps above to connect an AI app; it appears here after you approve it.</p>
		</div>
	{:else}
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th>App</th>
						<th>Access</th>
						<th>Authorized</th>
						<th><span class="sr-only">Action</span></th>
					</tr>
				</thead>
				<tbody>
					{#each data.apps as app (app.clientId)}
						<tr>
							<td data-label="App">
								<strong>{app.name}</strong>
								{#if app.uri}<span class="client-uri">{app.uri}</span>{/if}
							</td>
							<td data-label="Access">
								<ul class="scopes">
									{#each toolScopes(app.scopes) as scope (scope)}
										<li><code>{scope}</code> {MCP_SCOPES[scope]}</li>
									{:else}
										<li>No tool access</li>
									{/each}
								</ul>
							</td>
							<td data-label="Authorized">{formatDate(app.authorizedAt)}</td>
							<td class="action" data-label="Action">
								<form
									method="POST"
									action="?/revoke"
									use:enhance={({ cancel }) => {
										if (
											revoking !== null ||
											!confirm(
												`Revoke ${app.name}? It loses access within 15 minutes and must be authorized again to use the MCP server.`
											)
										) {
											cancel();
											return;
										}
										revoking = app.clientId;
										return async ({ update }) => {
											await update();
											revoking = null;
										};
									}}
								>
									<input type="hidden" name="clientId" value={app.clientId} />
									<button class="danger-button" type="submit" disabled={revoking !== null}>
										{revoking === app.clientId ? 'Revoking…' : 'Revoke'}
									</button>
								</form>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>

<style>
	.panel {
		margin-bottom: 1rem;
	}

	h2 {
		margin-bottom: 0.35rem;
		font-size: 1.05rem;
		font-weight: 700;
	}

	.connect {
		display: grid;
		gap: 1rem;
		padding: 1.25rem;
	}

	dl {
		display: grid;
		gap: 1.1rem;
		margin: 0.25rem 0 0;
	}

	dt {
		margin-bottom: 0.4rem;
		font-size: 0.86rem;
		font-weight: 750;
	}

	dd {
		display: grid;
		gap: 0.45rem;
		min-width: 0;
		margin: 0;
	}

	dd p,
	.apps header p {
		margin: 0;
		color: var(--muted);
		font-size: 0.8rem;
		line-height: 1.55;
	}

	code {
		font-size: 0.76rem;
	}

	.apps {
		min-width: 0;
		overflow: hidden;
	}

	.apps header {
		padding: 1.25rem 1.25rem 1rem;
		border-bottom: 1px solid var(--line);
	}

	.notice {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		margin: 1rem 1.25rem 0;
		padding: 0.85rem 1rem;
		border-radius: 7px;
		font-size: 0.82rem;
		font-weight: 700;
	}

	.notice.success {
		color: #09533c;
		background: var(--accent-pale);
	}

	.notice.error {
		color: #7f312d;
		background: #f7e3e1;
	}

	.empty-state h3 {
		margin-bottom: 0.45rem;
		font-size: 1.2rem;
		font-weight: 600;
	}

	.table-wrap {
		width: 100%;
		max-width: 100%;
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th,
	td {
		padding: 0.8rem 1rem;
		border-bottom: 1px solid #e9e9e9;
		text-align: left;
		vertical-align: top;
	}

	th {
		color: var(--muted);
		background: #f7f7f7;
		font-size: 0.65rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		white-space: nowrap;
	}

	td {
		color: #555555;
		font-size: 0.78rem;
	}

	td strong {
		display: block;
		max-width: 22rem;
		overflow-wrap: anywhere;
		color: var(--ink);
	}

	.client-uri {
		display: block;
		max-width: 22rem;
		margin-top: 0.15rem;
		overflow-wrap: anywhere;
		color: var(--muted);
		font-size: 0.72rem;
	}

	.scopes {
		display: grid;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
		line-height: 1.45;
	}

	.action {
		text-align: right;
		white-space: nowrap;
	}

	.danger-button:disabled {
		cursor: progress;
		opacity: 0.7;
	}

	@media (max-width: 580px) {
		.apps,
		.table-wrap {
			overflow: visible;
		}

		table,
		tbody {
			display: block;
			width: 100%;
		}

		thead {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}

		tbody tr {
			display: grid;
			gap: 0.85rem;
			padding: 1rem 1.25rem;
			border-bottom: 1px solid #e9e9e9;
		}

		td {
			display: block;
			min-width: 0;
			padding: 0;
			border: 0;
		}

		td::before {
			display: block;
			margin-bottom: 0.2rem;
			color: var(--muted);
			font-size: 0.62rem;
			font-weight: 800;
			letter-spacing: 0.06em;
			text-transform: uppercase;
			content: attr(data-label);
		}

		.action {
			text-align: left;
		}

		.action::before {
			display: none;
		}
	}
</style>
