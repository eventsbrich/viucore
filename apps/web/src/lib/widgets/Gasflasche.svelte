<script lang="ts">
	// Gasflasche: Füllstand, Restgas in kg, Verlauf, Verbrauch und geschätzte Reichweite. Tippen öffnet den großen Verlauf.
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	import { useLive } from '#lib/live.svelte.ts';
	import type { GasVerlauf } from '../../routes/api/gas/+server';
	import { num, fmtNum, nameOf, CARD, ACCENTS } from './util';

	let { entity = '', name = '', kg = '11', tage = '30', warn = '20', color = 'blau', w = 360, h = 250 }: { entity?: string; name?: string; kg?: string; tage?: string; warn?: string; color?: string; w?: number; h?: number } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let v = $derived(num(st));
	let fuellung = $derived(Number(String(kg).replace(',', '.')) || 0);
	let label = $derived(name || nameOf(st, tr('Gasflasche')));
	let knapp = $derived(v != null && v <= (Number(warn) || 0));
	let c = $derived(knapp ? ACCENTS.rot : (ACCENTS[color] ?? ACCENTS.blau));
	const menge = (prozent: number) => (fuellung ? `${fmtNum((prozent * fuellung) / 100)} kg` : `${fmtNum(prozent)} %`);

	let daten = $state.raw<GasVerlauf | null>(null);
	let fehler = $state(false);
	async function laden(e: string, n: string) {
		try {
			const r = await fetch(`/api/gas?entity=${encodeURIComponent(e)}&tage=${n}`);
			if (e !== entity || n !== tage) return;
			fehler = !r.ok;
			if (r.ok) daten = await r.json();
		} catch {
			fehler = true;
		}
	}
	$effect(() => {
		void v; // neuer Messwert: gleich nachladen
		if (!entity) return;
		const e = entity, n = tage;
		laden(e, n);
		const id = setInterval(() => laden(e, n), 5 * 60_000);
		return () => clearInterval(id);
	});

	// ---------- Diagramm: Stufenlinie, Achse immer 0–100 % ----------
	const PAD = 16;
	const FUSS = 58;
	let oben = $derived(h < 200 ? 66 : 82);
	let cw = $derived(w - PAD * 2);
	let ch = $derived(h - oben - FUSS);
	let bild = $derived.by(() => {
		const pp = daten?.punkte ?? [];
		if (!pp.length || ch < 24) return null;
		const t1 = Date.now();
		const t0 = t1 - Number(tage) * 86400_000;
		const x = (t: number) => PAD + (Math.max(0, t - t0) / (t1 - t0)) * cw;
		const y = (p: number) => oben + ch - (Math.max(0, Math.min(100, p)) / 100) * ch;
		let d = `M${x(pp[0].t).toFixed(1)} ${y(pp[0].v).toFixed(1)}`;
		for (const p of pp.slice(1)) d += `H${x(p.t).toFixed(1)}V${y(p.v).toFixed(1)}`;
		d += `H${x(t1).toFixed(1)}`;
		const ende = v ?? pp[pp.length - 1].v;
		return { d, flaeche: `${d}V${oben + ch}H${x(pp[0].t).toFixed(1)}Z`, y0: y(0), y50: y(50), y100: y(100), px: x(t1), py: y(ende), spruenge: (daten?.spruenge ?? []).filter((s) => s.t >= t0).map((s) => ({ x: x(s.t), n: Math.round(s.auf - s.von) })) };
	});
	let von = $derived(new Date(Date.now() - Number(tage) * 86400_000).toLocaleDateString(gebiet(), { day: '2-digit', month: '2-digit' }));

	let rest = $derived.by(() => {
		const r = daten?.rest;
		if (!r) return '';
		const n = r.stunden >= 48 ? tr('~{n} Tage', { n: Math.round(r.stunden / 24) }) : tr('~{n} Std', { n: fmtNum(r.stunden, r.stunden < 10 ? 1 : 0) });
		return r.art === 'jetzt' ? tr('reicht so noch {n}', { n }) : tr('reicht im Schnitt noch {n}', { n });
	});
	const uid = Math.random().toString(36).slice(2, 8);
</script>

