<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Multimedia: mehrere Lautsprecher/Räume (Echo, Fire TV, Sonos …) in einem Widget.
	// Cover, Titel, Steuerung (nur was das Gerät kann), Lautstärke, Stumm,
	// Favoriten „auf Gerät X abspielen“ (Echo: per Alexa-Satz „Spiele … von Spotify“ über /api/alexa)
	// und – mit Spotify-Integration – Spotify-Connect-Lautsprecher wählen.
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, pictureUrl, CARD } from './util';
	import SpotifyBibliothek from './SpotifyBibliothek.svelte';
	import { untrack } from 'svelte';

	let {
		entity = '',
		player2Entity = '',
		player3Entity = '',
		player4Entity = '',
		player5Entity = '',
		player6Entity = '',
		spotifyEntity = '',
		name = '',
		labels = '',
		favorites = tr('Chillout, Weihnachtsmusik, Deutschrap, Mein Mix'),
		source = 'Spotify',
		alexaLang = 'de',
		w = 640,
		h = 360
	}: Record<string, string> & { w?: number; h?: number } = $props();

	const live = useLive();
	// Feature-Bits von media_player
	const F = { PAUSE: 1, VOL: 4, MUTE: 8, PREV: 16, NEXT: 32, STOP: 4096, PLAY: 16384 };

	let ids = $derived([entity, player2Entity, player3Entity, player4Entity, player5Entity, player6Entity].filter((x) => x && x.startsWith('media_player.')));
	let namen = $derived(labels.split(',').map((s) => s.trim()));
	let sel = $state('');
	let aktiv = $derived(ids.includes(sel) ? sel : (ids.find((id) => live.get(id)?.state === 'playing') ?? ids[0] ?? ''));
	const labelOf = (id: string) => namen[ids.indexOf(id)] || nameOf(live.get(id), id.split('.')[1]);

	let st = $derived(live.get(aktiv));
	let a = $derived(st?.attributes ?? {});
	let feat = $derived(Number(a.supported_features ?? 0));
	const kann = (bit: number) => (feat & bit) === bit;
	let offline = $derived(!st || st.state === 'unavailable');

	// Spotify (falls eingebunden): Metadaten nehmen, wenn das gewählte Gerät selbst keine liefert
	let sp = $derived(spotifyEntity ? live.get(spotifyEntity) : undefined);
	let spA = $derived(sp?.attributes ?? {});
	let spAktiv = $derived(!!sp && ['playing', 'paused'].includes(sp.state));
	// Spotify nennt Geräte mit ihrem Alexa-Namen; im Widget kann eine eigene Beschriftung stehen → gegen alle Namen prüfen
	const norm = (x: unknown) => String(x ?? '').toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
	let spHier = $derived.by(() => {
		if (!spAktiv || a.media_title) return false;
		const q = norm(spA.source);
		return !!q && [labelOf(aktiv), a.friendly_name, aktiv.split('.')[1]].some((n) => norm(n) === q);
	});
	// Läuft Spotify auf dem Gerät, steuern Pause/Weiter/Zurück den Spotify-Player (der Echo selbst kann das nicht)
	let tZiel = $derived(spHier ? spotifyEntity : aktiv);
	let tSt = $derived(spHier ? sp : st);
	let tFeat = $derived(Number(tSt?.attributes?.supported_features ?? 0));
	const kannT = (bit: number) => (tFeat & bit) === bit;
	let playing = $derived(tSt?.state === 'playing');
	let paused = $derived(tSt?.state === 'paused');
	let meta = $derived(spHier ? spA : a);
	let cover = $derived(pictureUrl(meta.entity_picture));
	let title = $derived(String(meta.media_title ?? ''));
	let artist = $derived(String(meta.media_artist ?? meta.media_album_name ?? meta.app_name ?? ''));
	let spotifyQuellen = $derived(((spA.source_list as string[] | undefined) ?? []).slice(0, 20));
	// Spotify-Name des gewählten Geräts (Spotify kennt die Alexa-Namen, nicht die eigene Beschriftung)
	let spName = $derived(spotifyQuellen.find((q) => [labelOf(aktiv), a.friendly_name, aktiv.split('.')[1]].some((n) => norm(n) === norm(q))) ?? String(a.friendly_name ?? labelOf(aktiv)));

	let volDrag = $state<number | null>(null);
	let vol = $derived(volDrag ?? Math.round(((a.volume_level as number | undefined) ?? 0) * 100));
	let muted = $derived(!!a.is_volume_muted);

	let err = $state('');
	let ok = $state('');
	const zeige = (m: string, gut = false) => {
		if (gut) ok = m;
		else err = m;
		setTimeout(() => (gut ? (ok = '') : (err = '')), 4500);
	};
	async function call(service: string, data: Record<string, unknown> = {}, ziel = aktiv) {
		try {
			await live.call('media_player', service, { entity_id: ziel }, data);
		} catch (e) {
			zeige((e as Error).message || tr('Fehlgeschlagen'));
		}
	}
	async function setVol(v: number) {
		await call('volume_set', { volume_level: v / 100 });
		setTimeout(() => (volDrag = null), 1500);
	}

	// Favoriten: „Name“ oder „Name=Suchbegriff“, optional „@TuneIn“ für eine andere Quelle
	let favs = $derived(
		favorites
			.split(',')
			.map((f) => f.trim())
			.filter(Boolean)
			.slice(0, 8)
			.map((f) => {
				const [links, q2] = f.split('=');
				const m = (q2 ?? links).match(/^(.*?)\s*@\s*(.+)$/);
				return { label: (m && !q2 ? m[1] : links).trim(), query: (m ? m[1] : (q2 ?? links)).trim(), src: m ? m[2].trim() : source };
			})
	);
	let busy = $state('');
	async function spiele(query: string, src: string) {
		if (!query.trim() || !aktiv) return;
		busy = query;
		try {
			// Spotify-Integration + Link auf Spotify-URI → direkt über Spotify
			if (sp && /^spotify:/.test(query)) {
				await live.call('media_player', 'play_media', { entity_id: spotifyEntity }, { media_content_id: query, media_content_type: query.split(':')[1] === 'track' ? 'music' : 'playlist' });
			} else {
				const r = await fetch('/api/alexa', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entity: aktiv, mode: 'play', query, source: src, lang: alexaLang }) });
				if (!r.ok) throw new Error((await r.text()).replace(/^\{"message":"|"\}$/g, ''));
			}
			zeige(tr('„{q}“ startet auf {ziel}', { q: query, ziel: labelOf(aktiv) }), true);
			suche = false;
			text = '';
		} catch (e) {
			zeige((e as Error).message || tr('Abspielen fehlgeschlagen'));
		} finally {
			setTimeout(() => (busy = ''), 1500);
		}
	}
	let suche = $state(false);
	let text = $state('');
	// Spotify-Bibliothek als Ebene über der ganzen Seite (fixed → füllt die Seiten-Leinwand) (Playlists, Lieblingssongs, Hörbücher, Suche)
	let bib = $state(false);

	// ♥ für den laufenden Spotify-Titel (eigener Spotify-Zugang mit aktuellen Rechten)
	let spUri = $derived(spHier ? String(spA.media_content_id ?? '') : '');
	let spMerkbar = $derived(/^spotify:(track|episode):[A-Za-z0-9]+$/.test(spUri));
	let spRechte = $state(false);
	let herzAn = $state<Record<string, boolean>>({});
	async function spPost<T>(body: Record<string, unknown>): Promise<T> {
		const r = await fetch('/api/spotify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entity: spotifyEntity, ...body }) });
		if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { message?: string }).message || tr('Fehlgeschlagen'));
		return r.json();
	}
	$effect(() => {
		if (!spotifyEntity) return;
		untrack(() => spPost<{ api: boolean; neuAnmelden?: boolean }>({ action: 'status' }).then((s) => (spRechte = s.api && !s.neuAnmelden)).catch(() => {}));
	});
	$effect(() => {
		const u = spUri;
		if (!spRechte || !spMerkbar || untrack(() => u in herzAn)) return;
		spPost<{ gemerkt: Record<string, boolean> }>({ action: 'gemerkt', uris: [u] }).then((r) => (herzAn[u] = !!r.gemerkt[u])).catch(() => {});
	});
	async function herz() {
		const u = spUri;
		const an = !herzAn[u];
		herzAn[u] = an;
		try {
			await spPost({ action: 'merken', uri: u, an });
			zeige(an ? tr('„{q}“ gemerkt', { q: title }) : tr('„{q}“ entfernt', { q: title }), true);
		} catch (e) {
			herzAn[u] = !an;
			zeige((e as Error).message);
		}
	}
	let vw = $state(1280);
	let vh = $state(800);

	// Höhe staffeln: kompakt = nur Jetzt-läuft; knapp = eine Favoritenzeile ohne Spotify-Auswahl
	let kompakt = $derived(h < 230);
	let knapp = $derived(!kompakt && h < 360);
	let schmal = $derived(w < 460);
	let coverPx = $derived(Math.max(56, Math.min(150, kompakt ? h - 80 : knapp ? h - 170 : h - 250)));
	const BTN = 'wd-btn h-11 w-11 !rounded-full';
