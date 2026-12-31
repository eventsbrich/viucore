<script lang="ts">
	// Verlaufsdiagramm der Detailansicht: eine Achse, eine Einheit, mehrere Reihen.
	// Linie (Rohwerte), Linie mit Min/Max-Band (Statistik) oder Säulen (Zähler: Änderung je Stunde/Tag).
	// Fadenkreuz folgt Finger/Maus und zeigt alle Reihen zu diesem Zeitpunkt.
	import { gebiet } from '#lib/i18n.svelte.ts';
	import type { DiagrammReihe, Punkt } from './detail';

	let { reihen, t0, t1, fmt, zeitLang, einheit = '' }: { reihen: DiagrammReihe[]; t0: number; t1: number; fmt: (v: number) => string; zeitLang: (t: number, schritt?: number) => string; einheit?: string } = $props();
	const mitEinheit = (v: number) => fmt(v) + (einheit ? ' ' + einheit : '');

	let W = $state(600);
	let H = $state(260);
	const M = { l: 58, r: 14, t: 30, b: 30 };
	let iw = $derived(Math.max(20, W - M.l - M.r));
	let ih = $derived(Math.max(20, H - M.t - M.b));

	function schrittWeite(roh: number) {
		const p = 10 ** Math.floor(Math.log10(roh));
		return [1, 2, 2.5, 5, 10].map((f) => f * p).find((x) => x >= roh) ?? 10 * p;
	}
	let skala = $derived.by(() => {
		const werte = reihen.flatMap((r) => r.punkte.flatMap((p) => [p.v, p.lo ?? p.v, p.hi ?? p.v]));
		if (!werte.length) return null;
		let lo = Math.min(...werte);
		let hi = Math.max(...werte);
		const saeulen = reihen.some((r) => r.art === 'summe');
		// Säulen und Werte nahe null: Achse ab null; sonst eng um die Werte (z. B. Temperaturen)
		if (saeulen || (lo >= 0 && lo < (hi - lo) * 0.5)) lo = Math.min(0, lo);
		if (hi === lo) {
			// gleichbleibender Wert: bei null von 0 bis 1, sonst ±10 %
			const d = lo === 0 ? 1 : Math.abs(lo) * 0.1;
			hi += d;
			if (lo !== 0) lo -= d;
		}
		const s = schrittWeite((hi - lo) / 4);
		lo = Math.floor(lo / s) * s;
		hi = Math.ceil(hi / s) * s;
		const ticks: number[] = [];
		for (let v = lo; v <= hi + s / 1000; v += s) ticks.push(Math.round(v / s) * s);
		return { lo, hi, ticks };
	});
	const x = (t: number) => M.l + ((t - t0) / Math.max(1, t1 - t0)) * iw;
	const y = (v: number) => (skala ? M.t + ih - ((v - skala.lo) / (skala.hi - skala.lo)) * ih : 0);

	// Zeitachse: Abstände je nach Zeitraum, an der Ortszeit ausgerichtet
	const MIN = 60_000, STD = 3600_000, TAG = 86400_000;
	let zeitTicks = $derived.by(() => {
		const span = t1 - t0;
		const max = Math.max(2, Math.floor(iw / 86));
		const tz = -new Date(t0).getTimezoneOffset() * MIN;
		if (span > 60 * TAG) {
			const out: number[] = [];
			const d = new Date(t0);
			d.setDate(1);
			d.setHours(0, 0, 0, 0);
			const jede = Math.ceil(span / (30 * TAG) / max);
			for (let i = 1; out.length < 40; i++) {
				const m = new Date(d.getFullYear(), d.getMonth() + i, 1).getTime();
				if (m > t1) break;
				if (i % jede === 0) out.push(m);
			}
			return { ticks: out, art: 'monat' as const };
		}
		const stufen = [MIN, 2 * MIN, 5 * MIN, 10 * MIN, 15 * MIN, 30 * MIN, STD, 2 * STD, 3 * STD, 6 * STD, 12 * STD, TAG, 2 * TAG, 7 * TAG];
		const st = stufen.find((s) => span / s <= max) ?? 7 * TAG;
		const out: number[] = [];
		for (let t = Math.ceil((t0 + tz) / st) * st - tz; t <= t1 && out.length < 60; t += st) out.push(t);
		return { ticks: out, art: st >= TAG ? ('tag' as const) : span > TAG ? ('tagzeit' as const) : ('zeit' as const) };
	});
	const tickText = (t: number, art: string) => {
		const d = new Date(t);
		if (art === 'monat') return d.toLocaleDateString(gebiet(), { month: 'short' });
		if (art === 'tag') return d.toLocaleDateString(gebiet(), { day: '2-digit', month: '2-digit' });
		if (art === 'tagzeit' && d.getHours() === 0 && d.getMinutes() === 0) return d.toLocaleDateString(gebiet(), { weekday: 'short' });
		return d.toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' });
	};

	const linie = (pp: Punkt[], stufen = false) => pp.map((p, i) => (i && stufen ? `H${x(p.t).toFixed(1)}V${y(p.v).toFixed(1)}` : `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`)).join('');
	const band = (pp: Punkt[]) => {
		const b = pp.filter((p) => p.lo != null && p.hi != null);
		if (b.length < 2) return '';
		return b.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.hi!).toFixed(1)}`).join('') + b.toReversed().map((p) => `L${x(p.t).toFixed(1)},${y(p.lo!).toFixed(1)}`).join('') + 'Z';
	};
	/** Säule mit 4px runden Ecken am Datenende, 2px Abstand zur Nachbarsäule */
	function saeule(p: Punkt, schritt: number, k: number, n: number) {
		const breite = Math.max(2, ((schritt / Math.max(1, t1 - t0)) * iw) / n - 2);
		const x0 = x(p.t) + 1 + k * (breite + 1);
		const y0 = y(Math.max(0, p.v));
		const yb = y(Math.min(0, p.v));
		const h = Math.max(1, yb - y0);
		const r = Math.min(4, breite / 2, h);
		if (p.v >= 0) return `M${x0},${yb}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + breite - r}Q${x0 + breite},${y0} ${x0 + breite},${y0 + r}V${yb}Z`;
		return `M${x0},${y0}V${yb - r}Q${x0},${yb} ${x0 + r},${yb}H${x0 + breite - r}Q${x0 + breite},${yb} ${x0 + breite},${yb - r}V${y0}Z`;
	}

	// ---------- Fadenkreuz ----------
	let zeiger = $state<number | null>(null); // Zeitpunkt
	function naechster(pp: Punkt[], t: number): Punkt | null {
		if (!pp.length) return null;
		let a = 0;
		let b = pp.length - 1;
		while (b - a > 1) {
			const m = (a + b) >> 1;
			if (pp[m].t < t) a = m;
			else b = m;
		}
		return Math.abs(pp[a].t - t) <= Math.abs(pp[b].t - t) ? pp[a] : pp[b];
	}
	let svgEl: SVGSVGElement | undefined = $state();
	function bewegen(e: PointerEvent) {
		if (!svgEl || (e.pointerType !== 'mouse' && e.buttons === 0 && e.type === 'pointermove')) return;
		const px = e.clientX - svgEl.getBoundingClientRect().left;
		const t = t0 + ((px - M.l) / iw) * (t1 - t0);
		// am nächsten Messpunkt der ersten Reihe einrasten
		const p = naechster(reihen[0]?.punkte ?? [], Math.max(t0, Math.min(t1, t)));
		zeiger = p ? p.t : null;
	}
	let tipp = $derived.by(() => {
		if (zeiger == null) return null;
		const zeilen = reihen
			.map((r) => ({ r, p: naechster(r.punkte, zeiger!) }))
			.filter((z): z is { r: DiagrammReihe; p: Punkt } => !!z.p && Math.abs(z.p.t - zeiger!) <= (z.r.schritt ?? (t1 - t0) / 20))
			.sort((a, b) => b.p.v - a.p.v);
		return { t: zeiger, zeilen };
	});
	let tippBreite = $state(180);
</script>

<div class="dg relative h-full w-full touch-none select-none" bind:clientWidth={W} bind:clientHeight={H}>
	{#if skala}
		<svg bind:this={svgEl} width={W} height={H} role="img" aria-label="Verlaufsdiagramm" onpointerdown={bewegen} onpointermove={bewegen} onpointerleave={(e) => e.pointerType === 'mouse' && (zeiger = null)}>
			{#each skala.ticks as v (v)}
				<line x1={M.l} x2={M.l + iw} y1={y(v)} y2={y(v)} class="gitter" class:null={v === 0} />
				<text x={M.l - 8} y={y(v) + 4} text-anchor="end" class="achse">{fmt(v)}</text>
			{/each}
			{#if einheit}<text x={M.l - 8} y={12} text-anchor="end" class="achse">{einheit}</text>{/if}
			{#each zeitTicks.ticks as t (t)}
				<text x={x(t)} y={H - 9} text-anchor="middle" class="achse">{tickText(t, zeitTicks.art)}</text>
			{/each}
			{#each reihen as r, k (r.key)}
				{#if r.art === 'summe'}
					{#each r.punkte as p (p.t)}
						<path d={saeule(p, r.schritt ?? STD, k, reihen.filter((q) => q.art === 'summe').length)} fill={r.farbe} opacity={tipp && tipp.t !== p.t ? 0.55 : 1} />
					{/each}
				{:else}
					{#if r.art === 'band'}<path d={band(r.punkte)} fill={r.farbe} opacity="0.16" />{/if}
					{#if r.punkte.length === 1}
						<circle cx={x(r.punkte[0].t)} cy={y(r.punkte[0].v)} r="5" fill={r.farbe} />
					{:else}
						<path d={linie(r.punkte, r.stufen)} fill="none" stroke={r.farbe} stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round" class="zeichnen" pathLength="1" />
					{/if}
				{/if}
			{/each}
			{#if tipp}
				<line x1={x(tipp.t)} x2={x(tipp.t)} y1={M.t} y2={M.t + ih} class="faden" />
				{#each tipp.zeilen as z (z.r.key)}
					{#if z.r.art !== 'summe'}<circle cx={x(z.p.t)} cy={y(z.p.v)} r="5.5" fill={z.r.farbe} class="punkt" />{/if}
				{/each}
			{/if}
		</svg>
		{#if tipp && tipp.zeilen.length}
			{@const px = x(tipp.t)}
			<div class="tip" bind:clientWidth={tippBreite} style="left:{px + 16 + tippBreite > W ? px - 16 - tippBreite : px + 16}px">
				<div class="zeit">{zeitLang(tipp.t, tipp.zeilen[0].r.schritt)}</div>
				{#each tipp.zeilen as z (z.r.key)}
					<div class="zeile">
						<i style="background:{z.r.farbe}"></i><b>{mitEinheit(z.p.v)}</b>
						<span>{z.r.name}{#if z.p.lo != null && z.p.hi != null && z.p.hi !== z.p.lo} ({fmt(z.p.lo)} – {fmt(z.p.hi)}){/if}</span>
					</div>
				{/each}
			</div>
		{/if}
	{/if}
</div>

<style>
	.dg {
		min-height: 160px;
	}
	svg {
		position: absolute;
		inset: 0;
		overflow: visible;
	}
	.gitter {
		stroke: rgba(var(--wd-rgb), 0.09);
		stroke-width: 1;
	}
	.gitter.null {
		stroke: rgba(var(--wd-rgb), 0.28);
	}
	.achse {
		fill: rgba(var(--wd-rgb), 0.58);
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}
	.faden {
		stroke: rgba(var(--wd-rgb), 0.5);
		stroke-width: 1;
	}
	.punkt {
		stroke: var(--detail-flaeche);
		stroke-width: 2.5;
	}
	.zeichnen {
		stroke-dasharray: 1;
		animation: zeichnen 0.9s ease-out both;
	}
	@keyframes zeichnen {
		from {
			stroke-dashoffset: 1;
		}
		to {
			stroke-dashoffset: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.zeichnen {
			animation: none;
		}
	}
	.tip {
		position: absolute;
		top: 4px;
		pointer-events: none;
		min-width: 170px;
		padding: 9px 12px;
		border-radius: 14px;
		background: var(--detail-flaeche);
		border: 1px solid rgba(var(--wd-rgb), 0.14);
		box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
		font-size: 14px;
		z-index: 2;
	}
	.zeit {
		color: rgba(var(--wd-rgb), 0.62);
		font-size: 13px;
		margin-bottom: 4px;
	}
	.zeile {
		display: grid;
		grid-template-columns: 16px auto 1fr;
		gap: 8px;
		align-items: center;
		white-space: nowrap;
	}
	.zeile i {
		height: 2.5px;
		border-radius: 2px;
	}
	.zeile b {
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}
	.zeile span {
		color: rgba(var(--wd-rgb), 0.62);
	}
</style>
