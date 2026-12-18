<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Sicherung in die Cloud: Synology, OneDrive, Google Drive – mit Anmeldung per Gerätecode und optionaler Verschlüsselung
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import OrdnerWahl from '#lib/admin/OrdnerWahl.svelte';
	import { PANEL, BTN, BTN_PRIMARY, BTN_DANGER, FIELD, HINT } from '#lib/admin/ui.ts';

	type Cfg = { keep: number; synology: { on: boolean; url: string; user: string; path: string }; onedrive: { on: boolean; ordner: string }; google: { on: boolean; ordnerId: string; ordnerName: string } };
	type KSt = { eingerichtet: boolean; verbunden: boolean; name: string };
	type St = Partial<Record<'synology' | 'onedrive' | 'google', { at: number; ok: boolean; text: string }>>;
	let { cfg, connected, status, konten }: { cfg: Cfg; connected: { synology: boolean; onedrive: boolean; google: boolean; password: boolean }; status: St; konten: { microsoft: KSt; google: KSt } } = $props();

	let c = $state<Cfg>({ keep: 10, synology: { on: false, url: '', user: '', path: '' }, onedrive: { on: false, ordner: '' }, google: { on: false, ordnerId: '', ordnerName: '' } });
	let secrets = $state({ synologyPass: '', backupPass: '' });
	$effect(() => {
		c = structuredClone(cfg);
		secrets = { synologyPass: '', backupPass: '' };
	});
	let busy = $state(false);
	let msg = $state<{ ok?: string; error?: string } | null>(null);
	let wahl = $state<'onedrive' | 'google' | null>(null);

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
	// gewählten Ordner übernehmen und gleich speichern
	async function ordnerGewaehlt(z: 'onedrive' | 'google', o: { id: string; pfad: string }) {
		wahl = null;
		if (z === 'onedrive') c.onedrive.ordner = o.pfad;
		else c.google = { ...c.google, ordnerId: o.id, ordnerName: o.pfad || 'Meine Ablage' };
		await save();
	}
	async function standard(z: 'onedrive' | 'google') {
		if (z === 'onedrive') c.onedrive.ordner = '';
		else c.google = { ...c.google, ordnerId: '', ordnerName: '' };
		await save();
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
			{#if stat('onedrive')}<span class="text-xs {stat('onedrive')?.ok ? 'text-mint' : 'text-red-200'}">{when(stat('onedrive')?.at)} · {stat('onedrive')?.ok ? tr('gesichert') : stat('onedrive')?.text}</span>{/if}
		</div>
		{#if konten.microsoft.verbunden}
			<p class="text-sm">{tr('Konto:')} <span class="text-mint">✓ {konten.microsoft.name && konten.microsoft.name !== 'verbunden' ? konten.microsoft.name : tr('verbunden')}</span> · <a class="text-glow underline" href="/admin/konten">{tr('Konten verwalten')}</a></p>
			<div class="flex flex-wrap items-center gap-2 text-sm">
				<span>{tr('Zielordner:')}</span>
				{#if c.onedrive.ordner}<b class="font-mono">/{c.onedrive.ordner}</b>{:else}<span class="text-muted">{tr('Apps/ViuCore (Standard)')}</span>{/if}
				<button class={BTN} disabled={busy} onclick={() => (wahl = 'onedrive')}>{tr('Ordner wählen')}</button>
				{#if c.onedrive.ordner}<button class="text-glow underline" disabled={busy} onclick={() => standard('onedrive')}>{tr('Standard nehmen')}</button>{/if}
			</div>
		{:else}
			<p class="rounded-xl bg-amber-400/10 px-3 py-2 text-sm text-amber-100">{tr('Kein Microsoft-Konto verbunden.')} <a class="font-semibold underline" href="/admin/konten">{tr('Jetzt unter „Konten“ verbinden')}</a></p>
		{/if}
	</div>

	<!-- Google Drive -->
	<div class="grid gap-3 rounded-2xl bg-white/5 p-4">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<label class="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={c.google.on} /> {tr('Google Drive')}</label>
			{#if stat('google')}<span class="text-xs {stat('google')?.ok ? 'text-mint' : 'text-red-200'}">{when(stat('google')?.at)} · {stat('google')?.ok ? tr('gesichert') : stat('google')?.text}</span>{/if}
		</div>
		{#if konten.google.verbunden}
			<p class="text-sm">{tr('Konto:')} <span class="text-mint">✓ {konten.google.name && konten.google.name !== 'verbunden' ? konten.google.name : tr('verbunden')}</span> · <a class="text-glow underline" href="/admin/konten">{tr('Konten verwalten')}</a></p>
			<div class="flex flex-wrap items-center gap-2 text-sm">
				<span>{tr('Zielordner:')}</span>
				{#if c.google.ordnerName}<b class="font-mono">/{c.google.ordnerName}</b>{:else}<span class="text-muted">{tr('ViuCore Sicherungen (Standard)')}</span>{/if}
				<button class={BTN} disabled={busy} onclick={() => (wahl = 'google')}>{tr('Ordner wählen')}</button>
				{#if c.google.ordnerName}<button class="text-glow underline" disabled={busy} onclick={() => standard('google')}>{tr('Standard nehmen')}</button>{/if}
			</div>
		{:else}
			<p class="rounded-xl bg-amber-400/10 px-3 py-2 text-sm text-amber-100">{tr('Kein Google-Konto verbunden.')} <a class="font-semibold underline" href="/admin/konten">{tr('Jetzt unter „Konten“ verbinden')}</a></p>
		{/if}
	</div>

	{#if wahl}
		<OrdnerWahl konto={wahl === 'onedrive' ? 'microsoft' : 'google'} titel={tr('Zielordner für Sicherungen')} onwaehlen={(o) => ordnerGewaehlt(wahl!, o)} onschliessen={() => (wahl = null)} />
	{/if}

	<div class="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
		<label class="flex items-center gap-2 text-sm">{tr('Behalten je Ziel')}<input type="number" min="1" max="100" class="{FIELD} w-20" bind:value={c.keep} /></label>
		<button class={BTN_PRIMARY} disabled={busy} onclick={save}>{tr('Speichern')}</button>
		<button class={BTN} disabled={busy || !(cfg.synology.on || cfg.onedrive.on || cfg.google.on)} onclick={async () => (await post('cloudNow', null), await invalidateAll())}>{tr('Jetzt in die Cloud sichern')}</button>
	</div>
</section>
