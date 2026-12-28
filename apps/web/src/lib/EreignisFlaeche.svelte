<script lang="ts">
	// Farbige Fläche hinter Hinweis und Popup, wahlweise blinkend oder mit Farbverlauf. Die Elternkarte braucht relative, isolate und overflow-hidden.
	import { effekt, weichMaske } from '#lib/effekt.ts';
	import { effektVon, type EventShow } from '#lib/ereignisse.ts';
	import { ACCENTS, verlaufFarbe } from '#lib/widgets/util.ts';
	import VerlaufFlaeche from '#lib/VerlaufFlaeche.svelte';

	/** vorn = Fläche und Rand auch über einem Kamerabild (der Verlauf bleibt immer dahinter) */
	let { e, vorn = false }: { e: Partial<EventShow>; vorn?: boolean } = $props();
	let art = $derived(effektVon(e));
	let weich = $derived(e.farbRand === false ? (e.verlaufWeich ?? 40) : 0); // ein farbiger Rand braucht die harte Kante
	let farbe = $derived((e.farbe && ACCENTS[e.farbe]) || 'var(--color-glow)');
</script>

{#if art === 'verlauf'}<VerlaufFlaeche {farbe} farbe2={verlaufFarbe(e.farbeVerlauf)} dauer={e.effektDauer} pause={e.effektPause} staerke={e.verlaufStaerke} breite={e.verlaufBreite} richtung={e.verlaufRichtung} {weich} />{/if}
<span class="flaeche pointer-events-none absolute inset-0 rounded-[inherit] {vorn ? 'z-10' : '-z-10'}" class:zart={art === 'verlauf'} class:randlos={e.farbRand === false} style="--ev-c:{farbe};{weichMaske(weich)}" use:effekt={{ art: art === 'blinken' ? 'blinken' : '', dauer: e.effektDauer ?? 3, pause: e.effektPause ?? 4 }} aria-hidden="true"></span>

<style>
	/* nur opacity bewegt sich (flüssig auf Tablets) */
	.flaeche {
		background: linear-gradient(150deg, color-mix(in srgb, var(--ev-c) 36%, transparent), color-mix(in srgb, var(--ev-c) 10%, transparent) 70%);
		box-shadow:
			inset 0 0 0 2px color-mix(in srgb, var(--ev-c) 75%, transparent),
			inset 0 0 28px color-mix(in srgb, var(--ev-c) 28%, transparent);
	}
	.flaeche.zart {
		background: none;
	}
	.flaeche.randlos {
		box-shadow: none;
	}
</style>
