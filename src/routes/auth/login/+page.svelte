<script lang="ts">
	import { authClient } from '#lib/auth-client.js';
	import AuthScreen from '#lib/components/auth-screen.svelte';

	let { data } = $props();
	let pending = $state(false);
	let error = $state<string | null>(null);

	async function signIn() {
		pending = true;
		error = null;
		const result = await authClient.signIn.social({
			provider: 'pocket-id',
			callbackURL: '/',
			errorCallbackURL: '/auth/login?error=1'
		});
		if (result.error) {
			error = result.error.message ?? 'Sign-in could not start. Try again.';
			pending = false;
		}
	}
</script>

<svelte:head>
	<title>Sign in · Executive Arena</title>
	<meta
		name="description"
		content="Sign in to the private Executive Arena leadership-ranking experiment."
	/>
</svelte:head>

<AuthScreen
	eyebrow="Private experiment"
	title={data.oauthRequest ? 'Connect your AI app' : 'Welcome to Executive Arena'}
	description={data.oauthRequest
		? 'Sign in through Pocket ID, then review the access your AI app is requesting.'
		: 'Sign in through Pocket ID to compare company leadership, review rankings, and manage research coverage.'}
	action={{ onclick: signIn }}
	actionLabel="Sign in with Pocket ID"
	{pending}
	error={error ??
		(data.failed ? 'Pocket ID did not complete the sign-in. Start a new attempt.' : null)}
	showComplianceLinks
/>
