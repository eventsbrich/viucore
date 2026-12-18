<script lang="ts">
	import { gebiet } from '#lib/i18n.svelte.ts';
	// Holografische Etagenbezeichnungen über der 3D-Ansicht – fünf Stile, dezent und klein.
	// Die Lage kommt jedes Bild aus der Szene (FloorAnchor, Pixel im Canvas), also auch beim Zoomen/Auseinanderziehen.
	import type { FloorAnchor } from './scene';

	export type LabelStyle = 'aus' | 'leitlinie' | 'hoehenkote' | 'scan' | 'chip' | 'leiste';
	let { anchors: all = [], stil = 'leitlinie', light = false, width = 0, height = 0 }: { anchors?: FloorAnchor[]; stil?: LabelStyle | string; light?: boolean; width?: number; height?: number } = $props();

	// Farben: dunkel = holografisch (Mint/Lavendel mit Schein), hell = Action-Violett ohne Schein
	let C = $derived(
		light
			? { on: '#5744C7', text: '#2b3444', line: '#536071', dot: '#087F70', soft: '#5744C7', glow: 'none', halo: 'rgba(255,255,255,.9)', plate: 'rgba(255,255,255,.82)', plateOn: 'rgba(232,228,255,.92)', edge: 'rgba(43,52,68,.25)' }
			: { on: '#A8F0D6', text: '#e8ecf4', line: 'rgba(255,255,255,.75)', dot: '#A8F0D6', soft: '#C1B6FF', glow: 'drop-shadow(0 0 4px rgba(168,240,214,.75))', halo: 'rgba(8,12,28,.62)', plate: 'rgba(10,14,30,.42)', plateOn: 'rgba(193,182,255,.24)', edge: 'rgba(255,255,255,.3)' }
	);
	const short = (n: string) =>
		/keller|^kg/i.test(n) ? 'KG' : /^dach|^dg/i.test(n) ? 'DG' : /^ober|^og/i.test(n) ? (n.match(/\d/)?.[0] ? n.match(/\d/)![0] + '.OG' : 'OG') : /^erd|^eg/i.test(n) ? 'EG' : n.slice(0, 3).toUpperCase();
	const de = (n: number, d = 1) => n.toLocaleString(gebiet(), { minimumFractionDigits: d, maximumFractionDigits: d });
	const kote = (m: number) => (Math.abs(m) < 0.005 ? '±0,00' : (m > 0 ? '+' : '−') + de(Math.abs(m), 2));

	// ausgeblendete Etagen (über der gewählten) bekommen kein Etikett
	let anchors = $derived(all.filter((a) => a.fade >= 0.05));
	let anySel = $derived(anchors.some((a) => a.selected));
	// Schrift wächst mit dem Zoom: Breite des Hauses auf dem Bildschirm im Verhältnis zur Gesamtansicht (≈ 38 % der Breite)
	let k = $derived.by(() => {
		if (!width || !all.length) return 1;
		const span = Math.max(...all.map((a) => Math.max(...a.base.map((p) => p[0])) - Math.min(...a.base.map((p) => p[0]))));
		return Math.max(1, Math.min(2.4, Math.round((span / (width * 0.38)) * 20) / 20));
	});
	type Pt = [number, number];
	const minX = (pts: Pt[]) => pts.reduce((a, b) => (b[0] < a[0] ? b : a));
	const maxX = (pts: Pt[]) => pts.reduce((a, b) => (b[0] > a[0] ? b : a));
	const op = (a: FloorAnchor) => (a.selected ? 1 : anySel ? 0.45 : a.level < 0 ? 0.6 : 0.82) * Math.max(0.35, a.fade);

	// ---------- A · Leitlinie ----------
	let lines = $derived(
		anchors.map((a) => {
			const [x, y] = maxX(a.mid);
			const right = x + 140 * k < width;
			return { a, x, y, right, len: 52 * k, txt: short(a.name) };
		})
	);
	// ---------- B · Höhenkote ----------
	let kotes = $derived(
		anchors.map((a) => {
			const L = minX(a.base);
			// Nachbarecke auf derselben Vorderkante (für die gepunktete Ebene)
			const others = a.base.filter((p) => p !== L).sort((p, q) => Math.hypot(p[0] - L[0], p[1] - L[1]) - Math.hypot(q[0] - L[0], q[1] - L[1]));
			const N = others[0] ?? L;
			return { a, L, N, x0: Math.max(70 * k, L[0] - 46 * k) };
		})
	);
	// ---------- C · Scan-Ebene ----------
	let scan = $derived.by(() => {
		const a = anchors.find((x) => x.selected) ?? (anySel ? null : anchors.find((x) => x.level === 0));
		if (!a) return null;
		const b = a.base as Pt[];
		const poly = b.map((p) => p.join(',')).join(' ');
		// Höhe der Scanlinie in Pixeln (Fußboden bis halbe Geschosshöhe ×2)
		const lift = Math.max(8, (b[0][1] - a.mid[0][1]) * 2);
		// Text liegt auf der Ebene: x-Achse entlang der Vorderkante, y-Achse in die Tiefe
		const u: Pt = [b[1][0] - b[0][0], b[1][1] - b[0][1]];
		const v: Pt = [b[3][0] - b[0][0], b[3][1] - b[0][1]];
		let X = Math.hypot(...u) >= Math.hypot(...v) ? u : v;
		let Y = X === u ? v : u;
		if (X[0] < 0) X = [-X[0], -X[1]];
		// nicht gespiegelt: Bildschirm-y zeigt nach unten → Determinante positiv
		if (X[0] * Y[1] - X[1] * Y[0] < 0) Y = [-Y[0], -Y[1]];
		const xl = Math.hypot(...X) || 1, yl = Math.hypot(...Y) || 1;
		const cx = (b[0][0] + b[1][0] + b[2][0] + b[3][0]) / 4, cy = (b[0][1] + b[1][1] + b[2][1] + b[3][1]) / 4;
		return { a, poly, lift, tf: `matrix(${X[0] / xl} ${X[1] / xl} ${Y[0] / yl} ${Y[1] / yl} ${cx} ${cy})`, txt: a.name };
	});
	// ---------- D · Glas-Chip ----------
	let chips = $derived(anchors.map((a) => ({ a, p: minX(a.mid) })));
	// ---------- E · Höhenleiste ----------
	let leiste = $derived.by(() => {
		if (!anchors.length) return null;
		const segs = anchors.map((a) => {
			const L = minX(a.base);
			const M = minX(a.mid);
			const top = L[1] - (L[1] - M[1]) * 2;
			return { a, bottom: L[1], top, mid: M };
		});
		const x = 22;
		const y0 = Math.min(...segs.map((s) => s.top));
		const y1 = Math.max(...segs.map((s) => s.bottom));
		const act = segs.find((s) => s.a.selected) ?? (anySel ? null : segs.find((s) => s.a.level === 0)) ?? null;
		return { x, y0, y1, segs, act };
	});
