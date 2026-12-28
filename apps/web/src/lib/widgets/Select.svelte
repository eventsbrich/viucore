<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Auswahl als Knopfreihe (select / input_select), z. B. Wallbox-Modus Fast/Eco/Stop.
	// Knöpfe wie beim Saugroboter: als Leiste oder einzeln, nebeneinander, untereinander (rechts) oder frei angeordnet.
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, CARD, ACCENTS, akzent, photoBgStyle, freeBtnStyle } from './util';

	let {
		entity = '',
		name = '',
		color = 'tuerkis',
		labels = '',
		bild = '',
		photo = '',
		photoMode = '',
		photoSize = '',
		photoX = '',
		photoY = '',
		photoOpacity = '',
		knopfStil = 'leiste',
		gruppeName = '',
		standard = '',
		btnFree = 'nein',
		btnCol = 'nein',
		btnX = '',
		btnY = '',
		btnW = '',
		h = 130
	}: Record<string, string> & { h?: number } = $props();
	// Bild links: eigenes Foto oder mitgelieferte Zeichnung (z. B. Wallbox); bei „hinter“ groß im Hintergrund
	let showPic = $derived(!!photo || bild === 'wallbox');
	let behind = $derived(!!photo && photoMode === 'hinter');
	let ph = $derived(Math.round(Math.max(64, Math.min(140, h - 28)) * ((Number(photoSize) || 100) / 100)));
	let gruppe = $derived(knopfStil === 'gruppe');
	let einzeln = $derived(gruppe || knopfStil === 'einzeln' || btnCol === 'ja' || btnFree === 'ja');
	let spalte = $derived(btnCol === 'ja' && btnFree !== 'ja');
	const live = useLive();
	let st = $derived(live.get(entity));
	let label = $derived(name || nameOf(st, tr('Auswahl')));
	let options = $derived((st?.attributes.options as string[] | undefined) ?? []);
	let c = $derived(akzent(color, ACCENTS.tuerkis));
	let on = $derived(!!st && !['unavailable', 'unknown', 'Stopped', 'stopped', 'off', 'Aus'].includes(st.state));
	// „Zusammengefasst“: ein Knopf für alle Modi (wie „Saugen“ mit Raumauswahl) und ein eigener Aus-Knopf
	const AUS_NAMEN = ['stopped', 'stop', 'off', 'aus', 'none', 'idle', 'disabled'];
	let ausOpt = $derived(options.find((o) => AUS_NAMEN.includes(o.toLowerCase())));
	let modi = $derived(options.filter((o) => o !== ausOpt));
	let laeuft = $derived(!!st && modi.includes(st.state));
	// zuletzt genutzter Modus: „Laden“ startet wieder damit (pro Gerät im Browser gemerkt)
	let zuletzt = $state('');
	$effect(() => {
		try {
			zuletzt ||= localStorage.getItem('vc-modus:' + entity) ?? '';
		} catch {}
	});
	$effect(() => {
		if (!laeuft || !st) return;
		zuletzt = st.state;
		try {
			localStorage.setItem('vc-modus:' + entity, st.state);
		} catch {}
	});
	let startModus = $derived((laeuft && st ? st.state : '') || (modi.includes(zuletzt) ? zuletzt : '') || (modi.includes(standard) ? standard : '') || modi[0] || '');
	let wahl = $state(false);
	let wahlEl = $state<HTMLElement>();
	$effect(() => {
		if (!wahl) return;
		const weg = (e: PointerEvent) => {
			if (wahlEl && !wahlEl.contains(e.target as Node)) wahl = false;
		};
		const t = setTimeout(() => document.addEventListener('pointerdown', weg, true), 50);
		return () => {
			clearTimeout(t);
			document.removeEventListener('pointerdown', weg, true);
		};
	});
	let anzahl = $derived(gruppe ? (ausOpt ? 2 : 1) : options.length);
	let spalten = $derived(`grid-template-columns:repeat(${Math.max(1, anzahl)},minmax(0,1fr))`);
	// optionale Umbenennung: "Stopped=Stop, Eco+=Eco plus"
	let rename = $derived(
		Object.fromEntries(
			labels
				.split(',')
				.map((p) => p.split('=').map((x) => x.trim()))
				.filter((p) => p.length === 2 && p[0])
		) as Record<string, string>
	);
	let busy = $state('');
	async function pick(o: string) {
		if (busy || o === st?.state) return;
		busy = o;
		const domain = entity.split('.')[0];
		try {
			await live.call(domain, 'select_option', { entity_id: entity }, { option: o }, { id: entity, state: o });
		} finally {
			busy = '';
		}
	}
