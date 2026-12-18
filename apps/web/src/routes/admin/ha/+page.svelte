<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, FIELD, BTN, BTN_PRIMARY, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	// svelte-ignore state_referenced_locally
	let url = $state(data.url);
	let busy = $state(false);
	const TEXT: Record<string, string> = { verbunden: tr('Verbunden'), verbinde: tr('Verbinde …'), getrennt: tr('Getrennt'), fehler: tr('Fehler') };
</script>

<Head title="Home Assistant" desc="Woher ViuCore seine Geräte und Werte bekommt." />

{#if form?.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if (form && 'ok' in form && form.ok) || data.justConnected}
	<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{form && 'ok' in form && form.ok ? form.ok : tr('Home Assistant ist verbunden.')}</p>
{/if}

<section class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-state">
	<div class="flex flex-wrap items-center justify-between gap-4">
		<div>
			<h2 id="h-state" class="text-sm text-muted">{tr('Verbindung')}</h2>
			<div class="mt-1 flex items-center gap-2 text-2xl font-semibold">
				<span class="h-3 w-3 rounded-full {data.status === 'verbunden' ? 'bg-mint shadow-[0_0_12px_#8ff0c4]' : 'bg-red-400'}" aria-hidden="true"></span>
				{TEXT[data.status] ?? data.status}
			</div>
			<div class="mt-1 font-mono text-sm text-muted">{data.url || tr('keine Adresse')}</div>
			{#if data.error && data.status !== 'verbunden'}<div class="mt-1 text-sm text-red-200">{tr(data.error ?? '')}</div>{/if}
		</div>
		<form method="POST" action="?/neuLaden" use:enhance={() => { busy = true; return ({ update }) => update().finally(() => (busy = false)); }}>
			<button class={BTN} disabled={busy || data.status !== 'verbunden'} title={tr('Entitäten neu aus Home Assistant laden')}>{tr('Entitäten neu laden')}</button>
		</form>
		<form method="POST" action="?/reconnect" use:enhance={() => { busy = true; return ({ update }) => update().finally(() => (busy = false)); }}>
			<button class={BTN} disabled={busy}>{busy ? tr('Verbinde …') : tr('Neu verbinden')}</button>
		</form>
	</div>
	{#if data.total}
		<div class="mt-5 border-t border-white/10 pt-4">
			<div class="text-sm text-muted">{data.total} {tr('Entitäten, darunter')}</div>
			<ul class="mt-2 flex flex-wrap gap-2">
				{#each data.domains as d (d.domain)}
					<li class="rounded-full bg-white/[.06] px-3 py-1 text-sm">{d.n} {d.name}</li>
				{/each}
			</ul>
		</div>
	{/if}
</section>

<section class="{PANEL} p-5 sm:p-6" aria-labelledby="h-login">
	<h2 id="h-login" class="text-lg font-semibold">{tr('Neu anmelden oder Adresse ändern')}</h2>
	{#if data.envMode}
		<p class="mt-2 text-sm text-muted">{tr('Adresse und Token kommen aus den Umgebungsvariablen')} <code class="font-mono">{tr('VIUCORE_HA_URL')}</code> / <code class="font-mono">{tr('VIUCORE_HA_TOKEN')}</code> {tr('(docker compose) und werden dort geändert.')}</p>
	{:else}
		<p class="mt-2 text-sm text-muted">{tr('Du wirst zu Home Assistant weitergeleitet, meldest dich dort an und kommst automatisch hierher zurück. ViuCore speichert nur die Zugangs-Tokens, nie dein HA-Passwort.')}</p>
		<form method="POST" action="?/login" use:enhance={() => { busy = true; return ({ update }) => update({ reset: false }).finally(() => (busy = false)); }} class="mt-4 flex flex-wrap items-end gap-3">
			<label class="{LABEL} min-w-64 flex-1">
				<span class={LABEL_TEXT}>{tr('Adresse von Home Assistant')}</span>
				<input name="url" bind:value={url} required placeholder="http://192.168.178.130:8123" class="{FIELD} font-mono" />
			</label>
			<button class="{BTN_PRIMARY} h-[42px]" disabled={busy}>{tr('Bei Home Assistant anmelden')}</button>
		</form>
		<p class="mt-2 {HINT}">{tr('Tipp: Für den Zugriff auf ViuCore selbst muss HA nicht von außen erreichbar sein – ViuCore holt alles im Heimnetz ab.')}</p>
	{/if}
</section>
