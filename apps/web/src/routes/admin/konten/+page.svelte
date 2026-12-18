<script lang="ts">
	// Zentrale Konten: einmal bei Microsoft bzw. Google anmelden – Sicherung und Fotorahmen nutzen dieselbe Anmeldung
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import GeraeteAnmeldung from '#lib/admin/GeraeteAnmeldung.svelte';
	import { kontenApi, type KontoArt } from '#lib/admin/kontenApi.ts';
	import { PANEL, FIELD, BTN, BTN_PRIMARY, BTN_DANGER, HINT } from '#lib/admin/ui.ts';

	let { data }: PageProps = $props();
	let f = $state({ msId: '', mandant: '', gId: '', gSecret: '' });
	$effect(() => {
		f = { msId: data.cfg.microsoft.clientId, mandant: data.cfg.microsoft.mandant, gId: data.cfg.google.clientId, gSecret: '' };
	});
	let busy = $state(false);
	let msg = $state<{ k: KontoArt; ok?: string; error?: string } | null>(null);
	let login = $state<{ k: KontoArt; code: string; url: string; info: string; fehler?: boolean; ok?: boolean } | null>(null);
	const NAME = (k: KontoArt) => (k === 'microsoft' ? 'Microsoft' : 'Google');

	async function speichern(k: KontoArt) {
		busy = true;
		const fd = new FormData();
		fd.set('json', JSON.stringify(k === 'microsoft' ? { konto: k, clientId: f.msId, mandant: f.mandant } : { konto: k, clientId: f.gId, secret: f.gSecret }));
		const r = deserialize(await (await fetch('?/speichern', { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } })).text());
		busy = false;
		const d = (r.type === 'success' || r.type === 'failure' ? r.data : {}) as { ok?: string; error?: string };
		msg = { k, ok: d.ok ? tr(d.ok) : undefined, error: d.error };
		if (!d.error) await invalidateAll();
	}
	async function verbinden(k: KontoArt) {
		msg = null;
		try {
			const r = await kontenApi<{ code: string; url: string }>({ tun: 'login', konto: k });
			login = { k, code: r.code, url: r.url, info: tr('Warte auf Bestätigung …') };
		} catch (e) {
			msg = { k, error: (e as Error).message };
			return;
		}
		const tick = async () => {
			if (!login || login.k !== k || login.ok || login.fehler) return;
			const p = await kontenApi<{ result: string }>({ tun: 'poll', konto: k }).catch((e) => ({ result: (e as Error).message }));
			if (!login || login.k !== k) return; // inzwischen abgebrochen
			if (p.result === 'ok') {
				login.ok = true;
				await invalidateAll();
			} else if (p.result === 'warten') setTimeout(tick, 5000);
			else {
				login.fehler = true;
				login.info = p.result;
			}
		};
		setTimeout(tick, 5000);
	}
	async function trennen(k: KontoArt) {
		if (!confirm(tr('{p0}-Konto trennen? Sicherung und Fotorahmen kommen dann nicht mehr an die Dateien.', { p0: NAME(k) }))) return;
		await kontenApi({ tun: 'trennen', konto: k }).catch(() => {});
		await invalidateAll();
	}
</script>

<Head title={tr('Konten')} desc="Einmal bei Microsoft bzw. Google anmelden – Cloud-Sicherung und Fotorahmen nutzen dieselbe Anmeldung." />

