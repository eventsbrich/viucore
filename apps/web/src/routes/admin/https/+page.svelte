<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, FIELD, BTN, BTN_PRIMARY, BTN_DANGER, LABEL, LABEL_TEXT, HINT } from '#lib/admin/ui.ts';

	let { data, form }: PageProps = $props();
	// svelte-ignore state_referenced_locally
	let an = $state(data.st.an);
	// svelte-ignore state_referenced_locally
	let namen = $state(data.st.namen.join('\n'));
	// svelte-ignore state_referenced_locally
	let umleiten = $state(data.st.umleiten);
	// svelte-ignore state_referenced_locally
	let port = $state(data.st.port);
	let busy = $state(false);

	const datum = (iso: string) => new Date(iso).toLocaleDateString('de-DE');
	let liste = $derived(namen.split(/[\s,;]+/).filter(Boolean));
	let fehltAktuell = $derived(!liste.includes(data.vorschlag.toLowerCase()));
	let testUrl = $derived(`https://${liste.includes(data.vorschlag.toLowerCase()) ? data.vorschlag : (liste[0] ?? data.vorschlag)}:${port}/`);
	const fertig = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
		};
	};
</script>

<Head title={tr('HTTPS')} desc="Verschlüsselte Verbindung im Heimnetz – mit einer eigenen Zertifizierungsstelle dieser ViuCore-Installation, ohne Domain und ohne Internet." />

