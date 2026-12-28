<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Eine Seite in fester Bühnengröße (z. B. 1280×800), passend auf den Bildschirm skaliert.
	// Genutzt von der Ansicht (/p/…) und vom Tablet-Kiosk (/d).
	import { useLive } from '#lib/live.svelte.ts';
	import HouseSketchBg from '#lib/house/HouseSketchBg.svelte';
	import { inkGain, lineInk } from '#lib/house/lineStyles.ts';
	import { WIDGETS } from '#lib/widgets/registry.ts';
	import Sky from '#lib/widgets/Sky.svelte';
	import Motiv from '#lib/backgrounds/Motiv.svelte';
	import type { PageLayout } from '#lib/types.ts';
	import { knopfFarbe, widgetProps } from '#lib/knopffarbe.ts';
	import { rahmenKlasse, rundungStil } from '#lib/rundung.ts';
	import { useTheme } from '#lib/theme.svelte.ts';
	import { page } from '$app/state';
	import WidgetDetail from '#lib/widgets/WidgetDetail.svelte';
	import type { Detail } from '#lib/widgets/detail.ts';
	import SeitenFenster from '#lib/SeitenFenster.svelte';
	import { provideFenster, useNav } from '#lib/menu.ts';

	// interactive=false: Geräte-Rolle „nur anzeigen“ – Widgets reagieren nicht auf Berührung
	// inset: Platz für eine dauerhaft sichtbare Menüleiste (px je Seite)
	let {
		layout,
		interactive = true,
		inset = { top: 0, right: 0, bottom: 0, left: 0 },
		squeeze = { top: 0, right: 0, bottom: 0, left: 0 }
	}: { layout: PageLayout; interactive?: boolean; inset?: { top: number; right: number; bottom: number; left: number }; squeeze?: { top: number; right: number; bottom: number; left: number } } = $props();
	// squeeze: eingeschobenes Menü – nur die Widgets rücken zusammen (kleiner), der Hintergrund bleibt
	let box = $derived({ top: inset.top + squeeze.top, right: inset.right + squeeze.right, bottom: inset.bottom + squeeze.bottom, left: inset.left + squeeze.left });
	const live = useLive();
	const theme = useTheme();
	// dunkle Einfarb-Hintergründe werden im hellen Modus hell
	const darkColor = (c: string) => {
		const m = /^#([0-9a-f]{6})$/i.exec(c);
		if (!m) return true;
		const n = parseInt(m[1], 16);
		return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255 < 0.5;
	};

	const EASE = 'cubic-bezier(.22,1,.36,1)';
	let vw = $state(typeof window === 'undefined' ? 1280 : window.innerWidth);
	let vh = $state(typeof window === 'undefined' ? 800 : window.innerHeight);
	// Hochkant-Seiten, die länger als der Bildschirm sind (Handy): auf Breite einpassen und senkrecht scrollen
	let rollen = $derived(layout.canvas.h / layout.canvas.w > ((vh - box.top - box.bottom) / Math.max(1, vw - box.left - box.right)) * 1.08 && layout.canvas.w <= 600);
	let scale = $derived(rollen ? (vw - box.left - box.right) / layout.canvas.w : Math.min((vw - box.left - box.right) / layout.canvas.w, (vh - box.top - box.bottom) / layout.canvas.h));
	// Hintergrund füllt den ganzen Bildschirm (auch hinter der Menüleiste) – kein schwarzer Rand
	let cover = $derived(Math.max(vw / layout.canvas.w, vh / layout.canvas.h));
	// beim Scrollen: Hintergrund in Bildschirmgröße (sonst würde ein langer Himmel riesig vergrößert)
	let bgW = $derived(rollen ? Math.round(layout.canvas.w) : layout.canvas.w);
	let bgH = $derived(rollen ? Math.round(layout.canvas.w * (vh / Math.max(1, vw))) : layout.canvas.h);
	let bgCover = $derived(rollen ? vw / layout.canvas.w : cover);
	let bg = $derived(layout.background);
	// „Kern hell“ ist immer hell – dann auch die Widgets (dunkle Schrift), unabhängig vom Design
	let pageLight = $derived(theme.light || (layout.background.type === 'motiv' && layout.background.motiv === 'kernhell'));
	// Messwert-Widgets öffnen per Tippen die Detailansicht (Verlauf mit Zeiträumen)
	let detail = $state<{ d: Detail; rect: DOMRect } | null>(null);
	function oeffnen(e: MouseEvent, d: Detail | null | undefined) {
		if (!d || !interactive || detail) return;
		if ('reihen' in d && !d.reihen.length) return;
		detail = { d, rect: (e.currentTarget as HTMLElement).getBoundingClientRect() };
	}
	// Fenster-Knöpfe: andere Seite über dieser zeigen
	const nav = useNav();
	let fenster = $state<{ slug: string; rect: DOMRect } | null>(null);
	let fensterLayout = $derived(fenster ? nav?.fenster?.(fenster.slug) : undefined);
	provideFenster((slug, rect) => {
		if (interactive && nav?.fenster?.(slug)) fenster = { slug, rect };
	});
	$effect(() => {
		void nav?.current;
		fenster = null; // Seitenwechsel schließt das Fenster
	});
	let skyCond = $derived(bg.type === 'sky' && bg.weather ? live.get(bg.weather)?.state : undefined);
