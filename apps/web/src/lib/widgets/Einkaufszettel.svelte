<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Einkaufszettel: abhaken und ergänzen – geht auch ohne Verbindung und gleicht später ab
	import { onMount } from 'svelte';
	import { zettel } from '#lib/einkauf.svelte.ts';
	import { CARD, ACCENTS, akzent } from './util';

	let { title = '', color = 'gruen' }: { title?: string; color?: string } = $props();
	onMount(zettel.start);
	let c = $derived(akzent(color, ACCENTS.gruen));
	let da = $derived(zettel.items.filter((i) => !i.weg));
	let offen = $derived(da.filter((i) => !i.ok));
	let fertig = $derived(da.filter((i) => i.ok));
	let text = $state('');
</script>

<div class="flex h-full w-full flex-col gap-2 overflow-hidden p-4 {CARD}">
	<div class="flex items-baseline justify-between gap-3">
		<span class="wd-label truncate text-[16px]">{title || tr('Einkaufszettel')}</span>
		<span class="wd-sub shrink-0 text-[13px]">{zettel.offline ? tr('Offline – wird später abgeglichen') : da.length ? tr('{n} offen', { n: offen.length }) : ''}</span>
	</div>
	<form class="flex gap-2" onsubmit={(e) => (e.preventDefault(), zettel.neu(text), (text = ''))}>
		<input bind:value={text} maxlength="160" class="wd-well min-h-11 min-w-0 flex-1 rounded-xl border-0 px-3 text-[16px]" style="color:var(--wd-fg)" placeholder={tr('Was fehlt noch?')} aria-label={tr('Was fehlt noch?')} />
		<button class="wd-well min-h-11 w-11 shrink-0 rounded-xl text-[20px]" style="color:var(--wd-fg)" aria-label={tr('Auf den Zettel')}>+</button>
	</form>
	<ul class="flex min-h-0 flex-1 flex-col overflow-y-auto">
		{#each [...offen, ...fertig] as i (i.id)}
			<li class="shrink-0">
				<button class="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left" aria-pressed={i.ok} onclick={() => zettel.setzen(i.id, { ok: !i.ok })}>
					<span class="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2" style="border-color:{i.ok ? c : 'rgba(var(--wd-rgb), .4)'};background:{i.ok ? c : 'transparent'}">
						{#if i.ok}<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10131c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{/if}
					</span>
					<span class="min-w-0 flex-1 text-[16px] leading-tight {i.ok ? 'line-through opacity-50' : ''}" style="color:var(--wd-fg)">{i.text}</span>
				</button>
			</li>
		{:else}
			<li class="wd-sub grid flex-1 place-items-center text-center text-sm">{zettel.gesperrt ? tr('Für dieses Gerät nicht freigegeben') : tr('Der Zettel ist leer')}</li>
		{/each}
	</ul>
	{#if fertig.length}<button class="wd-well min-h-11 shrink-0 rounded-xl text-[14px]" style="color:var(--wd-fg)" onclick={zettel.erledigtesWeg}>{tr('Erledigte entfernen ({n})', { n: fertig.length })}</button>{/if}
</div>
