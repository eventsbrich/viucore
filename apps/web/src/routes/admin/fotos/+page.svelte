<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Fotos für das Widget „Fotorahmen“: eigenes Album hochladen oder ein Immich-Album verbinden
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';
	import Head from '#lib/admin/Head.svelte';
	import { PANEL, BTN, BTN_PRIMARY, FIELD, SELECT, HINT } from '#lib/admin/ui.ts';
	import FotoApi from './FotoApi.svelte';
	import NotizenListe from './NotizenListe.svelte';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
	let progress = $state('');

	async function post(action: string, payload: unknown) {
		busy = true;
		const fd = new FormData();
		fd.set('json', JSON.stringify(payload));
		const res = await fetch('?/' + action, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		const result = deserialize(await res.text());
		await applyAction(result);
		await invalidateAll();
		busy = false;
	}

	/** Im Browser auf höchstens 1920 px verkleinern (WebP) – spart Platz und lädt auf dem Tablet schnell */
	async function shrink(file: File): Promise<Blob> {
		const bmp = await createImageBitmap(file);
		const k = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
		const c = document.createElement('canvas');
		c.width = Math.round(bmp.width * k);
		c.height = Math.round(bmp.height * k);
		c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
		bmp.close();
		return await new Promise((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error(tr('Bild konnte nicht umgewandelt werden')))), 'image/webp', 0.85));
	}
	async function upload(files: FileList | null) {
		if (!files?.length) return;
		busy = true;
		const names: string[] = [];
		let i = 0;
		for (const f of files) {
			progress = tr('Lade {p0} von {length} …', { p0: ++i, length: files.length });
			try {
				const blob = await shrink(f);
				const r = await fetch('/api/photo', { method: 'POST', body: blob, headers: { 'content-type': 'image/webp' } });
				if (r.ok) names.push(((await r.json()) as { url: string }).url.split('/').pop()!);
			} catch {}
		}
		progress = '';
		await post('add', names);
	}

	let im = $state({ url: '', album: '', key: '' });
	$effect(() => {
		im = { url: data.immich.url, album: data.immich.album, key: '' };
	});
	let drag = $state(false);
	let ki = $state({ an: false, entity: '' });
	$effect(() => {
		ki = { an: data.fotoKi.an, entity: data.fotoKi.entity || data.kiAufgaben[0]?.id || '' };
	});

	// Synology / Google / OneDrive
	let q = $state({ synology: { url: '', user: '', album: '', space: 'personal' as 'personal' | 'shared' }, google: { link: '', modus: 'link' as 'link' | 'api' }, onedrive: { link: '', modus: 'link' as 'link' | 'api' } });
	let synoPass = $state('');
	$effect(() => {
		q = structuredClone(data.quellen);
		synoPass = '';
	});
</script>

