<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Schloss oder Tor: Vorhängeschloss bzw. Garagentor in 3D, Öffnen nur mit Bestätigung
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, since } from './util';
	import { uid } from '#lib/util.ts';
	const gid = 'lk' + uid().slice(0, 8);

	let { entity = '', name = '', confirm = 'oeffnen' }: { entity?: string; name?: string; confirm?: string } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let domain = $derived(entity.split('.')[0]);
	let isGate = $derived(domain === 'cover');
	let label = $derived(name || nameOf(st, isGate ? tr('Tor') : tr('Schloss')));
	let s = $derived(st?.state ?? '');
	// einheitlich: zu | offen | bewegt | fehler | unbekannt
	let mode = $derived.by(() => {
		if (!st || s === 'unavailable' || s === 'unknown') return 'unbekannt';
		if (['locked', 'closed'].includes(s)) return 'zu';
		if (['unlocked', 'open', 'opened'].includes(s)) return 'offen';
		if (['locking', 'unlocking', 'opening', 'closing'].includes(s)) return 'bewegt';
		if (s === 'jammed') return 'fehler';
		return 'unbekannt';
	});
	const TEXT: Record<string, string> = {
		locked: tr('Verriegelt'), unlocked: tr('Offen'), locking: tr('Verriegelt …'), unlocking: tr('Öffnet …'), jammed: tr('Blockiert!'), open: tr('Offen'), opening: tr('Öffnet …'), closing: tr('Schließt …'), closed: tr('Geschlossen')
	};
	let stateText = $derived(TEXT[s] ?? (s ? tr('Unbekannt') : tr('Entität wählen')));
	let col = $derived(mode === 'zu' ? '#8FF0C4' : mode === 'offen' ? '#FFB878' : mode === 'fehler' ? '#FF8A8A' : '#9DB8FF');
	let pos = $derived(isGate ? Number(st?.attributes.current_position ?? (mode === 'offen' ? 100 : 0)) : 0);

	let armed = $state(false);
	let busy = $state(false);
	let tm: ReturnType<typeof setTimeout> | undefined;
	// Öffnen ist die heikle Richtung; schließen geht sofort (außer „immer“)
	let opening = $derived(mode !== 'offen');
	async function act() {
		if (!entity || busy || mode === 'unbekannt') return;
		const needs = confirm === 'immer' || (confirm === 'oeffnen' && opening);
		if (needs && !armed) {
			armed = true;
			clearTimeout(tm);
			tm = setTimeout(() => (armed = false), 3000);
			return;
		}
		armed = false;
		busy = true;
		try {
			if (isGate) {
				if (mode === 'bewegt') await live.call('cover', 'stop_cover', { entity_id: entity });
				else await live.call('cover', opening ? 'open_cover' : 'close_cover', { entity_id: entity }, {}, { id: entity, state: opening ? 'opening' : 'closing' });
			}
			// Schlösser: kein Befehl – nur Anzeige (siehe unten)
		} finally {
			busy = false;
		}
	}
	let btn = $derived(armed ? tr('Sicher? Nochmal tippen') : mode === 'bewegt' && isGate ? tr('Stopp') : opening ? (isGate ? tr('Öffnen') : tr('Aufschließen')) : isGate ? tr('Schließen') : tr('Abschließen'));
</script>

