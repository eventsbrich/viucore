<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Knopf, der eine andere Seite als Fenster über der aktuellen öffnet (z. B. Grill-Bedienung über dem Zeitplan)
	import Icon from '#lib/Icon.svelte';
	import { useFenster, useNav } from '#lib/menu.ts';
	import { ACCENTS, akzent, CARD } from './util';

	let { seite = '', name = '', icon = 'zahnrad', color = 'orange', h = 72 }: { seite?: string; name?: string; icon?: string; color?: string; h?: number } = $props();
	const nav = useNav();
	const oeffnen = useFenster();
	let ziel = $derived(nav?.pages[seite]);
	let c = $derived(akzent(color, ACCENTS.orange));
</script>

<button
	class="flex h-full w-full items-center justify-center gap-3 px-4 transition-transform active:scale-[.98] {h > 110 ? 'flex-col' : ''} {CARD}"
	aria-haspopup="dialog"
	disabled={!ziel}
	onclick={(e) => oeffnen?.(seite, e.currentTarget.getBoundingClientRect())}
>
	<Icon name={icon || 'zahnrad'} size={Math.min(34, Math.max(20, h * 0.36))} color={c} />
	<span class="wd-label min-w-0 truncate text-[17px]">{ziel ? name || ziel : seite ? tr('Diese Seite gibt es nicht mehr.') : tr('Seite wählen (rechts)')}</span>
</button>
