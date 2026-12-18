<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
	let pw = $state('');
	let pw2 = $state('');
</script>

<svelte:head><title>{tr('Neues Passwort – ViuCore')}</title></svelte:head>

<main class="grid min-h-screen place-items-center px-4" style="background: linear-gradient(180deg,#0A1130,#18193F 50%,#33244D)">
	<div class="flex w-full max-w-sm flex-col gap-4 rounded-3xl border border-white/10 bg-[#12102a]/85 p-7">
		<h1 class="text-2xl font-semibold">{tr('Neues Passwort')}</h1>
		{#if !data.valid}
			<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-red-100">{tr('Der Link ist abgelaufen oder wurde schon benutzt.')}</p>
			<a href="/passwort-vergessen" class="text-center text-sm text-glow underline">{tr('Neuen Link anfordern')}</a>
		{:else}
			{#if form?.error}<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-red-100">{tr(form.error ?? '')}</p>{/if}
			<form method="POST" use:enhance={() => ({ update }) => update({ reset: false })} class="flex flex-col gap-4">
				<label class="flex flex-col gap-1.5">
					<span class="text-sm font-medium">{tr('Neues Passwort')}</span>
					<input name="pw" type="password" bind:value={pw} required minlength="8" autocomplete="new-password" class="rounded-xl border-white/15 bg-white/5 text-ink" />
				</label>
				<label class="flex flex-col gap-1.5">
					<span class="text-sm font-medium">{tr('Noch einmal')}</span>
					<input name="pw2" type="password" bind:value={pw2} required minlength="8" autocomplete="new-password" class="rounded-xl border-white/15 bg-white/5 text-ink" />
				</label>
				<button class="h-12 rounded-2xl bg-glow font-semibold text-night">{tr('Speichern')}</button>
			</form>
		{/if}
	</div>
</main>
