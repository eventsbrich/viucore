<script lang="ts">
	import GeraeteAnmeldung from '#lib/admin/GeraeteAnmeldung.svelte';
	import { t as tr } from '#lib/i18n.svelte.ts';
	// OneDrive / Google Fotos über die offizielle Schnittstelle: Client-ID, Anmeldung per Code, Auswahl der Bilder
	import { deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { onDestroy } from 'svelte';
	import { BTN, BTN_PRIMARY, FIELD, HINT } from '#lib/admin/ui.ts';
	import type { ApiConfig, PickStatus } from '#lib/server/fotoapi.ts';

	let {
		a,
		cfg,
		connected,
		hasSecret = false,
		pick = { state: 'aus' },
		count = 0,
		admin
	}: { a: 'onedrive' | 'google'; cfg: ApiConfig; connected: boolean; hasSecret?: boolean; pick?: PickStatus; count?: number; admin: boolean } = $props();

	let clientId = $state('');
	let mandant = $state('');
	let secret = $state('');
	$effect(() => {
		clientId = cfg[a].clientId;
		mandant = a === 'onedrive' ? (cfg.onedrive.mandant ?? '') : '';
		secret = '';
	});
	let msg = $state('');
	let err = $state('');
	let busy = $state(false);
	let login = $state<{ code: string; url: string; info?: string; fehler?: boolean; ok?: boolean } | null>(null);
	let picking = $state<{ url: string; qr: string } | null>(null);
	let live = $state<PickStatus | null>(null);
	let browse = $state<{ pfad: string; ordner: { name: string; pfad: string; n: number }[]; alben: { id: string; name: string; n: number }[]; bilder: number } | null>(null);
	let timer: ReturnType<typeof setInterval> | undefined;
	onDestroy(() => clearInterval(timer));

	async function act<T = Record<string, unknown>>(action: string, payload: unknown): Promise<T | null> {
		busy = true;
		err = '';
		msg = '';
		try {
			const fd = new FormData();
			fd.set('json', JSON.stringify(payload));
			const res = await fetch('?/' + action, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
			const r = deserialize(await res.text());
			if (r.type === 'failure') {
				err = String((r.data as { error?: string })?.error ?? tr('Fehler'));
				return null;
			}
			return r.type === 'success' ? ((r.data ?? {}) as T) : null;
		} catch (e) {
			err = (e as Error).message;
			return null;
		} finally {
			busy = false;
		}
	}
	const NAME = $derived(a === 'onedrive' ? tr('Microsoft') : tr('Google'));

	async function save() {
		const r = await act('apiSave', { a, cfg: a === 'onedrive' ? { clientId, mandant } : { clientId }, secret: a === 'google' && secret ? secret : undefined });
		if (r) {
			msg = tr('Gespeichert.');
			await invalidateAll();
		}
	}
	async function connect() {
		const r = await act<{ code: string; url: string }>('apiLogin', a);
		if (!r) return;
		login = r;
		clearInterval(timer);
		timer = setInterval(async () => {
			const p = await act<{ result: string }>('apiPoll', a);
			if (!p || p.result === 'warten' || !login) return;
			clearInterval(timer);
			if (p.result === 'ok') {
				login.ok = true;
				msg = tr('Verbunden.');
				await invalidateAll();
			} else {
				login.fehler = true;
				login.info = p.result;
			}
		}, 5000);
	}
	async function off() {
		if (!confirm(tr('Verbindung zu {p0} trennen?', { p0: a === 'onedrive' ? 'OneDrive' : 'Google Fotos' }))) return;
		if (await act('apiOff', a)) await invalidateAll();
	}

	// ---------- OneDrive: Ordner/Album wählen ----------
	async function open(pfad: string) {
		const r = await act<{ browse: NonNullable<typeof browse> }>('odBrowse', pfad);
		if (r) browse = { ...r.browse, pfad };
	}
	async function choose(sel: { ordner?: string; album?: string }) {
		const r = await act('apiSave', { a: 'onedrive', cfg: { ordner: sel.ordner ?? '', album: sel.album ?? '' } });
		if (r) {
			browse = null;
			msg = tr('Auswahl gespeichert.');
			await invalidateAll();
		}
	}

	// ---------- Google: Fotos auswählen ----------
	async function startPick(modus: 'neu' | 'dazu') {
		const r = await act<{ url: string; qr: string }>('gPick', modus);
		if (!r) return;
		picking = r;
		live = { state: 'auswahl', url: r.url };
		clearInterval(timer);
		timer = setInterval(async () => {
			const p = await act<{ status: PickStatus }>('gPoll', null);
			if (!p) return;
			live = p.status;
			if (p.status.state !== 'auswahl') picking = null;
			if (p.status.state === 'fertig' || p.status.state === 'fehler') {
				clearInterval(timer);
				await invalidateAll();
			}
		}, 4000);
	}
	let st = $derived(live ?? pick);
</script>

<div class="grid gap-3">
	{#if !admin}
		<p class="text-sm text-muted">{tr('Nur Admins können das einrichten.')}</p>
	{:else}
		<details class="rounded-xl bg-black/20 p-3 text-sm" open={!cfg[a].clientId}>
			<summary class="cursor-pointer font-medium">{tr('Einmalig: App bei')} {NAME} {tr('registrieren')}</summary>
			{#if a === 'onedrive'}
				<ol class="mt-2 grid list-decimal gap-1 pl-5 text-white/80">
					<li><a class="text-glow underline" href="https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade" target="_blank" rel="noreferrer">{tr('Microsoft Entra → App-Registrierungen')}</a> {tr('→ „Neue Registrierung“, Name z. B. „ViuCore Fotos“.')}</li>
					<li>{tr('Kontotypen: „Konten in allen Organisationsverzeichnissen und persönliche Microsoft-Konten“ – oder „Nur Konten in diesem Organisationsverzeichnis“, dann unten die „Verzeichnis-ID (Mandant)“ eintragen.')}</li>
					<li>{tr('Unter „Authentifizierung“: „Öffentliche Clientflows zulassen“ auf')} <b>{tr('Ja')}</b>.</li>
					<li>{tr('Unter „API-Berechtigungen“: Microsoft Graph → Delegiert →')} <span class="font-mono">{tr('Files.Read')}</span> {tr('(und')} <span class="font-mono">{tr('User.Read')}</span>).</li>
					<li>{tr('Die „Anwendungs-ID (Client)“ hier eintragen. Ein Geheimnis braucht es nicht.')}</li>
				</ol>
			{:else}
				<ol class="mt-2 grid list-decimal gap-1 pl-5 text-white/80">
					<li><a class="text-glow underline" href="https://console.cloud.google.com/apis/library/photospicker.googleapis.com" target="_blank" rel="noreferrer">{tr('Google Cloud Console')}</a>{tr(': Projekt anlegen und die')} <b>{tr('Google Photos Picker API')}</b> {tr('aktivieren.')}</li>
					<li>{tr('„OAuth-Zustimmungsbildschirm“ einrichten (Extern; sich selbst als Testnutzer eintragen).')}</li>
					<li>{tr('„Anmeldedaten“ → OAuth-Client-ID → Typ')} <b>{tr('„Fernseher und Geräte mit begrenzter Eingabe“')}</b>.</li>
					<li>{tr('Client-ID und Clientschlüssel hier eintragen.')}</li>
				</ol>
			{/if}
		</details>
		<div class="grid gap-2 sm:grid-cols-2">
			<label class="grid gap-1 text-sm">{tr('Client-ID')}<input class={FIELD} bind:value={clientId} placeholder={a === 'onedrive' ? tr('1234abcd-…') : tr('…apps.googleusercontent.com')} autocomplete="off" /></label>
			{#if a === 'onedrive'}
				<label class="grid gap-1 text-sm">{tr('Verzeichnis (Mandanten-ID) – optional')}<input class={FIELD} bind:value={mandant} placeholder={tr('leer = alle Konten')} autocomplete="off" /></label>
			{/if}
			{#if a === 'google'}
				<label class="grid gap-1 text-sm">{tr('Clientschlüssel')}<input type="password" class={FIELD} bind:value={secret} placeholder={hasSecret ? tr('gespeichert – leer lassen zum Behalten') : ''} autocomplete="off" /></label>
			{/if}
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<button class={BTN} disabled={busy} onclick={save}>{tr('Speichern')}</button>
			{#if cfg[a].clientId}
				{#if connected}
					<span class="text-sm text-mint">{tr('✓ verbunden')}{cfg[a].konto && cfg[a].konto !== 'verbunden' ? ` als ${cfg[a].konto}` : ''}</span>
					<button class={BTN} disabled={busy} onclick={off}>{tr('Trennen')}</button>
				{:else}
					<button class={BTN_PRIMARY} disabled={busy || !!login} onclick={connect}>{tr('Bei')} {NAME} {tr('anmelden')}</button>
				{/if}
			{/if}
		</div>
		{#if login}
			<GeraeteAnmeldung
				anbieter={NAME}
				url={login.url}
				code={login.code}
				info={login.info ?? ''}
				fehler={!!login.fehler}
				ok={!!login.ok}
				okText={tr('{p0} ist verbunden.', { p0: a === 'onedrive' ? 'OneDrive' : 'Google Fotos' })}
				onschliessen={() => {
					clearInterval(timer);
					login = null;
				}}
				onneu={connect}
			/>
		{/if}

		{#if connected && a === 'onedrive'}
			<div class="grid gap-2">
				<p class="text-sm">
					{tr('Quelle:')} {#if cfg.onedrive.album}<b>{tr('Album')}</b>{:else if cfg.onedrive.ordner}<b class="font-mono">/{cfg.onedrive.ordner}</b>{:else}<span class="text-amber-100">{tr('noch nichts gewählt')}</span>{/if}
					<button class="ml-2 text-glow underline" disabled={busy} onclick={() => open(cfg.onedrive.ordner)}>{cfg.onedrive.album || cfg.onedrive.ordner ? tr('ändern') : tr('auswählen')}</button>
				</p>
				{#if browse}
					<div class="grid max-h-80 gap-1 overflow-y-auto rounded-xl bg-black/20 p-2 text-sm">
						<div class="flex items-center gap-2 px-2 py-1">
							<span class="font-mono text-muted">/{browse.pfad}</span>
							{#if browse.pfad}<button class="text-glow underline" onclick={() => open(browse!.pfad.split('/').slice(0, -1).join('/'))}>{tr('↑ zurück')}</button>{/if}
							{#if browse.pfad}<button class="{BTN} ml-auto min-h-9 py-1" onclick={() => choose({ ordner: browse!.pfad })}>{tr('Diesen Ordner nehmen (')}{browse.bilder} {tr('Bilder)')}</button>{/if}
						</div>
						{#each browse.alben as al (al.id)}
							<button class="flex min-h-10 items-center gap-2 rounded-lg px-2 text-left hover:bg-white/10" onclick={() => choose({ album: al.id })}>🖼️ {al.name} <span class="ml-auto text-xs text-muted">{tr('Album ·')} {al.n}</span></button>
						{/each}
						{#each browse.ordner as o (o.pfad)}
							<button class="flex min-h-10 items-center gap-2 rounded-lg px-2 text-left hover:bg-white/10" onclick={() => open(o.pfad)}>📁 {o.name} <span class="ml-auto text-xs text-muted">{o.n}</span></button>
						{:else}
							{#if !browse.alben.length}<p class="px-2 text-muted">{tr('Keine Unterordner.')}</p>{/if}
						{/each}
					</div>
				{/if}
			</div>
		{/if}

		{#if connected && a === 'google'}
			<div class="grid gap-2">
				<p class="text-sm">{count ? tr('{count} Fotos übernommen.', { count }) : tr('Noch keine Fotos ausgewählt.')}</p>
				<div class="flex flex-wrap gap-2">
					<button class={BTN_PRIMARY} disabled={busy || st.state === 'laden'} onclick={() => startPick('neu')}>{tr('Fotos auswählen')}</button>
					{#if count}<button class={BTN} disabled={busy || st.state === 'laden'} onclick={() => startPick('dazu')}>{tr('Weitere dazu')}</button>{/if}
				</div>
				{#if picking}
					<div class="flex flex-wrap items-center gap-4 rounded-xl bg-glow/10 p-3 text-sm">
						<div class="w-32 shrink-0 rounded-lg bg-white p-1">{@html picking.qr}</div>
						<div class="min-w-0 flex-1">
							{tr('Mit dem Handy scannen oder')} <a class="font-semibold text-glow underline" href={picking.url} target="_blank" rel="noreferrer">{tr('hier öffnen')}</a>{tr(', in Google Fotos die Bilder (oder ein ganzes Album) auswählen und auf „Fertig“ tippen.')}
							<p class="mt-1 text-xs text-muted">{tr('Höchstens 1000 Fotos. ViuCore lädt sie danach herunter.')}</p>
						</div>
					</div>
				{/if}
				{#if st.state === 'laden'}<p class="text-sm">{tr('Lade Fotos …')} {st.done} {tr('von')} {st.total}</p>{/if}
				{#if st.state === 'fertig' && live}<p class="text-sm text-mint">{tr('Fertig –')} {st.n} {tr('Fotos im Fotorahmen.')}</p>{/if}
				{#if st.state === 'fehler'}<p class="text-sm text-amber-100">{st.text}</p>{/if}
				<p class={HINT}>{tr('Google erlaubt Apps seit 2025 nur noch Zugriff auf Fotos, die man selbst auswählt. Neue Bilder im Album kommen deshalb nicht automatisch dazu – dann „Weitere dazu“ wählen.')}</p>
			</div>
		{/if}
		{#if msg}<p role="status" class="text-sm text-mint">{msg}</p>{/if}
		{#if err}<p role="alert" class="text-sm text-amber-100">{err}</p>{/if}
	{/if}
</div>
