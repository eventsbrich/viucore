<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Raumklima: Temperatur, Luftfeuchte, optional CO₂ – mit Behaglichkeits-Ampel und Lüftungshinweis
	import { useLive } from '#lib/live.svelte.ts';
	import { num, fmtNum } from './util';

	let { name = tr('Wohnzimmer'), tempEntity = '', humidityEntity = '', co2Entity = '', w = 360 }: { name?: string; tempEntity?: string; humidityEntity?: string; co2Entity?: string; w?: number } = $props();
	const live = useLive();
	let t = $derived(num(live.get(tempEntity)));
	let rh = $derived(num(live.get(humidityEntity)));
	let co2 = $derived(num(live.get(co2Entity)));

	let verdict = $derived.by(() => {
		if (co2 != null && co2 > 1400) return { text: tr('Bitte lüften – Luft verbraucht'), c: '#FF8A8A' };
		if (rh != null && rh > 65) return { text: tr('Zu feucht – lüften'), c: '#FFB878' };
		if (co2 != null && co2 > 1000) return { text: tr('Lüften empfohlen'), c: '#FFB878' };
		if (rh != null && rh < 35) return { text: tr('Luft sehr trocken'), c: '#FFB878' };
		if (t != null && t < 18) return { text: tr('Etwas kühl'), c: '#9DB8FF' };
		if (t != null && t > 26) return { text: tr('Recht warm'), c: '#FFB878' };
		if (t == null && rh == null && co2 == null) return { text: tr('Sensoren wählen'), c: '#9DB8FF' };
		return { text: tr('Wohlfühlklima'), c: '#8FF0C4' };
	});
	// Lage im Behaglichkeitsfeld (Temperatur 16–28 °C × Feuchte 20–80 %)
	let dot = $derived({ x: t == null ? 50 : Math.max(4, Math.min(96, ((t - 16) / 12) * 100)), y: rh == null ? 50 : Math.max(4, Math.min(96, 100 - ((rh - 20) / 60) * 100)) });
	let wide = $derived(w >= 330);
	const co2Pct = (v: number) => Math.max(0, Math.min(100, ((v - 400) / 1600) * 100));
</script>

<div class="wd-card flex h-full w-full flex-col gap-3 p-4" style="--v:{verdict.c}">
	<div class="flex items-center justify-between gap-2">
		<div class="wd-eyebrow truncate">{name}</div>
		<span class="wd-ink flex items-center gap-1.5 truncate text-[13px] font-medium" style="color:var(--v)"><i class="h-2 w-2 shrink-0 rounded-full bg-current shadow-[0_0_8px_currentColor]"></i>{verdict.text}</span>
	</div>
	<div class="flex min-h-0 flex-1 items-center gap-4">
		<div class="min-w-0 flex-1">
			<div class="font-mono text-[46px] leading-none font-medium tabular-nums">{fmtNum(t)}<span class="wd-sub ml-0.5 text-[20px]">°C</span></div>
			<div class="mt-2 flex flex-wrap gap-x-4 gap-y-1">
				{#if humidityEntity}<span class="wd-sub text-[15px]">💧 <b class="wd-label font-mono font-medium">{fmtNum(rh, 0)}</b> %</span>{/if}
				{#if co2Entity}<span class="wd-sub text-[15px]">CO₂ <b class="wd-label font-mono font-medium">{fmtNum(co2, 0)}</b> ppm</span>{/if}
			</div>
		</div>
		{#if wide && (tempEntity || humidityEntity)}
			<div class="field wd-well relative aspect-square h-full max-h-[110px] shrink-0 rounded-2xl" aria-hidden="true">
				<span class="zone absolute rounded-xl"></span>
				<span class="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-700" style="left:{dot.x}%;top:{dot.y}%;background:var(--v);box-shadow:0 0 0 3px rgba(0,0,0,.25),0 0 14px var(--v)"></span>
				<span class="wd-sub absolute bottom-1 left-1.5 text-[9px]">{tr('kalt')}</span><span class="wd-sub absolute top-1 right-1.5 text-[9px]">{tr('feucht')}</span>
			</div>
		{/if}
	</div>
	{#if co2 != null}
		<div class="wd-well relative h-2.5 overflow-hidden rounded-full" aria-hidden="true">
			<span class="absolute inset-y-0 left-0 rounded-full transition-all duration-700" style="width:{co2Pct(co2)}%;background:linear-gradient(90deg,#8FF0C4,#FFB878 55%,#FF8A8A)"></span>
		</div>
	{/if}
</div>

<style>
	/* Wohlfühlbereich ca. 20–24 °C, 40–60 % */
	.zone {
		left: 33%;
		width: 34%;
		top: 33%;
		height: 34%;
		background: rgba(143, 240, 196, 0.16);
		box-shadow: inset 0 0 0 1px rgba(143, 240, 196, 0.35);
	}
</style>
