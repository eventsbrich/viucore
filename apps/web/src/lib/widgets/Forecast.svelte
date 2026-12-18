<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Vorhersage für mehrere Tage mit Temperaturbalken
	import WxIcon from './WxIcon.svelte';
	import { onMount } from 'svelte';
	import { WX_TEXT } from './weather';
	import { CARD } from './util';

	let { entity = '', days = '5' }: { entity?: string; days?: string } = $props();
	type F = { datetime: string; condition: string; temperature: number; templow?: number; precipitation_probability?: number; precipitation?: number };
	let list = $state<F[]>([]);
	async function load() {
		if (!entity) return;
		try {
			const r = await fetch('/api/forecast?entity=' + encodeURIComponent(entity));
			if (r.ok) list = await r.json();
		} catch {}
	}
	$effect(() => {
		void entity;
		load();
	});
	onMount(() => {
		const t = setInterval(load, 30 * 60_000);
		return () => clearInterval(t);
	});
	const TAG = [tr('So'), tr('Mo'), tr('Di'), tr('Mi'), tr('Do'), tr('Fr'), tr('Sa')];
	let shown = $derived(list.slice(0, Number(days) || 5));
	let lo = $derived(Math.min(...shown.map((f) => f.templow ?? f.temperature)));
	let hi = $derived(Math.max(...shown.map((f) => f.temperature)));
	const r = (x: number) => String(Math.round(x)).replace('-', '−');
</script>

<div class="flex h-full w-full items-stretch gap-1 px-3 py-3 {CARD}">
	{#each shown as f, i (f.datetime)}
				{@const low = f.templow ?? f.temperature}
		<div class="day flex min-w-0 flex-1 flex-col items-center justify-between gap-1 rounded-2xl py-1.5 {i === 0 ? 'today' : ''}" title={WX_TEXT[f.condition] ?? f.condition}>
			<span class="text-[14px] font-semibold {i === 0 ? 'text-glow' : 'wd-sub'}">{i === 0 ? tr('Heute') : TAG[new Date(f.datetime).getDay()]}</span>
			<WxIcon condition={f.condition} size={38} />
			<span class="text-[17px] font-semibold tabular-nums">{r(f.temperature)}°</span>
			<div class="wd-well relative h-12 w-2 rounded-full" aria-hidden="true">
				<div class="absolute right-0 left-0 rounded-full bg-gradient-to-b from-[#FFC978] to-[#9DB8FF] shadow-[0_0_8px_rgba(255,201,120,.5)]" style="top:{hi === lo ? 0 : ((hi - f.temperature) / (hi - lo)) * 100}%;bottom:{hi === lo ? 0 : ((low - lo) / (hi - lo)) * 100}%"></div>
			</div>
			<span class="wd-sub text-[14px] tabular-nums">{r(low)}°</span>
			{#if f.precipitation_probability != null && f.precipitation_probability >= 20}
				<span class="wd-ink text-[12px] text-[#9DB8FF]">{Math.round(f.precipitation_probability)} %</span>
			{:else if f.precipitation != null && f.precipitation >= 0.5}
				<span class="wd-ink text-[12px] text-[#9DB8FF]">{f.precipitation.toLocaleString(gebiet(), { maximumFractionDigits: 1 })} mm</span>
			{/if}
		</div>
	{:else}
		<div class="wd-sub grid flex-1 place-items-center text-sm">{entity ? tr('Lade Vorhersage …') : tr('Wetter-Entität wählen')}</div>
	{/each}
</div>

<style>
	.today {
		background: linear-gradient(180deg, rgba(var(--wd-rgb), 0.1), rgba(var(--wd-rgb), 0.03));
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, calc(0.12 * var(--wd-d))),
			0 calc(6px * var(--wd-d)) calc(14px * var(--wd-d)) calc(-6px * var(--wd-d)) var(--wd-drop);
	}
</style>
