<script lang="ts">
	// Ein Symbol im gewählten Symbolset (Verwaltung → Design). Unbekannte Namen fallen auf die Linien-Symbole zurück.
	import { ICONS } from '#lib/widgets/util.ts';
	import { EXTRA_SETS } from '#lib/icons/sets.generated.ts';
	import { ui } from '#lib/ui-current.ts';
	import type { IconSet } from '#lib/ui.ts';
	import { getContext } from 'svelte';
	import { istBildSymbol, symbolName } from '#lib/icons/galerie.ts';

	let {
		name,
		size = 24,
		color = 'currentColor',
		set,
		class: cls = ''
	}: { name: string; size?: number; color?: string; set?: IconSet; class?: string } = $props();

	const WIDTH: Record<string, number> = { linien: 1.8, fein: 1.2, kraeftig: 2.5 };
	// Vorschau im Design: noch nicht gespeichertes Set
	const preview = getContext<(() => IconSet) | undefined>('wd-iconset');
	let use = $derived(set ?? preview?.() ?? ui().iconSet);
	let sym = $derived(symbolName(name));
	let extra = $derived(EXTRA_SETS[use]?.icons[name] ? EXTRA_SETS[use] : null);
</script>

{#if sym}
	<svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" class={cls} fill="none" stroke={color} stroke-width={WIDTH[use] ?? 1.8} stroke-linecap="round" stroke-linejoin="round">
		<use href="/symbole.svg#{sym}" />
	</svg>
{:else if istBildSymbol(name)}
	<svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" class={cls}><image href={name} width="24" height="24" /></svg>
{:else if extra}
	<svg aria-hidden="true" width={size} height={size} viewBox={extra.viewBox} class={cls}
		fill={extra.fill ? color : 'none'} stroke={extra.fill ? 'none' : color} stroke-width={extra.fill ? undefined : 1.8} stroke-linecap="round" stroke-linejoin="round">
		{#each extra.icons[name] as p, i (i)}<path d={p.d} opacity={p.o} />{/each}
	</svg>
{:else if ICONS[name]}
	<svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" class={cls} fill="none" stroke={color} stroke-width={WIDTH[use] ?? 1.8} stroke-linecap="round" stroke-linejoin="round">
		<path d={ICONS[name]} />
	</svg>
{/if}
