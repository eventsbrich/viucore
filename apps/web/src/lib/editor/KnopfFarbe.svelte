<script lang="ts">
	// Farbwahl für Knöpfe: Standard, Palette oder eigene Farbe
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { ACCENTS } from '#lib/widgets/util.ts';
	import { farbwert } from '#lib/knopffarbe.ts';

	let { value, wahl, onwahl }: { value: string; /** Einträge ohne Farbe, z. B. „Wie die Seite“ */ wahl: { value: string; label: string }[]; onwahl: (v: string) => void } = $props();
	const NAMEN: Record<string, string> = { bernstein: 'Bernstein', rot: 'Rot', blau: 'Blau', gruen: 'Grün', lila: 'Lila', tuerkis: 'Türkis', orange: 'Orange', gelb: 'Gelb' };
	let eigene = $derived(value.startsWith('#'));
	const RING = 'outline-2 outline-offset-2 outline-white';
</script>

<div class="flex flex-col gap-2.5" role="group" aria-label={tr('Knopffarbe')}>
	<div class="grid gap-1 rounded-xl bg-black/20 p-1" style="grid-template-columns:repeat({wahl.length},minmax(0,1fr))">
		{#each wahl as o (o.value)}
			<button type="button" class="min-h-9 rounded-lg px-2 text-xs {value === o.value ? 'bg-white/15 font-medium' : 'text-white/70'}" aria-pressed={value === o.value} onclick={() => onwahl(o.value)}>{o.label}</button>
		{/each}
	</div>
	<div class="flex flex-wrap gap-2.5">
		{#each Object.entries(ACCENTS) as [k, c] (k)}
			<button type="button" class="h-8 w-8 rounded-full {value === k ? RING : ''}" style="background:{c}" title={tr(NAMEN[k] ?? k)} aria-label={tr(NAMEN[k] ?? k)} aria-pressed={value === k} onclick={() => onwahl(k)}></button>
		{/each}
		<label class="relative h-8 w-8 cursor-pointer rounded-full focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-glow {eigene ? RING : ''}" style="background:{eigene ? farbwert(value) : 'conic-gradient(#ff8a8a,#ffd36e,#8ff0c4,#7ee8f0,#9db8ff,#c9a7ff,#ff8a8a)'}" title={tr('Eigene Farbe')}>
			<input type="color" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={eigene ? value : '#ffb878'} aria-label={tr('Eigene Farbe')} onchange={(e) => onwahl(e.currentTarget.value)} />
		</label>
	</div>
</div>
