<script lang="ts">
	// Bild freistellen und zuschneiden, alles im Browser. Gespeichert wird immer ein neues Bild; das Original bleibt.
	import { onMount } from 'svelte';
	import { t as tr } from '#lib/i18n.svelte.ts';
	import { BTN, BTN_PRIMARY, FIELD } from '#lib/admin/ui.ts';
	import { anwenden, inhalt, ohneFlaeche, ohneHintergrund, randFarbe, strich, type Farbe, type Feld } from './freistellen.ts';
	import { lade } from './bilderApi.ts';

	let { quelle, titel = '', onfertig, onschliessen }: { quelle: Blob | string; titel?: string; onfertig: (url: string) => void | Promise<void>; onschliessen: () => void } = $props();

	type Werkzeug = 'hintergrund' | 'stab' | 'radieren' | 'holen' | 'schnitt';
	const WERKZEUGE: { id: Werkzeug; name: string; d: string }[] = [
		{ id: 'hintergrund', name: 'Hintergrund', d: 'M4 4h16v16H4zM8.5 9.5a1.5 1.5 0 1 0 0-.01M20 15l-4.5-4.5L6 20' },
		{ id: 'stab', name: 'Zauberstab', d: 'M4 20L15 9M17 3v4M15 5h4M20 11v3M18.500 12.500h3M9 4v2M8 5h2' },
		{ id: 'radieren', name: 'Radieren', d: 'M19 20H9l-5-5a1.500 1.500 0 0 1 0-2l9-9a1.500 1.500 0 0 1 2 0l5 5a1.500 1.500 0 0 1 0 2l-9 9M9 8l7 7' },
		{ id: 'holen', name: 'Zurückholen', d: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3' },
		{ id: 'schnitt', name: 'Zuschneiden', d: 'M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2' }
	];
	const TIPP: Record<Werkzeug, string> = {
		hintergrund: 'Entfernt einen einfarbigen Hintergrund vom Rand aus. Bleibt zu viel stehen, höher stellen; fehlt etwas vom Motiv, niedriger.',
		stab: 'Tippe auf eine Fläche im Bild, um sie zu entfernen, zum Beispiel zwischen einem Griff.',
		radieren: 'Über Reste wischen, die weg sollen.',
		holen: 'Über Stellen wischen, die wieder da sein sollen.',
		schnitt: 'Rahmen ziehen und zuschneiden.'
	};
	const FORMATE: { name: string; v: number }[] = [{ name: 'Frei', v: 0 }, { name: '1:1', v: 1 }, { name: '4:3', v: 4 / 3 }, { name: '16:9', v: 16 / 9 }];
	const MAX = 1400;

	const id = $props.id();
	let dialog: HTMLDialogElement;
	let canvas: HTMLCanvasElement | undefined = $state();
	// Bilddaten bewusst nicht reaktiv (mehrere MB); „stand“ stößt die Anzeige an
	let bild: ImageData | null = null;
	let maske: Uint8Array = new Uint8Array();
	let hg: Farbe | null = null;
	type Stand = { bild: ImageData; maske: Uint8Array; hg: Farbe | null };
	let frueher: Stand[] = [];
	let anfang: Stand | null = null;
	let basis: Uint8Array | null = null; // Maske vor dem automatischen Freistellen (für den Regler)

	let bereit = $state(false);
	let schritte = $state(0);
	let breite = $state(1);
	let hoehe = $state(1);
	let werkzeug = $state<Werkzeug>('hintergrund');
	let staerke = $state(26);
	let stabStaerke = $state(24);
	let pinsel = $state(5);
	let grund = $state<'schach' | 'dunkel' | 'hell'>('schach');
	let format = $state(0);
	let feld = $state<Feld>({ x: 0, y: 0, w: 1, h: 1 });
	let zeiger = $state<{ x: number; y: number } | null>(null);
	let speichert = $state(false);
	let fehler = $state('');
	let hinweis = $state('');
	let name = $state('');
	let radius = $derived((Math.max(breite, hoehe) * pinsel) / 200);

	const stand = (): Stand => ({ bild: bild!, maske: maske.slice(), hg });
	function merke() {
		frueher.push(stand());
		if (frueher.length > 12) frueher.shift();
		schritte = frueher.length;
		hinweis = '';
	}
	function setze(s: Stand) {
		bild = s.bild;
		maske = s.maske.slice();
		hg = s.hg;
		basis = null;
		zeichne(true);
	}
	const zurueck = () => {
		const s = frueher.pop();
		schritte = frueher.length;
		if (s) setze(s);
	};
	function neuAnfangen() {
		if (!anfang) return;
		merke();
		setze(anfang);
	}

	function zeichne(groesse = false) {
		if (!bild || !canvas) return;
		if (groesse || canvas.width !== bild.width || canvas.height !== bild.height) {
			canvas.width = breite = bild.width;
			canvas.height = hoehe = bild.height;
			feld = { x: 0, y: 0, w: breite, h: hoehe };
			format = 0;
		}
		const z = new ImageData(bild.width, bild.height);
		anwenden(bild, maske, hg, z.data);
		canvas.getContext('2d')!.putImageData(z, 0, 0);
	}
	let bestellt = false;
	const bald = () => {
		if (bestellt) return;
		bestellt = true;
		requestAnimationFrame(() => {
			bestellt = false;
			zeichne();
		});
	};

	async function oeffne() {
		const blob = typeof quelle === 'string' ? await (await fetch(quelle)).blob() : quelle;
		const adresse = URL.createObjectURL(blob);
		try {
			const im = new Image();
			im.src = adresse;
			await im.decode();
			// SVG ohne feste Größe: groß genug zeichnen
			const w0 = im.naturalWidth || 900;
			const h0 = im.naturalHeight || 900;
			const k = blob.type === 'image/svg+xml' ? 900 / Math.max(w0, h0) : Math.min(1, MAX / Math.max(w0, h0));
			const c = document.createElement('canvas');
			c.width = Math.max(1, Math.round(w0 * k));
			c.height = Math.max(1, Math.round(h0 * k));
			const x = c.getContext('2d', { willReadFrequently: true })!;
			x.drawImage(im, 0, 0, c.width, c.height);
			bild = x.getImageData(0, 0, c.width, c.height);
			maske = new Uint8Array(c.width * c.height).fill(255);
			anfang = stand();
			bereit = true;
			zeichne(true);
			// Herstellerfoto auf einfarbigem Grund: gleich freistellen
			if (randFarbe(bild).anteil > 0.9) {
				freistellen();
				hinweis = tr('Einfarbiger Hintergrund erkannt und entfernt.');
			}
		} finally {
			URL.revokeObjectURL(adresse);
		}
	}
	onMount(() => {
		name = titel;
		dialog.showModal();
		oeffne().catch(() => (fehler = tr('Das Bild lässt sich nicht öffnen.')));
	});

	function freistellen() {
		if (!bild) return;
		if (!basis) {
			merke();
			basis = maske.slice();
		}
		const r = randFarbe(bild);
		// Rand ist schon durchsichtig: nichts Einfarbiges zu entfernen
		if (r.leer) {
			hinweis = tr('Der Rand ist schon durchsichtig.');
			return;
		}
		maske = ohneHintergrund(bild, basis, r.farbe, staerke);
		hg = r.farbe;
		bald();
	}

	const ort = (e: PointerEvent) => {
		const r = canvas!.getBoundingClientRect();
		return { x: ((e.clientX - r.left) / r.width) * breite, y: ((e.clientY - r.top) / r.height) * hoehe };
	};
	let letzter: { x: number; y: number } | null = null;
	function runter(e: PointerEvent) {
		if (!bild || werkzeug === 'schnitt' || werkzeug === 'hintergrund' || e.button) return;
		const p = ort(e);
		merke();
		basis = null;
		if (werkzeug === 'stab') {
			const x = Math.max(0, Math.min(breite - 1, Math.floor(p.x)));
			const y = Math.max(0, Math.min(hoehe - 1, Math.floor(p.y)));
			const r = ohneFlaeche(bild, maske, x, y, stabStaerke);
			maske = r.maske;
			hg ??= r.farbe;
			bald();
			return;
		}
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		letzter = p;
		strich(maske, breite, hoehe, p, p, radius, werkzeug === 'holen' ? 255 : 0);
		bald();
	}
	function ziehen(e: PointerEvent) {
		const p = ort(e);
		zeiger = p;
		if (!letzter) return;
		strich(maske, breite, hoehe, letzter, p, radius, werkzeug === 'holen' ? 255 : 0);
		letzter = p;
		bald();
	}

	// ---------- Zuschneiden, Drehen, Spiegeln ----------
	function umbauen(w: number, h: number, von: (x: number, y: number) => number) {
		if (!bild) return;
		merke();
		basis = null;
		const d = new ImageData(w, h);
		const q = new Uint32Array(bild.data.buffer);
		const z = new Uint32Array(d.data.buffer);
		const m = new Uint8Array(w * h);
		for (let y = 0; y < h; y++)
			for (let x = 0; x < w; x++) {
				const i = von(x, y);
				z[y * w + x] = q[i];
				m[y * w + x] = maske[i];
			}
		bild = d;
		maske = m;
		zeichne(true);
	}
	function schneide(f: Feld) {
		const x = Math.round(f.x), y = Math.round(f.y);
		const w = Math.max(1, Math.min(breite - x, Math.round(f.w))), h = Math.max(1, Math.min(hoehe - y, Math.round(f.h)));
		const b = breite;
		if (w === breite && h === hoehe) return;
		umbauen(w, h, (u, v) => (v + y) * b + u + x);
	}
	function randWeg() {
		const f = bild && inhalt(bild, maske);
		if (f) schneide(f);
	}
	function drehen() {
		const b = breite, h = hoehe;
		umbauen(h, b, (x, y) => (h - 1 - x) * b + y);
	}
	function spiegeln() {
		const b = breite;
		umbauen(breite, hoehe, (x, y) => y * b + (b - 1 - x));
	}
	function waehleFormat(v: number) {
		format = v;
		if (!v) return;
		const w = Math.min(breite, hoehe * v);
		feld = { x: (breite - w) / 2, y: (hoehe - w / v) / 2, w, h: w / v };
	}
	type Griff = { sx: -1 | 0 | 1; sy: -1 | 0 | 1 };
	const GRIFFE: Griff[] = [
		{ sx: -1, sy: -1 }, { sx: 0, sy: -1 }, { sx: 1, sy: -1 }, { sx: -1, sy: 0 }, { sx: 1, sy: 0 }, { sx: -1, sy: 1 }, { sx: 0, sy: 1 }, { sx: 1, sy: 1 }
	];
	let zug: { g: Griff | null; p: { x: number; y: number }; f: Feld } | null = null;
	function rahmenRunter(e: PointerEvent, g: Griff | null) {
		e.stopPropagation();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		zug = { g, p: ort(e), f: { ...feld } };
	}
	function rahmenZug(e: PointerEvent) {
		if (!zug) return;
		const p = ort(e);
		const { f, g } = zug;
		const dx = p.x - zug.p.x;
		const dy = p.y - zug.p.y;
		if (!g) {
			feld = { ...f, x: Math.max(0, Math.min(breite - f.w, f.x + dx)), y: Math.max(0, Math.min(hoehe - f.h, f.y + dy)) };
			return;
		}
		const min = Math.max(8, Math.max(breite, hoehe) * 0.03);
		// fester Punkt gegenüber dem Griff
		const ax = g.sx < 0 ? f.x + f.w : f.x;
		const ay = g.sy < 0 ? f.y + f.h : f.y;
		const platzW = g.sx < 0 ? ax : breite - ax;
		const platzH = g.sy < 0 ? ay : hoehe - ay;
		let w = g.sx ? Math.max(min, Math.min(platzW, f.w + dx * g.sx)) : f.w;
		let h = g.sy ? Math.max(min, Math.min(platzH, f.h + dy * g.sy)) : f.h;
		if (format) {
			if (g.sx) h = w / format;
			else w = h * format;
			const k = Math.min(1, platzW / w, platzH / h);
			w *= k;
			h *= k;
		}
		feld = { x: g.sx < 0 ? ax - w : ax, y: g.sy < 0 ? ay - h : ay, w, h };
	}
	function rahmenTaste(e: KeyboardEvent) {
		const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
		if (!s) return;
		e.preventDefault();
		const n = Math.max(breite, hoehe) * 0.01;
		if (e.shiftKey && !format) feld = { ...feld, w: Math.max(8, Math.min(breite - feld.x, feld.w + s[0] * n)), h: Math.max(8, Math.min(hoehe - feld.y, feld.h + s[1] * n)) };
		else feld = { ...feld, x: Math.max(0, Math.min(breite - feld.w, feld.x + s[0] * n)), y: Math.max(0, Math.min(hoehe - feld.h, feld.y + s[1] * n)) };
	}
	let geschnitten = $derived(feld.w < breite - 0.5 || feld.h < hoehe - 0.5);

	async function speichern() {
		if (!bild || !canvas) return;
		fehler = '';
		if (werkzeug === 'schnitt' && geschnitten) schneide(feld);
		if (!inhalt(bild, maske)) {
			fehler = tr('Es ist nichts mehr vom Bild übrig. Bitte einen Schritt zurück.');
			return;
		}
		speichert = true;
		try {
			zeichne();
			const blob = await new Promise<Blob | null>((r) => canvas!.toBlob(r, 'image/webp', 0.9));
			if (!blob) throw new Error(tr('Bild konnte nicht umgewandelt werden'));
			await onfertig(await lade(blob, name.trim()));
			onschliessen();
		} catch (e) {
			fehler = (e as Error).message;
		} finally {
			speichert = false;
		}
	}
	function taste(e: KeyboardEvent) {
		e.stopPropagation(); // nicht an den Seiten-Editor dahinter (Rückgängig, Löschen …)
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !(e.target instanceof HTMLInputElement && e.target.type === 'text')) {
			e.preventDefault();
			zurueck();
		}
	}
	const CHIP = 'rounded-full border px-3 py-2 text-[13px] font-medium transition-colors';
	const an = (b: boolean) => (b ? 'border-glow bg-glow/15 text-ink' : 'border-[var(--vc-line)] text-muted hover:text-ink');
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} onkeydown={taste} onclose={(e) => e.target === dialog && onschliessen()} aria-labelledby={id} class="m-auto max-h-[calc(100dvh-1rem)] w-[min(60rem,calc(100vw-1rem))] overflow-y-auto rounded-3xl border border-[var(--vc-line)] bg-[var(--vc-surface)] p-0 text-ink shadow-2xl backdrop:bg-black/60">
	<div class="grid gap-4 p-4 sm:p-6">
		<div class="flex items-center justify-between gap-3">
			<h2 {id} class="text-xl font-semibold tracking-tight">{tr('Bild bearbeiten')}</h2>
			<button type="button" class="{BTN} !px-3.5 text-xl leading-none" aria-label={tr('Schließen')} onclick={() => dialog.close()}>×</button>
		</div>

		<div class="grid gap-4 md:grid-cols-[minmax(0,1fr)_17rem]">
			<div class="grid min-h-52 place-items-center overflow-hidden rounded-2xl p-3 {grund}">
				<div class="relative inline-block max-w-full leading-none">
					<canvas
						bind:this={canvas}
						class="block max-h-[52dvh] max-w-full {werkzeug === 'stab' ? 'cursor-crosshair' : werkzeug === 'radieren' || werkzeug === 'holen' ? 'cursor-none' : ''}"
						style="touch-action:{werkzeug === 'hintergrund' ? 'auto' : 'none'}"
						aria-label={tr('Bildvorschau')}
						onpointerdown={runter}
						onpointermove={ziehen}
						onpointerup={() => (letzter = null)}
						onpointercancel={() => (letzter = null)}
						onpointerleave={() => (zeiger = null)}
					></canvas>
					{#if zeiger && (werkzeug === 'radieren' || werkzeug === 'holen')}
						<i class="pointer-events-none absolute rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.6)]" style="left:{((zeiger.x - radius) / breite) * 100}%;top:{((zeiger.y - radius) / hoehe) * 100}%;width:{((radius * 2) / breite) * 100}%;aspect-ratio:1"></i>
					{/if}
					{#if werkzeug === 'schnitt' && bereit}
						<div class="absolute inset-0 overflow-hidden">
							<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
							<div
								role="group"
								tabindex="0"
								aria-label={tr('Zuschneiderahmen. Pfeiltasten verschieben, mit Umschalt ändern sie die Größe.')}
								class="rahmen absolute cursor-move touch-none"
								style="left:{(feld.x / breite) * 100}%;top:{(feld.y / hoehe) * 100}%;width:{(feld.w / breite) * 100}%;height:{(feld.h / hoehe) * 100}%"
								onpointerdown={(e) => rahmenRunter(e, null)}
								onpointermove={rahmenZug}
								onpointerup={() => (zug = null)}
								onpointercancel={() => (zug = null)}
								onkeydown={rahmenTaste}
							></div>
						</div>
						{#each GRIFFE as g (g.sx + '/' + g.sy)}
							<span
								aria-hidden="true"
								class="griff absolute touch-none"
								style="left:{((feld.x + (feld.w * (g.sx + 1)) / 2) / breite) * 100}%;top:{((feld.y + (feld.h * (g.sy + 1)) / 2) / hoehe) * 100}%;cursor:{g.sx && g.sy ? (g.sx === g.sy ? 'nwse-resize' : 'nesw-resize') : g.sx ? 'ew-resize' : 'ns-resize'}"
								onpointerdown={(e) => rahmenRunter(e, g)}
								onpointermove={rahmenZug}
								onpointerup={() => (zug = null)}
								onpointercancel={() => (zug = null)}
							></span>
						{/each}
					{/if}
				</div>
			</div>

			<div class="grid content-start gap-4">
				<div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label={tr('Werkzeug')}>
					{#each WERKZEUGE as w (w.id)}
						<button type="button" role="radio" aria-checked={werkzeug === w.id} disabled={!bereit} class="{CHIP} inline-flex items-center gap-1.5 {an(werkzeug === w.id)}" onclick={() => (werkzeug = w.id)}>
							<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={w.d} /></svg>{tr(w.name)}
						</button>
					{/each}
				</div>
				<p class="text-xs text-muted">{tr(TIPP[werkzeug])}</p>

				{#if werkzeug === 'hintergrund'}
					<label class="grid gap-1 text-sm">{tr('Stärke')}<input type="range" min="4" max="110" bind:value={staerke} disabled={!bereit} oninput={() => basis && freistellen()} class="accent-glow" /></label>
					<button type="button" class={BTN} disabled={!bereit} onclick={freistellen}>{tr('Hintergrund entfernen')}</button>
				{:else if werkzeug === 'stab'}
					<label class="grid gap-1 text-sm">{tr('Stärke')}<input type="range" min="4" max="110" bind:value={stabStaerke} class="accent-glow" /></label>
				{:else if werkzeug === 'radieren' || werkzeug === 'holen'}
					<label class="grid gap-1 text-sm">{tr('Pinselgröße')}<input type="range" min="1" max="25" step="0.5" bind:value={pinsel} class="accent-glow" /></label>
				{:else}
					<div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label={tr('Seitenverhältnis')}>
						{#each FORMATE as f (f.name)}<button type="button" role="radio" aria-checked={format === f.v} class="{CHIP} {an(format === f.v)}" onclick={() => waehleFormat(f.v)}>{tr(f.name)}</button>{/each}
					</div>
					<div class="grid grid-cols-2 gap-2">
						<button type="button" class={BTN} disabled={!geschnitten} onclick={() => schneide(feld)}>{tr('Zuschneiden')}</button>
						<button type="button" class={BTN} onclick={randWeg}>{tr('Rand weg')}</button>
						<button type="button" class={BTN} onclick={drehen}>{tr('Drehen')}</button>
						<button type="button" class={BTN} onclick={spiegeln}>{tr('Spiegeln')}</button>
					</div>
				{/if}

				<div class="grid grid-cols-2 gap-2">
					<button type="button" class={BTN} disabled={!schritte} onclick={zurueck}>{tr('Rückgängig')}</button>
					<button type="button" class={BTN} disabled={!schritte} onclick={neuAnfangen}>{tr('Original')}</button>
				</div>
				<div class="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={tr('Vorschau auf')}>
					{#each [{ v: 'schach', n: 'Karo' }, { v: 'dunkel', n: 'Dunkel' }, { v: 'hell', n: 'Hell' }] as const as g (g.v)}
						<button type="button" role="radio" aria-checked={grund === g.v} class="{CHIP} {an(grund === g.v)}" onclick={() => (grund = g.v)}>{tr(g.n)}</button>
					{/each}
				</div>
			</div>
		</div>

		{#if hinweis}<p class="text-sm text-muted" role="status" data-kein-echo>{hinweis}</p>{/if}
		{#if fehler}<p class="text-sm text-red-300" role="alert" data-kein-echo>{fehler}</p>{/if}
		<div class="flex flex-wrap items-end justify-between gap-3">
			<label class="grid min-w-44 flex-1 gap-1 text-sm sm:max-w-xs">{tr('Name in der Galerie')}<input type="text" maxlength="60" bind:value={name} class="{FIELD} w-full min-w-0" /></label>
			<button type="button" class={BTN_PRIMARY} disabled={!bereit || speichert} onclick={speichern}>{speichert ? tr('Speichert …') : tr('Als neues Bild speichern')}</button>
		</div>
	</div>
</dialog>

<style>
	.schach {
		background: repeating-conic-gradient(#b9bcc6 0 25%, #dfe1e7 0 50%) 0 0 / 20px 20px;
	}
	.dunkel {
		background: #131a2a;
	}
	.hell {
		background: #ffffff;
	}
	.rahmen {
		outline: 2px solid #fff;
		box-shadow: 0 0 0 9999px rgba(8, 10, 20, 0.6);
	}
	.rahmen:focus-visible {
		outline-color: var(--color-glow);
	}
	.griff {
		width: 32px;
		height: 32px;
		transform: translate(-50%, -50%);
		display: grid;
		place-items: center;
	}
	.griff::after {
		content: '';
		width: 14px;
		height: 14px;
		border-radius: 4px;
		background: #fff;
		box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.55);
	}
</style>
