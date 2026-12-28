<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Gerätestatus: Waschmaschine & Co. aus dem Geräte-Wächter – Fortschrittsring, Restzeit, Leistung
	import { onMount } from 'svelte';
	import { ACCENTS, CARD } from './util';
	import { dauerText, typInfo, uhrzeit, type GeraetLive } from '#lib/geraete.ts';

	let {
		title = tr('Geräte'),
		entity = '',
		leer = 'zeigen',
		farbeLaeuft = 'orange',
		farbeFertig = 'gruen',
		blinken = 'ja',
		farbeVerlauf = 'tuerkis',
		blinkDauer = 3,
		blinkPause = 4,
		w = 420,
		h = 220
	}: { title?: string; entity?: string; leer?: string; farbeLaeuft?: string; farbeFertig?: string; /** Effekt bei „fertig“: ja = blinken, verlauf = Farbverlauf zieht durch, nein = keiner */ blinken?: string; /** zweite Farbe des Verlaufs */ farbeVerlauf?: string; /** Sekunden für einen Durchgang */ blinkDauer?: number; /** Sekunden Ruhe danach */ blinkPause?: number; w?: number; h?: number } = $props();

	let all = $state.raw<GeraetLive[] | null>(null);
	let failed = $state(false);

	async function load() {
		try {
			const r = await fetch('/api/geraete');
			if (!r.ok) throw new Error();
			all = await r.json();
			failed = false;
		} catch {
			failed = true;
		}
	}
	onMount(() => {
		load();
		const id = setInterval(load, 15_000);
		return () => clearInterval(id);
	});

	// gewähltes Gerät (über seinen Leistungssensor) oder alle – laufende zuerst
	const ORDER = { laeuft: 0, fertig: 1, aus: 2 };
	let list = $derived(
		(all ?? [])
			.filter((g) => !entity || g.sensor === entity)
			// einzelnes Gerät bleibt auch „aus“ sichtbar – außer bei „Widget ausblenden“ (dann verschwindet es wie bei allen)
			.filter((g) => leer === 'alle' || (!!entity && leer !== 'verbergen') || g.phase !== 'aus')
			.sort((a, b) => ORDER[a.phase] - ORDER[b.phase])
	);
	let hidden = $derived(!!all && !list.length && leer === 'verbergen');
	let big = $derived(list.length === 1 && h >= 150);
	// Tipp aufs Widget: alle „fertig“-Geräte quittieren (zurück auf „aus“, Blinken endet)
	let anyDone = $derived(list.some((g) => g.phase === 'fertig'));
	async function quittieren() {
		const ids = list.filter((g) => g.phase === 'fertig').map((g) => g.id);
		if (!ids.length || !all) return;
		all = all.map((g) => (ids.includes(g.id) ? { ...g, phase: 'aus' as const } : g));
		await Promise.all(ids.map((id) => fetch('/api/geraete/quittieren', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => {})));
		load();
	}
	// Einfärben: „fertig“ hat Vorrang (soll auffallen), sonst „läuft“
	let tint = $derived.by(() => {
		const fertig = list.some((g) => g.phase === 'fertig');
		const laeuft = list.some((g) => g.phase === 'laeuft');
		const c = fertig ? ACCENTS[farbeFertig] : laeuft ? ACCENTS[farbeLaeuft] : undefined;
		return c ? { c, blink: fertig && blinken !== 'nein' && blinken !== 'verlauf', verlauf: fertig && blinken === 'verlauf' } : null;
	});
	/** Effekt mit Pause, nur über opacity bzw. transform (flüssig auf Tablets). Läuft weiter, solange sich die Werte nicht ändern. */
	type Effekt = { art: 'blinken' | 'verlauf' | ''; dauer: number; pause: number };
	function effekt(node: HTMLElement, start: Effekt) {
		let lauf: Animation | undefined;
		let alt = '';
		const update = (e: Effekt) => {
			const neu = JSON.stringify(e);
			if (neu === alt) return;
			alt = neu;
			lauf?.cancel();
			lauf = undefined;
			if (!e.art) return;
			const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
			const dauer = Math.max(ruhig ? 3 : 1, Math.min(20, Number(e.dauer) || 3));
			const pause = Math.max(0, Math.min(60, Number(e.pause) || 0));
			const gesamt = dauer + pause;
			const easing = 'ease-in-out';
			const bilder: Keyframe[] =
				e.art === 'blinken'
					? [{ opacity: 1, offset: 0, easing }, { opacity: 0.2, offset: dauer / 2 / gesamt, easing }, { opacity: 1, offset: dauer / gesamt }, { opacity: 1, offset: 1 }]
					: // genau eine Musterlänge weiter: Anfang und Ende sehen gleich aus, kein Sprung
						[{ transform: 'translateX(-50%)', offset: 0, easing: pause ? easing : 'linear' }, { transform: 'translateX(0)', offset: dauer / gesamt }, { transform: 'translateX(0)', offset: 1 }];
			lauf = node.animate(bilder, { duration: gesamt * 1000, iterations: Infinity });
		};
		update(start);
		return { update, destroy: () => lauf?.cancel() };
	}
	let ringSize = $derived(Math.max(72, Math.min(170, h - 40, w * 0.3)));
	const SICHER = { lernt: tr('lernt noch'), mittel: '', gut: '' };
	const watt = (v: number | null) => (v == null ? '–' : v >= 1000 ? (v / 1000).toLocaleString(gebiet(), { maximumFractionDigits: 1 }) + ' kW' : Math.round(v) + ' W');
	const pfad = (k: number[], W: number, H: number) => {
		if (k.length < 2) return '';
		const m = Math.max(10, ...k);
		return k.map((v, i) => `${i ? 'L' : 'M'}${((i / (k.length - 1)) * W).toFixed(1)},${(H - (v / m) * (H - 2) - 1).toFixed(1)}`).join('');
	};
