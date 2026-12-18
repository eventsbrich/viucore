<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Server-Hardware (z. B. Raspberry Pi mit ViuCore): alles auf einen Blick oder ein Wert groß mit Verlauf
	import { onMount } from 'svelte';
	import { CARD } from './util';
	import type { HardwareNow, Sample } from '#lib/server/hardware.ts';

	let {
		title = tr('Server'),
		anzeige = 'alles',
		zeitraum = '10',
		system = '',
		w = 520,
		h = 300
	}: { title?: string; anzeige?: string; zeitraum?: string; system?: string; w?: number; h?: number } = $props();
	// weitere Systeme (Werte aus Home Assistant) haben nur einen Teil der Kennzahlen und keine Byte-Angaben
	type Remote = { remote?: boolean; avail?: Record<string, boolean>; netPct?: number | null };
	type SysRow = { id: string; name: string; typ: string; ok: boolean; cpu: number | null; ram: number | null; disk: number | null; temp: number | null; rx: number; tx: number; netPct: number | null };
	let rows = $state.raw<SysRow[] | null>(null);
	const uebersicht = $derived(anzeige === 'uebersicht');

	let hw = $state.raw<HardwareNow | null>(null);
	let series = $state.raw<Sample[]>([]);
	let failed = $state(false);
	const day = $derived(zeitraum === '24h');
	const keep = $derived(day ? 0 : Math.min(720, (Number(zeitraum) || 10) * 12));

	async function load(full: boolean) {
		try {
			const q = full ? (day ? '?tag=1&n=1' : `?n=${keep}`) : '?n=1';
			if (uebersicht) {
				const rr = await fetch('/api/hardware/systeme');
				if (!rr.ok) throw new Error();
				rows = await rr.json();
				failed = false;
				return;
			}
			const r = await fetch('/api/hardware' + q + (system ? '&system=' + encodeURIComponent(system) : ''));
			if (!r.ok) throw new Error();
			const d: HardwareNow = await r.json();
			failed = false;
			hw = d;
			if (full) series = day ? d.day : d.hour;
			else if (!day && d.last && d.last.t !== series.at(-1)?.t) series = [...series.slice(-(keep - 1)), d.last];
		} catch {
			failed = true;
		}
	}
	$effect(() => {
		void zeitraum;
		void system;
		void anzeige;
		load(true);
	});
	onMount(() => {
		let n = 0;
		const id = setInterval(() => load(day && ++n % 12 === 0), 5000);
		return () => clearInterval(id);
	});

	const de = (n: number, d = 0) => n.toLocaleString(gebiet(), { maximumFractionDigits: d, minimumFractionDigits: d });
	const bytes = (n: number) => (n >= 1e12 ? de(n / 1e12, 1) + ' TB' : n >= 1e9 ? de(n / 1e9, n >= 1e11 ? 0 : 1) + ' GB' : de(n / 1e6) + ' MB');
	const mbit = (n: number) => {
		const b = n * 8;
		return b >= 1e6 ? de(b / 1e6, b >= 1e8 ? 0 : 1) + ' Mbit/s' : de(b / 1e3) + ' kbit/s';
	};
	const niceMax = (vals: number[], floor: number) => {
		const m = Math.max(floor, ...vals);
		const p = 10 ** Math.floor(Math.log10(m));
		return Math.ceil(m / p) * p;
	};
	// Ampel: grün/gelb/rot je nach Schwelle
	const level = (v: number, warn: number, bad: number) => (v >= bad ? 'bad' : v >= warn ? 'warn' : 'ok');

	type Metric = { id: string; label: string; value: string; unit?: string; sub: string; pct: number | null; lvl: string; vals: number[]; max: number; color: string };
	let metrics = $derived.by<Metric[]>(() => {
		const l = hw?.last;
		if (!hw || !l) return [];
		const sp = hw.space;
		const spPct = sp && sp.total ? (sp.used / sp.total) * 100 : 0;
		const rem = (hw as HardwareNow & Remote).remote === true;
		const av = (hw as HardwareNow & Remote).avail;
		const np = (hw as HardwareNow & Remote).netPct;
		const all: Metric[] = [
			{ id: 'cpu', label: tr('Prozessor'), value: de(l.cpu) + ' %', sub: rem ? (hw.load.length ? tr('Last {p0}', { p0: de(hw.load[0], 2) }) : 'gesamt') : tr('{cores} Kerne · Last {p1}', { cores: hw.cores, p1: de(hw.load[0], 1) }), pct: l.cpu, lvl: level(l.cpu, 70, 90), vals: series.map((x) => x.cpu), max: 100, color: '#ffb878' },
			{ id: 'ram', label: tr('Arbeitsspeicher'), value: de(l.mem) + ' %', sub: rem ? tr('belegt') : tr('{a} von {b}', { a: bytes(hw.mem.used), b: bytes(hw.mem.total) }), pct: l.mem, lvl: level(l.mem, 85, 93), vals: series.map((x) => x.mem), max: 100, color: '#c9a7ff' },
			{ id: 'platte', label: tr('Festplatte'), value: sp ? de(spPct) + ' %' : '–', sub: sp ? (rem ? tr('{p0} % frei', { p0: de(sp.free, 1) }) : tr('{p0} frei', { p0: bytes(sp.free) })) : tr('unbekannt'), pct: sp ? spPct : null, lvl: level(spPct, 85, 95), vals: [], max: 100, color: '#7ee8f0' },
			{ id: 'queue', label: tr('Warteschlange'), value: de(l.queue, 1), sub: tr('Platte {p0} % ausgelastet', { p0: de(l.util) }), pct: null, lvl: level(l.queue, 2, 4), vals: series.map((x) => x.queue), max: niceMax(series.map((x) => x.queue), 2), color: '#ff8a9a' },
			{ id: 'netz', label: tr('Netzwerk'), value: '↓ ' + mbit(l.rx).split(' ')[0], unit: mbit(l.rx).split(' ')[1], sub: '↑ ' + mbit(l.tx) + (np != null ? tr(' · Leitung {p0} %', { p0: de(np, 1) }) : ''), pct: null, lvl: 'ok', vals: series.map((x) => x.rx), max: niceMax(series.flatMap((x) => [x.rx, x.tx]), 1e5), color: '#8ff0c4' },
			{ id: 'temp', label: tr('Temperatur'), value: l.temp != null ? de(l.temp, 1) + ' °C' : '–', sub: l.temp != null ? (l.temp >= 80 ? tr('zu heiß!') : l.temp >= 70 ? tr('warm') : tr('im grünen Bereich')) : tr('kein Sensor'), pct: l.temp != null ? Math.min(100, (l.temp / 90) * 100) : null, lvl: level(l.temp ?? 0, 70, 80), vals: series.map((x) => x.temp ?? 0), max: 90, color: '#ffd27a' }
		];
		return av ? all.filter((m) => av[m.id]) : all;
	});
	let one = $derived(metrics.find((m) => m.id === anzeige));
	let worst = $derived(metrics.some((m) => m.lvl === 'bad') ? 'bad' : metrics.some((m) => m.lvl === 'warn') ? 'warn' : 'ok');
	let cols = $derived(w >= 760 ? 3 : w >= 420 ? 2 : 1);
	// Platz je Reihe: voll (Wert, Text, Verlauf) ab 92 px, sonst kompakt (nur Wert); reicht auch das nicht, weniger Kacheln
	let perRow = $derived((h - 56) / Math.ceil(6 / cols));
	let compact = $derived(perRow < 92);
	let shown = $derived(metrics.slice(0, perRow >= 54 ? 6 : Math.max(cols, Math.floor((h - 56) / 54) * cols)));
	let header = $derived(!one || h >= 150);

	function path(vals: number[], max: number, W: number, H: number) {
		if (vals.length < 2) return '';
		const m = Math.max(max, 1e-9);
		return vals.map((v, i) => `${i ? 'L' : 'M'}${((i / (vals.length - 1)) * W).toFixed(1)},${(H - (Math.min(v, m) / m) * H).toFixed(1)}`).join('');
	}
	const LVL: Record<string, string> = { ok: '#8ff0c4', warn: '#ffd27a', bad: '#ff6b6b' };
	const span = $derived(day ? tr('24 Std') : (Number(zeitraum) || 10) >= 60 ? tr('1 Std') : tr('{p0} Min', { p0: Number(zeitraum) || 10 }));
