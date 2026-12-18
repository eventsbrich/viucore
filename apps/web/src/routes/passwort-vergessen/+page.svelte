<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	let { form }: PageProps = $props();
	let who = $state('');
</script>

<svelte:head><title>{tr('Passwort vergessen – ViuCore')}</title></svelte:head>

<main class="grid min-h-screen place-items-center px-4" style="background: linear-gradient(180deg,#0A1130,#18193F 50%,#33244D)">
	<div class="flex w-full max-w-sm flex-col gap-4 rounded-3xl border border-white/10 bg-[#12102a]/85 p-7">
		<h1 class="text-2xl font-semibold">{tr('Passwort vergessen')}</h1>
		{#if form && 'sent' in form}
			<p role="status" class="rounded-xl bg-mint/10 px-3 py-2 text-mint">{tr('Wenn es das Konto mit E-Mail-Adresse gibt, ist jetzt ein Link unterwegs. Er gilt eine Stunde.')}</p>
			<a href="/login" class="text-center text-sm text-glow underline">{tr('Zurück zur Anmeldung')}</a>
		{:else}
			<p class="text-sm text-muted">{tr('Du bekommst einen Link, mit dem du ein neues Passwort festlegst. Das geht nur, wenn im Konto eine E-Mail-Adresse hinterlegt ist.')}</p>
			{#if form?.error}<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-red-100">{tr(form.error ?? '')}</p>{/if}
			<form method="POST" use:enhance class="flex flex-col gap-4">
				<label class="flex flex-col gap-1.5">
					<span class="text-sm font-medium">{tr('Benutzername oder E-Mail')}</span>
					<input name="who" bind:value={who} required autocomplete="username" class="rounded-xl border-white/15 bg-white/5 text-ink" />
				</label>
				<button class="h-12 rounded-2xl bg-glow font-semibold text-night">{tr('Link schicken')}</button>
			</form>
			<a href="/login" class="text-center text-sm text-muted hover:text-ink">{tr('Zurück zur Anmeldung')}</a>
		{/if}
	</div>
</main>
