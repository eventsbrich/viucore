<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Seiten wechseln per Wischen (links/rechts): beim Wischen erscheint ein Karussell mit Vorschau aller Seiten,
	// das dem Finger folgt. Loslassen wechselt zur Seite in der Mitte, Antippen einer Karte ebenso.
	// Vorschau als leichtes SVG (Hintergrund + Widget-Kacheln mit Symbol) – flüssig auch auf dem Fire HD 10.
	import { WIDGETS } from '#lib/widgets/registry.ts';
	import { suppressMenu } from '#lib/menuGuard.ts';
	import type { PageLayout } from '#lib/types.ts';

	let {
		pages,
		current,
		go,
		aktiv = true,
		ansicht = 'karussell'
	}: { pages: { slug: string; title: string; layout: PageLayout }[]; current: string; go: (slug: string) => void; aktiv?: boolean; /** Was beim Wischen erscheint: Karussell, Kachelübersicht (4×3) oder Karussell mit Knopf „Alle Seiten“ */ ansicht?: 'karussell' | 'kacheln' | 'beides' } = $props();

	const START = 28; // px waagerecht, bis das Karussell erscheint
	let vw = $state(1280);
	let vh = $state(800);
	let offen = $state(false);
	let ziehen = $state(false);
	let dx = $state(0);
	let ziel = $state(-1); // Index, auf den nach dem Loslassen eingerastet wird
	let start: { x: number; y: number; t: number; id: number } | null = null;
	let verlauf: { x: number; t: number }[] = [];
	let schliessTimer: ReturnType<typeof setTimeout> | undefined;

	// ---------- Kachelübersicht: 12 Seiten je Blatt, 4×3 quer bzw. 3×4 hochkant ----------
	const JE_BLATT = 12;
	const KOPF = 68, FUSS = 48, LUECKE = 14, TITEL = 40;
	let kacheln = $state(false);
	let blatt = $state(0);
	let gewischt = false; // die laufende Berührung hat die Übersicht geöffnet
	let blaetter = $derived(Math.max(1, Math.ceil(pages.length / JE_BLATT)));
	let spalten = $derived(vw >= vh ? 4 : 3);
	let zelleW = $derived(Math.floor((vw - 32 - (spalten - 1) * LUECKE) / spalten));
	let zelleH = $derived(Math.floor((vh - KOPF - FUSS - (JE_BLATT / spalten - 1) * LUECKE) / (JE_BLATT / spalten)));
	function zeigeKacheln() {
		clearTimeout(schliessTimer);
		offen = false;
		ziel = -1;
		blatt = Math.floor(idx / JE_BLATT);
		kacheln = true;
	}
	function oeffne(slug: string) {
		kacheln = false;
		suppressMenu(600);
		if (slug !== current) go(slug);
	}
	// unbenutzt offen gelassen: nach 30 s wieder zu
	$effect(() => {
		if (!kacheln) return;
		void blatt;
		if (!aktiv) kacheln = false;
		const t = setTimeout(() => (kacheln = false), 30_000);
		return () => clearTimeout(t);
	});

	let idx = $derived(Math.max(0, pages.findIndex((p) => p.slug === current)));
	let karteW = $derived(Math.min(360, vw * 0.27));
	let schritt = $derived(karteW * 1.08);
	// schwebende Position: aktuelle Seite minus Fingerweg (in Karten)
	let pos = $derived(ziehen ? Math.max(-0.4, Math.min(pages.length - 0.6, idx - dx / schritt)) : ziel >= 0 ? ziel : idx);

	// Nicht auf Bedienelementen starten, die selbst ziehen (Regler, 3D-Ansicht, Karten, Eingaben)
	const SPERRE = 'input,textarea,select,canvas,[role=slider],[data-no-swipe],.touch-none,[aria-modal=true]';

	function runter(e: PointerEvent) {
		if (!aktiv || pages.length < 2 || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
		if ((e.target as Element)?.closest?.(SPERRE)) return;
		gewischt = false;
		start = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
		verlauf = [{ x: e.clientX, t: e.timeStamp }];
	}
	function bewegen(e: PointerEvent) {
		if (!start || e.pointerId !== start.id) return;
		const x = e.clientX - start.x;
		const y = e.clientY - start.y;
		if (!ziehen) {
			if (Math.abs(y) > 40 && Math.abs(y) > Math.abs(x)) {
				start = null; // senkrecht: Scrollen o. Ä., kein Seitenwechsel
				return;
			}
			if (Math.abs(x) < START || Math.abs(x) < Math.abs(y) * 1.4) return;
			if (kacheln || ansicht === 'kacheln') {
				if (gewischt) return;
				gewischt = true;
				suppressMenu(1500);
				if (!kacheln) zeigeKacheln();
				else blatt = Math.max(0, Math.min(blaetter - 1, blatt - Math.sign(x)));
				return;
			}
			ziehen = true;
			offen = true;
			ziel = -1;
			clearTimeout(schliessTimer);
			suppressMenu(1500);
		}
		dx = x;
		verlauf.push({ x: e.clientX, t: e.timeStamp });
		if (verlauf.length > 6) verlauf.shift();
	}
	// Wischen schluckt den Klick, der sonst das Widget unter dem Finger auslösen würde
	function klickSchlucken() {
		const schlucken = (c: Event) => {
			c.stopPropagation();
			c.preventDefault();
		};
		window.addEventListener('click', schlucken, { capture: true, once: true });
		setTimeout(() => window.removeEventListener('click', schlucken, { capture: true }), 400);
		suppressMenu(1200);
	}
	function hoch(e: PointerEvent) {
		if (!start || e.pointerId !== start.id) return;
		start = null;
		if (gewischt) {
			gewischt = false;
			klickSchlucken();
			return;
		}
		if (!ziehen) return;
		ziehen = false;
		klickSchlucken();
		// Schwung: schnelles Wischen springt mindestens eine Seite weiter
		const a = verlauf[0];
		const b = verlauf[verlauf.length - 1];
		const v = b && a && b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0;
		let n = Math.round(idx - dx / schritt);
		if (n === idx && Math.abs(v) > 0.45) n = idx - Math.sign(v);
		n = Math.max(0, Math.min(pages.length - 1, n));
		dx = 0;
		waehle(n, ansicht === 'beides' ? 2500 : n !== idx ? 650 : 1800); // mit Knopf länger offen, sonst ist er nicht zu treffen
	}
	function waehle(n: number, offenMs: number) {
		ziel = n;
		if (pages[n] && pages[n].slug !== current) go(pages[n].slug);
		clearTimeout(schliessTimer);
		schliessTimer = setTimeout(() => {
			offen = false;
			ziel = -1;
		}, offenMs);
	}
	function abbrechen() {
		start = null;
		gewischt = false;
		if (ziehen) {
			ziehen = false;
			dx = 0;
			waehle(idx, 300);
		}
	}

	// Auf echten Touchscreens übernimmt der Browser waagerechte Bewegungen sonst selbst (Gesten/Scrollen) und
	// bricht die Zeiger-Ereignisse mit „pointercancel“ ab. pan-y: senkrecht scrollt weiter der Browser,
	// waagerecht gehört uns. Lauschen in der Capture-Phase, damit Widgets die Ereignisse nicht vorher schlucken.
	$effect(() => {
		if (!aktiv || pages.length < 2) return;
		const html = document.documentElement;
		html.classList.add('wd-wischen');
		const opt = { capture: true, passive: true };
		window.addEventListener('pointerdown', runter, opt);
		window.addEventListener('pointermove', bewegen, opt);
		window.addEventListener('pointerup', hoch, opt);
		window.addEventListener('pointercancel', abbrechen, opt);
		return () => {
			html.classList.remove('wd-wischen');
			window.removeEventListener('pointerdown', runter, opt);
			window.removeEventListener('pointermove', bewegen, opt);
			window.removeEventListener('pointerup', hoch, opt);
			window.removeEventListener('pointercancel', abbrechen, opt);
		};
	});

	// Vorschau-Farben je Hintergrund
	function grund(l: PageLayout): [string, string] {
		const b = l.background;
		if (b.type === 'color') return [b.color, b.color];
		if (b.type === 'motiv') return [b.c1 ?? '#1d2747', b.c2 ?? '#3a2a6b'];
		// Himmel: Abendblau wie die Seite
		return ['#3a5f9e', '#16213b'];
	}
</script>

<svelte:window bind:innerWidth={vw} bind:innerHeight={vh} />

{#snippet vorschau(p: (typeof pages)[number], kw: number, kh: number, hell: boolean)}
	{@const l = p.layout}
	{@const [g1, g2] = grund(l)}
	<svg width={kw} height={kh} viewBox="0 0 {l.canvas.w} {l.canvas.h}" class="rounded-2xl shadow-[0_18px_50px_rgba(0,0,0,.55)] {hell ? 'ring-2 ring-[var(--color-glow)]' : 'ring-1 ring-white/15'}" aria-hidden="true">
		<defs>
			<linearGradient id="g-{p.slug}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color={g1} /><stop offset="1" stop-color={g2} /></linearGradient>
		</defs>
		<rect width={l.canvas.w} height={l.canvas.h} fill={g2} />
		<rect width={l.canvas.w} height={l.canvas.h} fill="url(#g-{p.slug})" />
		{#each l.widgets as w (w.id)}
			{@const def = WIDGETS[w.type]}
			{@const s = Math.min(w.w, w.h) * 0.36}
			<rect x={w.x} y={w.y} width={w.w} height={w.h} rx={Math.min(28, w.h / 6)} fill="rgba(14,18,32,.55)" stroke="rgba(255,255,255,.22)" stroke-width={l.canvas.w / 400} />
			{#if def && s > 14}
				<g transform="translate({w.x + w.w / 2 - s / 2},{w.y + w.h / 2 - s / 2}) scale({s / 24})">
					<path d={def.icon} fill="none" stroke="rgba(255,255,255,.75)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
				</g>
			{/if}
		{/each}
	</svg>
{/snippet}

{#if kacheln}
	<div class="karussell fixed inset-0 z-40 select-none" role="dialog" aria-label={tr('Alle Seiten')}>
		<button class="absolute inset-0" style="background:rgba(5,7,12,.96)" aria-label={tr('Schließen')} onclick={() => (kacheln = false)}></button>
		<div class="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-6" style="height:{KOPF}px">
			<span class="text-[20px] font-semibold text-white">{tr('Alle Seiten')}</span>
			<button class="pointer-events-auto grid size-12 place-items-center rounded-full bg-white/12 text-[24px] leading-none text-white" aria-label={tr('Schließen')} onclick={() => (kacheln = false)}>×</button>
		</div>
		{#key blatt}
			<div class="karussell pointer-events-none absolute inset-x-0 grid content-start justify-center" style="top:{KOPF}px;gap:{LUECKE}px;grid-template-columns:repeat({spalten},{zelleW}px);grid-auto-rows:{zelleH}px">
				{#each pages.slice(blatt * JE_BLATT, (blatt + 1) * JE_BLATT) as p (p.slug)}
					{@const f = Math.min((zelleW - 6) / p.layout.canvas.w, (zelleH - TITEL) / p.layout.canvas.h)}
					<button class="kachel pointer-events-auto flex min-w-0 flex-col items-center justify-center gap-1.5" aria-current={p.slug === current ? 'page' : undefined} onclick={() => oeffne(p.slug)}>
						{@render vorschau(p, p.layout.canvas.w * f, p.layout.canvas.h * f, p.slug === current)}
						<span class="max-w-full truncate rounded-full px-3 py-0.5 font-semibold {vw < 700 ? 'text-[12px]' : 'text-[15px]'} {p.slug === current ? 'bg-[var(--color-glow)] text-[#0b0e14]' : 'text-white'}">{p.title}</span>
					</button>
				{/each}
			</div>
		{/key}
		{#if blaetter > 1}
			<div class="absolute bottom-0 left-1/2 flex -translate-x-1/2" style="height:{FUSS}px">
				{#each { length: blaetter } as _, i (i)}
					<button class="grid w-11 place-items-center" aria-label={tr('Seite {n}', { n: i + 1 })} aria-current={i === blatt ? 'true' : undefined} onclick={() => (blatt = i)}><span class="size-2.5 rounded-full {i === blatt ? 'bg-white' : 'bg-white/30'}"></span></button>
				{/each}
			</div>
		{/if}
	</div>
{:else if offen}
	<div class="karussell fixed inset-0 z-40 select-none" role="dialog" aria-label={tr('Seiten')}>
		<button class="absolute inset-0" style="background:rgba(5,7,12,.84)" aria-label={tr('Schließen')} onclick={() => waehle(idx, 0)}></button>
		<div class="absolute inset-x-0 top-1/2 -translate-y-1/2" style="height:{karteW * 0.75 + 60}px">
			{#each pages as p, i (p.slug)}
				{@const d = i - pos}
				{@const nah = Math.abs(d)}
				{@const l = p.layout}
				{@const h = (karteW * l.canvas.h) / l.canvas.w}
				{@const kh = Math.min(h, karteW * 0.75)}
				{@const kw = (kh * l.canvas.w) / l.canvas.h}
				{#if nah < 3.5}
					<button
						class="karte absolute top-0 left-1/2 flex flex-col items-center gap-2"
						class:gleiten={!ziehen}
						style="transform:translateX(calc(-50% + {d * schritt}px)) scale({1 - Math.min(nah, 1.5) * 0.14});opacity:{Math.max(0, 1 - nah * 0.28)};z-index:{10 - Math.round(nah)}"
						aria-current={p.slug === current ? 'page' : undefined}
						onclick={() => waehle(i, 650)}
					>
						{@render vorschau(p, kw, kh, i === Math.round(pos))}
						<span class="max-w-full truncate rounded-full px-3 py-1 text-[15px] font-semibold {p.slug === current ? 'bg-[var(--color-glow)] text-[#0b0e14]' : 'bg-black/50 text-white'}">{p.title}</span>
					</button>
				{/if}
			{/each}
		</div>
		{#if ansicht === 'beides'}
			<button class="absolute bottom-16 left-1/2 flex h-14 -translate-x-1/2 items-center gap-2.5 rounded-full bg-white/15 px-6 text-[17px] font-semibold text-white" onclick={zeigeKacheln}>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 4h5v4H3zM9.5 4h5v4h-5zM16 4h5v4h-5zM3 10h5v4H3zM9.5 10h5v4h-5zM16 10h5v4h-5zM3 16h5v4H3zM9.5 16h5v4h-5zM16 16h5v4h-5z" /></svg>
				{tr('Alle Seiten')}
			</button>
		{/if}
		<div class="pointer-events-none absolute bottom-8 left-1/2 flex -translate-x-1/2 gap-2" aria-hidden="true">
			{#each pages as p, i (p.slug)}<span class="size-2 rounded-full {i === Math.round(pos) ? 'bg-white' : 'bg-white/30'}"></span>{/each}
		</div>
	</div>
{/if}

<style>
	.karussell {
		animation: ein 0.18s ease-out;
	}
	.kachel {
		transition: transform 0.12s ease-out;
	}
	.kachel:active {
		transform: scale(0.96);
	}
	.gleiten {
		transition:
			transform 0.32s cubic-bezier(0.22, 1, 0.36, 1),
			opacity 0.32s;
	}
	@keyframes ein {
		from {
			opacity: 0;
		}
	}
</style>