</script>

<svelte:window bind:innerWidth={vw} bind:innerHeight={vh} />

<div class="fixed inset-0 overflow-hidden {pageLight ? 'wd-hell' : ''}" style="background:{pageLight ? '#F6F7F9' : '#0B0E14'}">
	<div
		class="absolute top-1/2 left-1/2 overflow-hidden"
		style="width:{bgW}px;height:{bgH}px;transform:translate(-50%,-50%) scale({bgCover});transform-origin:center;opacity:{(bg.opacity ?? 100) / 100}"
	>
		{#if bg.type === 'sky'}
			<Sky condition={skyCond} width={bgW} height={bgH} light={pageLight} sketch={bg.house ? { ink: lineInk(bg.house.style, !pageLight, bg.house.sat ?? 100), opacity: bg.house.opacity ?? 60, gain: inkGain(bg.house.dark ?? 50) } : undefined} />
		{:else if bg.type === 'motiv'}
			<Motiv motiv={bg.motiv === 'kernhell' ? 'kern' : bg.motiv} c1={bg.c1} c2={bg.c2} c3={bg.c3} tempo={bg.tempo} width={bgW} height={bgH} light={pageLight} />
		{:else}
			<div class="absolute inset-0" style="background:{pageLight && darkColor(bg.color) ? '#eef1f8' : bg.color}"></div>
		{/if}
		{#if bg.house}<HouseSketchBg cfg={bg.house} light={pageLight} w={bgW} h={bgH} />{/if}
	</div>
</div>

<div class="fixed overflow-hidden {pageLight ? 'wd-hell' : ''}" style="top:{box.top}px;right:{box.right}px;bottom:{box.bottom}px;left:{box.left}px;transition:top .55s {EASE},right .55s {EASE},bottom .55s {EASE},left .55s {EASE}">
	<!-- wird beim Tippen nach oben geschoben, wenn die Bildschirmtastatur das Feld verdecken würde (keyboardLift) -->
	<div data-kb-lift class="absolute inset-0 {rollen ? 'overflow-x-hidden overflow-y-auto overscroll-contain' : ''}">
	{#if rollen}<div aria-hidden="true" style="height:{layout.canvas.h * scale}px"></div>{/if}
	<div
		class="absolute overflow-hidden {rollen ? 'top-0 left-0' : 'top-1/2 left-1/2'}"
		style="width:{layout.canvas.w}px;height:{layout.canvas.h}px;transform:{rollen ? '' : 'translate(-50%,-50%) '}scale({scale});transform-origin:{rollen ? 'top left' : 'center'};{rollen ? 'contain:paint' : 'transition:transform .55s ' + EASE}{rundungStil(layout.rundung)}"
	>
		{#each layout.widgets as w (w.id)}
			{@const def = WIDGETS[w.type]}
			{@const kf = knopfFarbe(w, layout.knopf)}
			{@const wd = interactive ? def?.detail?.(w.props) : null}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="absolute {interactive ? '' : 'pointer-events-none'} {wd ? 'cursor-pointer' : ''} {kf ? 'wd-knopf' : ''} {rahmenKlasse(w)}"
				style="left:{w.x}px;top:{w.y}px;width:{w.w}px;height:{w.h}px{kf ? ';--wd-knopf:' + kf : ''}"
				role={wd ? 'button' : undefined}
				tabindex={wd ? 0 : undefined}
				aria-label={wd ? tr('Verlauf anzeigen') : undefined}
				onclick={wd ? (e) => oeffnen(e, wd) : undefined}
				onkeydown={wd ? (e) => (e.key === 'Enter' || e.key === ' ') && oeffnen(e as unknown as MouseEvent, wd) : undefined}
			>
				{#if def}
					<def.component {...widgetProps(w, layout.knopf)} w={w.w} h={w.h} />
				{:else}
					<div class="grid h-full place-items-center rounded-2xl border border-dashed border-white/30 text-sm text-white/70">{tr('Unbekanntes Widget „')}{w.type}“</div>
				{/if}
			</div>
		{/each}

		{#if live.connection === 'getrennt' || (live.haStatus && live.haStatus !== 'verbunden')}
			<div role="status" class="absolute right-4 bottom-4 rounded-full px-4 py-2 text-sm font-medium {pageLight ? 'bg-white/90 text-amber-900 shadow' : 'bg-black/60 text-amber-100'}">
				{live.connection === 'getrennt' ? tr('Verbindung zu ViuCore unterbrochen …') : tr('Home Assistant: ') + live.haStatus}
			</div>
		{/if}
	</div>
	</div>
</div>

{#if detail}
	<div class={pageLight ? 'wd-hell' : ''}>
		<WidgetDetail detail={detail.d} quelle={detail.rect} light={pageLight} onclose={() => (detail = null)} />
	</div>
{/if}

{#if fenster && fensterLayout}
	<div class={pageLight ? 'wd-hell' : ''}>
		{#key fenster.slug}<SeitenFenster titel={nav?.pages[fenster.slug] ?? ''} layout={fensterLayout} quelle={fenster.rect} light={pageLight} onclose={() => (fenster = null)} />{/key}
	</div>
{/if}