</script>

{#snippet knoepfe()}
	{#if gruppe && options.length}
		{@const hoch = spalte ? 'h-10' : 'h-11'}
		<div class="flex min-w-0">
			<button
				class="wd-btn split-l min-w-0 flex-1 px-2 text-[14px] font-semibold disabled:opacity-40 {hoch}"
				class:is-on={laeuft}
				disabled={st?.state === 'unavailable' || !!busy}
				title={laeuft ? tr('Ladetyp ändern') : tr('{p0} starten · Pfeil: Ladetyp wählen', { p0: rename[startModus] ?? startModus })}
				onclick={() => (laeuft ? (wahl = true) : pick(startModus))}
			>
				{#if laeuft && st}{rename[st.state] ?? st.state}{:else}{gruppeName || tr('Laden')}{/if}{busy && busy !== ausOpt ? ' …' : ''}
			</button>
			<button type="button" class="wd-btn split-r grid w-10 shrink-0 place-items-center {hoch}" class:is-on={laeuft} disabled={st?.state === 'unavailable'} title={tr('Ladetyp wählen')} aria-label={tr('Ladetyp wählen')} onclick={() => (wahl = true)}>
				<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v16H4zM4 12h8M12 4v16M12 15h8" /></svg>
			</button>
		</div>
		{#if ausOpt}
			<button class="wd-btn min-w-0 px-2 text-[14px] font-semibold disabled:opacity-40 {hoch}" disabled={st?.state === 'unavailable' || st?.state === ausOpt || !!busy} onclick={() => pick(ausOpt)}>
				{rename[ausOpt] ?? tr('Aus')}{busy === ausOpt ? ' …' : ''}
			</button>
		{/if}
	{:else}
	{#each options as o (o)}
		{@const active = st?.state === o}
		<button
			onclick={() => pick(o)}
			aria-pressed={active}
			disabled={st?.state === 'unavailable'}
			class="{einzeln ? `wd-btn min-w-0 px-2 text-[14px] ${spalte ? 'h-10' : 'h-11'}` : 'h-11 min-w-[64px] flex-1 !rounded-[var(--wd-btn-radius,12px)] px-3 text-[15px]'} font-semibold disabled:opacity-40 {active ? 'wd-btn is-on' : einzeln ? '' : 'plain'}"
		>
			{rename[o] ?? o}{busy === o ? ' …' : ''}
		</button>
	{:else}
		<span class="wd-sub px-2 py-2 text-sm">{entity ? tr('Keine Optionen gefunden') : tr('Auswahl-Entität wählen')}</span>
	{/each}
	{/if}
{/snippet}

{#snippet bildchen()}
	<span class="pglow absolute inset-x-[10%] bottom-[2%] h-[18%] rounded-[50%]" class:lit={on}></span>
	{#if photo}
		<img src={photo} alt="" class="relative {behind ? 'h-full w-auto max-w-none' : 'max-h-full max-w-full'} object-contain" style="filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))" />
	{:else}
		<!-- Wallbox: Gehäuse, Statusleiste, Kabel mit Stecker -->
		<svg viewBox="0 0 78 100" class="relative h-full w-full" style="filter:drop-shadow(0 6px 10px rgba(0,0,0,.4))">
			<defs><linearGradient id="wb-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f6fa" /><stop offset="1" stop-color="#c9cfdb" /></linearGradient></defs>
			<rect x="14" y="6" width="44" height="64" rx="9" fill="url(#wb-g)" />
			<rect x="14" y="6" width="44" height="64" rx="9" fill="none" stroke="rgba(0,0,0,.18)" />
			<rect x="22" y="16" width="28" height="14" rx="3" fill="#1c2233" />
			<rect x="25" y="21" width="22" height="4" rx="2" fill={on ? c : 'rgba(255,255,255,.25)'} style={on ? 'filter:drop-shadow(0 0 4px ' + c + ')' : ''} />
			<circle cx="36" cy="46" r="7" fill="#2a3145" />
			<circle cx="36" cy="46" r="3" fill={on ? c : '#57607a'} />
			<path d="M36 70 C36 84 20 82 18 92" fill="none" stroke="#2a3145" stroke-width="4.5" stroke-linecap="round" />
			<rect x="10" y="88" width="14" height="9" rx="2.5" fill="#2a3145" />
		</svg>
	{/if}
{/snippet}

<div class="relative flex h-full w-full items-center gap-4 overflow-hidden px-4 py-3 {CARD}" style="--wd-c:{c}">
	{#if wahl}
		<div bind:this={wahlEl} class="wahlpop absolute inset-0 z-[5] flex flex-col justify-center gap-2.5 px-4 py-3" role="dialog" tabindex="-1" aria-label={tr('{p0} wählen', { p0: gruppeName || tr('Ladetyp') })}>
			<div class="flex items-center justify-between">
				<span class="wd-label text-[15px]">{tr('{p0} wählen', { p0: gruppeName || tr('Ladetyp') })}</span>
				<button type="button" class="wd-sub px-1 text-[13px]" onclick={() => (wahl = false)} aria-label={tr('Schließen')}>✕</button>
			</div>
			<div class="grid gap-2" style="grid-template-columns:repeat({Math.max(1, modi.length)},minmax(0,1fr))" role="group">
				{#each modi as o (o)}
					<button type="button" class="wd-btn h-11 min-w-0 px-2 text-[14px] font-semibold" class:is-on={st?.state === o} aria-pressed={st?.state === o} onclick={() => ((wahl = false), pick(o))}>{rename[o] ?? o}</button>
				{/each}
			</div>
		</div>
	{/if}
	{#if behind}
		<span class="pointer-events-none absolute" style={photoBgStyle(h, photoSize, photoX, photoY, photoOpacity)} aria-hidden="true">{@render bildchen()}</span>
	{:else if showPic}
		<span class="relative grid shrink-0 place-items-center" style="height:{ph}px;width:{Math.round(ph * 0.78)}px" aria-hidden="true">{@render bildchen()}</span>
	{/if}
	<div class="relative flex min-w-0 flex-1 {spalte ? 'flex-row items-center' : 'flex-col justify-center'} gap-3">
		<div class="flex min-w-0 items-baseline justify-between gap-2 {spalte ? 'flex-1' : ''}">
			<span class="wd-label truncate text-[16px]">{label}</span>
			{#if st?.state === 'unavailable'}<span class="text-xs text-amber-200">{tr('nicht erreichbar')}</span>{/if}
		</div>
		{#if btnFree !== 'ja'}
			{#if spalte}
				<div class="grid shrink-0 grid-cols-1 gap-2" style="width:7.5rem" role="group" aria-label={label}>{@render knoepfe()}</div>
			{:else if einzeln}
				<div class="grid gap-2" style={spalten} role="group" aria-label={label}>{@render knoepfe()}</div>
			{:else}
				<div class="wd-well flex flex-wrap gap-1.5 rounded-2xl p-1.5" role="group" aria-label={label}>{@render knoepfe()}</div>
			{/if}
		{/if}
	</div>
	{#if btnFree === 'ja'}
		<div class="grid gap-2" style="{freeBtnStyle(btnX, btnY, btnW)};{btnCol === 'ja' ? 'grid-template-columns:minmax(0,1fr)' : spalten}" role="group" aria-label={label}>{@render knoepfe()}</div>
	{/if}
</div>

<style>
	.wahlpop {
		background: linear-gradient(var(--wd-card-bg), var(--wd-card-bg)), #10122a;
		border-radius: inherit;
		animation: pop 0.2s ease-out;
	}
	:global(.wd-hell) .wahlpop {
		background: #fbfbfe;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: translateY(-4px);
		}
	}
	.split-l {
		border-top-right-radius: 4px !important;
		border-bottom-right-radius: 4px !important;
	}
	.split-r {
		margin-left: 2px;
		border-top-left-radius: 4px !important;
		border-bottom-left-radius: 4px !important;
	}
	.pglow {
		background: radial-gradient(closest-side, rgba(0, 0, 0, 0.45), transparent);
	}
	.pglow.lit {
		background: radial-gradient(closest-side, color-mix(in srgb, var(--wd-c) 70%, transparent), transparent);
	}
	.plain {
		color: rgba(var(--wd-rgb), 0.75);
		border-radius: 12px;
		transition:
			background 0.2s,
			color 0.2s;
	}
	.plain:hover {
		background: rgba(var(--wd-rgb), 0.06);
		color: var(--wd-fg);
	}
</style>
