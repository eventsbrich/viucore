<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Mediaplayer: Cover, Titel, Steuerung, Lautstärke.
	// Ist es der Spotify-Player: ♥ für den laufenden Titel und „Bibliothek“ (Playlists, Hörbücher, Suche … als Ebene).
	import { untrack } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, pictureUrl, CARD } from './util';
	import SpotifyBibliothek from './SpotifyBibliothek.svelte';

	let { entity = '', name = '' }: { entity?: string; name?: string } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let label = $derived(name || nameOf(st, tr('Musik')));
	let a = $derived(st?.attributes ?? {});
	let playing = $derived(st?.state === 'playing');
	let active = $derived(st && !['off', 'unavailable', 'standby'].includes(st.state));
	let cover = $derived(pictureUrl(a.entity_picture));
	let title = $derived(String(a.media_title ?? (active ? '' : st?.state === 'off' ? tr('Aus') : tr('Nichts läuft'))));
	let artist = $derived(String(a.media_artist ?? a.app_name ?? ''));
	let volDrag = $state<number | null>(null);
	let vol = $derived(volDrag ?? Math.round(((a.volume_level as number | undefined) ?? 0) * 100));

	const call = (service: string, data: Record<string, unknown> = {}) => live.call('media_player', service, { entity_id: entity }, data);
	async function setVol(v: number) {
		await call('volume_set', { volume_level: v / 100 });
		setTimeout(() => (volDrag = null), 1500);
	}
	// ---------- Spotify ----------
	let istSpotify = $derived(/spotify/i.test(entity) || /^spotify:/.test(String(a.media_content_id ?? '')) || /spotify/i.test(String(a.friendly_name ?? '')));
	let spUri = $derived(String(a.media_content_id ?? ''));
	let spMerkbar = $derived(/^spotify:(track|episode):[A-Za-z0-9]+$/.test(spUri));
	let spRechte = $state(false);
	let herzAn = $state<Record<string, boolean>>({});
	let bib = $state(false);
	let vw = $state(1280);
	let vh = $state(800);
	let meldung = $state('');
	async function spPost<T>(body: Record<string, unknown>): Promise<T> {
		const r = await fetch('/api/spotify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entity, ...body }) });
		if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { message?: string }).message || tr('Fehlgeschlagen'));
		return r.json();
	}
	$effect(() => {
		if (!istSpotify) return;
		untrack(() =>
			spPost<{ api: boolean; neuAnmelden?: boolean }>({ action: 'status' })
				.then((s) => {
					spRechte = s.api && !s.neuAnmelden;
				})
				.catch(() => {})
		);
	});
	$effect(() => {
		const u = spUri;
		if (!spRechte || !spMerkbar || untrack(() => u in herzAn)) return;
		spPost<{ gemerkt: Record<string, boolean> }>({ action: 'gemerkt', uris: [u] })
			.then((r) => (herzAn[u] = !!r.gemerkt[u]))
			.catch(() => {});
	});
	async function herz() {
		const u = spUri;
		const an = !herzAn[u];
		herzAn[u] = an;
		try {
			await spPost({ action: 'merken', uri: u, an });
		} catch (e) {
			herzAn[u] = !an;
			meldung = (e as Error).message;
			setTimeout(() => (meldung = ''), 5000);
		}
	}
	const BTN = 'wd-btn h-11 w-11 !rounded-full';
</script>

