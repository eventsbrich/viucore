<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Eine Seite als Fenster über der aktuellen: gleiche Widgets, gleiche Live-Werte, ohne Seitenwechsel
	import { onMount } from 'svelte';
	import { WIDGETS } from '#lib/widgets/registry.ts';
	import { knopfFarbe, widgetProps } from '#lib/knopffarbe.ts';
	import { rahmenKlasse, rundungStil } from '#lib/rundung.ts';
	import type { PageLayout } from '#lib/types.ts';

	let { titel, layout, quelle, light, onclose }: { titel: string; layout: PageLayout; quelle: DOMRect; light: boolean; onclose: () => void } = $props();

	const KOPF = 84, RAND = 20;
	let vw = $state(window.innerWidth);
	let vh = $state(window.innerHeight);
	let schmal = $derived(vw < 600);
	let platzB = $derived(vw * (schmal ? 0.96 : 0.94) - 2 * (schmal ? 6 : RAND));
	let platzH = $derived(vh * 0.94 - KOPF - RAND);
	// Hochkant-Seiten auf dem Handy: auf Breite einpassen und scrollen, sonst alles auf einen Blick
	let rollen = $derived(schmal && layout.canvas.w <= 600);
	let scale = $derived(rollen ? platzB / layout.canvas.w : Math.min(1.25, platzB / layout.canvas.w, platzH / layout.canvas.h));

	let panel: HTMLDivElement | undefined = $state();
	let zuKnopf: HTMLButtonElement | undefined = $state();
	let offen = $state(false);
	const bewegung = !matchMedia('(prefers-reduced-motion: reduce)').matches;
	onMount(() => {
		if (panel && bewegung) {
			const z = panel.getBoundingClientRect();
			panel.style.transformOrigin = `${quelle.left + quelle.width / 2 - z.left}px ${quelle.top + quelle.height / 2 - z.top}px`;
		}
		requestAnimationFrame(() => (offen = true));
		zuKnopf?.focus({ preventScroll: true });
		const taste = (e: KeyboardEvent) => e.key === 'Escape' && schliessen();
		window.addEventListener('keydown', taste);
		return () => window.removeEventListener('keydown', taste);
	});
	let zu = false;
	function schliessen() {
		if (zu) return;
		zu = true;
		offen = false;
		setTimeout(onclose, bewegung ? 260 : 0);
	}
	// Klicks nicht an die Seite darunter weitergeben; Berührungen schon, sonst kehrt das Tablet mitten im Bedienen zur Hauptseite zurück
	const halten = (e: Event) => e.stopPropagation();
</script>

<svelte:window bind:innerWidth={vw} bind:innerHeight={vh} />

<div class="fixed inset-0 z-[65] grid place-items-center" role="dialog" aria-modal="true" aria-label={titel} onclick={halten} onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Escape') schliessen(); }} tabindex="-1">
	<button type="button" tabindex="-1" aria-label={tr('Schließen')} class="schleier absolute inset-0 h-full w-full cursor-default" class:offen onclick={schliessen}></button>
	<div bind:this={panel} class="wd-card fenster relative flex max-h-[94vh] flex-col overflow-hidden" class:offen style="background:{light ? '#fbfbfd' : '#161a24'};padding:0 {schmal ? 6 : RAND}px {RAND}px">
		<header class="flex w-0 min-w-full shrink-0 items-center justify-between gap-4 pl-2" style="height:{KOPF}px">
			<h2 class="min-w-0 truncate text-[24px] font-semibold">{titel}</h2>
			<button bind:this={zuKnopf} type="button" class="wd-btn h-14 w-14 shrink-0 text-[28px]" aria-label={tr('Schließen')} onclick={schliessen}>×</button>
		</header>
		<div class="min-h-0 overscroll-contain {rollen ? 'overflow-y-auto' : 'overflow-hidden'}">
			<div class="relative overflow-hidden" style="width:{layout.canvas.w * scale}px;height:{layout.canvas.h * scale}px">
				<div class="absolute top-0 left-0 origin-top-left" style="width:{layout.canvas.w}px;height:{layout.canvas.h}px;transform:scale({scale}){rundungStil(layout.rundung)}">
					{#each layout.widgets as w (w.id)}
						{@const def = WIDGETS[w.type]}
						{@const kf = knopfFarbe(w, layout.knopf)}
						{#if def}<div class="absolute {kf ? 'wd-knopf' : ''} {rahmenKlasse(w)}" style="left:{w.x}px;top:{w.y}px;width:{w.w}px;height:{w.h}px{kf ? ';--wd-knopf:' + kf : ''}"><def.component {...widgetProps(w, layout.knopf)} w={w.w} h={w.h} /></div>{/if}
					{/each}
				</div>
			</div>
		</div>
	</div>
</div>

<style>
	.schleier {
		background: rgba(6, 8, 14, 0.6);
		opacity: 0;
		transition: opacity 0.25s ease-out;
	}
	.fenster {
		opacity: 0;
		transform: scale(0.85);
		transition: opacity 0.22s ease-out, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
	}
	.offen {
		opacity: 1;
		transform: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.schleier, .fenster {
			transition: none;
			transform: none;
		}
	}
</style>
