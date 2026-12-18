<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, FIELD, BTN, BTN_PRIMARY, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	let clientId = $state(untrack(() => data.cfg.clientId));
	let secret = $state('');
	let busy = $state('');
	let kopiert = $state(false);
	const run = (name: string) => () => {
		busy = name;
		return ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => update({ reset: false }).finally(() => (busy = ''));
	};
	let m = $derived((form as { ok?: string; error?: string } | null) ?? (data.fehler ? { error: data.fehler } : data.meldung ? { ok: data.meldung } : null));
	async function kopieren() {
		await navigator.clipboard?.writeText(data.redirect).catch(() => {});
		kopiert = true;
		setTimeout(() => (kopiert = false), 2000);
	}
</script>

<Head title={tr('Spotify')} desc={tr('Für das Widget „Spotify-Bibliothek“: Suche nach öffentlichen Playlists, Titeln und Hörbüchern, gespeicherte Hörbücher und Abspielen auf jedem Spotify-Lautsprecher. Eigene Playlists und Lieblingssongs kommen auch ohne diese Anmeldung über Home Assistant.')} />

{#if m?.error}<p role="alert" class="mb-4 rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-100">{tr(m.error)}</p>{/if}
{#if m?.ok}<p role="status" class="mb-4 rounded-xl bg-mint/10 px-3 py-2 text-sm text-mint">{tr(m.ok)}</p>{/if}

<section class="{PANEL} mb-6 grid gap-3 p-5 sm:p-6">
	<h2 class="text-lg font-semibold">{tr('1. Spotify-App')}</h2>
	<p class={HINT}>
		{tr('Unter developer.spotify.com/dashboard eine App anlegen (oder die von Home Assistant verwenden), bei „Redirect URIs“ diese Adresse hinzufügen und speichern:')}
	</p>
	<div class="flex flex-wrap items-center gap-2">
		<code class="rounded-lg bg-white/5 px-3 py-2 font-mono text-sm break-all">{data.redirect}</code>
		<button type="button" class={BTN} onclick={kopieren}>{kopiert ? tr('Kopiert') : tr('Kopieren')}</button>
	</div>
	{#if !data.erlaubt}
		<p role="alert" class="rounded-xl bg-amber-400/10 px-3 py-2 text-sm text-amber-100">{tr('Spotify akzeptiert nur HTTPS-Adressen. Bitte diese Seite über https:// öffnen (Verwaltung → HTTPS) – die Adresse oben ändert sich dann passend.')}</p>
	{/if}
</section>

<form method="POST" action="?/speichern" use:enhance={run('speichern')} class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6">
	<h2 class="text-lg font-semibold">{tr('2. Zugangsdaten')}</h2>
	<div class="grid gap-4 sm:grid-cols-2">
		<label class={LABEL}><span class={LABEL_TEXT}>{tr('Client ID')}</span><input name="clientId" bind:value={clientId} autocomplete="off" spellcheck="false" class="{FIELD} font-mono" /></label>
		<label class={LABEL}>
			<span class={LABEL_TEXT}>{tr('Client Secret')}</span>
			<input name="secret" type="password" bind:value={secret} autocomplete="new-password" placeholder={data.hasSecret ? tr('•••••••• (gespeichert – leer lassen)') : ''} class="{FIELD} font-mono" />
		</label>
	</div>
	<p class={HINT}>{tr('Das Secret bleibt verschlüsselt auf dem Server und wird nie angezeigt.')}</p>
	<div><button class={BTN_PRIMARY} disabled={busy === 'speichern' || !clientId.trim()}>{tr('Speichern')}</button></div>
</form>

<section class="{PANEL} grid gap-4 p-5 sm:p-6">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h2 class="text-lg font-semibold">{tr('3. Anmelden')}</h2>
		<span class="flex items-center gap-2 text-sm {data.connected ? 'text-mint' : 'text-muted'}"><span class="h-2 w-2 rounded-full {data.connected ? 'bg-mint' : 'bg-white/30'}"></span>{data.connected ? tr('verbunden') + (data.cfg.konto ? ` – ${data.cfg.konto}` : '') : tr('nicht verbunden')}</span>
	</div>
	<p class={HINT}>{tr('Du wirst zu Spotify weitergeleitet, meldest dich dort an und stimmst zu. Danach geht es automatisch hierher zurück.')}</p>
	{#if data.rechteFehlen}
		<p class="rounded-xl bg-amber-300/10 px-3 py-2 text-sm text-amber-100">{tr('Neue Funktionen (Merken ♥, zuletzt gehört, Hörbuch-Fortschritt) brauchen zusätzliche Rechte – bitte einmal „Neu anmelden“.')}</p>
	{/if}
	<div class="flex flex-wrap gap-3">
		{#if data.cfg.clientId && data.hasSecret && data.erlaubt}
			<a class={BTN_PRIMARY} href="/admin/spotify/login" data-sveltekit-reload>{data.connected ? tr('Neu anmelden') : tr('Bei Spotify anmelden')}</a>
		{:else}
			<button class={BTN_PRIMARY} disabled>{tr('Bei Spotify anmelden')}</button>
		{/if}
		{#if data.connected}
			<form method="POST" action="?/trennen" use:enhance={run('trennen')}><button class={BTN} disabled={busy === 'trennen'}>{tr('Trennen')}</button></form>
		{/if}
	</div>
</section>
