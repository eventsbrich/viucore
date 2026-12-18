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
		aktiv = true
	}: { pages: { slug: string; title: string; layout: PageLayout }[]; current: string; go: (slug: string) => void; aktiv?: boolean } = $props();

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
	function hoch(e: PointerEvent) {
		if (!start || e.pointerId !== start.id) return;
		start = null;
		if (!ziehen) return;
		ziehen = false;
		// Wischen schluckt den Klick, der sonst das Widget unter dem Finger auslösen würde
		const schlucken = (c: Event) => {
			c.stopPropagation();
			c.preventDefault();
		};
		window.addEventListener('click', schlucken, { capture: true, once: true });
		setTimeout(() => window.removeEventListener('click', schlucken, { capture: true }), 400);
		suppressMenu(1200);
		// Schwung: schnelles Wischen springt mindestens eine Seite weiter
		const a = verlauf[0];
		const b = verlauf[verlauf.length - 1];
		const v = b && a && b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0;
		let n = Math.round(idx - dx / schritt);
		if (n === idx && Math.abs(v) > 0.45) n = idx - Math.sign(v);
		n = Math.max(0, Math.min(pages.length - 1, n));
		dx = 0;
		waehle(n, n !== idx ? 650 : 1800);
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

{#if offen}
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
				{@const [g1, g2] = grund(l)}
				{#if nah < 3.5}
					<button
						class="karte absolute top-0 left-1/2 flex flex-col items-center gap-2"
						class:gleiten={!ziehen}
						style="transform:translateX(calc(-50% + {d * schritt}px)) scale({1 - Math.min(nah, 1.5) * 0.14});opacity:{Math.max(0, 1 - nah * 0.28)};z-index:{10 - Math.round(nah)}"
						aria-current={p.slug === current ? 'page' : undefined}
						onclick={() => waehle(i, 650)}
					>
						<svg width={kw} height={kh} viewBox="0 0 {l.canvas.w} {l.canvas.h}" class="rounded-2xl shadow-[0_18px_50px_rgba(0,0,0,.55)] {i === Math.round(pos) ? 'ring-2 ring-[var(--color-glow)]' : 'ring-1 ring-white/15'}" aria-hidden="true">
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
						<span class="max-w-full truncate rounded-full px-3 py-1 text-[15px] font-semibold {p.slug === current ? 'bg-[var(--color-glow)] text-[#0b0e14]' : 'bg-black/50 text-white'}">{p.title}</span>
					</button>
				{/if}
			{/each}
		</div>
		<div class="pointer-events-none absolute bottom-8 left-1/2 flex -translate-x-1/2 gap-2" aria-hidden="true">
			{#each pages as p, i (p.slug)}<span class="size-2 rounded-full {i === Math.round(pos) ? 'bg-white' : 'bg-white/30'}"></span>{/each}
		</div>
	</div>
{/if}

<style>
	.karussell {
		animation: ein 0.18s ease-out;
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