{#if bib}
	<div class="ebene fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={tr('Spotify-Bibliothek')} onclick={(e) => e.target === e.currentTarget && (bib = false)} onkeydown={(e) => e.key === 'Escape' && (bib = false)} tabindex="-1" bind:clientWidth={vw} bind:clientHeight={vh}>
		<div class="ebene-karte" style="width:{Math.min(980, vw - 32)}px;height:{Math.min(720, vh - 32)}px">
			<SpotifyBibliothek spotifyEntity={entity} geraet={String(a.source ?? '')} w={Math.min(980, vw - 32)} h={Math.min(720, vh - 32)} onClose={() => (bib = false)} />
		</div>
	</div>
{/if}

<div class="relative flex h-full w-full items-center gap-4 overflow-hidden px-4 py-3 {CARD}">
	{#if cover}
		<img src={cover} alt="" aria-hidden="true" class="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-25 blur-2xl" />
	{/if}
	<div class="stage relative h-[100px] w-[124px] shrink-0" aria-hidden={!cover}>
		<span class="vinyl absolute top-[6px] left-[34px] h-[88px] w-[88px] rounded-full" class:spin={playing}></span>
		<div class="sleeve absolute top-[2px] left-0 h-[96px] w-[96px] overflow-hidden rounded-xl">
			{#if cover}
				<img src={cover} alt={tr('Cover {title}', { title: title })} class="h-full w-full object-cover" />
			{:else}
				<span class="grid h-full w-full place-items-center"><svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="rgba(var(--wd-rgb), .6)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0M21 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0" /></svg></span>
			{/if}
			<span class="shine absolute inset-0"></span>
		</div>
	</div>
	<div class="relative flex min-w-0 flex-1 flex-col gap-2">
		<div class="min-w-0">
			<div class="wd-eyebrow flex items-center gap-1.5 truncate">{#if playing}<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>{/if}{label}</div>
			<div class="wd-label truncate text-[18px]">{title}</div>
			{#if artist}<div class="wd-sub truncate text-[14px]">{artist}</div>{/if}
		</div>
		<div class="flex items-center gap-2">
			<button class={BTN} aria-label={tr('Zurück')} disabled={!active} onclick={() => call('media_previous_track')}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zM9.5 12 18 6v12z" /></svg></button>
			<button class="wd-btn is-on h-12 w-12 !rounded-full" style="--wd-c:#f4f1ff" aria-label={playing ? tr('Pause') : tr('Abspielen')} disabled={!st || st.state === 'unavailable'} onclick={() => call('media_play_pause')}>
				{#if playing}<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>{:else}<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z" /></svg>{/if}
			</button>
			<button class={BTN} aria-label={tr('Weiter')} disabled={!active} onclick={() => call('media_next_track')}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z" /></svg></button>
			{#if istSpotify && spRechte && spMerkbar}
				<button class="wd-btn h-10 w-10 !rounded-full" class:is-on={herzAn[spUri]} style="--wd-c:#1ed760" aria-pressed={!!herzAn[spUri]} aria-label={herzAn[spUri] ? tr('Aus Lieblingssongs entfernen') : tr('Zu Lieblingssongs hinzufügen')} onclick={herz}>
					<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill={herzAn[spUri] ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.6 0 5.8 3.5 4.5 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" /></svg>
				</button>
			{/if}
			{#if istSpotify}
				<button class="wd-btn h-10 w-10 !rounded-full" style="--wd-c:#1ed760" aria-label={tr('Bibliothek')} title={tr('Bibliothek')} onclick={() => (bib = true)}>
					<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 4v16M9 4v16M14 4l6 16" /></svg>
				</button>
			{/if}
			<input type="range" min="0" max="100" value={vol} disabled={!active} aria-label={tr('Lautstärke')} oninput={(e) => (volDrag = Number(e.currentTarget.value))} onchange={(e) => setVol(Number(e.currentTarget.value))} class="wd-range vol ml-1 min-w-0 flex-1" style="--fill:{vol}%;--wd-c:rgba(var(--wd-rgb),.85)" />
		</div>
	</div>
	{#if meldung}<div class="meldung absolute right-3 bottom-2 left-3 rounded-lg px-3 py-1.5 text-[12px]" role="alert">{meldung}</div>{/if}
</div>

<style>
	.ebene {
		background: rgba(0, 0, 0, 0.6);
	}
	.ebene-karte {
		border-radius: var(--wd-radius);
		background: #14162c;
		box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
	}
	:global(.wd-hell) .ebene-karte {
		background: #f3f4f9;
	}
	.meldung {
		color: #3a2300;
		background: #ffd59a;
	}
	.vol {
		height: 10px;
	}
	.vol::-webkit-slider-thumb {
		width: 20px;
		height: 20px;
	}
	.stage {
		perspective: 500px;
	}
	.sleeve {
		transform: rotateY(14deg);
		transform-origin: left center;
		background: rgba(var(--wd-rgb), 0.1);
		box-shadow:
			0 calc(14px * var(--wd-d)) calc(24px * var(--wd-d)) calc(-8px * var(--wd-d)) var(--wd-drop),
			inset 0 0 0 1px rgba(255, 255, 255, 0.1);
		z-index: 1;
	}
	.shine {
		background: linear-gradient(120deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 45%);
		pointer-events: none;
	}
	.vinyl {
		background:
			radial-gradient(circle, #e9e2d7 0 9%, #1b1b22 10% 11%, transparent 12%),
			repeating-radial-gradient(circle, #15151b 0 2px, #22222b 2px 3px),
			#111;
		box-shadow: 0 6px 14px -4px rgba(0, 0, 0, 0.6);
		transition: transform 0.6s;
	}
	.vinyl.spin {
		animation: spin 3s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.eq {
		display: inline-flex;
		align-items: flex-end;
		gap: 2px;
		height: 10px;
	}
	.eq i {
		width: 2px;
		background: var(--color-glow);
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