</script>

{#snippet spark(m: Metric, W: number, H: number, cls: string)}
	{@const d = path(m.vals, m.max, W, H)}
	{#if d}
		<svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" class={cls} aria-hidden="true">
			<path d="{d}L{W},{H}L0,{H}Z" fill={m.color} opacity=".16" />
			<path {d} fill="none" stroke={m.color} stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" />
		</svg>
	{/if}
{/snippet}

<div class="relative flex h-full w-full flex-col gap-3 overflow-hidden p-4 {CARD}">
	{#if header}
		<div class="flex items-center gap-2">
			<span class="dot" style="background:{LVL[worst]};box-shadow:0 0 10px {LVL[worst]}" aria-hidden="true"></span>
			<div class="wd-eyebrow min-w-0 flex-1 truncate">{one ? `${title} · ${one.label}` : title}</div>
			{#if hw && !one && w >= 600}<span class="wd-sub truncate text-[12px]">{hw.model.replace(/ Rev [\d.]+$/, '')}</span>{/if}
		</div>
	{/if}

	{#if uebersicht}
		{#if failed && !rows}
			<p class="wd-sub m-auto text-center text-[15px]">{tr('Server-Werte nicht erreichbar')}</p>
		{:else if !rows}
			<p class="wd-sub m-auto text-center text-[15px]">{tr('Lade …')}</p>
		{:else}
			<ul class="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden">
				{#each rows as r (r.id)}
					{@const lv = !r.ok ? 'bad' : [level(r.cpu ?? 0, 70, 90), level(r.ram ?? 0, 85, 93), level(r.disk ?? 0, 85, 95), level(r.temp ?? 0, 70, 80)].includes('bad') ? 'bad' : [level(r.cpu ?? 0, 70, 90), level(r.ram ?? 0, 85, 93), level(r.disk ?? 0, 85, 95), level(r.temp ?? 0, 70, 80)].includes('warn') ? 'warn' : 'ok'}
					<li class="sysrow">
						<span class="lv" style="background:{LVL[lv]};box-shadow:0 0 8px {LVL[lv]}" aria-hidden="true"></span>
						<span class="min-w-0 flex-1 truncate text-[15px] font-semibold">{r.name}</span>
						<span class="wd-sub flex shrink-0 gap-3 text-[13px] tabular-nums">
							{#if r.cpu != null}<span>{tr('CPU')} <b class="wd-ink">{de(r.cpu)} %</b></span>{/if}
							{#if r.ram != null && w >= 420}<span>{tr('RAM')} <b class="wd-ink">{de(r.ram)} %</b></span>{/if}
							{#if r.disk != null && w >= 520}<span>{tr('Platte')} <b class="wd-ink">{de(r.disk)} %</b></span>{/if}
							{#if r.temp != null}<span><b class="wd-ink">{de(r.temp)} °C</b></span>{/if}
							{#if r.cpu == null && (r.rx || r.tx)}<span>↓ <b class="wd-ink">{mbit(r.rx)}</b></span>{/if}
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	{:else if failed && !hw}
		<p class="wd-sub m-auto text-center text-[15px]">{tr('Server-Werte nicht erreichbar')}</p>
	{:else if hw && !hw.ok}
		<p class="wd-sub m-auto text-center text-[15px]">{tr('Nur verfügbar, wenn ViuCore unter Linux läuft')}</p>
	{:else if !metrics.length}
		<p class="wd-sub m-auto text-center text-[15px]">{tr('Messe …')}</p>
	{:else if one}
		<div class="flex min-h-0 flex-1 items-center gap-5">
			{#if one.pct != null}
				{@const r = 42}
				{@const c = 2 * Math.PI * r}
				<svg viewBox="0 0 100 100" class="h-full max-h-[150px] w-auto shrink-0" role="img" aria-label="{one.label} {one.value}">
					<circle cx="50" cy="50" r={r} fill="none" stroke="rgba(var(--wd-rgb),.1)" stroke-width="9" />
					<circle cx="50" cy="50" r={r} fill="none" stroke={one.lvl === 'ok' ? one.color : LVL[one.lvl]} stroke-width="9" stroke-linecap="round" stroke-dasharray="{(c * one.pct) / 100} {c}" transform="rotate(-90 50 50)" style="transition:stroke-dasharray .6s" />
				</svg>
			{/if}
			<div class="min-w-0 flex-1">
				<div class="big truncate" style="font-size:{Math.round(Math.max(26, Math.min(60, h / 4.2, w / 7.5)))}px;color:{one.lvl === 'ok' ? 'inherit' : LVL[one.lvl]}">{one.value}{#if one.unit}<span class="unit">&nbsp;{one.unit}</span>{/if}</div>
				<div class="wd-sub truncate text-[15px]">{#if !header}{one.label} · {/if}{one.sub}</div>
			</div>
		</div>
		{#if one.vals.length > 1 && h >= 180}
			<div class="relative">
				{@render spark(one, 300, 60, 'h-16 w-full')}
				<span class="wd-sub absolute right-0 top-0 text-[11px]">{span}</span>
			</div>
		{/if}
	{:else}
		<div class="grid min-h-0 flex-1 gap-2" style="grid-template-columns:repeat({cols},minmax(0,1fr))">
			{#each shown as m (m.id)}
				<div class="tile" class:compact>
					<div class="flex items-baseline justify-between gap-2">
						<span class="wd-sub truncate text-[12px] font-semibold uppercase tracking-wide">{m.label}</span>
						<span class="lv" style="background:{LVL[m.lvl]}" aria-hidden="true"></span>
					</div>
					<div class="val truncate" style="color:{m.lvl === 'ok' ? 'inherit' : LVL[m.lvl]}">{m.value}{#if m.unit}<span class="unit">&nbsp;{m.unit}</span>{/if}</div>
					{#if !compact}<div class="wd-sub truncate text-[12px]">{m.sub}</div>{/if}
					{#if compact}{:else if m.id === 'platte' && m.pct != null}
						<div class="bar" role="meter" aria-valuenow={Math.round(m.pct)} aria-valuemin="0" aria-valuemax="100" aria-label={tr('Festplatte belegt')}><i style="width:{m.pct}%;background:{m.lvl === 'ok' ? m.color : LVL[m.lvl]}"></i></div>
					{:else}
						{@render spark(m, 100, 22, 'mt-auto h-5 w-full')}
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.tile.compact {
		justify-content: center;
		padding: 4px 10px;
	}
	.tile.compact .val {
		font-size: 18px;
	}
	.unit {
		font-size: 0.5em;
		font-weight: 500;
		opacity: 0.7;
	}
	.dot {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		flex: none;
	}
	.sysrow {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		border-radius: 12px;
		background: rgba(var(--wd-rgb), 0.05);
	}
	.tile {
		display: flex;
		min-width: 0;
		min-height: 0;
		flex-direction: column;
		gap: 2px;
		border-radius: 14px;
		padding: 8px 10px;
		background: rgba(var(--wd-rgb), 0.05);
		overflow: hidden;
	}
	.lv {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		flex: none;
	}
	.val {
		font-family: var(--font-mono);
		font-size: 22px;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
		line-height: 1.15;
	}
	.big {
		font-family: var(--font-mono);
		font-weight: 650;
		font-variant-numeric: tabular-nums;
		line-height: 1.05;
	}
	.bar {
		margin-top: auto;
		height: 6px;
		border-radius: 999px;
		background: rgba(var(--wd-rgb), 0.1);
		overflow: hidden;
	}
	.bar i {
		display: block;
		height: 100%;
		border-radius: 999px;
	}
</style>
