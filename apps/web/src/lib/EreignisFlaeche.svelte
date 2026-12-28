<script lang="ts">
	// Farbige Fläche hinter Hinweis und Popup, wahlweise blinkend oder mit Farbverlauf. Die Elternkarte braucht relative, isolate und overflow-hidden.
	import { effekt, type EffektArt } from '#lib/effekt.ts';

	/** vorn = Fläche und Rand auch über einem Kamerabild (der Verlauf bleibt immer dahinter) */
	let { farbe, farbe2, art = '', dauer = 3, pause = 4, vorn = false }: { farbe: string; farbe2: string; art?: EffektArt; dauer?: number; pause?: number; vorn?: boolean } = $props();
</script>

{#if art === 'verlauf'}<span class="fluss pointer-events-none absolute inset-y-0 left-0 -z-10" style="--ev-c:{farbe};--ev-c2:{farbe2}" use:effekt={{ art: 'verlauf', dauer, pause }} aria-hidden="true"></span>{/if}
<span class="flaeche pointer-events-none absolute inset-0 rounded-[inherit] {vorn ? 'z-10' : '-z-10'}" class:zart={art === 'verlauf'} style="--ev-c:{farbe}" use:effekt={{ art: art === 'blinken' ? 'blinken' : '', dauer, pause }} aria-hidden="true"></span>

<style>
	/* nur opacity und transform bewegen sich (flüssig auf Tablets) */
	.flaeche {
		background: linear-gradient(150deg, color-mix(in srgb, var(--ev-c) 36%, transparent), color-mix(in srgb, var(--ev-c) 10%, transparent) 70%);
		box-shadow:
			inset 0 0 0 2px color-mix(in srgb, var(--ev-c) 75%, transparent),
			inset 0 0 28px color-mix(in srgb, var(--ev-c) 28%, transparent);
	}
	.flaeche.zart {
		background: none;
	}
	.fluss {
		width: 300%;
		opacity: 0.42;
		background: linear-gradient(90deg, var(--ev-c), var(--ev-c2) 25%, var(--ev-c) 50%, var(--ev-c2) 75%, var(--ev-c));
		transform: translateX(-50%);
		will-change: transform;
	}
</style>