</script>

{#if bib}
	<div class="ebene fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={tr('Spotify-Bibliothek')} onclick={(e) => e.target === e.currentTarget && (bib = false)} onkeydown={(e) => e.key === 'Escape' && (bib = false)} tabindex="-1" bind:clientWidth={vw} bind:clientHeight={vh}>
		<div class="ebene-karte" style="width:{Math.min(980, vw - 32)}px;height:{Math.min(720, vh - 32)}px">
			<SpotifyBibliothek {spotifyEntity} geraet={spName} w={Math.min(980, vw - 32)} h={Math.min(720, vh - 32)} onClose={() => (bib = false)} />
		</div>
	</div>
{/if}

<div class="relative flex h-full w-full flex-col gap-3 overflow-hidden p-4 {CARD}">
	{#if cover}
		<img src={cover} alt="" aria-hidden="true" class="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-20 blur-2xl" />
	{/if}

	<!-- Geräte / Räume -->
	<div class="relative flex shrink-0 items-center gap-2">
		<div class="wd-eyebrow shrink-0">{name || tr('Multimedia')}</div>
		{#if ids.length > 1}
			{#if schmal}
				<select class="wd-well ml-auto min-w-0 rounded-lg border-0 py-1 pr-7 pl-2 text-[13px] text-[color:var(--wd-fg)]" aria-label={tr('Gerät wählen')} value={aktiv} onchange={(e) => (sel = e.currentTarget.value)}>
					{#each ids as id (id)}<option value={id}>{labelOf(id)}</option>{/each}
				</select>
			{:else}
				<div class="geraete ml-auto flex min-w-0 gap-1.5 overflow-x-auto" role="tablist" aria-label={tr('Gerät wählen')}>
					{#each ids as id (id)}
						{@const s = live.get(id)}
						<button role="tab" aria-selected={id === aktiv} class="geraet" class:an={id === aktiv} class:aus={!s || s.state === 'unavailable'} onclick={() => (sel = id)}>
							{#if s?.state === 'playing'}<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>{:else}<span class="punkt" aria-hidden="true"></span>{/if}
							{labelOf(id)}
						</button>
					{/each}
				</div>
			{/if}
		{/if}
	</div>

	<!-- Jetzt läuft -->
	<div class="relative flex min-h-0 flex-1 items-center gap-4">
		<div class="cover shrink-0 overflow-hidden rounded-xl" style="width:{coverPx}px;height:{coverPx}px">
			{#if cover}
				<img src={cover} alt={tr('Cover {title}', { title })} class="h-full w-full object-cover" />
			{:else}
				<span class="grid h-full w-full place-items-center"><svg aria-hidden="true" width={coverPx * 0.4} height={coverPx * 0.4} viewBox="0 0 24 24" fill="none" stroke="rgba(var(--wd-rgb), .55)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0M21 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0" /></svg></span>
			{/if}
		</div>
		<div class="flex min-w-0 flex-1 flex-col gap-2">
			<div class="min-w-0">
				<div class="wd-sub flex items-center gap-1.5 truncate text-[13px]">
					{labelOf(aktiv)}{#if offline}<span class="text-amber-300">{tr('· offline')}</span>{:else if spHier}<span>· Spotify</span>{/if}
				</div>
				<div class="wd-label truncate text-[19px]">{title || (offline ? tr('Nicht erreichbar') : playing ? tr('Läuft') : tr('Nichts läuft'))}</div>
				{#if artist}<div class="wd-sub truncate text-[14px]">{artist}</div>{/if}
			</div>
			<div class="flex items-center gap-2">
				{#if kannT(F.PREV)}<button class={BTN} aria-label={tr('Zurück')} disabled={offline} onclick={() => call('media_previous_track', {}, tZiel)}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zM9.5 12 18 6v12z" /></svg></button>{/if}
				{#if kannT(F.PAUSE) || kannT(F.PLAY)}
					<button class="wd-btn is-on h-12 w-12 !rounded-full" style="--wd-c:#f4f1ff" aria-label={playing ? tr('Pause') : tr('Abspielen')} disabled={offline} onclick={() => call('media_play_pause', {}, tZiel)}>
						{#if playing}<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>{:else}<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z" /></svg>{/if}
					</button>
				{:else if kannT(F.STOP)}
					<button class="wd-btn h-12 w-12 !rounded-full" class:is-on={playing || paused} style="--wd-c:#f4f1ff" aria-label={tr('Stopp')} disabled={offline || !(playing || paused)} onclick={() => call('media_stop', {}, tZiel)}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h12v12H6z" /></svg></button>
				{/if}
				{#if kannT(F.NEXT)}<button class={BTN} aria-label={tr('Weiter')} disabled={offline} onclick={() => call('media_next_track', {}, tZiel)}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z" /></svg></button>{/if}
				{#if spRechte && spMerkbar}
					<button class="wd-btn h-10 w-10 !rounded-full" class:is-on={herzAn[spUri]} style="--wd-c:#1ed760" aria-pressed={!!herzAn[spUri]} aria-label={herzAn[spUri] ? tr('Aus Lieblingssongs entfernen') : tr('Zu Lieblingssongs hinzufügen')} disabled={offline} onclick={herz}>
						<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill={herzAn[spUri] ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.6 0 5.8 3.5 4.5 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" /></svg>
					</button>
				{/if}
				{#if kann(F.MUTE)}
					<button class="wd-btn ml-1 h-10 w-10 !rounded-full" class:is-on={muted} style="--wd-c:#ffb86b" aria-label={muted ? tr('Ton an') : tr('Stumm')} aria-pressed={muted} disabled={offline} onclick={() => call('volume_mute', { is_volume_muted: !muted })}>
						{#if muted}<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6" /></svg>{:else}<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7" /></svg>{/if}
					</button>
				{/if}
				{#if kann(F.VOL)}
					<input type="range" min="0" max="100" value={vol} disabled={offline} aria-label={tr('Lautstärke {label}', { label: labelOf(aktiv) })} oninput={(e) => (volDrag = Number(e.currentTarget.value))} onchange={(e) => setVol(Number(e.currentTarget.value))} class="wd-range vol min-w-0 flex-1" style="--fill:{vol}%;--wd-c:rgba(var(--wd-rgb),.85)" />
					<span class="wd-sub w-9 shrink-0 text-right font-mono text-[12px] tabular-nums">{vol}%</span>
				{/if}
			</div>
		</div>
	</div>

	<!-- Abspielen auf … -->
	{#if !kompakt}
		<div class="relative flex shrink-0 flex-col gap-2">
			{#if suche}
				<form class="flex gap-2" onsubmit={(e) => (e.preventDefault(), spiele(text, source))}>
					<!-- svelte-ignore a11y_autofocus -->
					<input bind:value={text} autofocus maxlength="100" placeholder={tr('Titel, Künstler oder Playlist')} aria-label={tr('Was soll gespielt werden?')} class="wd-well min-w-0 flex-1 rounded-xl border-0 px-3 text-[15px] text-[color:var(--wd-fg)] placeholder:opacity-50" />
					<button type="submit" class="wd-btn is-on h-11 px-4 text-[14px] font-semibold" style="--wd-c:#1ed760" disabled={!text.trim() || !!busy}>{tr('Abspielen')}</button>
					<button type="button" class="wd-btn h-11 w-11" aria-label={tr('Abbrechen')} onclick={() => (suche = false)}>✕</button>
				</form>
			{:else}
				{#if !knapp}<div class="wd-sub text-[12px]">{tr('{quelle} auf {ziel} abspielen', { quelle: source, ziel: labelOf(aktiv) })}</div>{/if}
				<div class="flex gap-2 {knapp ? 'h-10 flex-wrap overflow-hidden' : 'max-h-[88px] flex-wrap overflow-hidden'}">
					{#each favs.slice(0, knapp ? Math.max(1, Math.floor((w - 150) / 125)) : schmal ? 3 : 6) as f (f.label)}
						<button class="wd-btn fav h-10 gap-1.5 px-3 text-[13px] font-semibold" class:is-on={busy === f.query} style="display:flex;--wd-c:#1ed760" disabled={!!busy} onclick={() => spiele(f.query, f.src)}>
							<svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z" /></svg>{f.label}
						</button>
					{/each}
					{#if spotifyEntity}
						<button class="wd-btn h-10 gap-1.5 px-3 text-[13px] font-semibold" style="display:flex;--wd-c:#1ed760" onclick={() => (bib = true)}>
							<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 4v16M9 4v16M14 4l6 16" /></svg>{tr('Bibliothek')}
						</button>
					{/if}
					<button class="wd-btn h-10 gap-1.5 px-3 text-[13px] font-semibold" style="display:flex" onclick={() => (suche = true)}>
						<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M11 18a7 7 0 1 0 0-14a7 7 0 0 0 0 14zM20 20l-4-4" /></svg>{tr('Suchen')}
					</button>
				</div>
			{/if}
			{#if spotifyQuellen.length && !knapp}
				<label class="flex items-center gap-2 text-[12px]">
					<span class="wd-sub shrink-0">{tr('Spotify-Lautsprecher')}</span>
					<select class="wd-well min-w-0 flex-1 rounded-lg border-0 py-1 pr-7 pl-2 text-[13px] text-[color:var(--wd-fg)]" value={String(spA.source ?? '')} onchange={(e) => call('select_source', { source: e.currentTarget.value }, spotifyEntity)}>
						{#if !spA.source}<option value="">–</option>{/if}
						{#each spotifyQuellen as q (q)}<option value={q}>{q}</option>{/each}
					</select>
				</label>
			{/if}
		</div>
	{/if}
	{#if err || ok}
		<div class="meldung absolute right-3 bottom-3 left-3 rounded-lg px-3 py-2 text-[12px]" class:gut={!!ok} role={err ? 'alert' : 'status'}>{err || ok}</div>
	{/if}
</div>

<style>
	.ebene {
		background: rgba(0, 0, 0, 0.6);
	}
	/* Glas-Karte auf deckendem Grund – sonst scheint die Seite durch */
	.ebene-karte {
		border-radius: var(--wd-radius);
		background: #14162c;
		box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
	}
	:global(.wd-hell) .ebene-karte {
		background: #f3f4f9;
	}
	.cover {
		background: rgba(var(--wd-rgb), 0.08);
		box-shadow:
			0 calc(14px * var(--wd-d)) calc(24px * var(--wd-d)) calc(-8px * var(--wd-d)) var(--wd-drop),
			inset 0 0 0 1px rgba(var(--wd-rgb), 0.1);
	}
	.geraete {
		scrollbar-width: none;
	}
	.geraet {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		height: 32px;
		padding: 0 11px;
		border-radius: 999px;
		font-size: 12.5px;
		font-weight: 600;
		white-space: nowrap;
		color: rgba(var(--wd-rgb), 0.75);
		background: var(--wd-well);
		transition:
			background 0.2s,
			color 0.2s;
	}
	.geraet.an {
		color: #0b1a14;
		background: linear-gradient(180deg, #b8f5cf, #5fdc95);
	}
	.geraet.aus {
		opacity: 0.55;
	}
	.punkt {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: currentColor;
		opacity: 0.5;
	}
	.vol {
		height: 10px;
	}
	.vol::-webkit-slider-thumb {
		width: 20px;
		height: 20px;
	}
	.meldung {
		color: #3a2300;
		background: #ffd59a;
	}
	.meldung.gut {
		color: #08311b;
		background: #b8f5cf;
	}
	.eq {
		display: inline-flex;
		align-items: flex-end;
		gap: 2px;
		height: 10px;
	}
	.eq i {
		width: 2px;
		background: currentColor;
		animation: eq 0.9s ease-in-out infinite;
	}
	.eq i:nth-child(2) {
		animation-delay: 0.2s;
	}
	.eq i:nth-child(3) {
		animation-delay: 0.45s;
	}
	@keyframes eq {
		0%,
		100% {
			height: 3px;
		}
		50% {
			height: 10px;
		}
	}
</style>
