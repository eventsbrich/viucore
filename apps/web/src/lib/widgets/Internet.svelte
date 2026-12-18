<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Internet: Verbindung, Download/Upload live mit Verlauf – FRITZ!Box, UniFi, MikroTik, Speedtest …
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { isOnline } from '#lib/house/model.ts';
	import { since } from './util';

	let { name = tr('Internet'), statusEntity = '', downEntity = '', upEntity = '', ipEntity = '', maxDown = '', maxUp = '', w = 420 }: { name?: string; statusEntity?: string; downEntity?: string; upEntity?: string; ipEntity?: string; maxDown?: string; maxUp?: string; w?: number } = $props();
	const live = useLive();

	// alles in Mbit/s umrechnen
	const FACT: Record<string, number> = { 'bit/s': 1e-6, 'kbit/s': 1e-3, 'Kbit/s': 1e-3, 'Mbit/s': 1, 'Gbit/s': 1000, 'B/s': 8e-6, 'kB/s': 8e-3, 'KB/s': 8e-3, 'KiB/s': 8.192e-3, 'MB/s': 8, 'MiB/s': 8.389, 'GB/s': 8000 };
	function mbit(id: string): number | null {
		const st = live.get(id);
		const n = Number(st?.state);
		if (!st || !Number.isFinite(n)) return null;
		return n * (FACT[String(st.attributes.unit_of_measurement ?? 'Mbit/s')] ?? 1);
	}
	const fmt = (v: number | null) => (v == null ? '–' : v >= 100 ? Math.round(v).toString() : v.toLocaleString(gebiet(), { maximumFractionDigits: v >= 10 ? 1 : 2 }));
	let down = $derived(mbit(downEntity));
	let up = $derived(mbit(upEntity));
	let st = $derived(live.get(statusEntity));
	let online = $derived(statusEntity ? isOnline(st?.state) : down != null ? true : null);
	let ip = $derived(ipEntity ? live.get(ipEntity)?.state : '');
	let mD = $derived(Number(maxDown) || 0);
	let mU = $derived(Number(maxUp) || 0);

	// Verlauf (6 h) für beide Richtungen
	let hist = $state<{ d: { t: number; v: number }[]; u: { t: number; v: number }[] }>({ d: [], u: [] });
	async function loadHist() {
		const one = async (id: string) => {
			if (!id) return [];
			try {
				const r = await fetch(`/api/history?entity=${encodeURIComponent(id)}&hours=6`);
				const unit = String(live.get(id)?.attributes.unit_of_measurement ?? 'Mbit/s');
				return r.ok ? ((await r.json()) as { t: number; v: number }[]).map((p) => ({ t: p.t, v: p.v * (FACT[unit] ?? 1) })) : [];
			} catch {
				return [];
			}
		};
		hist = { d: await one(downEntity), u: await one(upEntity) };
	}
	onMount(() => {
		loadHist();
		const t = setInterval(loadHist, 5 * 60_000);
		return () => clearInterval(t);
	});
	let peak = $derived(Math.max(1, ...hist.d.map((p) => p.v), ...hist.u.map((p) => p.v), down ?? 0, up ?? 0));
	const path = (pts: { t: number; v: number }[], close: boolean) => {
		if (pts.length < 2) return '';
		const t0 = Date.now() - 6 * 3600_000;
		const xy = pts.map((p) => [((p.t - t0) / (6 * 3600_000)) * 100, 40 - (p.v / peak) * 36]);
		const d = 'M' + xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L');
		return close ? `${d}L${xy.at(-1)![0].toFixed(1)},40L${xy[0][0].toFixed(1)},40Z` : d;
	};
	let wide = $derived(w >= 380);
</script>

<div class="wd-card flex h-full w-full flex-col gap-2 p-4">
	<div class="flex items-center gap-2">
		<span class="relative grid h-3 w-3 place-items-center">
			{#if online}<i class="absolute h-3 w-3 animate-ping rounded-full bg-[#5BE3A0] opacity-50"></i>{/if}
			<i class="relative h-2.5 w-2.5 rounded-full {online === false ? 'bg-[#FF4D6A]' : online ? 'bg-[#5BE3A0]' : 'bg-white/40'}"></i>
		</span>
		<span class="wd-eyebrow">{name}</span>
		<span class="wd-sub ml-auto truncate text-[12px]">{online === false ? tr('getrennt {p0}', { p0: since(st?.last_changed) }) : ip && wide ? ip : online ? tr('verbunden') : ''}</span>
	</div>
	<div class="grid grid-cols-2 gap-3">
		{#each [{ l: tr('Download'), v: down, m: mD, c: '#7EE8F0', a: 'M12 5v14M5 12l7 7 7-7' }, { l: tr('Upload'), v: up, m: mU, c: '#C9A7FF', a: 'M12 19V5M5 12l7-7 7 7' }] as x (x.l)}
			<div class="min-w-0">
				<div class="wd-sub flex items-center gap-1 text-[12px]">
					<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke={x.c} stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={x.a} /></svg>{x.l}
				</div>
				<div class="font-mono text-[30px] leading-none font-medium tabular-nums">{fmt(x.v)}<span class="wd-sub ml-1 text-[13px]">Mbit/s</span></div>
				{#if x.m}
					<div class="wd-well mt-1.5 h-1.5 overflow-hidden rounded-full"><div class="h-full rounded-full transition-all duration-700" style="width:{Math.min(100, ((x.v ?? 0) / x.m) * 100)}%;background:{x.c};box-shadow:0 0 8px {x.c}"></div></div>
				{/if}
			</div>
		{/each}
	</div>
	{#if hist.d.length > 1 || hist.u.length > 1}
		<svg viewBox="0 0 100 40" preserveAspectRatio="none" class="min-h-0 w-full flex-1" aria-hidden="true">
			<defs>
				<linearGradient id="inet-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7EE8F0" stop-opacity=".45" /><stop offset="1" stop-color="#7EE8F0" stop-opacity="0" /></linearGradient>
			</defs>
			<path d={path(hist.d, true)} fill="url(#inet-d)" />
			<path d={path(hist.d, false)} fill="none" stroke="#7EE8F0" stroke-width="1.2" vector-effect="non-scaling-stroke" />
			<path d={path(hist.u, false)} fill="none" stroke="#C9A7FF" stroke-width="1.2" stroke-dasharray="2 2" vector-effect="non-scaling-stroke" />
		</svg>
		<div class="wd-sub flex justify-between text-[10px]"><span>{tr('vor 6 Std')}</span><span>{tr('Spitze')} {fmt(peak)} Mbit/s</span><span>{tr('jetzt')}</span></div>
	{/if}
</div>