<div class="relative h-full w-full overflow-hidden {CARD}">
	<div class="absolute top-3 right-4 left-4 flex items-start gap-3">
		<!-- Flasche mit Füllstand -->
		<svg viewBox="0 0 36 52" class="h-[52px] w-9 shrink-0" aria-hidden="true">
			<defs><clipPath id="fl{uid}"><rect x="3" y="13" width="30" height="36" rx="9" /></clipPath></defs>
			<path d="M11 13V6.5a2.5 2.5 0 0 1 2.5-2.5h9A2.5 2.5 0 0 1 25 6.5V13" fill="none" stroke="rgba(var(--wd-rgb), .45)" stroke-width="2" />
			<rect x="16" y="7" width="4" height="6" rx="1" fill="rgba(var(--wd-rgb), .45)" />
			<rect x="3" y="13" width="30" height="36" rx="9" fill="rgba(var(--wd-rgb), .09)" />
			<rect x="3" y={49 - (36 * Math.max(0, Math.min(100, v ?? 0))) / 100} width="30" height="36" fill={c} opacity=".85" clip-path="url(#fl{uid})" class="stand" />
			<rect x="3" y="13" width="30" height="36" rx="9" fill="none" stroke="rgba(var(--wd-rgb), .45)" stroke-width="2" />
		</svg>
		<div class="min-w-0 flex-1">
			<div class="wd-label truncate text-[15px]">{label}</div>
			{#if fuellung && v != null}<div class="wd-sub mt-0.5 truncate text-[14px] tabular-nums">{tr('{n} Gas', { n: menge(v) })}</div>{/if}
		</div>
		<div class="wd-ink shrink-0 font-mono text-[32px] leading-none font-medium tabular-nums" style="color:{c}">{fmtNum(v, 0)}<span class="wd-sub text-[16px]"> %</span></div>
	</div>

	{#if bild}
		<svg role="img" aria-label={tr('Gasverlauf der letzten {n} Tage', { n: tage })} width={w} height={h} class="absolute inset-0">
			<defs><linearGradient id="gv{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={c} stop-opacity=".4" /><stop offset="1" stop-color={c} stop-opacity=".04" /></linearGradient></defs>
			{#each [bild.y100, bild.y50, bild.y0] as gy (gy)}<line x1={PAD} x2={w - PAD} y1={gy} y2={gy} stroke="rgba(var(--wd-rgb), .1)" />{/each}
			<path d={bild.flaeche} fill="url(#gv{uid})" />
			<path d={bild.d} fill="none" stroke={c} stroke-width="2.25" stroke-linejoin="round" />
			{#each bild.spruenge as s, i (i)}
				<line x1={s.x} x2={s.x} y1={bild.y100} y2={bild.y0} stroke="rgba(var(--wd-rgb), .4)" stroke-dasharray="3 4" />
				{#if ch >= 44}<text x={s.x > w / 2 ? s.x - 5 : s.x + 5} y={bild.y0 - 6} text-anchor={s.x > w / 2 ? 'end' : 'start'} class="achse">+{s.n} %</text>{/if}
			{/each}
			<circle cx={bild.px} cy={bild.py} r="4.5" fill={c} stroke="#fff" stroke-width="2" />
			<text x={PAD} y={bild.y0 + 15} class="achse">{von}</text>
			<text x={w - PAD} y={bild.y0 + 15} text-anchor="end" class="achse">{tr('jetzt')}</text>
		</svg>
	{:else if ch >= 24}
		<div class="wd-sub absolute inset-x-4 grid place-items-center text-center text-[14px]" style="top:{oben}px;height:{ch}px">{!entity ? tr('Sensor wählen') : fehler ? tr('Kein Verlauf verfügbar') : daten ? tr('Noch keine Werte') : tr('Lade Verlauf …')}</div>
	{/if}

	{#if daten && h >= 116}
		<div class="absolute right-4 bottom-3 left-4 flex items-baseline justify-between gap-3 text-[13px] tabular-nums">
			<span class="shrink-0">{tr('Heute {n}', { n: menge(daten.heute) })}</span>
			<span class="wd-sub truncate text-right">{rest || (tage === '1' ? tr('24 Std: {n}', { n: menge(daten.verbraucht) }) : tr('{t} Tage: {n}', { t: tage, n: menge(daten.verbraucht) }))}</span>
		</div>
	{/if}
</div>

<style>
	.achse {
		fill: rgba(var(--wd-rgb), 0.6);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	.stand {
		transition: y 0.8s ease-out;
	}
</style>
