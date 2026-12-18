<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Hardware des ViuCore-Rechners: Live-Kacheln (alle 5 s) und Verlauf 1 h / 24 h
	import { onMount } from 'svelte';
	import { PANEL, HINT } from '#lib/admin/ui.ts';
	import type { HardwareNow, Sample } from '#lib/server/hardware.ts';

	let hw = $state.raw<HardwareNow | null>(null);
	let hour = $state.raw<Sample[]>([]);
	let day = $state.raw<Sample[]>([]);
	let range = $state<'h' | 'd'>('h');
	let failed = $state(false);

	async function load(full: boolean) {
		try {
			const r = await fetch('/api/admin/hardware' + (full ? '' : '?verlauf=0'));
			if (!r.ok) throw new Error();
			const d: HardwareNow = await r.json();
			failed = false;
			if (full) {
				hour = d.hour;
				day = d.day;
			} else if (d.last && d.last.t !== hour.at(-1)?.t) {
				hour = [...hour.slice(-719), d.last];
			}
			hw = d;
		} catch {
			failed = true;
		}
	}
	onMount(() => {
		load(true);
		let n = 0;
		const id = setInterval(() => load(++n % 12 === 0), 5000);
		return () => clearInterval(id);
	});

	const de = (n: number, d = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: d, minimumFractionDigits: d });
	const bytes = (n: number) => (n >= 1e9 ? de(n / 1e9, 1) + ' GB' : n >= 1e6 ? de(n / 1e6, n >= 1e8 ? 0 : 1) + ' MB' : n >= 1e3 ? de(n / 1e3) + tr(' KB') : de(n) + ' B');
	const rate = (n: number) => bytes(n) + '/s';
	const bits = (n: number) => {
		const b = n * 8;
		return b >= 1e6 ? de(b / 1e6, b >= 1e8 ? 0 : 1) + ' Mbit/s' : de(b / 1e3) + ' kbit/s';
	};
	const dur = (s: number) => {
		const d = Math.floor(s / 86400);
		const h = Math.floor((s % 86400) / 3600);
		return d ? tr('{d} T {h} Std', { d, h }) : tr('{h} Std {p1} Min', { h, p1: Math.floor((s % 3600) / 60) });
	};
	const tone = (v: number, warn: number, bad: number) => (v >= bad ? 'text-red-300' : v >= warn ? 'text-amber-200' : 'text-ink');

	let series = $derived(range === 'h' ? hour : day);
	let last = $derived(hw?.last ?? null);
	let space = $derived(hw?.space ?? null);
	let spacePct = $derived(space && space.total ? (space.used / space.total) * 100 : 0);

	/** SVG-Pfad für eine Linie; max bestimmt die Skala */
	function path(vals: number[], max: number, w = 100, h = 32) {
		if (vals.length < 2) return '';
		const m = Math.max(max, 1e-9);
		return vals.map((v, i) => `${i ? 'L' : 'M'}${((i / (vals.length - 1)) * w).toFixed(2)},${(h - (Math.min(v, m) / m) * h).toFixed(2)}`).join('');
	}
	const area = (d: string, w = 100, h = 32) => (d ? `${d}L${w},${h}L0,${h}Z` : '');
	const niceMax = (vals: number[], floor: number) => {
		const m = Math.max(floor, ...vals);
		const p = 10 ** Math.floor(Math.log10(m));
		return Math.ceil(m / p) * p;
	};

	type Line = { key: keyof Sample; label: string; color: string };
	type Chart = { title: string; lines: Line[]; max: (s: Sample[]) => number; fmt: (n: number) => string; hint?: string };
	const CHARTS: Chart[] = [
		{ title: tr('Prozessor'), lines: [{ key: 'cpu', label: tr('Auslastung'), color: 'var(--color-glow)' }, { key: 'iowait', label: tr('wartet auf Platte'), color: '#ff8a9a' }], max: () => 100, fmt: (n) => de(n) + ' %' },
		{ title: tr('Arbeitsspeicher'), lines: [{ key: 'mem', label: 'belegt', color: '#c9a7ff' }, { key: 'swap', label: tr('Auslagerung'), color: '#ffd27a' }], max: () => 100, fmt: (n) => de(n) + ' %' },
		{ title: tr('Festplatte lesen / schreiben'), lines: [{ key: 'rd', label: 'lesen', color: '#7ee8f0' }, { key: 'wr', label: 'schreiben', color: 'var(--color-glow)' }], max: (s) => niceMax(s.flatMap((x) => [x.rd, x.wr]), 1e5), fmt: rate },
		{
			title: tr('Festplatten-Warteschlange'),
			lines: [{ key: 'queue', label: tr('Warteschlange'), color: '#ff8a9a' }],
			max: (s) => niceMax(s.map((x) => x.queue), 2),
			fmt: (n) => de(n, 1),
			hint: tr('Mittlere Zahl wartender Zugriffe. Dauerhaft über 2–4 bremst die Platte (z. B. SD-Karte) alles aus.')
		},
		{ title: tr('Netzwerk'), lines: [{ key: 'rx', label: 'empfangen', color: 'var(--color-mint)' }, { key: 'tx', label: 'gesendet', color: '#7ee8f0' }], max: (s) => niceMax(s.flatMap((x) => [x.rx, x.tx]), 1e5), fmt: bits },
		{ title: tr('Temperatur'), lines: [{ key: 'temp', label: tr('Prozessor'), color: '#ffd27a' }], max: (s) => Math.max(90, ...s.map((x) => x.temp ?? 0)), fmt: (n) => de(n) + ' °C' }
	];
	const val = (s: Sample, k: keyof Sample) => (s[k] as number | null) ?? 0;
	const timeLabel = (t: number) => new Date(t).toLocaleTimeString('de-DE', range === 'h' ? { hour: '2-digit', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit', weekday: 'short' });

	let tiles = $derived(
		last && hw
			? [
					{ label: tr('Prozessor'), value: de(last.cpu) + ' %', sub: tr('{cores} Kerne · Last {p1}', { cores: hw.cores, p1: de(hw.load[0], 1) }), tone: tone(last.cpu, 70, 90), spark: hour.map((x) => x.cpu), max: 100, color: 'var(--color-glow)' },
					{ label: tr('Arbeitsspeicher'), value: de(last.mem) + ' %', sub: `${bytes(hw.mem.used)} von ${bytes(hw.mem.total)}`, tone: tone(last.mem, 85, 93), spark: hour.map((x) => x.mem), max: 100, color: '#c9a7ff' },
					{ label: tr('Festplatte'), value: space ? de(spacePct) + ' %' : '–', sub: space ? `${bytes(space.free)} frei` : 'unbekannt', tone: tone(spacePct, 85, 95), spark: null, max: 100, color: '#7ee8f0' },
					{ label: tr('Warteschlange'), value: de(last.queue, 1), sub: tr('Platte {p0} % ausgelastet', { p0: de(last.util) }), tone: tone(last.queue, 2, 4), spark: hour.map((x) => x.queue), max: niceMax(hour.map((x) => x.queue), 2), color: '#ff8a9a' },
					{ label: tr('Netzwerk'), value: '↓ ' + bits(last.rx).replace('/s', ''), sub: '↑ ' + bits(last.tx) + ' gesendet', tone: 'text-ink', spark: hour.map((x) => x.rx), max: niceMax(hour.map((x) => x.rx), 1e5), color: 'var(--color-mint)' },
					{ label: tr('Temperatur'), value: last.temp != null ? de(last.temp, 1) + ' °C' : '–', sub: tr('läuft seit {p0}', { p0: dur(hw.uptime) }), tone: tone(last.temp ?? 0, 70, 80), spark: hour.map((x) => x.temp ?? 0), max: 90, color: '#ffd27a' }
				]
			: []
	);
</script>

<section class="{PANEL} mb-6 p-5 sm:p-6" aria-labelledby="h-hw">
	<div class="flex flex-wrap items-baseline justify-between gap-3">
		<div>
			<h2 id="h-hw" class="text-lg font-semibold">{tr('Hardware')}</h2>
			<p class={HINT}>{hw ? hw.model : tr('Lade …')}{hw?.demo ? tr(' · Beispielwerte (Entwicklung ohne Linux)') : ''} {tr('· alle 5 Sekunden')}</p>
		</div>
		<div class="flex rounded-xl bg-white/5 p-1 text-sm" role="group" aria-label={tr('Zeitraum')}>
			{#each [['h', tr('1 Stunde')], ['d', tr('24 Stunden')]] as [k, l] (k)}
				<button type="button" class="min-h-9 rounded-lg px-3 {range === k ? 'bg-white/15 font-semibold' : 'text-muted'}" aria-pressed={range === k} onclick={() => (range = k as 'h' | 'd')}>{l}</button>
			{/each}
		</div>
	</div>

	{#if failed && !hw}
		<p class="mt-4 rounded-2xl bg-red-400/10 px-4 py-3 text-red-100">{tr('Hardware-Werte nicht abrufbar.')}</p>
	{:else if hw && !hw.ok}
		<p class="mt-4 text-muted">{tr('Hardware-Werte gibt es nur, wenn ViuCore unter Linux läuft (z. B. Raspberry Pi).')}</p>
	{:else if !last || !hw}
		<p class="mt-4 text-muted">{tr('Erste Messung läuft …')}</p>
	{:else}
		<div class="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
			{#each tiles as t (t.label)}
				<div class="relative overflow-hidden rounded-2xl bg-white/5 px-4 pb-3 pt-3">
					<p class="text-xs font-medium uppercase tracking-wide text-muted">{tr(t.label ?? '')}</p>
					<p class="mt-1 truncate font-mono text-2xl font-semibold tabular-nums {t.tone}">{t.value}</p>
					<p class="mt-0.5 truncate text-xs text-muted" title={t.sub}>{t.sub}</p>
					{#if t.label === tr('Festplatte')}
						<div class="mt-3 h-2 overflow-hidden rounded-full bg-white/10" role="meter" aria-valuenow={Math.round(spacePct)} aria-valuemin="0" aria-valuemax="100" aria-label={tr('Festplatte belegt')}>
							<div class="h-full rounded-full" style="width:{spacePct}%;background:{spacePct >= 95 ? '#ff6b6b' : spacePct >= 85 ? '#ffd27a' : t.color}"></div>
						</div>
					{:else if t.spark && t.spark.length > 1}
						{@const d = path(t.spark.slice(-120), t.max, 100, 24)}
						<svg viewBox="0 0 100 24" preserveAspectRatio="none" class="mt-2 h-6 w-full" aria-hidden="true">
							<path d={area(d, 100, 24)} fill={t.color} opacity=".14" />
							<path d={d} fill="none" stroke={t.color} stroke-width="1.5" vector-effect="non-scaling-stroke" />
						</svg>
					{/if}
				</div>
			{/each}
		</div>

		{#if !hw.host}
			<p class="mt-3 {HINT}">{tr('Netzwerk zeigt nur den ViuCore-Container. Für das ganze Gerät in compose.yaml')} <span class="font-mono">{tr('/proc:/host/proc:ro')}</span> {tr('einbinden.')}</p>
		{/if}

		<div class="mt-6 grid gap-4 lg:grid-cols-2">
			{#each CHARTS as c (c.title)}
				{@const mx = c.max(series)}
				<figure class="rounded-2xl bg-white/[.03] p-4">
					<figcaption class="flex flex-wrap items-baseline justify-between gap-2">
						<span class="font-medium">{c.title}</span>
						<span class="flex flex-wrap gap-3 text-xs text-muted">
							{#each c.lines as l (l.key)}
								<span class="inline-flex items-center gap-1.5"><span class="h-2 w-3 rounded-full" style="background:{l.color}"></span>{tr(l.label ?? '')} <b class="font-mono text-ink">{series.length ? c.fmt(val(series.at(-1)!, l.key)) : '–'}</b></span>
							{/each}
						</span>
					</figcaption>
					{#if series.length > 1}
						<div class="relative mt-3">
							<svg viewBox="0 0 100 40" preserveAspectRatio="none" class="h-28 w-full" role="img" aria-label={tr('{p0}, Verlauf', { p0: c.title })}>
								{#each [0.25, 0.5, 0.75] as y (y)}
									<line x1="0" x2="100" y1={40 * y} y2={40 * y} stroke="currentColor" class="text-white/10" stroke-width="1" vector-effect="non-scaling-stroke" />
								{/each}
								{#each c.lines as l, i (l.key)}
									{@const d = path(series.map((s) => val(s, l.key)), mx, 100, 40)}
									{#if i === 0}<path d={area(d, 100, 40)} fill={l.color} opacity=".1" />{/if}
									<path d={d} fill="none" stroke={l.color} stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" />
								{/each}
							</svg>
							<span class="absolute right-0 top-0 font-mono text-[10px] text-muted">{c.fmt(mx)}</span>
						</div>
						<div class="mt-1 flex justify-between font-mono text-[10px] text-muted">
							<span>{timeLabel(series[0].t)}</span><span>{timeLabel(series.at(-1)!.t)}</span>
						</div>
					{:else}
						<p class="mt-3 text-sm text-muted">{range === 'd' ? tr('Der 24-Stunden-Verlauf füllt sich minütlich.') : tr('Sammle Messwerte …')}</p>
					{/if}
					{#if c.hint}<p class="mt-2 {HINT}">{tr(c.hint ?? '')}</p>{/if}
				</figure>
			{/each}
		</div>

		{#if hw.disks.length || hw.nets.length}
			<div class="mt-6 grid gap-4 lg:grid-cols-2">
				{#if hw.disks.length}
					<div class="overflow-x-auto">
						<table class="w-full text-left text-sm">
							<caption class="mb-2 text-left font-medium">{tr('Platten')}</caption>
							<thead class="text-xs text-muted">
								<tr><th class="py-1 pr-3 font-medium">{tr('Gerät')}</th><th class="pr-3 font-medium">{tr('Lesen')}</th><th class="pr-3 font-medium">{tr('Schreiben')}</th><th class="pr-3 font-medium">{tr('Warteschl.')}</th><th class="pr-3 font-medium">{tr('In Arbeit')}</th><th class="pr-3 font-medium">{tr('Auslast.')}</th><th class="font-medium">{tr('Zugriff')}</th></tr>
							</thead>
							<tbody class="font-mono tabular-nums">
								{#each hw.disks as d (d.name)}
									<tr class="border-t border-white/10">
										<td class="py-1.5 pr-3">{d.name}</td><td class="pr-3">{rate(d.rd)}</td><td class="pr-3">{rate(d.wr)}</td>
										<td class="pr-3 {tone(d.queue, 2, 4)}">{de(d.queue, 1)}</td><td class="pr-3">{d.inflight}</td><td class="pr-3">{de(d.util)} %</td><td>{de(d.await, 1)} ms</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
				{#if hw.nets.length}
					<div class="overflow-x-auto">
						<table class="w-full text-left text-sm">
							<caption class="mb-2 text-left font-medium">{tr('Netzwerk-Schnittstellen')}</caption>
							<thead class="text-xs text-muted"><tr><th class="py-1 pr-3 font-medium">{tr('Name')}</th><th class="pr-3 font-medium">{tr('Empfangen')}</th><th class="font-medium">{tr('Gesendet')}</th></tr></thead>
							<tbody class="font-mono tabular-nums">
								{#each hw.nets as n (n.name)}
									<tr class="border-t border-white/10"><td class="py-1.5 pr-3">{n.name}</td><td class="pr-3">{bits(n.rx)}</td><td>{bits(n.tx)}</td></tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>
		{/if}
	{/if}
</section>