{#snippet modus(k: 'google' | 'onedrive')}
	<div class="flex rounded-xl bg-black/20 p-1 text-sm" role="group" aria-label={tr('Verbindungsart')}>
		{#each [['link', tr('Geteilter Link')], ['api', tr('Per Anmeldung (API)')]] as [v, l] (v)}
			<button type="button" class="min-h-9 rounded-lg px-3 {q[k].modus === v ? 'bg-white/15 font-semibold' : 'text-muted'}" aria-pressed={q[k].modus === v} disabled={!data.admin} onclick={() => (q[k].modus = v as 'link' | 'api')}>{l}</button>
		{/each}
	</div>
{/snippet}

<Head title={tr('Fotos')} desc="Bilder für das Widget „Fotorahmen“ – zum Beispiel als Bildschirmschoner. Eigene Fotos hochladen oder Synology Photos, Google Fotos, OneDrive bzw. Immich verbinden." />

{#if form && 'error' in form && form.error}<p role="alert" class="mb-5 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr(form.error ?? '')}</p>{/if}
{#if form && 'ok' in form && form.ok}<p role="status" class="mb-5 rounded-2xl bg-mint/10 px-4 py-3 text-mint">{tr(String(form.ok))}</p>{/if}

<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-album">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 id="h-album" class="text-lg font-semibold">{tr('ViuCore-Album')} <span class="text-sm font-normal text-muted">· {data.fotos.length} {tr('Fotos')}</span></h2>
			<p class={HINT}>{tr('Fotos werden beim Hochladen auf höchstens 1920 px verkleinert. Sie bleiben auf deinem ViuCore und sind in der Sicherung enthalten.')}</p>
		</div>
		<label class="{BTN_PRIMARY} cursor-pointer {busy ? 'pointer-events-none opacity-50' : ''}">
			{progress || tr('Fotos hochladen')}
			<input type="file" accept="image/*" multiple class="sr-only" onchange={(e) => upload(e.currentTarget.files)} />
		</label>
	</div>
	<div
		role="region"
		aria-label={tr('Fotos hierher ziehen')}
		class="rounded-2xl border-2 border-dashed p-3 {drag ? 'border-glow bg-glow/5' : 'border-white/10'}"
		ondragover={(e) => (e.preventDefault(), (drag = true))}
		ondragleave={() => (drag = false)}
		ondrop={(e) => (e.preventDefault(), (drag = false), upload(e.dataTransfer?.files ?? null))}
	>
		{#if data.fotos.length}
			<ul class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
				{#each data.fotos as f (f.name)}
					<li class="group relative aspect-[4/3] overflow-hidden rounded-xl bg-black">
						<img src="/api/photo/{f.name}" alt="" loading="lazy" class="h-full w-full object-cover" />
						<button class="absolute top-1.5 right-1.5 grid h-11 w-11 place-items-center rounded-xl bg-black/60 text-white opacity-80 hover:opacity-100" aria-label={tr('Foto löschen')} disabled={busy} onclick={() => confirm(tr('Foto löschen?')) && post('del', f.name)}>×</button>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="py-8 text-center text-muted">{tr('Noch keine Fotos – hierher ziehen oder „Fotos hochladen“.')}</p>
		{/if}
	</div>
</section>

<section class="{PANEL} mb-6 grid gap-5 p-5 sm:p-6" aria-labelledby="h-quellen">
	<div>
		<h2 id="h-quellen" class="text-lg font-semibold">{tr('Weitere Fotoquellen')}</h2>
		<p class={HINT}>{tr('Im Widget „Fotorahmen“ unter „Fotos aus“ wählbar. Die Bilder laufen über ViuCore – Zugangsdaten gehen nie an die Tablets.')}</p>
	</div>
	{#if !data.admin}<p class="text-sm text-muted">{tr('Nur Admins können Fotoquellen einrichten.')}</p>{/if}

	<div class="grid gap-3 rounded-2xl bg-white/5 p-4">
		<h3 class="font-semibold">{tr('Synology Photos')}</h3>
		<p class={HINT}>{tr('Am besten ein eigenes Benutzerkonto auf der DiskStation anlegen, das nur Synology Photos lesen darf – ohne 2-Faktor-Anmeldung.')}</p>
		<div class="grid gap-3 sm:grid-cols-3">
			<label class="grid gap-1 text-sm">{tr('Adresse der DiskStation')}<input class={FIELD} bind:value={q.synology.url} placeholder="https://192.168.178.20:5001" disabled={!data.admin} /></label>
			<label class="grid gap-1 text-sm">{tr('Benutzername')}<input class={FIELD} bind:value={q.synology.user} autocomplete="off" disabled={!data.admin} /></label>
			<label class="grid gap-1 text-sm">{tr('Passwort')}<input type="password" class={FIELD} bind:value={synoPass} autocomplete="new-password" placeholder={data.hasSynoPass ? tr('gespeichert – leer lassen zum Behalten') : ''} disabled={!data.admin} /></label>
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<label class="grid gap-1 text-sm">
				{tr('Bereich')}
				<select class={SELECT} bind:value={q.synology.space} disabled={!data.admin}>
					<option value="personal">{tr('Persönlicher Bereich')}</option>
					<option value="shared">{tr('Gemeinsamer Bereich')}</option>
				</select>
			</label>
			{#if data.synoAlbums.length}
				<label class="grid gap-1 text-sm">
					{tr('Album')}
					<select class={SELECT} bind:value={q.synology.album} disabled={!data.admin}>
						<option value="">{tr('– bitte wählen –')}</option>
						{#each data.synoAlbums as a (a.id)}<option value={a.id}>{a.name} ({a.count})</option>{/each}
					</select>
				</label>
			{:else}
				<p class="self-end text-sm text-muted">{tr('Nach dem Speichern erscheinen hier die Alben.')}</p>
			{/if}
		</div>
		{#if data.synoError}<p class="text-sm text-amber-100">{data.synoError}</p>{/if}
		<p class={HINT}>{tr('Hinweis: Bei einem selbst signierten Zertifikat die Adresse mit http:// und Port 5000 nutzen.')}</p>
	</div>

	<div class="grid gap-3 rounded-2xl bg-white/5 p-4">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h3 class="font-semibold">{tr('Google Fotos')}</h3>
			{@render modus('google')}
		</div>
		{#if q.google.modus === 'api'}
			<p class={HINT}>{tr('Offizielle Google-Schnittstelle mit eigener App-Registrierung: sicher angemeldet, unabhängig von der Webseite. Unten „Speichern“, damit der Fotorahmen diesen Weg nutzt.')}</p>
			<FotoApi a="google" cfg={data.api} connected={data.apiOn.google} hasSecret={data.hasGoogleSecret} pick={data.pick} count={data.googleCount} admin={data.admin} />
		{:else}
			<p class={HINT}>{tr('In Google Fotos ein Album öffnen → Teilen → „Link erstellen“ und hier einfügen. ViuCore liest die Bilder aus dem geteilten Album – ohne Anmeldung, kann aber ausfallen, wenn Google die Seite ändert.')}</p>
			<label class="grid gap-1 text-sm">{tr('Link zum geteilten Album')}<input class={FIELD} bind:value={q.google.link} placeholder="https://photos.app.goo.gl/…" disabled={!data.admin} /></label>
		{/if}
	</div>

	<div class="grid gap-3 rounded-2xl bg-white/5 p-4">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h3 class="font-semibold">{tr('OneDrive')}</h3>
			{@render modus('onedrive')}
		</div>
		{#if q.onedrive.modus === 'api'}
			<p class={HINT}>{tr('Über dein Microsoft-Konto (Verwaltung → Konten): beliebiger Ordner oder Album, auch geschäftliche Konten (Microsoft 365). Neue Bilder im Ordner erscheinen automatisch. Unten „Speichern“, damit der Fotorahmen diesen Weg nutzt.')}</p>
			<FotoApi a="onedrive" cfg={data.api} connected={data.apiOn.onedrive} admin={data.admin} konto={data.msKonto} />
		{:else}
			<p class={HINT}>{tr('Ordner in OneDrive teilen → „Jeder mit dem Link kann anzeigen“ → Link hier einfügen. Nur privates OneDrive; für geschäftliche Konten „Per Anmeldung (API)“ wählen.')}</p>
			<label class="grid gap-1 text-sm">{tr('Freigabe-Link zum Ordner')}<input class={FIELD} bind:value={q.onedrive.link} placeholder="https://1drv.ms/f/…" disabled={!data.admin} /></label>
		{/if}
	</div>

	{#if data.admin}
		<div class="flex flex-wrap gap-2">
			<button class={BTN_PRIMARY} disabled={busy} onclick={() => post('quellen', { quellen: q, synoPass })}>{tr('Speichern')}</button>
			{#if data.quellen.synology.album}<button class={BTN} disabled={busy} onclick={() => post('pruefen', 'synology')}>{tr('Synology prüfen')}</button>{/if}
			{#if data.quellen.google.link || (data.quellen.google.modus === 'api' && data.googleCount)}<button class={BTN} disabled={busy} onclick={() => post('pruefen', 'google')}>{tr('Google prüfen')}</button>{/if}
			{#if data.quellen.onedrive.link || (data.quellen.onedrive.modus === 'api' && (data.api.onedrive.ordner || data.api.onedrive.album))}<button class={BTN} disabled={busy} onclick={() => post('pruefen', 'onedrive')}>{tr('OneDrive prüfen')}</button>{/if}
		</div>
	{/if}
</section>

{#if data.admin}
	<section class="{PANEL} mb-6 grid gap-4 p-5 sm:p-6" aria-labelledby="h-notizen">
		<div>
			<h2 id="h-notizen" class="text-lg font-semibold">{tr('Notizen zu den Fotos (KI)')}</h2>
			<p class={HINT}>{tr('Jedes neue Foto bekommt eine kurze, handschriftlich wirkende Notiz – zu sehen auf der Pinnwand und im Fotostapel. Dafür geht das Foto einmal über Home Assistant an die gewählte KI-Aufgabe (z. B. Claude oder ChatGPT).')}</p>
		</div>
		{#if data.kiAufgaben.length}
			<div class="flex flex-wrap items-end gap-3">
				<label class="flex min-h-11 items-center gap-3 font-medium"><input type="checkbox" class="h-5 w-5 rounded border-white/30 bg-white/5 text-glow" bind:checked={ki.an} /> {tr('Notizen erzeugen')}</label>
				<label class="grid gap-1 text-sm">{tr('KI-Aufgabe')}
					<select class={SELECT} bind:value={ki.entity}>
						{#each data.kiAufgaben as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
					</select>
				</label>
				<button class={BTN_PRIMARY} disabled={busy} onclick={() => post('fotoKi', ki)}>{tr('Speichern')}</button>
			</div>
			<p class="text-sm text-muted">
				{tr('{p0} Fotos haben eine Notiz.', { p0: data.notizen.anzahl })}
				{#if data.notizen.offen}{tr('{p0} weitere in Arbeit.', { p0: data.notizen.offen })}{/if}
				{#if data.notizen.anzahl}<button class="ml-2 text-glow underline" disabled={busy} onclick={() => confirm(tr('Alle Notizen löschen? Sie werden danach neu erzeugt.')) && post('notizenNeu', null)}>{tr('Alle neu schreiben')}</button>{/if}
			</p>
		{/if}
		<NotizenListe
			quellen={[
				{ id: 'viucore', name: tr('ViuCore-Album') },
				...(data.quellen.onedrive.link || data.quellen.onedrive.modus === 'api' ? [{ id: 'onedrive', name: 'OneDrive' }] : []),
				...(data.quellen.google.link || data.quellen.google.modus === 'api' ? [{ id: 'google', name: tr('Google Fotos') }] : []),
				...(data.quellen.synology.album ? [{ id: 'synology', name: 'Synology Photos' }] : []),
				...(data.immich.url ? [{ id: 'immich', name: 'Immich' }] : [])
			]}
		/>
		{#if !data.kiAufgaben.length}
			<p class="rounded-xl bg-amber-400/10 px-3 py-2 text-sm text-amber-100">{tr('In Home Assistant gibt es keine KI-Aufgabe (ai_task). Richte z. B. die Integration „Anthropic“ oder „OpenAI Conversation“ ein und lege dort eine KI-Aufgabe an.')}</p>
		{/if}
	</section>
{/if}

<section class="{PANEL} grid gap-4 p-5 sm:p-6" aria-labelledby="h-immich">
	<div>
		<h2 id="h-immich" class="text-lg font-semibold">{tr('Immich')}</h2>
		<p class={HINT}>{tr('Zeigt ein Album aus deiner Immich-Fotosammlung. Den API-Schlüssel legst du in Immich unter Kontoeinstellungen → API-Schlüssel an; er bleibt auf dem Server und wird nie an Tablets gegeben.')}</p>
	</div>
	{#if !data.admin}<p class="text-sm text-muted">{tr('Nur Admins können Immich einrichten.')}</p>{/if}
	<div class="grid gap-3 sm:grid-cols-2">
		<label class="grid gap-1 text-sm">{tr('Adresse')}<input class={FIELD} bind:value={im.url} placeholder="http://192.168.178.10:2283" disabled={!data.admin} /></label>
		<label class="grid gap-1 text-sm">{tr('API-Schlüssel')}<input type="password" autocomplete="off" class={FIELD} bind:value={im.key} placeholder={data.hasKey ? tr('gespeichert – leer lassen zum Behalten') : ''} disabled={!data.admin} /></label>
	</div>
	{#if data.albums.length}
		<label class="grid gap-1 text-sm">
			{tr('Album')}
			<select class={SELECT} bind:value={im.album} disabled={!data.admin}>
				<option value="">{tr('– bitte wählen –')}</option>
				{#each data.albums as a (a.id)}<option value={a.id}>{a.name} ({a.count})</option>{/each}
			</select>
		</label>
	{:else if data.immich.url && data.hasKey && !data.immichError}
		<p class="text-sm text-muted">{tr('Keine Alben gefunden.')}</p>
	{/if}
	{#if data.immichError}<p class="text-sm text-amber-100">{data.immichError}</p>{/if}
	{#if data.admin}<div><button class={BTN} disabled={busy} onclick={() => post('immich', im)}>{data.albums.length ? tr('Speichern') : tr('Verbinden')}</button></div>{/if}
</section>
