<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Spotify-Bibliothek: eigene Playlists, Lieblingssongs (über Home Assistant), Hörbücher mit Kapiteln, Weiterhören
	// (läuft gerade, als Nächstes, zuletzt gehört) und Suche (eigener Spotify-Zugang, Verwaltung → Spotify).
	// Tippen spielt auf dem gewählten Spotify-Lautsprecher, ♥ merkt in „Meine Bibliothek“ (/api/spotify).
	import { onMount, untrack } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { pictureUrl, CARD } from './util';

	type Eintrag = { uri: string; title: string; sub: string; img: string; kind: string };
	type Kapitel = { uri: string; title: string; dauer: number; pos: number; fertig: boolean };
	type Tab = 'playlists' | 'lieblinge' | 'hoerbuecher' | 'weiter' | 'suche';

	let {
		spotifyEntity = '',
		title = '',
		geraet = '',
		start = 'playlists',
		onClose,
		w = 640,
		h = 480
	}: { spotifyEntity?: string; title?: string; geraet?: string; start?: string; onClose?: () => void; w?: number; h?: number } = $props();

	const live = useLive();
	let sp = $derived(spotifyEntity ? live.get(spotifyEntity) : undefined);
	let quellen = $derived(((sp?.attributes?.source_list as string[] | undefined) ?? []).slice(0, 30));
	const norm = (x: unknown) => String(x ?? '').toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
	// Lautsprecher: Vorgabe (z. B. vom Multimedia-Widget) → was Spotify gerade nutzt → erster bekannter
	let wahl = $state('');
	let ziel = $derived(wahl || quellen.find((q) => norm(q) === norm(geraet)) || geraet || String(sp?.attributes?.source ?? '') || quellen[0] || '');

	const TABS: [Tab, string][] = [
		['playlists', tr('Playlists')],
		['lieblinge', tr('Lieblingssongs')],
		['hoerbuecher', tr('Hörbücher')],
		['weiter', tr('Weiterhören')],
		['suche', tr('Suche')]
	];
	let tab = $state<Tab>(untrack(() => (TABS.some(([k]) => k === start) ? (start as Tab) : 'playlists')));
	let api = $state<boolean | null>(null);
	let neuAnmelden = $state(false);
	let daten = $state<Partial<Record<Tab, Eintrag[]>>>({});
	let gruppen = $state<Record<string, Eintrag[]> | null>(null);
	let schlange = $state<{ jetzt: Eintrag | null; danach: Eintrag[] } | null>(null);
	let buch = $state<{ buch: Eintrag; kapitel: Kapitel[] } | null>(null);
	let gemerkt = $state<Record<string, boolean>>({});
	let laden = $state(false);
	let fehler = $state('');
	let ok = $state('');
	let busy = $state('');
	let q = $state('');

	// ♥ nur mit eigenem Zugang und aktuellen Rechten
	let kannMerken = $derived(!!api && !neuAnmelden);
	const merkbar = (e: Eintrag) => /^spotify:(track|album|audiobook|episode|show):/.test(e.uri);
	const einreihbar = (e: Eintrag) => /^spotify:(track|episode):/.test(e.uri);

	async function post<T>(body: Record<string, unknown>): Promise<T> {
		const r = await fetch('/api/spotify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entity: spotifyEntity, ...body }) });
		if (!r.ok) {
			const t = await r.text();
			let m = t;
			try {
				m = JSON.parse(t).message ?? t;
			} catch {
				/* Text */
			}
			throw new Error(m || tr('Fehlgeschlagen'));
		}
		return r.json();
	}
	const zeige = (m: string, gut = false) => {
		if (gut) ok = m;
		else fehler = m;
		setTimeout(() => (gut ? (ok = '') : (fehler = '')), 5000);
	};

	/** Herz-Zustand für Einträge nachladen, die noch unbekannt sind */
	async function pruefeHerzen(liste: Eintrag[]) {
		if (!kannMerken) return;
		const uris = liste.filter((e) => merkbar(e) && !(e.uri in gemerkt)).map((e) => e.uri).slice(0, 200);
		if (!uris.length) return;
		try {
			Object.assign(gemerkt, (await post<{ gemerkt: Record<string, boolean> }>({ action: 'gemerkt', uris })).gemerkt);
		} catch {
			/* Herzen sind Zugabe – Liste trotzdem zeigen */
		}
	}

	async function ladeWeiter() {
		laden = true;
		try {
			const [s, z] = await Promise.all([
				api ? post<{ jetzt: Eintrag | null; danach: Eintrag[] }>({ action: 'warteschlange' }).catch(() => null) : Promise.resolve(null),
				post<{ items: Eintrag[] }>({ action: 'zuletzt' })
			]);
			schlange = s;
			daten.weiter = z.items;
			pruefeHerzen([...(s?.jetzt ? [s.jetzt] : []), ...(s?.danach ?? []), ...z.items]);
		} catch (e) {
			zeige((e as Error).message);
		} finally {
			laden = false;
		}
	}

	async function lade(t: Tab) {
		if (t === 'suche' || daten[t] || !spotifyEntity) return;
		if (t === 'hoerbuecher' && !api) return;
		if (t === 'weiter') return ladeWeiter();
		laden = true;
		try {
			const r =
				t === 'hoerbuecher'
					? await post<{ items: Eintrag[] }>({ action: 'hoerbuecher' })
					: await post<{ items: Eintrag[] }>({ action: 'bibliothek', bereich: t === 'playlists' ? 'current_user_playlists' : 'current_user_saved_tracks' });
			daten[t] = r.items;
			// Lieblingssongs und gespeicherte Hörbücher sind per Definition gemerkt
			if (t === 'lieblinge' || t === 'hoerbuecher') for (const e of r.items) gemerkt[e.uri] ??= true;
		} catch (e) {
			zeige((e as Error).message);
		} finally {
			laden = false;
		}
	}
	async function suchen(e: SubmitEvent) {
		e.preventDefault();
		if (!q.trim()) return;
		laden = true;
		gruppen = null;
		try {
			gruppen = (await post<{ gruppen: Record<string, Eintrag[]> }>({ action: 'suche', q: q.trim() })).gruppen;
			pruefeHerzen(Object.values(gruppen).flat());
		} catch (err) {
			zeige((err as Error).message);
		} finally {
			laden = false;
		}
	}
	async function spiele(e: { uri: string; title: string }, kontext = '') {
		if (busy) return;
		busy = e.uri;
		try {
			await post({ action: 'play', uri: e.uri, geraet: ziel, ...(kontext ? { kontext } : {}) });
			zeige(tr('„{q}“ startet auf {ziel}', { q: e.title, ziel: ziel || 'Spotify' }), true);
		} catch (err) {
			zeige((err as Error).message);
		} finally {
			setTimeout(() => (busy = ''), 1200);
		}
	}
	async function einreihen(e: Eintrag) {
		try {
			await post({ action: 'einreihen', uri: e.uri, geraet: ziel });
			zeige(tr('„{q}“ kommt als Nächstes', { q: e.title }), true);
			if (tab === 'weiter' && api) schlange = await post<{ jetzt: Eintrag | null; danach: Eintrag[] }>({ action: 'warteschlange' }).catch(() => schlange);
		} catch (err) {
			zeige((err as Error).message);
		}
	}
	async function herz(e: Eintrag) {
		const an = !gemerkt[e.uri];
		gemerkt[e.uri] = an;
		try {
			await post({ action: 'merken', uri: e.uri, an });
			zeige(an ? tr('„{q}“ gemerkt', { q: e.title }) : tr('„{q}“ entfernt', { q: e.title }), true);
			// Listen „Lieblingssongs“ / „Hörbücher“ beim nächsten Öffnen frisch laden
			if (e.kind === 'track' && tab !== 'lieblinge') delete daten.lieblinge;
			if (e.kind === 'audiobook' && tab !== 'hoerbuecher') delete daten.hoerbuecher;
		} catch (err) {
			gemerkt[e.uri] = !an;
			zeige((err as Error).message);
		}
	}
	async function oeffneBuch(e: Eintrag) {
		if (!api) return spiele(e);
		laden = true;
		try {
			buch = await post<{ buch: Eintrag; kapitel: Kapitel[] }>({ action: 'hoerbuch', id: e.uri.split(':')[2] });
			pruefeHerzen([buch.buch]);
		} catch (err) {
			zeige((err as Error).message);
		} finally {
			laden = false;
		}
	}
	const tippe = (e: Eintrag) => (e.kind === 'audiobook' ? oeffneBuch(e) : spiele(e));

	onMount(async () => {
		try {
			const s = await post<{ api: boolean; neuAnmelden?: boolean }>({ action: 'status' });
			api = s.api;
			neuAnmelden = !!s.neuAnmelden;
		} catch {
			api = false;
		}
		// Laden übernimmt der $effect, sobald api feststeht
	});
	$effect(() => {
		if (api !== null) lade(tab);
	});
	const wechsle = (k: Tab) => {
		tab = k;
		buch = null;
		if (k === 'weiter' && daten.weiter) ladeWeiter();
	};

	const bildUrl = (i: string) => (i.startsWith('/') ? pictureUrl(i) : i);
	const zeit = (ms: number) => {
		const s = Math.round(ms / 1000);
		const hh = Math.floor(s / 3600);
		const mm = Math.floor((s % 3600) / 60);
		const ss = String(s % 60).padStart(2, '0');
		return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
	};
	let klein = $derived(h < 300 || w < 420);
	let kachel = $derived(klein ? 96 : 128);
	const GRUPPEN: [string, string][] = [
		['playlist', tr('Playlists')],
		['audiobook', tr('Hörbücher')],
		['track', tr('Songs')],
		['album', tr('Alben')]
	];
	// Hörbuch: erstes angefangenes, sonst erstes ungehörtes Kapitel
	let weiterKapitel = $derived(buch ? (buch.kapitel.find((k) => !k.fertig && k.pos > 0) ?? buch.kapitel.find((k) => !k.fertig)) : undefined);
</script>

{#snippet herzKnopf(e: Eintrag, klasse = '')}
	{#if kannMerken && merkbar(e)}
		<button class="herz {klasse}" class:an={gemerkt[e.uri]} aria-pressed={!!gemerkt[e.uri]} aria-label={gemerkt[e.uri] ? tr('{t} aus der Bibliothek entfernen', { t: e.title }) : tr('{t} merken', { t: e.title })} onclick={() => herz(e)}>
			<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.6 0 5.8 3.5 4.5 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" /></svg>
		</button>
	{/if}
{/snippet}

{#snippet kacheln(liste: Eintrag[])}
	<div class="grid gap-3" style="grid-template-columns:repeat(auto-fill,minmax({kachel}px,1fr))">
		{#each liste as e (e.uri)}
			<div class="relative">
				<button class="kachel block w-full text-left" class:laeuft={busy === e.uri} onclick={() => tippe(e)} aria-label={e.kind === 'audiobook' && api ? tr('{t} öffnen', { t: e.title }) : tr('{t} abspielen', { t: e.title })}>
					<span class="cover relative block aspect-square overflow-hidden rounded-xl">
						{#if e.img}<img src={bildUrl(e.img)} alt="" loading="lazy" class="h-full w-full object-cover" />{:else}<span class="grid h-full w-full place-items-center text-2xl opacity-50">♪</span>{/if}
						<span class="play" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z" /></svg></span>
					</span>
					<span class="wd-label mt-1.5 line-clamp-2 block text-[13px] leading-tight">{e.title}</span>
					{#if e.sub && !klein}<span class="wd-sub block truncate text-[11.5px]">{e.sub}</span>{/if}
				</button>
				{@render herzKnopf(e, 'auf-kachel')}
			</div>
		{/each}
	</div>
{/snippet}

{#snippet zeilen(liste: Eintrag[])}
	<div class="flex flex-col gap-1">
		{#each liste as e, i (e.uri + i)}
			<div class="zeile flex items-center gap-1 rounded-xl pr-1" class:laeuft={busy === e.uri}>
				<button class="flex min-w-0 flex-1 items-center gap-3 px-2 py-1.5 text-left" onclick={() => tippe(e)}>
					{#if e.img}<img src={bildUrl(e.img)} alt="" loading="lazy" class="h-10 w-10 shrink-0 rounded-md object-cover" />{:else}<span class="cover h-10 w-10 shrink-0 rounded-md"></span>{/if}
					<span class="min-w-0 flex-1">
						<span class="wd-label block truncate text-[14px]">{e.title}</span>
						{#if e.sub}<span class="wd-sub block truncate text-[12px]">{e.sub}</span>{/if}
					</span>
					<svg aria-hidden="true" class="shrink-0 opacity-60" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z" /></svg>
				</button>
				{#if einreihbar(e) && !klein}
					<button class="aktion" aria-label={tr('{t} als Nächstes spielen', { t: e.title })} title={tr('Als Nächstes spielen')} onclick={() => einreihen(e)}>
						<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h12M4 12h12M4 18h7M18 15v6M15 18h6" /></svg>
					</button>
				{/if}
				{@render herzKnopf(e, 'aktion')}
			</div>
		{/each}
	</div>
{/snippet}

{#snippet hinweisApi()}
	<p class="wd-sub rounded-xl p-4 text-[14px]" style="background:var(--wd-well)">{tr('Für Hörbücher und die Suche einmal in der Verwaltung unter „Spotify“ anmelden.')}</p>
{/snippet}

<div class="relative flex h-full w-full flex-col gap-3 overflow-hidden p-4 {CARD}">
	<div class="flex shrink-0 items-center gap-2">
		<div class="wd-eyebrow min-w-0 truncate">{title || 'Spotify'}</div>
		<div class="ml-auto flex shrink-0 items-center gap-2">
			{#if quellen.length}
				<label class="flex items-center gap-1.5 text-[12px]">
					{#if !klein}<span class="wd-sub">{tr('Abspielen auf')}</span>{/if}
					<select class="wd-well max-w-[190px] truncate rounded-lg border-0 py-1 pr-7 pl-2 text-[13px] text-[color:var(--wd-fg)]" aria-label={tr('Spotify-Lautsprecher')} value={ziel} onchange={(e) => (wahl = e.currentTarget.value)}>
						{#if ziel && !quellen.includes(ziel)}<option value={ziel}>{ziel}</option>{/if}
						{#each quellen as s (s)}<option value={s}>{s}</option>{/each}
					</select>
				</label>
			{/if}
			{#if onClose}<button class="wd-btn h-9 w-9 !rounded-full" aria-label={tr('Schließen')} onclick={onClose}>✕</button>{/if}
		</div>
	</div>
	<div class="tabs flex shrink-0 gap-1.5 overflow-x-auto" role="tablist" aria-label={tr('Bereich')}>
		{#each TABS as [k, label] (k)}
			<button role="tab" aria-selected={tab === k} class="tab" class:an={tab === k} onclick={() => wechsle(k)}>{label}</button>
		{/each}
	</div>

	<div class="inhalt min-h-0 flex-1 overflow-y-auto pr-1">
		{#if api && neuAnmelden}
			<p class="wd-sub mb-3 rounded-xl px-3 py-2 text-[12.5px]" style="background:var(--wd-well)">{tr('Für ♥, zuletzt gehört und Hörbuch-Fortschritt einmal in der Verwaltung unter „Spotify“ neu anmelden.')}</p>
		{/if}
		{#if !spotifyEntity}
			<p class="wd-sub text-[14px]">{tr('Kein Spotify-Player gewählt (Integration „Spotify“ in Home Assistant).')}</p>
		{:else if buch}
			{@const b = buch.buch}
			<button class="wd-sub mb-3 flex items-center gap-1 text-[13px]" onclick={() => (buch = null)}>‹ {tr('Hörbücher')}</button>
			<div class="mb-4 flex items-center gap-4">
				{#if b.img}<img src={bildUrl(b.img)} alt="" class="h-24 w-24 shrink-0 rounded-xl object-cover" />{/if}
				<div class="min-w-0 flex-1">
					<div class="wd-label line-clamp-2 text-[17px] font-semibold leading-tight">{b.title}</div>
					{#if b.sub}<div class="wd-sub truncate text-[13px]">{b.sub}</div>{/if}
					<div class="mt-2 flex items-center gap-2">
						<button class="wd-btn is-on h-10 gap-2 px-4 text-[14px] font-semibold" style="display:inline-flex;--wd-c:#1ed760" disabled={!!busy} onclick={() => spiele(b)}>
							<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z" /></svg>{weiterKapitel && weiterKapitel !== buch.kapitel[0] ? tr('Fortsetzen') : tr('Abspielen')}
						</button>
						{@render herzKnopf(b, 'aktion')}
					</div>
				</div>
			</div>
			<div class="flex flex-col gap-1">
				{#each buch.kapitel as k, i (k.uri)}
					<button class="zeile flex items-center gap-3 rounded-xl px-2 py-2 text-left" class:laeuft={busy === k.uri} class:aktuell={k === weiterKapitel} onclick={() => spiele(k, b.uri)}>
						<span class="wd-sub w-7 shrink-0 text-right text-[12px] tabular-nums">{i + 1}</span>
						<span class="min-w-0 flex-1">
							<span class="wd-label block truncate text-[14px]" class:opacity-60={k.fertig}>{k.title}</span>
							{#if k.pos > 0 && !k.fertig && k.dauer}<span class="balken mt-1 block"><span style="width:{Math.min(100, (k.pos / k.dauer) * 100)}%"></span></span>{/if}
						</span>
						<span class="wd-sub shrink-0 text-[12px] tabular-nums">{k.fertig ? '✓' : k.pos > 0 && k.dauer ? tr('noch {z}', { z: zeit(k.dauer - k.pos) }) : zeit(k.dauer)}</span>
					</button>
				{/each}
			</div>
		{:else if tab === 'suche'}
			{#if api === false}
				{@render hinweisApi()}
			{:else}
				<form class="mb-3 flex gap-2" onsubmit={suchen}>
					<input bind:value={q} maxlength="100" placeholder={tr('Playlist, Titel, Album oder Hörbuch')} aria-label={tr('Suchen')} class="wd-well h-11 min-w-0 flex-1 rounded-xl border-0 px-3 text-[15px] text-[color:var(--wd-fg)] placeholder:opacity-50" />
					<button type="submit" class="wd-btn is-on h-11 px-4 text-[14px] font-semibold" style="--wd-c:#1ed760" disabled={!q.trim() || laden}>{tr('Suchen')}</button>
				</form>
				{#if gruppen}
					{#each GRUPPEN as [k, label] (k)}
						{#if gruppen[k]?.length}
							<div class="wd-eyebrow mt-2 mb-2">{label}</div>
							{#if k === 'track'}{@render zeilen(gruppen[k])}{:else}{@render kacheln(gruppen[k])}{/if}
						{/if}
					{/each}
					{#if !GRUPPEN.some(([k]) => gruppen?.[k]?.length)}<p class="wd-sub text-[14px]">{tr('Nichts gefunden.')}</p>{/if}
				{/if}
			{/if}
		{:else if tab === 'hoerbuecher' && api === false}
			{@render hinweisApi()}
		{:else if laden && !daten[tab]}
			<p class="wd-sub text-[14px]">{tr('Lädt …')}</p>
		{:else if tab === 'weiter'}
			<div class="mb-2 flex items-center">
				<div class="wd-eyebrow">{tr('Läuft gerade')}</div>
				<button class="aktion ml-auto" aria-label={tr('Aktualisieren')} disabled={laden} onclick={ladeWeiter}>↻</button>
			</div>
			{#if schlange?.jetzt}
				{@render zeilen([schlange.jetzt])}
			{:else}
				<p class="wd-sub mb-2 text-[13px]">{api ? tr('Gerade läuft nichts.') : tr('Für „Läuft gerade“ und „Als Nächstes“ einmal in der Verwaltung unter „Spotify“ anmelden.')}</p>
			{/if}
			{#if schlange?.danach.length}
				<div class="wd-eyebrow mt-4 mb-2">{tr('Als Nächstes')}</div>
				{@render zeilen(schlange.danach)}
			{/if}
			<div class="wd-eyebrow mt-4 mb-2">{tr('Zuletzt gehört')}</div>
			{#if daten.weiter?.length}
				{@render zeilen(daten.weiter)}
			{:else}
				<p class="wd-sub text-[13px]">{tr('Nichts gefunden.')}</p>
			{/if}
		{:else if daten[tab]}
			{@const liste = daten[tab] ?? []}
			{#if tab === 'lieblinge'}
				<button class="wd-btn is-on mb-3 h-11 gap-2 px-4 text-[14px] font-semibold" style="display:inline-flex;--wd-c:#1ed760" disabled={!liste.length || !!busy} onclick={() => spiele({ uri: 'spotify://current_user_saved_tracks', title: tr('Lieblingssongs') })}>
					<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z" /></svg>{tr('Alle abspielen')}
				</button>
				{@render zeilen(liste)}
			{:else}
				{@render kacheln(liste)}
			{/if}
			{#if !liste.length}
				<p class="wd-sub text-[14px]">{tab === 'hoerbuecher' ? tr('Keine gespeicherten Hörbücher – über „Suche“ findest du alle.') : tr('Nichts gefunden.')}</p>
			{/if}
		{/if}
	</div>

	{#if fehler || ok}
		<div class="meldung absolute right-3 bottom-3 left-3 rounded-lg px-3 py-2 text-[12px]" class:gut={!!ok} role={fehler ? 'alert' : 'status'}>{fehler || ok}</div>
	{/if}
</div>

<style>
	.tabs {
		scrollbar-width: none;
	}
	.tab {
		height: 32px;
		padding: 0 12px;
		border-radius: 999px;
		font-size: 12.5px;
		font-weight: 600;
		white-space: nowrap;
		color: rgba(var(--wd-rgb), 0.75);
		background: var(--wd-well);
	}
	.tab.an {
		color: #0b1a14;
		background: linear-gradient(180deg, #b8f5cf, #5fdc95);
	}
	.inhalt {
		scrollbar-width: thin;
	}
	.cover {
		background: rgba(var(--wd-rgb), 0.08);
		box-shadow: inset 0 0 0 1px rgba(var(--wd-rgb), 0.1);
	}
	.kachel .play {
		position: absolute;
		right: 6px;
		bottom: 6px;
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		border-radius: 50%;
		color: #0b1a14;
		background: #1ed760;
		opacity: 0;
		transform: translateY(4px);
		transition:
			opacity 0.15s,
			transform 0.15s;
	}
	.kachel:hover .play,
	.kachel:focus-visible .play,
	.kachel.laeuft .play {
		opacity: 1;
		transform: none;
	}
	.kachel:active .cover {
		transform: scale(0.97);
	}
	.zeile:hover,
	.zeile.laeuft {
		background: var(--wd-well);
	}
	.zeile.aktuell {
		box-shadow: inset 3px 0 0 #1ed760;
	}
	.aktion {
		display: grid;
		place-items: center;
		width: 38px;
		height: 38px;
		flex-shrink: 0;
		border-radius: 50%;
		color: rgba(var(--wd-rgb), 0.7);
	}
	.aktion:hover {
		background: var(--wd-well);
	}
	.herz svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
	}
	.herz.an {
		color: #1ed760;
	}
	.herz.an svg {
		fill: currentColor;
	}
	.herz.auf-kachel {
		position: absolute;
		top: 6px;
		right: 6px;
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		color: #fff;
		background: rgba(0, 0, 0, 0.45);
	}
	.herz.auf-kachel.an {
		color: #1ed760;
	}
	.balken {
		height: 3px;
		border-radius: 2px;
		background: rgba(var(--wd-rgb), 0.15);
		overflow: hidden;
	}
	.balken span {
		display: block;
		height: 100%;
		background: #1ed760;
	}
	.meldung {
		color: #3a2300;
		background: #ffd59a;
	}
	.meldung.gut {
		color: #08311b;
		background: #b8f5cf;
	}
</style>
