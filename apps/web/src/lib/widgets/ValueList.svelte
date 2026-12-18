<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Werteliste: bis zu 6 Sensoren untereinander – z. B. Spritpreise, Pollen, Füllstände, Zählerstände
	import { useLive } from '#lib/live.svelte.ts';
	import { nameOf, ACCENTS } from './util';

	let props: Record<string, unknown> & { title?: string; decimals?: string; labels?: string; bars?: string; color?: string } = $props();
	const live = useLive();
	let c = $derived(ACCENTS[String(props.color ?? '')] ?? ACCENTS.tuerkis);
	// „Diesel=D, sensor.x=Super“ → eigene Namen (nach Reihenfolge oder Entität)
	let names = $derived(String(props.labels ?? '').split(',').map((s) => s.trim()));
	let rows = $derived(
		[1, 2, 3, 4, 5, 6]
			.map((i) => String(props[`value${i}Entity`] ?? ''))
			.map((id, i) => ({ id, i }))
			.filter((r) => r.id)
			.map(({ id, i }) => {
				const st = live.get(id);
				const n = Number(st?.state);
				const ok = st && Number.isFinite(n);
				const d = Number(props.decimals ?? 1);
				return {
					id,
					name: names[i] || nameOf(st, id.split('.')[1]),
					n: ok ? n : null,
					text: !st || ['unavailable', 'unknown'].includes(st.state) ? '–' : ok ? n.toLocaleString(gebiet(), { minimumFractionDigits: d, maximumFractionDigits: d }) : st.state,
					unit: String(st?.attributes.unit_of_measurement ?? '')
				};
			})
	);
	let max = $derived(Math.max(...rows.map((r) => Math.abs(r.n ?? 0)), 0));
	let minRow = $derived(props.bars === 'guenstig' ? rows.filter((r) => r.n != null).sort((a, b) => a.n! - b.n!)[0]?.id : '');
</script>

<div class="wd-card flex h-full w-full flex-col gap-2 overflow-hidden p-4" style="--c:{c}">
	{#if props.title}<div class="wd-eyebrow">{props.title}</div>{/if}
	<ul class="flex min-h-0 flex-1 flex-col justify-around gap-1.5">
		{#each rows as r (r.id)}
			<li class="relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2 {r.id === minRow ? 'best' : 'wd-well'}">
				{#if props.bars === 'ja' && r.n != null && max > 0}
					<span class="bar absolute inset-y-0 left-0 rounded-xl" style="width:{(Math.abs(r.n) / max) * 100}%"></span>
				{/if}
				<span class="wd-label relative min-w-0 flex-1 truncate text-[15px]">{r.name}</span>
				<span class="relative shrink-0 font-mono text-[19px] font-medium tabular-nums">{r.text}{#if r.unit && r.text !== '–'}<span class="wd-sub ml-1 text-[12px]">{r.unit}</span>{/if}</span>
			</li>
		{:else}
			<li class="wd-sub m-auto text-sm">{tr('Sensoren wählen')}</li>
		{/each}
	</ul>
</div>

<style>
	.bar {
		background: linear-gradient(90deg, color-mix(in srgb, var(--c) 30%, transparent), color-mix(in srgb, var(--c) 10%, transparent));
	}
	.best {
		background: color-mix(in srgb, var(--c) 18%, transparent);
		box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--c) 60%, transparent);
	}
</style>
