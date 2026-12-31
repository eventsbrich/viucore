<script lang="ts">
	// Gasflasche: Füllstand, Restgas in kg, Verlauf, Verbrauch und geschätzte Reichweite. Tippen öffnet den großen Verlauf.
	import { onMount } from 'svelte';
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	import { useLive } from '#lib/live.svelte.ts';
	import type { GasVerlauf } from '../../routes/api/gas/+server';
	import { gasAuswerten } from '#lib/gasverlauf.ts';
	import { num, fmtNum, nameOf, CARD, ACCENTS } from './util';

	let { entity = '', name = '', kg = '11', tage = '30', warn = '20', color = 'blau', zeitwahl = '', w = 360, h = 250 }: { entity?: string; name?: string; kg?: string; tage?: string; warn?: string; color?: string; zeitwahl?: string; w?: number; h?: number } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let v = $derived(num(st));
	let fuellung = $derived(Number(String(kg).replace(',', '.')) || 0);
	let label = $derived(name || nameOf(st, tr('Gasflasche')));
	let knapp = $derived(v != null && v <= (Number(warn) || 0));
	let c = $derived(knapp ? ACCENTS.rot : (ACCENTS[color] ?? ACCENTS.blau));
	const menge = (prozent: number) => (fuellung ? `${fmtNum((prozent * fuellung) / 100)} kg` : `${fmtNum(prozent)} %`);

	// ---------- Ausschnitt der Zeitachse in Stunden, mit ‹ › verschiebbar ----------
	const STD = 3600_000;
	const TAG = 24;
	let start = $derived((Number(tage) || 30) * TAG);
	let spannen = $derived([6, TAG, 7 * TAG, start === 90 * TAG ? start : 30 * TAG, 365 * TAG]);
	let gewaehlt = $state<number | null>(null); // am Tablet gewählt, gilt bis zur nächsten Wahl
	let versatz = $state(0); // in halben Ausschnitten, negativ = früher
	let jetzt = $state(Date.now());
	let bedienbar = $derived(zeitwahl !== 'nein' && h >= 240 && w >= 240);
	let spanne = $derived(bedienbar && gewaehlt != null && spannen.includes(gewaehlt) ? gewaehlt : start);
	let v1 = $derived(jetzt + (versatz * spanne * STD) / 2);
	let v0 = $derived(v1 - spanne * STD);
	// so viele Tage laden, dass der Ausschnitt hineinpasst; darunter bringt es für die Reichweite nichts
	let ladeTage = $derived([30, 90, 365].find((n) => n * TAG * STD >= jetzt - v0 - STD) ?? 365);
	let merker = $derived(`viucore-gas-stunden-${entity}`);
	let ruhe: ReturnType<typeof setTimeout> | undefined;
	function waehle(n: number) {
		gewaehlt = n;
		versatz = 0;
		try {
			localStorage.setItem(merker, String(n));
		} catch {}
	}
	function schiebe(n: number) {
		versatz = Math.min(0, versatz + n);
		clearTimeout(ruhe);
		ruhe = setTimeout(() => (versatz = 0), 3 * 60_000); // danach wieder die aktuellen Werte zeigen
	}
	onMount(() => {
		try {
			gewaehlt = Number(localStorage.getItem(merker)) || null;
		} catch {}
		return () => clearTimeout(ruhe);
	});

	let daten = $state.raw<GasVerlauf | null>(null);
	let fehler = $state(false);
	async function laden(e: string, n: number) {
		try {
			const r = await fetch(`/api/gas?entity=${encodeURIComponent(e)}&tage=${n}`);
			if (e !== entity || n !== ladeTage) return;
			fehler = !r.ok;
			if (r.ok) daten = await r.json();
			jetzt = Date.now();
		} catch {
			fehler = true;
		}
	}
	$effect(() => {
		void v; // neuer Messwert: gleich nachladen
		if (!entity) return;
		const e = entity, n = ladeTage;
		laden(e, n);
		const id = setInterval(() => laden(e, n), 5 * 60_000);
		return () => clearInterval(id);
	});
	/** Punkte im Ausschnitt; der letzte davor gibt den Stand am linken Rand */
	let sicht = $derived.by(() => {
		const pp = (daten?.punkte ?? []).filter((p) => p.t <= v1);
		const a = pp.findLastIndex((p) => p.t <= v0);
		return pp.slice(Math.max(0, a));
	});
	let verbraucht = $derived(gasAuswerten(sicht, v1, v0).verbraucht);
	// weiter zurück nur, solange es dort noch Werte gibt
	let zurueck = $derived.by(() => {
		const erster = daten?.punkte[0]?.t;
		if (erster == null || v0 <= jetzt - 365 * TAG * STD) return false;
		return v0 > erster || (daten!.tage < 365 && erster - (jetzt - daten!.tage * TAG * STD) < 2 * TAG * STD);
	});

	// ---------- Diagramm: Stufenlinie, Achse immer 0–100 % ----------
	const PAD = 16;
	let FUSS = $derived(bedienbar ? 106 : 58); // Zeitachse, Verbrauch und die Auswahl des Ausschnitts
	let oben = $derived(h < 200 ? 66 : 82);
	let cw = $derived(w - PAD * 2);
	let ch = $derived(h - oben - FUSS);
	let bild = $derived.by(() => {
		const pp = sicht;
		if (!pp.length || ch < 24) return null;
		const x = (t: number) => PAD + (Math.max(0, t - v0) / (v1 - v0)) * cw;
		const y = (p: number) => oben + ch - (Math.max(0, Math.min(100, p)) / 100) * ch;
		let d = `M${x(pp[0].t).toFixed(1)} ${y(pp[0].v).toFixed(1)}`;
		for (const p of pp.slice(1)) d += `H${x(p.t).toFixed(1)}V${y(p.v).toFixed(1)}`;
		d += `H${x(v1).toFixed(1)}`;
		const ende = (versatz ? null : v) ?? pp[pp.length - 1].v;
		return { d, flaeche: `${d}V${oben + ch}H${x(pp[0].t).toFixed(1)}Z`, y0: y(0), y50: y(50), y100: y(100), px: x(v1), py: y(ende), spruenge: (daten?.spruenge ?? []).filter((s) => s.t >= v0 && s.t <= v1).map((s) => ({ x: x(s.t), n: Math.round(s.auf - s.von) })) };
	});
	const tagText = (t: number) => new Date(t).toLocaleDateString(gebiet(), { day: '2-digit', month: '2-digit' });
	// Zeitachse: Uhrzeiten, Tage oder Monate – was gut hineinpasst
	let marken = $derived.by(() => {
		const platz = Math.max(1, Math.floor(cw / 58));
		const d = new Date(v0);
		const out: { x: number; text: string }[] = [];
		let weiter: () => void;
		let text: (t: Date) => string;
		if (spanne <= 48) {
			const n = [1, 2, 3, 4, 6, 12, 24].find((q) => spanne / q <= platz) ?? 24;
			d.setHours(0, 0, 0, 0);
			weiter = () => d.setHours(d.getHours() + n);
			text = (t) => t.toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' });
		} else if (spanne <= 120 * TAG) {
			const n = [1, 2, 3, 5, 7, 10, 14, 30].find((q) => spanne / TAG / q <= platz) ?? 30;
			d.setHours(0, 0, 0, 0);
			weiter = () => d.setDate(d.getDate() + n);
			text = (t) => tagText(t.getTime());
		} else {
			const n = [1, 2, 3, 6].find((q) => spanne / (30 * TAG) / q <= platz) ?? 6;
			d.setHours(0, 0, 0, 0);
			d.setDate(1);
			weiter = () => d.setMonth(d.getMonth() + n);
			text = (t) => t.toLocaleDateString(gebiet(), { month: 'short' });
		}
		for (let i = 0; d.getTime() <= v1 && i < 60; i++, weiter()) {
			const x = PAD + ((d.getTime() - v0) / (v1 - v0)) * cw;
			if (x >= PAD + 16 && x <= w - PAD - (versatz ? 16 : 52)) out.push({ x, text: text(d) });
		}
		return out;
	});

	let rest = $derived.by(() => {
		const r = daten?.rest;
		if (!r) return '';
		const n = r.stunden >= 48 ? tr('~{n} Tage', { n: Math.round(r.stunden / 24) }) : tr('~{n} Std', { n: fmtNum(r.stunden, r.stunden < 10 ? 1 : 0) });
		return r.art === 'jetzt' ? tr('reicht so noch {n}', { n }) : tr('reicht im Schnitt noch {n}', { n });
	});
	const kurz = (n: number) => (n <= 24 ? tr('{n} Std', { n }) : n >= 365 * TAG ? tr('1 Jahr') : cw < 440 ? tr('{n} T', { n: n / TAG }) : tr('{n} Tage', { n: n / TAG }));
	let imAusschnitt = $derived(`${spanne >= 365 * TAG ? tr('1 Jahr') : spanne <= 24 ? tr('{n} Std', { n: spanne }) : tr('{n} Tage', { n: spanne / TAG })}: ${menge(verbraucht)}`);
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
		<svg role="img" aria-label={tr('Gasverlauf der letzten {n} Tage', { n: spanne < 24 ? 1 : spanne / TAG })} width={w} height={h} class="absolute inset-0">
			<defs><linearGradient id="gv{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={c} stop-opacity=".4" /><stop offset="1" stop-color={c} stop-opacity=".04" /></linearGradient></defs>
			{#each [bild.y100, bild.y50, bild.y0] as gy (gy)}<line x1={PAD} x2={w - PAD} y1={gy} y2={gy} stroke="rgba(var(--wd-rgb), .1)" />{/each}
			<path d={bild.flaeche} fill="url(#gv{uid})" />
			<path d={bild.d} fill="none" stroke={c} stroke-width="2.25" stroke-linejoin="round" />
			{#each bild.spruenge as s, i (i)}
				<line x1={s.x} x2={s.x} y1={bild.y100} y2={bild.y0} stroke="rgba(var(--wd-rgb), .4)" stroke-dasharray="3 4" />
				{#if ch >= 44}<text x={s.x > w / 2 ? s.x - 5 : s.x + 5} y={bild.y0 - 6} text-anchor={s.x > w / 2 ? 'end' : 'start'} class="achse">+{s.n} %</text>{/if}
			{/each}
			<circle cx={bild.px} cy={bild.py} r="4.5" fill={c} stroke="#fff" stroke-width="2" />
			{#each marken as m (m.x)}<text x={m.x} y={bild.y0 + 15} text-anchor="middle" class="achse">{m.text}</text>{/each}
			{#if !versatz}<text x={w - PAD} y={bild.y0 + 15} text-anchor="end" class="achse">{tr('jetzt')}</text>{/if}
		</svg>
	{:else if ch >= 24}
		<div class="wd-sub absolute inset-x-4 grid place-items-center text-center text-[14px]" style="top:{oben}px;height:{ch}px">{!entity ? tr('Sensor wählen') : fehler ? tr('Kein Verlauf verfügbar') : daten ? tr('Noch keine Werte') : tr('Lade Verlauf …')}</div>
	{/if}

	{#if daten && h >= 116}
		<div class="absolute right-4 left-4 flex items-baseline justify-between gap-3 text-[13px] tabular-nums" style="bottom:{bedienbar ? 58 : 12}px">
			{#if versatz}
				<span class="shrink-0">{tagText(v0) === tagText(v1) ? tagText(v0) : `${tagText(v0)} – ${tagText(v1)}`}</span>
				<span class="wd-sub truncate text-right">{tr('Verbraucht {n}', { n: menge(verbraucht) })}</span>
			{:else}
				<span class="shrink-0">{tr('Heute {n}', { n: menge(daten.heute) })}{#if rest && w >= 480}<span class="wd-sub">{' · '}{imAusschnitt}</span>{/if}</span>
				<span class="wd-sub truncate text-right">{rest || imAusschnitt}</span>
			{/if}
		</div>
	{/if}

	{#if bedienbar}
		<!-- Tippen auf die Knöpfe soll nicht den großen Verlauf öffnen -->
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<div class="absolute right-4 bottom-2.5 left-4 flex cursor-default items-center justify-center gap-1.5" role="group" aria-label={tr('Zeitraum')} onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()}>
			{#if w >= 340}<button type="button" class="wd-btn grid h-10 w-10 shrink-0 place-items-center text-[20px] leading-none disabled:opacity-35" disabled={!zurueck} aria-label={tr('Früher')} onclick={() => schiebe(-1)}>‹</button>{/if}
			<div class="wd-well flex h-10 min-w-0 flex-1 gap-0.5 rounded-xl p-1" style="max-width:400px">
				{#each spannen as n (n)}
					<button type="button" class="wahl min-w-0 flex-1 rounded-lg text-[13px] whitespace-nowrap" aria-pressed={spanne === n} onclick={() => waehle(n)}>{kurz(n)}</button>
				{/each}
			</div>
			{#if w >= 340}<button type="button" class="wd-btn grid h-10 w-10 shrink-0 place-items-center text-[20px] leading-none disabled:opacity-35" disabled={!versatz} aria-label={tr('Später')} onclick={() => schiebe(1)}>›</button>{/if}
		</div>
	{/if}
</div>

<style>
	.achse {
		fill: rgba(var(--wd-rgb), 0.6);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	.wahl {
		color: rgba(var(--wd-rgb), 0.7);
	}
	.wahl[aria-pressed='true'] {
		background: rgba(var(--wd-rgb), 0.16);
		color: var(--wd-fg);
		font-weight: 600;
	}
	.stand {
		transition: y 0.8s ease-out;
	}
</style>
