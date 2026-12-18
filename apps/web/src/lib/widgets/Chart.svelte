<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Verlaufsdiagramm: zeichnet sich beim Laden selbst, mit Jetzt-Punkt, Min/Max
	import { onMount } from 'svelte';
	import { useLive } from '#lib/live.svelte.ts';
	import { num, fmtNum, nameOf, CARD, ACCENTS } from './util';

	let { entity = '', name = '', hours = '24', color = 'bernstein', w = 520, h = 220 }: { entity?: string; name?: string; hours?: string; color?: string; w?: number; h?: number } = $props();
	const live = useLive();
	let st = $derived(live.get(entity));
	let now = $derived(num(st));
	let unit = $derived(String(st?.attributes.unit_of_measurement ?? ''));
	let label = $derived(name || nameOf(st, tr('Verlauf')));
	let c = $derived(ACCENTS[color] ?? ACCENTS.bernstein);

	let pts = $state<{ t: number; v: number }[]>([]);
	let failed = $state(false);
	async function load() {
		if (!entity) return;
		try {
			const r = await fetch(`/api/history?entity=${encodeURIComponent(entity)}&hours=${hours}`);
			failed = !r.ok;
			if (r.ok) pts = await r.json();
		} catch {
			failed = true;
		}
	}
	onMount(() => {
		const t = setInterval(load, 5 * 60_000);
		return () => clearInterval(t);
	});
	$effect(() => {
		void entity;
		void hours;
		load();
	});

	const PADX = 20, TOP = 52, BOTTOM = 26;
	let CW = $derived(w - PADX * 2);
	let CH = $derived(h - TOP - BOTTOM);
	let series = $derived.by(() => {
		const all = now != null ? [...pts, { t: Date.now(), v: now }] : pts;
		if (all.length < 2) return null;
		const t0 = Date.now() - Number(hours) * 3600_000, t1 = Date.now();
		let lo = Math.min(...all.map((p) => p.v)), hi = Math.max(...all.map((p) => p.v));
		if (hi === lo) { hi += 1; lo -= 1; }
		const pad = (hi - lo) * 0.1;
		const x = (t: number) => PADX + ((t - t0) / (t1 - t0)) * CW;
		const y = (v: number) => TOP + CH - ((v - (lo - pad)) / (hi + pad - (lo - pad))) * CH;
		const P = all.map((p) => [x(p.t), y(p.v)]);
		let d = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
		for (let i = 0; i < P.length - 1; i++) {
			const p0 = P[i - 1] ?? P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] ?? p2;
			d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
		}
		const last = P[P.length - 1];
		return { d, area: `${d} L${last[0].toFixed(1)} ${TOP + CH} L${P[0][0].toFixed(1)} ${TOP + CH} Z`, last, lo: Math.min(...all.map((p) => p.v)), hi: Math.max(...all.map((p) => p.v)) };
	});
	const uid = Math.random().toString(36).slice(2, 8);
</script>

<div class="relative h-full w-full overflow-hidden {CARD}">
	<div class="absolute top-3 right-5 left-5 flex items-baseline justify-between gap-3">
		<span class="wd-label truncate text-[15px]">{label}</span>
		<span class="wd-ink shrink-0 font-mono text-[24px] font-medium" style="color:{c}">{fmtNum(now)}<span class="wd-sub text-[14px]"> {unit}</span></span>
	</div>
	{#if series}
		<svg role="img" aria-label={tr('Verlauf {label}, letzte {hours} Stunden, von {p2} bis {p3} {unit}', { label: label, hours: hours, p2: fmtNum(series.lo), p3: fmtNum(series.hi), unit: unit })} width={w} height={h} class="absolute inset-0">
			<defs>
				<linearGradient id="cf{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={c} stop-opacity=".45" /><stop offset="1" stop-color={c} stop-opacity="0" /></linearGradient>
			</defs>
			<path d={series.area} fill="url(#cf{uid})" class="fade" />
			<path d={series.d} fill="none" stroke="rgba(0,0,0,.35)" stroke-width="4" stroke-linejoin="round" transform="translate(0 3)" style="filter:blur(2px)" class="fade" />
			<path d={series.d} fill="none" stroke={c} stroke-width="2.5" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" class="draw" />
			<circle cx={series.last[0]} cy={series.last[1]} r="6" fill="#fff" stroke={c} stroke-width="3" style="filter:drop-shadow(0 0 6px {c})" />
			<circle cx={series.last[0]} cy={series.last[1]} r="5" fill={c} class="ping" />
			<text x={PADX} y={h - 8} fill="rgba(var(--wd-rgb), .6)" font-size="12" font-family="Geist, sans-serif">{tr('vor {n} Std', { n: hours })}</text>
			<text x={w - PADX} y={h - 8} fill="rgba(var(--wd-rgb), .6)" font-size="12" font-family="Geist, sans-serif" text-anchor="end">min {fmtNum(series.lo)} {tr('· max')} {fmtNum(series.hi)}</text>
		</svg>
	{:else}
		<div class="absolute inset-0 grid place-items-center pt-6 text-sm text-white/60">{failed ? tr('Kein Verlauf verfügbar') : entity ? tr('Lade Verlauf …') : tr('Sensor wählen')}</div>
	{/if}
</div>

<style>
	.draw {
		animation: draw 1.6s ease-out both;
	}
	.fade {
		animation: fade 1.4s ease-out both;
	}
	.ping {
		transform-box: fill-box;
		transform-origin: center;
		animation: ping 1.8s ease-out infinite;
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 1;
		}
		to {
			stroke-dashoffset: 0;
		}
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	@keyframes ping {
		to {
			transform: scale(3);
			opacity: 0;
		}
	}
</style>
