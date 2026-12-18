<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Sicherung in die Cloud: Synology, OneDrive, Google Drive – mit Anmeldung per Gerätecode und optionaler Verschlüsselung
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import GeraeteAnmeldung from '#lib/admin/GeraeteAnmeldung.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, HINT } from '#lib/admin/ui.ts';

	type Cfg = { keep: number; synology: { on: boolean; url: string; user: string; path: string }; onedrive: { on: boolean; clientId: string; mandant?: string }; google: { on: boolean; clientId: string } };
	type St = Partial<Record<'synology' | 'onedrive' | 'google', { at: number; ok: boolean; text: string }>>;
	let { cfg, connected, status }: { cfg: Cfg; connected: { synology: boolean; onedrive: boolean; google: boolean; password: boolean }; status: St } = $props();

	let c = $state<Cfg>({ keep: 10, synology: { on: false, url: '', user: '', path: '' }, onedrive: { on: false, clientId: '' }, google: { on: false, clientId: '' } });
	let secrets = $state({ synologyPass: '', googleSecret: '', backupPass: '' });
	$effect(() => {
		c = structuredClone(cfg);
		secrets = { synologyPass: '', googleSecret: '', backupPass: '' };
	});
	let busy = $state(false);
	let msg = $state<{ ok?: string; error?: string } | null>(null);
	let login = $state<{ z: 'onedrive' | 'google'; code: string; url: string; info: string; fehler?: boolean; ok?: boolean } | null>(null);

	async function post(action: string, payload: unknown) {
		busy = true;
		const fd = new FormData();
		fd.set('json', JSON.stringify(payload));
		const res = await fetch('?/' + action, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		const r = deserialize(await res.text());
		busy = false;
		if (r.type === 'success' || r.type === 'failure') {
			const d = (r.data ?? {}) as Record<string, unknown>;
			msg = { ok: d.ok as string | undefined, error: d.error as string | undefined };
			return d;
		}
		await applyAction(r);
		return {};
	}
	async function save() {
		const d = await post('cloud', { cfg: c, ...secrets });
		if (!d.error) await invalidateAll();
	}
	async function connect(z: 'onedrive' | 'google') {
		const d = await post('cloudLogin', z);
		if (d.error) return;
		login = { z, code: String(d.code), url: String(d.url), info: tr('Warte auf Bestätigung …') };
		const tick = async () => {
			if (!login || login.z !== z || login.ok || login.fehler) return;
			const p = await post('cloudPoll', z);
			if (!login || login.z !== z) return; // inzwischen abgebrochen
			if (p.result === 'ok') {
				login.ok = true;
				msg = { ok: tr('{p0} ist verbunden.', { p0: z === 'onedrive' ? 'OneDrive' : 'Google Drive' }) };
				await invalidateAll();
			} else if (p.result === 'warten') setTimeout(tick, 5000);
			else {
				login.fehler = true;
				login.info = String(p.result ?? p.error ?? tr('Fehler'));
			}
		};
		setTimeout(tick, 5000);
	}
	const when = (t?: number) => (t ? new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
	const stat = (z: 'synology' | 'onedrive' | 'google') => status[z];
</script>

<section class="{PANEL} mt-6 grid gap-5 p-5 sm:p-6" aria-labelledby="h-cloud">
	<div>
		<h2 id="h-cloud" class="text-lg font-semibold">{tr('In die Cloud sichern')}</h2>
		<p class={HINT}>{tr('Nach der täglichen Sicherung lädt ViuCore eine Kopie in die eingeschalteten Ziele und behält dort die neuesten')} {c.keep}.</p>
	</div>
	{#if msg?.error}<p role="alert" class="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-100">{tr(msg.error ?? '')}</p>{/if}
	{#if msg?.ok}<p role="status" class="rounded-xl bg-mint/10 px-3 py-2 text-sm text-mint">{msg.ok}</p>{/if}

	<div class="grid gap-2 rounded-2xl bg-white/5 p-4">
		<h3 class="font-semibold">{tr('Zugangsdaten mitsichern (verschlüsselt)')}</h3>
		<p class={HINT}>{tr('Ohne Passwort gehen Sicherungen')} <b>{tr('ohne')}</b> {tr('Zugangsdaten in die Cloud (Home-Assistant-Anmeldung, E-Mail-Passwort usw. musst du nach dem Wiederherstellen neu eingeben). Mit Passwort wird die komplette Sicherung mit AES-256 verschlüsselt (.viucore-Datei) –')} <b>{tr('das Passwort gut aufbewahren')}</b>{tr(', ohne geht die Datei nicht mehr auf.')}</p>
		<div class="flex flex-wrap items-end gap-2">
			<label class="grid gap-1 text-sm">{tr('Sicherungs-Passwort (mind. 8 Zeichen)')}<input type="password" autocomplete="new-password" class="{FIELD} w-72" bind:value={secrets.backupPass} placeholder={connected.password ? tr('gesetzt – leer lassen zum Behalten') : tr('leer = ohne Zugangsdaten')} /></label>
			{#if connected.password}<button class={BTN_DANGER} disabled={busy} onclick={async () => confirm(tr('Passwort entfernen? Künftige Cloud-Sicherungen enthalten dann keine Zugangsdaten mehr.')) && (await post('cloudNoPass', null), await invalidateAll())}>{tr('Passwort entfernen')}</button>{/if}
		</div>
	</div>

	<!-- Synology -->
	<div class="grid gap-3 rounded-2xl bg-white/5 p-4">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<label class="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={c.synology.on} /> {tr('Synology (DiskStation)')}</label>
			{#if stat('synology')}<span class="text-xs {stat('synology')?.ok ? 'text-mint' : 'text-red-200'}">{when(stat('synology')?.at)} · {stat('synology')?.ok ? 'gesichert' : stat('synology')?.text}</span>{/if}
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<label class="grid gap-1 text-sm">{tr('Adresse')}<input class={FIELD} bind:value={c.synology.url} placeholder="http://192.168.178.20:5000" /></label>
			<label class="grid gap-1 text-sm">{tr('Zielordner')}<input class={FIELD} bind:value={c.synology.path} placeholder="/home/ViuCore-Sicherungen" /></label>
			<label class="grid gap-1 text-sm">{tr('Benutzer')}<input class={FIELD} bind:value={c.synology.user} autocomplete="off" /></label>
			<label class="grid gap-1 text-sm">{tr('Passwort')}<input type="password" class={FIELD} bind:value={secrets.synologyPass} autocomplete="new-password" placeholder={connected.synology ? tr('gespeichert – leer lassen zum Behalten') : ''} /></label>
		</div>
		<p class={HINT}>{tr('Ein eigenes Konto ohne 2-Faktor mit Schreibrecht nur auf den Zielordner ist am sichersten. Selbst signiertes Zertifikat → http:// und Port 5000.')}</p>
	</div>

	<!-- OneDrive -->
	<div class="grid gap-3 rounded-2xl bg-white/5 p-4">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<label class="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={c.onedrive.on} /> {tr('OneDrive')}</label>
			<span class="text-xs {connected.onedrive ? 'text-mint' : 'text-muted'}">{connected.onedrive ? 'verbunden' : tr('nicht verbunden')}{#if stat('onedrive')} · {when(stat('onedrive')?.at)} {stat('onedrive')?.ok ? 'gesichert' : stat('onedrive')?.text}{/if}</span>
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<label class="grid gap-1 text-sm">{tr('Client-ID (Anwendungs-ID) der App-Registrierung')}<input class={FIELD} bind:value={c.onedrive.clientId} placeholder="00000000-0000-0000-0000-000000000000" /></label>
			<label class="grid gap-1 text-sm">{tr('Verzeichnis (Mandanten-ID) – optional')}<input class={FIELD} bind:value={c.onedrive.mandant} placeholder={tr('leer = alle Konten')} autocomplete="off" /></label>
		</div>
		<p class="-mt-1 {HINT}">{tr('Nur nötig, wenn die App-Registrierung auf „Nur Konten in diesem Organisationsverzeichnis“ steht (typisch für Firmen-OneDrive): „Verzeichnis-ID (Mandant)“ aus der Übersicht der App-Registrierung. Sonst leer lassen.')}</p>
		<details class="text-sm text-white/80">
			<summary class="cursor-pointer">{tr('So registrierst du die App bei Microsoft (einmalig, kostenlos)')}</summary>
			<ol class="mt-2 grid list-decimal gap-1 pl-5">
				<li>{tr('portal.azure.com → „App-Registrierungen“ → „Neue Registrierung“, Name z. B. „ViuCore“.')}</li>
				<li>{tr('Kontotypen: „Konten in einem beliebigen Organisationsverzeichnis und persönliche Microsoft-Konten“ – oder „Nur Konten in diesem Organisationsverzeichnis“, dann oben die Verzeichnis-ID eintragen.')}</li>
				<li>{tr('Unter „Authentifizierung“ ganz unten „Öffentliche Clientflows zulassen“ auf')} <b>{tr('Ja')}</b>.</li>
				<li>{tr('Unter „API-Berechtigungen“: Microsoft Graph → Delegiert →')} <b>{tr('Files.ReadWrite.AppFolder')}</b> {tr('hinzufügen.')}</li>
				<li>{tr('Die „Anwendungs-ID (Client)“ oben hier eintragen, speichern, dann „Mit OneDrive verbinden“.')}</li>
			</ol>
			<p class="mt-1 {HINT}">{tr('Die Sicherungen landen in OneDrive unter „Apps/ViuCore“ – ViuCore sieht nichts außerhalb dieses Ordners.')}</p>
		</details>
		<div class="flex flex-wrap gap-2">
			<button class={BTN} disabled={busy || !cfg.onedrive.clientId} onclick={() => connect('onedrive')}>{connected.onedrive ? tr('Neu verbinden') : tr('Mit OneDrive verbinden')}</button>
			{#if connected.onedrive}<button class={BTN_DANGER} disabled={busy} onclick={async () => (await post('cloudOff', 'onedrive'), await invalidateAll())}>{tr('Trennen')}</button>{/if}
		</div>
	</div>

	<!-- Google Drive -->
	<div class="grid gap-3 rounded-2xl bg-white/5 p-4">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<label class="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={c.google.on} /> {tr('Google Drive')}</label>
			<span class="text-xs {connected.google ? 'text-mint' : 'text-muted'}">{connected.google ? 'verbunden' : tr('nicht verbunden')}{#if stat('google')} · {when(stat('google')?.at)} {stat('google')?.ok ? 'gesichert' : stat('google')?.text}{/if}</span>
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<label class="grid gap-1 text-sm">{tr('Client-ID')}<input class={FIELD} bind:value={c.google.clientId} placeholder={tr('….apps.googleusercontent.com')} /></label>
			<label class="grid gap-1 text-sm">{tr('Clientschlüssel')}<input type="password" class={FIELD} bind:value={secrets.googleSecret} autocomplete="off" placeholder={cfg.google.clientId ? tr('gespeichert – leer lassen zum Behalten') : ''} /></label>
		</div>
		<details class="text-sm text-white/80">
			<summary class="cursor-pointer">{tr('So registrierst du die App bei Google (einmalig, kostenlos)')}</summary>
			<ol class="mt-2 grid list-decimal gap-1 pl-5">
				<li>{tr('console.cloud.google.com → neues Projekt „ViuCore“ → „Google Drive API“ aktivieren.')}</li>
				<li>{tr('„OAuth-Zustimmungsbildschirm“: Extern, App-Name „ViuCore“, dein Google-Konto als Testnutzer eintragen.')}</li>
				<li>{tr('„Anmeldedaten“ → „OAuth-Client-ID“ → Typ')} <b>{tr('„Fernseher und Geräte mit begrenzter Eingabe“')}</b>.</li>
				<li>{tr('Client-ID und Clientschlüssel hier eintragen, speichern, dann „Mit Google verbinden“.')}</li>
			</ol>
			<p class="mt-1 {HINT}">{tr('ViuCore nutzt nur den Zugriff „eigene Dateien“ (drive.file) und legt den Ordner „ViuCore Sicherungen“ an – den Rest deines Drives sieht es nicht.')}</p>
		</details>
		<div class="flex flex-wrap gap-2">
			<button class={BTN} disabled={busy || !cfg.google.clientId} onclick={() => connect('google')}>{connected.google ? tr('Neu verbinden') : tr('Mit Google verbinden')}</button>
			{#if connected.google}<button class={BTN_DANGER} disabled={busy} onclick={async () => (await post('cloudOff', 'google'), await invalidateAll())}>{tr('Trennen')}</button>{/if}
		</div>
	</div>

	{#if login}
		{@const z = login.z}
		<GeraeteAnmeldung
			anbieter={z === 'onedrive' ? 'Microsoft' : 'Google'}
			url={login.url}
			code={login.code}
			info={login.info}
			fehler={!!login.fehler}
			ok={!!login.ok}
			okText={tr('{p0} ist verbunden.', { p0: z === 'onedrive' ? 'OneDrive' : 'Google Drive' })}
			onschliessen={() => (login = null)}
			onneu={() => connect(z)}
		/>
	{/if}

	<div class="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
		<label class="flex items-center gap-2 text-sm">{tr('Behalten je Ziel')}<input type="number" min="1" max="100" class="{FIELD} w-20" bind:value={c.keep} /></label>
		<button class={BTN_PRIMARY} disabled={busy} onclick={save}>{tr('Speichern')}</button>
		<button class={BTN} disabled={busy || !(cfg.synology.on || cfg.onedrive.on || cfg.google.on)} onclick={async () => (await post('cloudNow', null), await invalidateAll())}>{tr('Jetzt in die Cloud sichern')}</button>
	</div>
</section>