<div class="wd-card flex h-full w-full items-center gap-4 px-5 py-4" style="--s:{col}">
	<div class="relative grid h-full max-h-[150px] min-h-[90px] w-[110px] shrink-0 place-items-center">
		<span class="halo absolute inset-2 rounded-full"></span>
		{#if isGate}
			<svg viewBox="0 0 100 90" class="relative h-full w-full drop-shadow-[0_8px_10px_rgba(0,0,0,.35)]" aria-hidden="true">
				<defs>
					<linearGradient id="gh-{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f1f6" /><stop offset="1" stop-color="#b9bccb" /></linearGradient>
				</defs>
				<path d="M6 34 L50 8 L94 34 V86 H6Z" fill="#3b3752" stroke="#5c577a" stroke-width="2" />
				<rect x="18" y="38" width="64" height="48" fill="#120f22" />
				<rect x="34" y="52" width="32" height="34" fill="var(--s)" opacity=".25" />
				<g style="transform:translateY(-{(pos / 100) * 46}px);transition:transform 1.2s cubic-bezier(.3,.7,.3,1)">
					<clipPath id="gc-{gid}"><rect x="18" y="38" width="64" height="48" /></clipPath>
					<g clip-path="url(#gc-{gid})">
						{#each [0, 1, 2, 3, 4, 5] as i (i)}
							<rect x="18" y={38 + i * 8} width="64" height="8" fill="url(#gh-{gid})" stroke="#9a9db0" stroke-width=".8" />
						{/each}
					</g>
				</g>
				<rect x="18" y="38" width="64" height="48" fill="none" stroke="#5c577a" stroke-width="2" />
			</svg>
		{:else}
			<svg viewBox="0 0 80 96" class="relative h-full w-full drop-shadow-[0_8px_10px_rgba(0,0,0,.4)]" aria-hidden="true">
				<defs>
					<linearGradient id="lb-{gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:color-mix(in srgb, var(--s), #fff 40%)" /><stop offset=".55" style="stop-color:var(--s)" /><stop offset="1" style="stop-color:color-mix(in srgb, var(--s), #000 40%)" /></linearGradient>
					<linearGradient id="ls-{gid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8b8fa3" /><stop offset=".4" stop-color="#f4f5fa" /><stop offset="1" stop-color="#8b8fa3" /></linearGradient>
				</defs>
				<path class="shackle" class:up={mode === 'offen' || s === 'unlocking'} d="M22 44 V28 a18 18 0 0 1 36 0 V44" fill="none" stroke="url(#ls-{gid})" stroke-width="9" stroke-linecap="round" />
				<rect x="8" y="40" width="64" height="50" rx="12" fill="url(#lb-{gid})" />
				<rect x="12" y="43" width="56" height="10" rx="5" fill="#fff" opacity=".28" />
				<circle cx="40" cy="62" r="6" fill="rgba(10,10,20,.65)" /><rect x="37.5" y="64" width="5" height="13" rx="2" fill="rgba(10,10,20,.65)" />
			</svg>
		{/if}
	</div>
	<div class="flex min-w-0 flex-1 flex-col gap-2">
		<div class="wd-sub truncate text-[14px]">{label}</div>
		<div class="wd-ink truncate text-[26px] leading-tight font-semibold" style="color:var(--s)">{stateText}</div>
		<div class="wd-sub truncate text-[12px]">{st ? since(st.last_changed) : ''}</div>
		{#if isGate}
			<button onclick={act} disabled={!st || busy || mode === 'unbekannt'} class="wd-btn mt-1 rounded-xl px-4 py-2.5 text-[15px] font-semibold {armed ? 'is-on pulse' : ''}" style="--wd-c:{opening ? '#FFB878' : '#8FF0C4'}">{btn}</button>
		{:else}
			<!-- Türschlösser (z. B. Nuki) sind in ViuCore nur lesbar – bedient wird in der App des Schlosses -->
			<div class="wd-sub flex items-center gap-1.5 text-[12px]" title={tr('Türschlösser zeigt ViuCore nur an')}>
				<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" /></svg>
				{tr('nur Anzeige')}
			</div>
		{/if}
	</div>
</div>

<style>
	.halo {
		background: radial-gradient(circle, color-mix(in srgb, var(--s) 35%, transparent), transparent 70%);
		filter: blur(2px);
	}
	.shackle {
		transition: transform 0.5s cubic-bezier(0.3, 1.6, 0.5, 1);
	}
	.shackle.up {
		transform: translate(14px, -12px) rotate(18deg);
		transform-origin: 58px 44px;
	}
	.pulse {
		animation: pulse 0.8s ease-in-out infinite;
	}
	@keyframes pulse {
		50% {
			transform: scale(1.04);
		}
	}
</style>