{#if form?.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="mb-6 grid gap-3 sm:grid-cols-3">
	<div class="{PANEL} p-5">
		<p class={HINT}>{tr('Status')}</p>
		<p class="mt-1 text-xl font-bold">{data.laeuft ? (data.aktuell ? tr('läuft') : tr('läuft (lädt neu …)')) : data.st.an ? tr('startet …') : tr('aus')}</p>
		<p class="mt-1 text-sm text-muted">{data.protokoll === 'https:' ? tr('Diese Seite ist verschlüsselt.') : tr('Diese Seite läuft noch über HTTP.')}</p>
	</div>
	<div class="{PANEL} p-5">
		<p class={HINT}>{tr('Serverzertifikat')}</p>
		{#if data.st.server}
			<p class="mt-1 text-xl font-bold">{tr('gültig bis')} {datum(data.st.server.bis)}</p>
			<p class="mt-1 truncate text-sm text-muted" title={data.st.server.namen.join(', ')}>{data.st.server.namen.join(', ')}</p>
		{:else}<p class="mt-1 text-xl font-bold">–</p><p class="mt-1 text-sm text-muted">{tr('wird beim Einschalten erstellt')}</p>{/if}
	</div>
	<div class="{PANEL} p-5">
		<p class={HINT}>{tr('Zertifizierungsstelle')}</p>
		{#if data.st.ca}
			<p class="mt-1 text-xl font-bold">{tr('gültig bis')} {datum(data.st.ca.bis)}</p>
			<p class="mt-1 truncate font-mono text-xs text-muted" title={data.st.ca.fingerabdruck}>{data.st.ca.fingerabdruck.slice(0, 23)}…</p>
		{:else}<p class="mt-1 text-xl font-bold">–</p>{/if}
	</div>
</section>

<form method="POST" action="?/speichern" use:enhance={fertig} class="{PANEL} mb-6 grid gap-5 p-5 sm:p-6">
	<label class="flex items-center gap-3">
		<input type="checkbox" bind:checked={an} class="size-5 rounded border-[var(--vc-line)] bg-transparent text-glow focus:ring-glow" />
		<input type="hidden" name="an" value={an ? 'ja' : 'nein'} />
		<span class="font-semibold">{tr('HTTPS einschalten')}</span>
	</label>
	<label class={LABEL}>
		<span class={LABEL_TEXT}>{tr('Adressen, unter denen ViuCore erreichbar ist (eine pro Zeile)')}</span>
		<textarea name="namen" rows="4" bind:value={namen} spellcheck="false" placeholder={tr('192.168.178.131\nviucore.local')} class="{FIELD} font-mono text-sm"></textarea>
		<span class={HINT}>
			{tr('IP-Adresse und Rechnername (z. B. raspberrypi.local oder der Name in der FRITZ!Box). Nur diese Adressen sind gültig – eine feste IP im Router ist sinnvoll.')}
			{#if fehltAktuell}<button type="button" class="ml-1 text-glow underline" onclick={() => (namen = (namen.trim() ? namen.trim() + '\n' : '') + data.vorschlag)}>{tr('„{v}“ hinzufügen', { v: data.vorschlag })}</button>{/if}
		</span>
	</label>
	<div class="grid gap-4 sm:grid-cols-[160px_1fr] sm:items-end">
		<label class={LABEL}>
			<span class={LABEL_TEXT}>{tr('HTTPS-Port')}</span>
			<input name="port" type="number" min="1" max="65535" bind:value={port} class={FIELD} />
		</label>
		<p class={HINT}>{tr('Muss zur Zeile')} <code>"{port}:8443"</code> {tr('unter')} <code>{tr('ports')}</code> {tr('in')} <code>{tr('compose.yaml')}</code> {tr('passen (bei neuen Installationen schon drin).')}</p>
	</div>
	<label class="flex items-start gap-3">
		<input type="checkbox" bind:checked={umleiten} class="mt-0.5 size-5 rounded border-[var(--vc-line)] bg-transparent text-glow focus:ring-glow" />
		<input type="hidden" name="umleiten" value={umleiten ? 'ja' : 'nein'} />
		<span>
			<span class="font-semibold">{tr('Browser auf HTTPS umleiten')}</span>
			<span class="block text-sm text-muted">{tr('Anmeldung, Verwaltung und Seiten im Browser wechseln automatisch auf HTTPS. Tablets mit der ViuCore-App bleiben bei HTTP. Erst einschalten, wenn das CA-Zertifikat auf deinen Geräten installiert ist.')}</span>
		</span>
	</label>
	<div class="flex flex-wrap gap-2">
		<button class={BTN_PRIMARY} disabled={busy}>{tr('Speichern')}</button>
		{#if data.st.an && data.laeuft}<a href={testUrl} target="_blank" rel="noopener" class={BTN}>{tr('HTTPS testen ↗')}</a>{/if}
	</div>
</form>

<section class="{PANEL} mb-6 grid gap-3 p-5 sm:p-6" aria-labelledby="h-ca">
	<h2 id="h-ca" class="text-lg font-semibold">{tr('CA-Zertifikat auf den Geräten installieren')}</h2>
	<p class="text-sm text-muted">{tr('Damit Browser der Verbindung vertrauen, braucht jedes Gerät (PC, Handy, Tablet-Browser) einmal das CA-Zertifikat dieser Installation. Anleitung für Windows, macOS, iPhone, Android und Firefox – auch direkt am Handy aufrufbar:')}</p>
	<div class="flex flex-wrap gap-2">
		<a href="/tls" target="_blank" rel="noopener" class={BTN_PRIMARY}>{tr('Anleitung öffnen ↗')}</a>
		<a href="/tls/viucore-ca.crt" class={BTN} download>{tr('CA-Zertifikat herunterladen')}</a>
	</div>
	{#if data.st.ca}<p class={HINT}>{tr('SHA-256-Fingerabdruck zum Vergleichen:')} <span class="font-mono break-all">{data.st.ca.fingerabdruck}</span></p>{/if}
</section>

<section class="{PANEL} grid gap-3 p-5 sm:p-6" aria-labelledby="h-wart">
	<h2 id="h-wart" class="text-lg font-semibold">{tr('Wartung')}</h2>
	<p class="text-sm text-muted">{tr('Das Serverzertifikat gilt 397 Tage und wird 30 Tage vor Ablauf automatisch erneuert. Die Zertifizierungsstelle gilt 10 Jahre und ist in Sicherungen mit Zugangsdaten enthalten.')}</p>
	<div class="flex flex-wrap gap-2">
		<form method="POST" action="?/erneuern" use:enhance={fertig}><button class={BTN} disabled={busy || !data.st.namen.length}>{tr('Serverzertifikat jetzt erneuern')}</button></form>
		<form
			method="POST"
			action="?/caNeu"
			use:enhance={({ cancel }) => {
				if (!confirm(tr('Neue Zertifizierungsstelle erzeugen? Danach muss auf ALLEN Geräten das neue CA-Zertifikat installiert werden. Nur nötig, wenn der Schlüssel in falsche Hände geraten sein könnte.'))) cancel();
				return fertig();
			}}
		>
			<button class={BTN_DANGER} disabled={busy}>{tr('Neue Zertifizierungsstelle')}</button>
		</form>
	</div>
</section>
