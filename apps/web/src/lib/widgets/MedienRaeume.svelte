<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Medien-Räume: alle Lautsprecher/Gruppen auf einen Blick – was läuft, Lautstärke, Stumm, Stopp/Pause
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, CARD } from './util';

	let {
		title = '',
		labels = '',
		player1Entity = '',
		player2Entity = '',
		player3Entity = '',
		player4Entity = '',
		player5Entity = '',
		player6Entity = '',
		player7Entity = '',
		player8Entity = '',
		hideOffline = 'nein',
		h = 360
	}: Record<string, string> & { h?: number } = $props();

	const live = useLive();
	const F = { PAUSE: 1, VOL: 4, MUTE: 8, STOP: 4096 };
	let alle = $derived([player1Entity, player2Entity, player3Entity, player4Entity, player5Entity, player6Entity, player7Entity, player8Entity].filter((x) => x && x.startsWith('media_player.')));
	let namen = $derived(labels.split(',').map((s) => s.trim()));
	const labelOf = (id: string) => namen[alle.indexOf(id)] || nameOf(live.get(id), id.split('.')[1]);
	let liste = $derived(alle.filter((id) => hideOffline !== 'ja' || (live.get(id) && live.get(id)!.state !== 'unavailable')));
	let zeile = $derived(Math.max(46, Math.min(64, Math.floor((h - 56) / Math.max(1, liste.length)))));

	let drag = $state<Record<string, number>>({});
	async function call(id: string, service: string, data: Record<string, unknown> = {}) {
		try {
			await live.call('media_player', service, { entity_id: id }, data);
		} catch {}
	}
	async function setVol(id: string, v: number) {
		await call(id, 'volume_set', { volume_level: v / 100 });
		setTimeout(() => {
			const { [id]: _, ...rest } = drag;
			drag = rest;
		}, 1500);
	}
</script>

<div class="flex h-full w-full flex-col gap-2 p-4 {CARD}">
	<div class="wd-eyebrow">{title || tr('Räume & Lautsprecher')}</div>
	{#if !liste.length}
		<div class="wd-sub m-auto text-[14px]">{tr('Keine Lautsprecher gewählt')}</div>
	{/if}
	<div class="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
		{#each liste as id (id)}
			{@const s = live.get(id)}
			{@const a = s?.attributes ?? {}}
			{@const feat = Number(a.supported_features ?? 0)}
			{@const off = !s || s.state === 'unavailable'}
			{@const playing = s?.state === 'playing'}
			{@const muted = !!a.is_volume_muted}
			{@const vol = drag[id] ?? Math.round(((a.volume_level as number | undefined) ?? 0) * 100)}
			<div class="raum flex items-center gap-3 rounded-xl px-3" class:off style="min-height:{zeile}px">
				<span class="status shrink-0" class:play={playing} aria-hidden="true">{#if playing}<span class="eq"><i></i><i></i><i></i></span>{/if}</span>
				<div class="w-[34%] min-w-0">
					<div class="wd-label truncate text-[15px]">{labelOf(id)}</div>
					<div class="wd-sub truncate text-[12px]">{off ? tr('offline') : String(a.media_title ?? '') || (playing ? tr('Läuft') : tr('Bereit'))}</div>
				</div>
				{#if (feat & F.VOL) === F.VOL}
					<input type="range" min="0" max="100" value={vol} disabled={off} aria-label={tr('Lautstärke {label}', { label: labelOf(id) })} oninput={(e) => (drag = { ...drag, [id]: Number(e.currentTarget.value) })} onchange={(e) => setVol(id, Number(e.currentTarget.value))} class="wd-range vol min-w-0 flex-1" style="--fill:{vol}%;--wd-c:rgba(var(--wd-rgb),.85)" />
					<span class="wd-sub w-9 shrink-0 text-right font-mono text-[12px] tabular-nums">{off ? '–' : vol + '%'}</span>
				{:else}
					<span class="flex-1"></span>
				{/if}
				{#if (feat & F.MUTE) === F.MUTE}
					<button class="wd-btn h-9 w-9 shrink-0 !rounded-full" class:is-on={muted} style="--wd-c:#ffb86b" aria-label={muted ? tr('Ton an') : tr('Stumm')} aria-pressed={muted} disabled={off} onclick={() => call(id, 'volume_mute', { is_volume_muted: !muted })}>
						{#if muted}<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6" /></svg>{:else}<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7" /></svg>{/if}
					</button>
				{/if}
				{#if (feat & F.PAUSE) === F.PAUSE || (feat & F.STOP) === F.STOP}
					<button class="wd-btn h-9 w-9 shrink-0 !rounded-full" aria-label={(feat & F.PAUSE) === F.PAUSE ? tr('Pause') : tr('Stopp')} disabled={off || !playing} onclick={() => call(id, (feat & F.PAUSE) === F.PAUSE ? 'media_pause' : 'media_stop')}>
						{#if (feat & F.PAUSE) === F.PAUSE}<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>{:else}<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h12v12H6z" /></svg>{/if}
					</button>
				{/if}
			</div>
		{/each}
	</div>
</div>

<style>
	.raum {
		background: var(--wd-well);
	}
	.raum.off {
		opacity: 0.5;
	}
	.status {
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: rgba(var(--wd-rgb), 0.1);
	}
	.status.play {
		color: #08311b;
		background: #5fdc95;
	}
	.vol {
		height: 8px;
	}
	.vol::-webkit-slider-thumb {
		width: 18px;
		height: 18px;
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