</script>

{#snippet ring(g: GeraetLive, size: number)}
	{@const r = 42}
	{@const c = 2 * Math.PI * r}
	{@const pct = g.phase === 'laeuft' ? (g.prognose?.fortschritt ?? 0) : g.phase === 'fertig' ? 1 : 0}
	<div class="relative shrink-0" style="width:{size}px;height:{size}px">
		<svg viewBox="0 0 100 100" class="h-full w-full" aria-hidden="true">
			<circle cx="50" cy="50" r={r} fill="none" stroke="rgba(var(--wd-rgb),.1)" stroke-width="7" />
			{#if pct > 0}
				<circle cx="50" cy="50" r={r} fill="none" stroke={(g.phase === 'fertig' ? ACCENTS[farbeFertig] : ACCENTS[farbeLaeuft]) || (g.phase === 'fertig' ? 'var(--wd-ok, #4ade80)' : 'var(--wd-accent, #22d3ee)')} stroke-width="7" stroke-linecap="round" stroke-dasharray="{c * pct} {c}" transform="rotate(-90 50 50)" style="transition:stroke-dasharray .8s" />
			{/if}
		</svg>
		<svg viewBox="0 0 24 24" class="absolute inset-0 m-auto {g.phase === 'laeuft' ? 'spin' : ''}" style="width:{size * 0.42}px;height:{size * 0.42}px;opacity:{g.phase === 'aus' ? 0.45 : 0.9}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={typInfo(g.typ).icon} /></svg>
	</div>
{/snippet}

{#if !hidden}
	<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
	<div class="relative isolate flex h-full w-full flex-col gap-3 overflow-hidden p-4 {CARD} {anyDone ? 'cursor-pointer' : ''}" style={tint ? `--g-c:${tint.c}` : ''} onclick={quittieren} title={anyDone ? tr('Antippen: als erledigt markieren') : undefined}>
		{#if tint}<span class="tint pointer-events-none absolute inset-0 -z-10" class:zart={tint.verlauf} use:effekt={{ art: tint.blink ? 'blinken' : '', dauer: blinkDauer, pause: blinkPause }} aria-hidden="true"></span>{/if}
		{#if tint?.verlauf}<span class="fluss pointer-events-none absolute inset-y-0 left-0 -z-10" style="--g-c2:{ACCENTS[farbeVerlauf] ?? ACCENTS.tuerkis}" use:effekt={{ art: 'verlauf', dauer: blinkDauer, pause: blinkPause }} aria-hidden="true"></span>{/if}
		{#if title && !big}<div class="wd-eyebrow truncate">{title}</div>{/if}
		{#if failed && !all}
			<p class="wd-sub m-auto text-center text-[15px]">{tr('Gerätestatus nicht erreichbar')}</p>
		{:else if !all}
			<p class="wd-sub m-auto text-center text-[15px]">{tr('Lade …')}</p>
		{:else if !list.length}
			<p class="wd-sub m-auto text-center text-[15px]">{entity ? tr('Dieses Gerät ist im Geräte-Wächter nicht eingerichtet') : tr('Alles ruhig – kein Gerät läuft')}</p>
		{:else if big}
			{@const g = list[0]}
			{@const p = g.prognose}
			<div class="flex min-h-0 flex-1 items-center gap-5" role="status" aria-live="polite">
				{@render ring(g, ringSize)}
				<div class="min-w-0 flex-1">
					<div class="wd-eyebrow truncate">{title && title !== 'Geräte' && title !== tr('Geräte') ? title : g.name}</div>
					{#if g.phase === 'laeuft'}
						<div class="big truncate" style="font-size:{Math.round(Math.max(26, Math.min(54, h / 4.4, (w - ringSize) / 7.6)))}px">{p ? tr('noch {p0}', { p0: dauerText(p.rest) }) : tr('läuft')}</div>
						<div class="wd-sub truncate text-[15px]">{p ? tr('fertig gegen {p0} Uhr{p1} · ', { p0: uhrzeit(p.endeUm), p1: SICHER[p.sicherheit] ? ' · ' + SICHER[p.sicherheit] : '' }) : ''}{watt(g.watt)}</div>
					{:else if g.phase === 'fertig'}
						<div class="big truncate" style="font-size:{Math.round(Math.max(26, Math.min(54, h / 4.4, (w - ringSize) / 7.6)))}px">{tr('fertig')}</div>
						<div class="wd-sub truncate text-[15px]">{tr('seit')} {uhrzeit(g.ende)} {tr('Uhr · lief')} {dauerText(g.laufzeit)}</div>
						<div class="wd-sub mt-0.5 truncate text-[12px] opacity-75">{tr('Antippen = erledigt')}</div>
					{:else}
						<div class="big truncate opacity-60" style="font-size:{Math.round(Math.max(24, Math.min(44, h / 5, (w - ringSize) / 7)))}px">{tr('aus')}</div>
						<div class="wd-sub truncate text-[15px]">{g.laeufe ? tr('{laeufe} Läufe gelernt', { laeufe: g.laeufe }) : tr('lernt beim ersten Lauf')}</div>
					{/if}
				</div>
			</div>
			{#if g.phase === 'laeuft' && g.kurve.length > 1 && h >= 230}
				<svg viewBox="0 0 300 40" preserveAspectRatio="none" class="h-10 w-full" aria-hidden="true">
					<path d="{pfad(g.kurve, 300, 40)}L300,40L0,40Z" fill="var(--wd-accent, #22d3ee)" opacity=".14" />
					<path d={pfad(g.kurve, 300, 40)} fill="none" stroke="var(--wd-accent, #22d3ee)" stroke-width="1.6" vector-effect="non-scaling-stroke" />
				</svg>
			{/if}
		{:else}
			<ul class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden" role="status" aria-live="polite">
				{#each list as g (g.id)}
					{@const p = g.prognose}
					<li class="flex items-center gap-3">
						{@render ring(g, 54)}
						<div class="min-w-0 flex-1">
							<div class="truncate text-[17px] font-semibold">{g.name}</div>
							<div class="wd-sub truncate text-[14px]">
								{#if g.phase === 'laeuft'}{p ? tr('noch {p0} · bis {p1}', { p0: dauerText(p.rest), p1: uhrzeit(p.endeUm) }) : tr('läuft')} · {watt(g.watt)}
								{:else if g.phase === 'fertig'}{tr('fertig seit')} {uhrzeit(g.ende)} {tr('Uhr')}
								{:else}{tr('aus')}{/if}
							</div>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
{/if}

<style>
	.tint {
		border-radius: inherit;
		background: linear-gradient(150deg, color-mix(in srgb, var(--g-c) 34%, transparent), color-mix(in srgb, var(--g-c) 10%, transparent) 70%);
		box-shadow:
			inset 0 0 0 2px color-mix(in srgb, var(--g-c) 75%, transparent),
			inset 0 0 28px color-mix(in srgb, var(--g-c) 30%, transparent);
	}
	/* beim Verlauf liefert .fluss die Fläche, .tint nur den Rand */
	.tint.zart {
		background: none;
	}
	/* zwei Musterlängen von je 150 % der Kachel, verschoben wird um genau eine */
	.fluss {
		width: 300%;
		opacity: 0.42;
		background: linear-gradient(90deg, var(--g-c), var(--g-c2) 25%, var(--g-c) 50%, var(--g-c2) 75%, var(--g-c));
		transform: translateX(-50%);
		will-change: transform;
	}
	.big {
		font-weight: 650;
		line-height: 1.05;
		letter-spacing: -0.02em;
	}
	.spin {
		animation: wobble 2.4s ease-in-out infinite;
	}
	@keyframes wobble {
		0%,
		100% {
			transform: rotate(-6deg);
		}
		50% {
			transform: rotate(6deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.spin {
			animation: none;
		}
	}
</style>
