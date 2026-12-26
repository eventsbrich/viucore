<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Glutwerk-Rezept: Zutaten und Zubereitung des aktiven Plans
	import { onMount } from 'svelte';
	import { glut } from '#lib/glutwerk.svelte.ts';
	import { CARD } from './util';

	onMount(glut.start);
	const zeilen = (s: string) => s.split('\n').map((z) => z.trim()).filter(Boolean);
	let zutaten = $derived(zeilen(glut.plan.zutaten));
	let schritte = $derived(zeilen(glut.plan.zubereitung));
	let wahl = $state<'zutaten' | 'zubereitung'>('zutaten');
</script>

<div class="flex h-full w-full flex-col gap-2 overflow-hidden p-4 {CARD}">
	<div class="flex items-baseline justify-between gap-3">
		<span class="wd-label truncate text-[16px]">{glut.plan.name}</span>
		<span class="wd-sub shrink-0 text-[14px]">{glut.plan.portionen}</span>
	</div>
	{#if zutaten.length || schritte.length}
		<div class="flex gap-2" role="group" aria-label={tr('Rezept')}>
			{#each [['zutaten', tr('Zutaten')], ['zubereitung', tr('Zubereitung')]] as [k, l] (k)}
				<button class="min-h-11 flex-1 rounded-xl text-[14px] {wahl === k ? 'wd-well font-semibold' : 'wd-sub'}" style={wahl === k ? 'color:var(--wd-fg)' : ''} aria-pressed={wahl === k} onclick={() => (wahl = k as 'zutaten')}>{l}</button>
			{/each}
		</div>
		<div class="min-h-0 flex-1 overflow-y-auto text-[15px] leading-snug" style="color:var(--wd-fg)">
			{#if wahl === 'zutaten'}
				<ul class="grid gap-2 px-1">{#each zutaten as z, i (i)}<li>{z}</li>{/each}</ul>
			{:else}
				<ol class="grid list-decimal gap-3 pr-1 pl-6">{#each schritte as z, i (i)}<li>{z}</li>{/each}</ol>
			{/if}
		</div>
	{:else}
		<div class="wd-sub grid flex-1 place-items-center p-4 text-center text-sm">{glut.geladen ? tr('Kein Rezept im aktiven Plan') : glut.fehler ? tr('Glutwerk nicht erreichbar') : tr('Lade …')}</div>
	{/if}
</div>