{#snippet zustand(k: KontoArt)}
	{@const s = data.status[k]}
	<div class="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
		{#if s.verbunden}
			<span class="text-sm text-mint">✓ {tr('verbunden')}{s.name && s.name !== 'verbunden' ? ` – ${s.name}` : ''}</span>
			<button class={BTN} disabled={busy || !s.eingerichtet} onclick={() => verbinden(k)}>{tr('Neu anmelden')}</button>
			<button class={BTN_DANGER} disabled={busy} onclick={() => trennen(k)}>{tr('Trennen')}</button>
		{:else}
			<span class="text-sm text-muted">{tr('nicht verbunden')}</span>
			<button class={BTN_PRIMARY} disabled={busy || !s.eingerichtet} onclick={() => verbinden(k)}>{tr('Bei {p0} anmelden', { p0: NAME(k) })}</button>
			{#if !s.eingerichtet}<span class={HINT}>{tr('Erst Client-ID eintragen und speichern.')}</span>{/if}
		{/if}
	</div>
	{#if msg?.k === k && msg.error}<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-100">{msg.error}</p>{/if}
	{#if msg?.k === k && msg.ok}<p role="status" class="text-sm text-mint">{msg.ok}</p>{/if}
{/snippet}

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-ms">
	<div>
		<h2 id="h-ms" class="text-lg font-semibold">{tr('Microsoft (OneDrive)')}</h2>
		<p class={HINT}>{tr('Genutzt von: Cloud-Sicherung (OneDrive) und Fotorahmen (OneDrive-Ordner oder -Album).')}</p>
	</div>
	<details class="rounded-xl bg-black/20 p-3 text-sm" open={!data.cfg.microsoft.clientId}>
		<summary class="cursor-pointer font-medium">{tr('Einmalig: App bei Microsoft registrieren (kostenlos)')}</summary>
		<ol class="mt-2 grid list-decimal gap-1 pl-5 text-white/80">
			<li><a class="text-glow underline" href="https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade" target="_blank" rel="noreferrer">{tr('Microsoft Entra → App-Registrierungen')}</a> {tr('→ „Neue Registrierung“, Name z. B. „ViuCore“.')}</li>
			<li>{tr('Kontotypen: „Konten in allen Organisationsverzeichnissen und persönliche Microsoft-Konten“ – oder „Nur Konten in diesem Organisationsverzeichnis“, dann unten die „Verzeichnis-ID (Mandant)“ eintragen.')}</li>
			<li>{tr('Unter „Authentifizierung“: „Öffentliche Clientflows zulassen“ auf')} <b>{tr('Ja')}</b>.</li>
			<li>{tr('Unter „API-Berechtigungen“: Microsoft Graph → Delegiert →')} <span class="font-mono">Files.ReadWrite</span> {tr('und')} <span class="font-mono">User.Read</span>.</li>
			<li>{tr('Die „Anwendungs-ID (Client)“ hier eintragen. Ein Geheimnis braucht es nicht.')}</li>
		</ol>
		<p class="mt-2 {HINT}">{tr('ViuCore darf damit in deinem OneDrive lesen und schreiben – es legt Sicherungen aber nur im gewählten Ordner ab und liest Fotos nur aus dem gewählten Ordner.')}</p>
	</details>
	<div class="grid gap-3 sm:grid-cols-2">
		<label class="grid gap-1 text-sm">{tr('Client-ID (Anwendungs-ID)')}<input class={FIELD} bind:value={f.msId} placeholder="00000000-0000-0000-0000-000000000000" autocomplete="off" /></label>
		<label class="grid gap-1 text-sm">{tr('Verzeichnis (Mandanten-ID) – optional')}<input class={FIELD} bind:value={f.mandant} placeholder={tr('leer = alle Konten')} autocomplete="off" /></label>
	</div>
	<p class="-mt-2 {HINT}">{tr('Nur nötig, wenn die App-Registrierung auf „Nur Konten in diesem Organisationsverzeichnis“ steht (typisch für Firmen-OneDrive): „Verzeichnis-ID (Mandant)“ aus der Übersicht der App-Registrierung. Sonst leer lassen.')}</p>
	<div><button class={BTN} disabled={busy} onclick={() => speichern('microsoft')}>{tr('Speichern')}</button></div>
	{@render zustand('microsoft')}
</section>

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-g">
	<div>
		<h2 id="h-g" class="text-lg font-semibold">{tr('Google (Drive)')}</h2>
		<p class={HINT}>{tr('Genutzt von: Cloud-Sicherung (Google Drive). Google Fotos hat eine eigene Anmeldung unter „Fotos“, weil Google dafür ein anderes Recht verlangt.')}</p>
	</div>
	<details class="rounded-xl bg-black/20 p-3 text-sm" open={!data.cfg.google.clientId}>
		<summary class="cursor-pointer font-medium">{tr('Einmalig: App bei Google registrieren (kostenlos)')}</summary>
		<ol class="mt-2 grid list-decimal gap-1 pl-5 text-white/80">
			<li>{tr('console.cloud.google.com → neues Projekt „ViuCore“ → „Google Drive API“ aktivieren.')}</li>
			<li>{tr('„OAuth-Zustimmungsbildschirm“: Extern, App-Name „ViuCore“, dein Google-Konto als Testnutzer eintragen.')}</li>
			<li>{tr('„Anmeldedaten“ → „OAuth-Client-ID“ → Typ')} <b>{tr('„Fernseher und Geräte mit begrenzter Eingabe“')}</b>.</li>
			<li>{tr('Client-ID und Clientschlüssel hier eintragen und speichern.')}</li>
		</ol>
		<p class="mt-2 {HINT}">{tr('Google erlaubt bei der Anmeldung per Code nur Zugriff auf Dateien und Ordner, die ViuCore selbst anlegt – den Rest deines Drives sieht ViuCore nicht.')}</p>
	</details>
	<div class="grid gap-3 sm:grid-cols-2">
		<label class="grid gap-1 text-sm">{tr('Client-ID')}<input class={FIELD} bind:value={f.gId} placeholder={tr('….apps.googleusercontent.com')} autocomplete="off" /></label>
		<label class="grid gap-1 text-sm">{tr('Clientschlüssel')}<input type="password" class={FIELD} bind:value={f.gSecret} autocomplete="off" placeholder={data.googleSecret ? tr('gespeichert – leer lassen zum Behalten') : ''} /></label>
	</div>
	<div><button class={BTN} disabled={busy} onclick={() => speichern('google')}>{tr('Speichern')}</button></div>
	{@render zustand('google')}
</section>

{#if login}
	{@const k = login.k}
	<GeraeteAnmeldung
		anbieter={NAME(k)}
		url={login.url}
		code={login.code}
		info={login.info}
		fehler={!!login.fehler}
		ok={!!login.ok}
		okText={tr('{p0}-Konto ist verbunden.', { p0: NAME(k) })}
		onschliessen={() => (login = null)}
		onneu={() => verbinden(k)}
	/>
{/if}
