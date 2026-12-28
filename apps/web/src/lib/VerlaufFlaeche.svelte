<script lang="ts">
	// Durchziehender Farbverlauf hinter einer Kachel (Gerätestatus „fertig“, Ereignisse). Die Elternkarte braucht relative, isolate und overflow-hidden.
	import { effekt, weichMaske } from '#lib/effekt.ts';

	let { farbe, farbe2, dauer = 3, pause = 4, staerke = 42, breite = 150, richtung = 'quer', weich = 0 }: { farbe: string; farbe2: string; dauer?: number; pause?: number; /** Deckkraft in % */ staerke?: number; /** Länge einer Farbwelle in % der Kachel */ breite?: number; /** quer, schraeg oder hoch */ richtung?: string; /** weiche Kanten in % */ weich?: number } = $props();
	const zahl = (v: unknown, d: number, min: number, max: number) => Math.max(min, Math.min(max, Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d));
	let welle = $derived(zahl(breite, 150, 50, 300));
	// so viele Wellen, dass die Kachel auch nach dem Verschieben um eine Welle bedeckt ist
	let n = $derived(Math.ceil(100 / welle) + 1);
	let hoch = $derived(richtung === 'hoch');
</script>

<span class="pointer-events-none absolute inset-0 -z-10" style={weichMaske(weich)} aria-hidden="true">
<span class="huelle absolute" class:schraeg={richtung === 'schraeg'}>
	<span
		class="absolute top-0 left-0 will-change-transform"
		style="opacity:{zahl(staerke, 42, 5, 100) / 100};{hoch ? `width:100%;height:${n * welle}%` : `height:100%;width:${n * welle}%`};background:linear-gradient({hoch ? '180deg' : '90deg'},{farbe},{farbe2} 50%,{farbe}) 0 0 / {hoch ? `100% ${100 / n}%` : `${100 / n}% 100%`};transform:translate{hoch ? 'Y' : 'X'}({-100 / n}%)"
		use:effekt={{ art: 'verlauf', dauer, pause, wellen: n, hoch }}
	></span>
</span>
</span>

<style>
	.huelle {
		inset: 0;
	}
	/* schräg: gekippt und seitlich breiter, damit keine Ecke frei bleibt */
	.huelle.schraeg {
		inset: 0 -30%;
		transform: skewX(-24deg);
	}
</style>
