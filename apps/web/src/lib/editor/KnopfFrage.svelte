<script lang="ts">
	// Nachfrage: Seitenfarbe auch für Widgets mit eigener Farbe übernehmen?
	import { onMount } from 'svelte';
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { farbwert } from '#lib/knopffarbe.ts';

	let { widgets, onantwort }: { widgets: { id: string; name: string; farbe: string }[]; /** null = abgebrochen */ onantwort: (ueberschreiben: boolean | null) => void } = $props();
	const id = $props.id();
	let dialog: HTMLDialogElement;
	onMount(() => dialog.showModal());
</script>

<dialog bind:this={dialog} class="m-auto w-[min(440px,calc(100vw-32px))] rounded-3xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-6 text-ink backdrop:bg-black/60" aria-labelledby="{id}-t" onclose={() => onantwort(null)} onkeydown={(e) => e.stopPropagation()}>
	<h2 id="{id}-t" class="text-lg font-semibold">{tr('Eigene Knopffarben überschreiben?')}</h2>
	<p class="mt-2 text-sm text-muted">{widgets.length === 1 ? tr('Ein Widget auf dieser Seite hat eine eigene Knopffarbe:') : tr('{n} Widgets auf dieser Seite haben eine eigene Knopffarbe:', { n: widgets.length })}</p>
	<ul class="mt-3 grid max-h-48 gap-2 overflow-y-auto text-sm">
		{#each widgets as w (w.id)}
			<li class="flex items-center gap-2.5"><span class="h-4 w-4 shrink-0 rounded-full border border-white/25" style="background:{farbwert(w.farbe) || 'transparent'}"></span><span class="min-w-0 truncate">{w.name}</span>{#if w.farbe === 'auto'}<span class="text-muted">{tr('Standard des Widgets')}</span>{/if}</li>
		{/each}
	</ul>
	<div class="mt-5 grid gap-2">
		<button type="button" class="min-h-11 rounded-xl bg-glow px-4 text-sm font-semibold text-night" onclick={() => onantwort(true)}>{tr('Alle überschreiben')}</button>
		<button type="button" class="min-h-11 rounded-xl bg-white/10 px-4 text-sm font-medium hover:bg-white/15" onclick={() => onantwort(false)}>{tr('Eigene Farben behalten')}</button>
		<button type="button" class="min-h-11 rounded-xl px-4 text-sm text-muted hover:bg-white/10" onclick={() => onantwort(null)}>{tr('Abbrechen')}</button>
	</div>
</dialog>