</script>

{#if stil !== 'aus' && all.length > 1 && anchors.length && width && height}
	<svg class="pointer-events-none absolute inset-0" {width} {height} viewBox="0 0 {width} {height}" aria-hidden="true" fill="none" style="overflow: visible; --k: {k}">
		{#if stil === 'leitlinie'}
			{#each lines as l (l.a.id)}
				<g opacity={op(l.a)} style="filter:{l.a.selected ? C.glow : 'none'}">
					<circle cx={l.x} cy={l.y} r={2.4 * k} fill={l.a.selected ? C.dot : C.line} />
					<path d="M{l.x + (l.right ? 4 : -4)} {l.y} h{l.right ? l.len : -l.len}" stroke={l.a.selected ? C.on : C.line} stroke-width={Math.min(1.6, k)} stroke-opacity=".75" stroke-dasharray={l.a.level < 0 ? '3 4' : 'none'} />
					<text x={l.x + (l.right ? l.len + 9 * k : -l.len - 9 * k)} y={l.y + 4 * k} text-anchor={l.right ? 'start' : 'end'} class="t" stroke={C.halo} stroke-width={2.2 * Math.min(1.6, k)} stroke-linejoin="round" paint-order="stroke fill" fill={l.a.selected ? C.on : C.text}>{l.txt}</text>
				</g>
			{/each}
		{:else if stil === 'hoehenkote'}
			{#each kotes as kt (kt.a.id)}
				<g opacity={op(kt.a)} stroke={kt.a.selected ? C.soft : C.line}>
					<path d="M{kt.L[0]} {kt.L[1]} L{kt.N[0]} {kt.N[1]}" stroke-width="1" stroke-dasharray="2 4" stroke-opacity=".6" />
					<path d="M{kt.x0} {kt.L[1]} H{kt.L[0] - 4}" stroke-width="1.1" />
					<path d="M{kt.x0 + 10 * k} {kt.L[1] - 1} l{-4.5 * k} {-7 * k} h{9 * k} Z" fill={kt.a.selected ? C.soft : C.line} stroke="none" />
					<text x={kt.x0 - 6 * k} y={kt.L[1] + 4 * k} text-anchor="end" class="t" stroke={C.halo} stroke-width={2.2 * Math.min(1.6, k)} stroke-linejoin="round" paint-order="stroke fill" fill={kt.a.selected ? C.soft : C.text} style="filter:{kt.a.selected ? C.glow : 'none'}"><tspan font-weight="600">{short(kt.a.name)}</tspan> {kote(kt.a.elevation)}</text>
				</g>
			{/each}
		{:else if stil === 'scan'}
			{#if scan}
				<polygon points={scan.poly} fill={C.on} fill-opacity=".12" stroke={C.on} stroke-width="1.2" class="pulse" />
				<polygon points={scan.poly} stroke={C.on} stroke-width="1" class="scan" style="--lift:-{scan.lift}px" />
				<text transform={scan.tf} text-anchor="middle" font-size={13 * k} class="t" stroke={C.halo} stroke-width={2.2 * Math.min(1.6, k)} stroke-linejoin="round" paint-order="stroke fill" fill={C.on} style="filter:{C.glow}">{scan.txt}</text>
			{/if}
			{#each chips as c (c.a.id)}
				{#if !(scan && scan.a.id === c.a.id)}
					<text x={c.p[0] - 18 * k} y={c.p[1] + 4 * k} text-anchor="end" class="t s" stroke={C.halo} stroke-width={2.2 * Math.min(1.6, k)} stroke-linejoin="round" paint-order="stroke fill" fill={C.text} opacity={op(c.a) * 0.85}>{short(c.a.name)}</text>
				{/if}
			{/each}
		{:else if stil === 'leiste' && leiste}
			<path d="M{leiste.x} {leiste.y0 - 8} V{leiste.y1 + 8}" stroke={C.line} stroke-opacity=".4" stroke-width="1" />
			{#each leiste.segs as sg (sg.a.id)}
				<path d="M{leiste.x - 4} {sg.bottom} h8" stroke={C.line} stroke-opacity=".7" stroke-width="1" />
				<text x={leiste.x + 10} y={(sg.top + sg.bottom) / 2 + 4 * k} class="t s" stroke={C.halo} stroke-width={2.2 * Math.min(1.6, k)} stroke-linejoin="round" paint-order="stroke fill" fill={sg === leiste.act ? C.on : C.text} opacity={sg === leiste.act ? 1 : op(sg.a)} style="filter:{sg === leiste.act ? C.glow : 'none'}"><tspan font-weight="600">{short(sg.a.name)}</tspan>{#if sg === leiste.act}<tspan dx="6" class="n">{sg.a.name}</tspan>{/if}</text>
			{/each}
			{#if leiste.act}
				<path d="M{leiste.x} {leiste.act.top + 3} V{leiste.act.bottom - 3}" stroke={C.on} stroke-width="3" stroke-linecap="round" style="filter:{C.glow}" />
				<path d="M{leiste.x + 4} {(leiste.act.top + leiste.act.bottom) / 2} H{Math.max(leiste.x + 90, leiste.act.mid[0] - 70)} L{leiste.act.mid[0] - 6} {leiste.act.mid[1]}" stroke={C.on} stroke-width="1" stroke-opacity=".7" stroke-dasharray="3 6" class="flow" />
			{/if}
		{/if}
	</svg>
	{#if stil === 'chip'}
		{#each chips as c (c.a.id)}
			<div class="chip pointer-events-none absolute" style="--k:{k};left:{c.p[0] - 8}px;top:{c.p[1]}px;opacity:{op(c.a)};background:{c.a.selected ? C.plateOn : C.plate};box-shadow:inset 0 0 0 1px {c.a.selected ? C.soft : C.edge}{c.a.selected && !light ? ',0 0 14px rgba(193,182,255,.35)' : ''};color:{c.a.selected ? (light ? C.on : '#fff') : C.text};{c.a.level < 0 ? `outline:1px dashed ${C.edge};box-shadow:none;` : ''}">
				{#if c.a.selected}<i style="background:{C.dot};box-shadow:{light ? 'none' : '0 0 6px ' + C.dot}"></i>{/if}
				<b>{short(c.a.name)}</b>
			</div>
		{/each}
	{/if}
{/if}

<style>
	.t {
		font-family: 'JetBrains Mono', ui-monospace, monospace;
		font-size: calc(12px * var(--k, 1));
		letter-spacing: 0.08em;
		paint-order: stroke;
	}
	.t.s {
		font-size: calc(11px * var(--k, 1));
	}
	.n {
		font-family: Inter, system-ui, sans-serif;
		letter-spacing: 0;
		opacity: 0.8;
	}
	.chip {
		display: flex;
		align-items: center;
		gap: calc(6px * var(--k, 1));
		height: calc(23px * var(--k, 1));
		padding: 0 calc(9px * var(--k, 1));
		border-radius: calc(7px * var(--k, 1));
		transform: translate(-100%, -50%);
		font-family: 'JetBrains Mono', ui-monospace, monospace;
		font-size: calc(11.5px * var(--k, 1));
		letter-spacing: 0.08em;
		white-space: nowrap;
	}
	.chip i {
		width: 6px;
		height: 6px;
		border-radius: 50%;
	}
	.chip b {
		font-weight: 600;
	}
	.chip span {
		opacity: 0.7;
	}
	.pulse {
		animation: pulse 3.2s ease-in-out infinite;
	}
	.scan {
		animation: scan 3.2s ease-in-out infinite;
	}
	.flow {
		animation: flow 1.6s linear infinite;
	}
	@keyframes pulse {
		0%,
		100% {
			opacity: 0.55;
		}
		50% {
			opacity: 0.95;
		}
	}
	@keyframes scan {
		0% {
			transform: translateY(0);
			opacity: 0;
		}
		15%,
		85% {
			opacity: 0.85;
		}
		100% {
			transform: translateY(var(--lift));
			opacity: 0;
		}
	}
	@keyframes flow {
		to {
			stroke-dashoffset: -18;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pulse,
		.scan,
		.flow {
			animation: none;
		}
	}
</style>
