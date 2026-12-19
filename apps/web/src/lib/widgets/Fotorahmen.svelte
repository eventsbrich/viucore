<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Fotorahmen: Fotos aus dem ViuCore-Album, Immich, Synology, Google Fotos oder OneDrive – ideal als Bildschirmschoner-Seite.
	// Ansichten: Vollbild, Karussell, Fotostapel, Collage, Pinnwand. Standard: ganzes Bild auf unscharfem Hintergrund (nichts abgeschnitten).
	// Animationen nur über transform/opacity (flüssig auf älteren Tablets); Unschärfe nur als statischer Filter, nie backdrop-filter.
	import { tick, untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { useLive } from '#lib/live.svelte.ts';
	import WxIcon from './WxIcon.svelte';
	import { WX_TEXT } from './weather';

	let {
		quelle = 'viucore',
		intervall = '20',
		ansicht = 'vollbild',
		einpassen = 'ganz',
		hintergrund = 'unscharf',
		effekt = 'kenburns',
		reihenfolge = 'zufall',
		uhr = 'ja',
		rahmen = 'nein',
		wand = 'kork',
		gross = '15',
		pause = '6',
		notizen = 'ja',
		karte = 'polaroid',
		wetterEntity = '',
		weichGrad = '7'
	}: {
		quelle?: string;
		intervall?: string;
		ansicht?: string;
		einpassen?: string;
		hintergrund?: string;
		effekt?: string;
		reihenfolge?: string;
		uhr?: string;
		rahmen?: string;
		wand?: string;
		gross?: string;
		pause?: string;
		notizen?: string;
		karte?: string;
		wetterEntity?: string;
		weichGrad?: string;
	} = $props();
	// Wetter neben der Uhr (optional, weather.*-Entität)
	const live = useLive();
	let wx = $derived(wetterEntity ? live.get(wetterEntity) : undefined);
	let wxTemp = $derived(wx?.attributes.temperature as number | undefined);
	let zeigeInfo = $derived(uhr === 'ja' || !!wx);

	type Bild = { src: string; n: number };
	let items = $state<string[]>([]);
	let order: number[] = [];
	let pos = 0;
	let n = 0;
	// zuletzt gezeigte Bilder (letztes = aktuelles) und das schon geladene nächste
	let liste = $state<Bild[]>([]);
	let vorschau = $state<Bild | null>(null);
	let failed = $state(false);
	let hinweis = $state('');
	let notizText = $state<Record<string, string>>({});
	let schrift = $state('');
	let now = $state(new Date());

	const shuffle = (k: number) => {
		const a = [...Array(k).keys()];
		for (let i = a.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[a[i], a[j]] = [a[j], a[i]];
		}
		return a;
	};
	const laden = (src: string) =>
		new Promise<void>((ok) => {
			const img = new Image();
			img.onload = img.onerror = () => ok();
			img.src = src;
		});
	const warte = (ms: number) => new Promise((r) => setTimeout(r, ms));
	function naechsteQuelle(ohne: Set<string> = new Set()): string {
		for (let v = 0; v <= items.length; v++) {
			if (pos >= order.length) {
				order = reihenfolge === 'zufall' ? shuffle(items.length) : [...items.keys()];
				pos = 0;
			}
			const s = items[order[pos++]];
			if (!ohne.has(s)) return s;
		}
		return items[0];
	}
	let vorschauBereit: Promise<void> = Promise.resolve();
	function vorbereiten() {
		if (!items.length) return;
		const b = { src: naechsteQuelle(), n: ++n };
		vorschauBereit = laden(b.src).then(() => {
			vorschau = b;
		});
	}
	async function weiter() {
		if (!items.length) return;
		await vorschauBereit;
		if (!vorschau) return;
		liste = [...liste.slice(-4), vorschau];
		vorschau = null;
		vorbereiten();
	}

	// ---------- Pinnwand ----------
	const MAX_BRETT = 15;
	let brett = $state<Bild[]>([]);
	let zoom = $state<{ i: number; b: Bild; from: string; phase: 'start' | 'offen' | 'zu' } | null>(null);
	let brettEl = $state<HTMLDivElement>();
	let grossEl = $state<HTMLDivElement>();
	let karteEls = $state<HTMLElement[]>([]);
	function brettAktualisieren() {
		const k = Math.min(items.length, MAX_BRETT);
		const da = new Set(items);
		// verschwundene Fotos ersetzen, fehlende Plätze auffüllen, überzählige entfernen
		const neu = brett.filter((b) => da.has(b.src)).slice(0, k);
		const belegt = new Set(neu.map((b) => b.src));
		while (neu.length < k) {
			const s = naechsteQuelle(belegt);
			belegt.add(s);
			neu.push({ src: s, n: ++n });
		}
		brett = neu;
	}
	const dreh = (k: number) => ((k * 47) % 11) - 5;
	const versatz = (k: number, m: number) => (((k * m) % 7) - 3) * 0.6;
	// Ecke oben rechts für Hinweise (Ereignisse) freihalten: dort stehen bis zu ~3 Meldungen, 380 px breit, 20 px Rand
	const FREI_B = 420;
	const FREI_H = 250;
	let frei = $state({ w: 0, h: 0 });
	let flaeche = $state({ w: 0, h: 0 }); // Größe der Pinnwand in px (für den Platz der Uhr)
	function freiMessen() {
		if (!brettEl) return;
		const r = brettEl.getBoundingClientRect();
		if (!r.width || !r.height) return;
		if (Math.abs(flaeche.w - brettEl.offsetWidth) > 2 || Math.abs(flaeche.h - brettEl.offsetHeight) > 2) flaeche = { w: brettEl.offsetWidth, h: brettEl.offsetHeight };
		const w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, innerWidth - FREI_B)) / r.width;
		const h = Math.max(0, Math.min(r.bottom, FREI_H) - Math.max(r.top, 0)) / r.height;
		const neu = w > 0 && h > 0 ? { w: Math.min(0.6, w), h: Math.min(0.6, h) } : { w: 0, h: 0 };
		if (Math.abs(neu.w - frei.w) > 0.01 || Math.abs(neu.h - frei.h) > 0.01) frei = neu;
	}
	$effect(() => {
		const el = brettEl;
		if (!el) return;
		freiMessen();
		const ro = new ResizeObserver(freiMessen);
		ro.observe(el);
		addEventListener('resize', freiMessen);
		return () => (ro.disconnect(), removeEventListener('resize', freiMessen));
	});
	// Uhr unten links freihalten (gleiche Maße wie die Uhr-Anzeige unten im Markup)
	let uhrFrei = $derived.by(() => {
		if (!zeigeInfo || !flaeche.w || !flaeche.h) return { w: 0, h: 0 };
		const { w: W, h: H } = flaeche;
		const zeit = Math.min(72, Math.max(28, 0.09 * H));
		const datum = Math.min(20, Math.max(12, 0.024 * H));
		const breite = 0.035 * W + Math.max((uhr === 'ja' ? zeit * 3.1 : 0) + (wx ? zeit * 2.3 : 0), datum * 16) + 24;
		const hoehe = 0.04 * H + zeit + datum * 1.6 + 24;
		return { w: Math.min(0.5, breite / W), h: Math.min(0.5, hoehe / H) };
	});
	const spalten = (m: number) => (m <= 3 ? m : m <= 6 ? 3 : m <= 8 ? 4 : 5);
	/** Plätze im lockeren Raster; Zellen in der freien Ecke bleiben leer, sonst letzte Reihe mittig */
	let plaetze = $derived.by(() => {
		const k = brett.length;
		if (!k) return [] as { x: number; y: number; w: string }[];
		const zellenVon = (cols: number, rows: number) => {
			const z: { c: number; r: number }[] = [];
			for (let r = 0; r < rows; r++)
				for (let c = 0; c < cols; c++) {
					const imFrei = frei.w > 0 && (c + 1) / cols > 1 - frei.w + 0.02 && r / rows < frei.h - 0.02;
					const imUhr = uhrFrei.w > 0 && c / cols < uhrFrei.w - 0.02 && (r + 1) / rows > 1 - uhrFrei.h + 0.02;
					if (!imFrei && !imUhr) z.push({ c, r });
				}
			return z;
		};
		let cols = spalten(k);
		let rows = Math.ceil(k / cols);
		let zellen = zellenVon(cols, rows);
		if (frei.w || uhrFrei.w) {
			// Raster mit möglichst wenig leeren Zellen und querformatigen Zellen (Fotos sind 4:3) suchen
			const seite = (flaeche.w || 1280) / (flaeche.h || 800);
			let best = Infinity;
			for (let c = 2; c <= 6; c++)
				for (let r = 1; r <= 4; r++) {
					const z = zellenVon(c, r);
					if (z.length < k) continue;
					const form = Math.abs(Math.log(((seite / c) * r) / 1.35));
					const wert = (z.length - k) * 0.6 + form * 2 + (c * r) * 0.05;
					if (wert < best) [best, cols, rows, zellen] = [wert, c, r, z];
				}
		}
		const w = `min(${(76 / cols).toFixed(2)}cqw, ${(72 / rows / 1.1).toFixed(2)}cqh)`;
		// überzählige Zellen nahe der freien Ecken leer lassen – so wirkt der Freiraum natürlich, die Mitte bleibt gefüllt
		const ecken = [...(frei.w ? [[1, 0]] : []), ...(uhrFrei.w ? [[0, 1]] : [])];
		const abstand = ({ c, r }: { c: number; r: number }) => Math.min(...ecken.map(([x, y]) => Math.hypot(((c + 0.5) / cols - x) * 1.6, (r + 0.5) / rows - y)));
		const wahl = !ecken.length || zellen.length === k ? zellen.slice(0, k) : [...zellen].sort((p, q) => abstand(q) - abstand(p)).slice(0, k).sort((p, q) => p.r - q.r || p.c - q.c);
		return wahl.map(({ c, r }) => {
			// ohne freie Ecke: letzte, unvollständige Reihe mittig
			const inReihe = !ecken.length && r === rows - 1 ? k - r * cols : cols;
			return { x: ((c + 0.5 + (cols - inReihe) / 2) / cols) * 100, y: ((r + 0.5) / rows) * 100, w };
		});
	});
	/** Platz einer Karte mit kleinem Zufallsversatz und Drehung */
	function platz(i: number, _k: number, nr: number) {
		const p = plaetze[i] ?? { x: 50, y: 50, w: '20cqw' };
		return { x: p.x + (((nr * 17) % 9) - 4) * 0.55, y: p.y + (((nr * 23) % 9) - 4) * 0.7, w: p.w, r: ((nr * 29) % 13) - 6, rx: (((nr * 13) % 7) - 3) * 1.6, ry: (((nr * 19) % 7) - 3) * 2 };
	}
	let letzte = -1;
	async function zyklus(lebt: () => boolean) {
		while (lebt()) {
			await warte(Math.max(3, Number(pause) || 6) * 1000);
			if (!lebt() || !brett.length || !brettEl) continue;
			let i = Math.floor(Math.random() * brett.length);
			if (brett.length > 1 && i === letzte) i = (i + 1) % brett.length;
			letzte = i;
			const b = brett[i];
			await laden(b.src);
			const el = karteEls[i];
			if (!lebt() || !el || brett[i] !== b) continue;
			zoom = { i, b, from: 'scale(0.2)', phase: 'start' };
			await tick();
			if (!grossEl || !brettEl) continue;
			// FLIP: große Karte startet genau auf der kleinen und fliegt in die Mitte
			const br = brettEl.getBoundingClientRect();
			const mr = (grossEl.parentElement ?? brettEl).getBoundingClientRect(); // Mitte, in die die Karte fliegt
			const cr = el.getBoundingClientRect();
			const skal = br.width / brettEl.offsetWidth || 1;
			const dx = (cr.left + cr.width / 2 - (mr.left + mr.width / 2)) / skal;
			const dy = (cr.top + cr.height / 2 - (mr.top + mr.height / 2)) / skal;
			zoom.from = `translate(${dx}px, ${dy}px) rotate(${platz(i, brett.length, b.n).r}deg) scale(${el.offsetWidth / Math.max(1, grossEl.offsetWidth)})`;
			await tick();
			void grossEl.offsetWidth; // Startzustand übernehmen, bevor die Bewegung beginnt
			await new Promise((r) => requestAnimationFrame(() => r(null)));
			zoom.phase = 'offen';
			await warte(Math.max(5, Number(gross) || 15) * 1000);
			if (!zoom) continue;
			zoom.phase = 'zu';
			await warte(950);
			// mehr Fotos als Plätze → diese Karte bekommt ein neues Foto
			if (items.length > brett.length && brett[i] === b) {
				const s = naechsteQuelle(new Set(brett.map((x) => x.src)));
				brett[i] = { src: s, n: ++n };
			}
			zoom = null;
		}
	}

	async function load() {
		try {
			const mitSchrift = ansicht === 'pinnwand' || ansicht === 'stapel';
			const r = await fetch('/api/fotorahmen?quelle=' + encodeURIComponent(quelle) + (mitSchrift ? '&schrift=1' : ''));
			if (!r.ok) throw new Error();
			const j = (await r.json()) as { items: string[]; hinweis?: string; notizen?: Record<string, string>; schrift?: string };
			hinweis = j.hinweis ?? '';
			notizText = j.notizen ?? {};
			schrift = j.schrift ?? '';
			const changed = j.items.join('|') !== items.join('|');
			items = j.items;
			failed = false;
			if (changed) {
				order = reihenfolge === 'zufall' ? shuffle(items.length) : [...items.keys()];
				pos = 0;
				brettAktualisieren();
				// laufende Anzeige nicht hart abbrechen – nur beim ersten Laden neu beginnen
				if (!liste.length || !items.includes(liste[liste.length - 1].src)) {
					liste = [];
					vorschau = null;
					if (items.length) {
						vorbereiten();
						await weiter();
					}
				}
			}
		} catch {
			failed = true;
		}
	}
	$effect(() => {
		void quelle;
		untrack(() => {
			items = [];
			liste = [];
			brett = [];
			load();
		});
	});
	// Takt je nach Ansicht; neue Fotos alle 5 Minuten
	$effect(() => {
		const a = ansicht;
		const sec = Math.max(5, Number(intervall) || 20);
		let lebt = true;
		let t: ReturnType<typeof setInterval> | undefined;
		untrack(() => {
			if (a === 'pinnwand') void zyklus(() => lebt);
			else t = setInterval(weiter, sec * 1000);
		});
		return () => {
			lebt = false;
			clearInterval(t);
			zoom = null;
		};
	});
	$effect(() => {
		const b = setInterval(load, 5 * 60_000);
		const c = setInterval(() => (now = new Date()), 15_000);
		return () => (clearInterval(b), clearInterval(c));
	});

	let dur = $derived(Math.max(5, Number(intervall) || 20) + 2);
	let ganz = $derived(einpassen !== 'fuellen');
	let unscharf = $derived(hintergrund !== 'dunkel');
	let aktuell = $derived(liste[liste.length - 1]);
	let kante = $derived(rahmen === 'weich' ? 'weich' : rahmen === 'ja' ? 'rund' : '');
	const notiz = (src: string) => (notizen === 'ja' ? (notizText[src] ?? '') : '');
</script>

<svelte:head>
	{#if schrift}<link rel="stylesheet" href={schrift} />{/if}
</svelte:head>

{#snippet bg(src: string)}
	{#if unscharf}<img {src} alt="" class="bg" />{/if}
{/snippet}

<div class="fr relative h-full w-full overflow-hidden {rahmen === 'ja' && ansicht !== 'pinnwand' ? 'rounded-[22px]' : ''}" class:durchsichtig={ansicht === 'pinnwand' && wand === 'transparent'} style="--wg:{Math.min(30, Math.max(1, Number(weichGrad) || 7))}%">
	{#if ansicht === 'pinnwand'}
		<div class="brett wand-{wand} absolute inset-0" bind:this={brettEl}>
			{#if wand !== 'transparent'}<div class="licht pointer-events-none absolute inset-0"></div>{/if}
			{#each brett as b, i (b.n)}
				{@const p = platz(i, brett.length, b.n)}
				{@const klein = b.src + (b.src.includes('?') ? '&' : '?') + 'klein=1'}
				<div bind:this={karteEls[i]} class="pin-karte" class:weg={zoom?.i === i} style="left:{p.x}%;top:{p.y}%;width:{p.w};--r:{p.r}deg;--rx:{p.rx}deg;--ry:{p.ry}deg">
					<div class="foto3d {karte === 'foto' ? 'abzug' : 'polaroid klein'}">
						<img src={klein} alt="" class="block aspect-[4/3] w-full object-cover" />
						{#if karte !== 'foto'}<p class="hand">{notiz(b.src)}</p>{/if}
					</div>
					<!-- Klebefilm: oben mittig, an beiden oberen Ecken oder diagonal -->
					{#if b.n % 3 === 0}
						<span class="tape t-mitte" style="--tr:{((b.n * 7) % 9) - 4}deg"><i></i></span>
					{:else if b.n % 3 === 1}
						<span class="tape t-ol"><i></i></span><span class="tape t-or"><i></i></span>
					{:else}
						<span class="tape t-ol"><i></i></span><span class="tape t-ur"><i></i></span>
					{/if}
				</div>
			{/each}
			{#if wand === 'kork'}<div class="holz pointer-events-none absolute inset-0"></div>{/if}
		</div>
		{#if zoom}
			<div class="pointer-events-none absolute inset-0 z-40 bg-black/55 transition-opacity duration-700" style="opacity:{zoom.phase === 'offen' ? 1 : 0}"></div>
			<!-- großes Foto links neben der freien Ecke, damit Hinweise oben rechts lesbar bleiben -->
			<div class="pointer-events-none absolute inset-0 z-50 grid place-items-center" style="right:{frei.w * 100}%">
				<div bind:this={grossEl} class="gross-karte {karte === 'foto' ? 'nur-foto' : 'polaroid'} {karte !== 'foto' && rahmen === 'weich' ? 'weich' : ''}" style="transform:{zoom.phase === 'offen' ? 'rotate(-1.5deg)' : zoom.from};transition:{zoom.phase === 'start' ? 'none' : 'transform .95s cubic-bezier(.2,.8,.2,1)'}">
					<img src={zoom.b.src} alt="" class="block max-h-[68cqh] {karte === 'foto' && rahmen === 'weich' ? 'weich' : ''} {rahmen === 'ja' ? 'rund' : ''}" style="max-width:{((1 - frei.w) * (frei.w ? 88 : 80)).toFixed(1)}cqw" />
					{#if karte !== 'foto' || notiz(zoom.b.src)}<p class="hand">{notiz(zoom.b.src)}</p>{/if}
				</div>
			</div>
		{/if}
	{:else if ansicht === 'karussell'}
		{#if aktuell}
			{#key aktuell.n}<div class="absolute inset-0" transition:fade={{ duration: 1400 }}>{@render bg(aktuell.src)}</div>{/key}
		{/if}
		{#each [...liste.slice(-3), ...(vorschau ? [vorschau] : [])] as b (b.n)}
			{@const s = b.n - (aktuell?.n ?? 0)}
			<div class="karte absolute inset-0 grid place-items-center" style="--s:{s};z-index:{10 - Math.abs(s)};opacity:{s === 0 ? 1 : Math.abs(s) === 1 ? 0.5 : 0}" transition:fade={{ duration: 900 }}>
				<img src={b.src} alt="" class="max-h-[76cqh] max-w-[54cqw] rounded-[18px] shadow-[0_24px_60px_rgba(0,0,0,.55)]" />
			</div>
		{/each}
	{:else if ansicht === 'stapel'}
		{#if aktuell}
			{#key aktuell.n}<div class="absolute inset-0" transition:fade={{ duration: 1400 }}>{@render bg(aktuell.src)}</div>{/key}
		{/if}
		{#each liste.slice(-4) as b, i (b.n)}
			<div class="absolute inset-0 grid place-items-center" style="z-index:{i + 1}" out:fade={{ duration: 800 }}>
				<div class="polaroid stapel" class:oben={b.n === aktuell?.n} style="--r:{dreh(b.n)}deg;--x:{versatz(b.n, 13)}cqw;--y:{versatz(b.n, 29)}cqh">
					<img src={b.src} alt="" class="block max-h-[62cqh] max-w-[64cqw]" />
					<p class="hand">{notiz(b.src)}</p>
				</div>
			</div>
		{/each}
	{:else if ansicht === 'collage'}
		{@const drei = liste.slice(-3).reverse()}
		<div class="absolute inset-0 grid grid-cols-[2fr_1fr] grid-rows-2 gap-[1.4cqw] p-[1.4cqw]">
			{#each [0, 1, 2] as t (t)}
				<div class="relative overflow-hidden rounded-[18px] bg-white/5 {t === 0 ? 'row-span-2' : ''}">
					{#if drei[t]}
						{#key drei[t].n}
							<div class="absolute inset-0" transition:fade={{ duration: 1200 }}>
								{#if ganz}
									{@render bg(drei[t].src)}
									<div class="absolute inset-0 grid place-items-center"><img src={drei[t].src} alt="" class="max-h-full max-w-full" /></div>
								{:else}
									<img src={drei[t].src} alt="" class="absolute inset-0 h-full w-full object-cover" />
								{/if}
							</div>
						{/key}
					{/if}
				</div>
			{/each}
		</div>
	{:else}
		<!-- Vollbild: altes Bild blendet aus, neues ein -->
		{#each liste.slice(-2) as b (b.n)}
			<div class="layer absolute inset-0 {b.n === aktuell?.n ? 'in' : ''} eff-{effekt}" style="--dur:{dur}s;--ox:{(b.n * 37) % 100}%;--oy:{(b.n * 61) % 100}%">
				{#if ganz}
					{@render bg(b.src)}
					<div class="absolute inset-0 grid place-items-center {kante ? 'p-[3cqh]' : ''}">
						<img src={b.src} alt="" class="foto max-h-full max-w-full {kante}" />
					</div>
				{:else}
					<img src={b.src} alt="" class="foto absolute inset-0 h-full w-full object-cover {kante === 'weich' ? 'weich' : ''}" />
				{/if}
			</div>
		{/each}
	{/if}

	{#if !items.length}
		<div class="absolute inset-0 z-10 grid place-items-center p-6 text-center {ansicht === 'pinnwand' && wand === 'hell' ? 'text-black/60' : 'text-white/70'}">
			{failed ? tr('Fotos nicht erreichbar') : hinweis ? tr(hinweis) : quelle === 'viucore' || quelle === 'walldeck' ? tr('Noch keine Fotos – in der Verwaltung unter „Fotos“ hochladen') : tr('Keine Fotos aus dieser Quelle – in der Verwaltung unter „Fotos“ einrichten')}
		</div>
	{/if}
	{#if zeigeInfo}
		{#if ansicht !== 'pinnwand'}<div class="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[34cqh] bg-gradient-to-t from-black/55 to-transparent"></div>{/if}
		<div class="pointer-events-none absolute bottom-[4cqh] left-[3.5cqw] z-30 text-white" style="text-shadow:0 2px 18px rgba(0,0,0,.6)">
			<div class="flex items-center gap-[2.2cqh]">
				{#if uhr === 'ja'}<div class="font-mono leading-none font-medium tabular-nums" style="font-size:clamp(28px,9cqh,72px)">{now.toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' })}</div>{/if}
				{#if wx}
					<div class="flex items-center gap-[1cqh] {uhr === 'ja' ? 'border-l border-white/30 pl-[2.2cqh]' : ''}" style="filter:drop-shadow(0 2px 10px rgba(0,0,0,.5))">
						<WxIcon condition={wx.state} size={Math.round(Math.min(56, Math.max(24, 0.068 * (flaeche.h || 800))))} />
						<span class="leading-none font-light" style="font-size:clamp(22px,6.6cqh,54px)">{wxTemp == null || isNaN(wxTemp) ? '–' : String(Math.round(wxTemp)).replace('-', '−')}°</span>
					</div>
				{/if}
			</div>
			<div class="mt-1 opacity-90" style="font-size:clamp(12px,2.4cqh,20px)">
				{#if uhr === 'ja'}{now.toLocaleDateString(gebiet(), { weekday: 'long', day: 'numeric', month: 'long' })}{/if}{#if wx}{uhr === 'ja' ? ' · ' : ''}{tr(WX_TEXT[wx.state] ?? wx.state)}{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.fr {
		container-type: size;
		background: radial-gradient(120% 90% at 50% 40%, #1d2230, #07080c);
	}
	/* unscharfer Hintergrund aus demselben Foto – statischer Filter, einmal gerechnet */
	.bg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		filter: blur(36px) brightness(0.55) saturate(1.2);
		transform: scale(1.2);
		will-change: transform;
	}
	.rund {
		border-radius: 18px;
		box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
	}
	/* weiche Kanten: Bildrand läuft sanft in den Hintergrund aus */
	.weich {
		-webkit-mask-image: linear-gradient(to right, transparent, #000 var(--wg, 7%), #000 calc(100% - var(--wg, 7%)), transparent), linear-gradient(to bottom, transparent, #000 var(--wg, 7%), #000 calc(100% - var(--wg, 7%)), transparent);
		-webkit-mask-composite: source-in;
		mask-image: linear-gradient(to right, transparent, #000 var(--wg, 7%), #000 calc(100% - var(--wg, 7%)), transparent), linear-gradient(to bottom, transparent, #000 var(--wg, 7%), #000 calc(100% - var(--wg, 7%)), transparent);
		mask-composite: intersect;
	}
	.hand {
		font-family: 'Caveat', 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive;
		color: #2b2a33;
		text-align: center;
		line-height: 1.1;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* ---------- Vollbild ---------- */
	.layer {
		opacity: 0;
		transition: opacity 1.6s ease;
	}
	.layer.in {
		opacity: 1;
	}
	.layer .foto {
		transform-origin: var(--ox) var(--oy);
	}
	.eff-kenburns.in .foto {
		animation: kb var(--dur) linear forwards;
	}
	.eff-zoom.in .foto {
		animation: zoom 1.8s cubic-bezier(0.2, 0.7, 0.2, 1) both;
	}
	.eff-gleiten.in .foto {
		animation: gleiten 1.4s cubic-bezier(0.2, 0.7, 0.2, 1) both;
	}
	@keyframes kb {
		from {
			transform: scale(1);
		}
		to {
			transform: scale(1.07);
		}
	}
	@keyframes zoom {
		from {
			transform: scale(1.12);
		}
		to {
			transform: scale(1);
		}
	}
	@keyframes gleiten {
		from {
			transform: translateX(8%);
		}
		to {
			transform: translateX(0);
		}
	}

	/* ---------- Karussell ---------- */
	.karte {
		transform: translateX(calc(var(--s) * 42%)) scale(calc(1 - min(1, max(var(--s), -1 * var(--s))) * 0.3));
		transition:
			transform 1.2s cubic-bezier(0.3, 0.7, 0.2, 1),
			opacity 1.2s ease;
	}

	/* ---------- Polaroid (Stapel, Pinnwand) ---------- */
	.polaroid {
		position: relative;
		background: #fbfaf7;
		border-radius: 3px;
		box-shadow: 0 18px 50px rgba(0, 0, 0, 0.5);
	}
	.stapel {
		padding: 1.6cqh 1.6cqh 6cqh;
		transform: translate(var(--x), var(--y)) rotate(var(--r));
	}
	.stapel .hand {
		position: absolute;
		inset: auto 1.6cqh 1.2cqh;
		font-size: 3.6cqh;
	}
	.stapel.oben {
		animation: ablegen 1.3s cubic-bezier(0.2, 0.8, 0.2, 1) both;
	}
	@keyframes ablegen {
		from {
			opacity: 0;
			transform: translate(var(--x), calc(var(--y) - 6cqh)) rotate(calc(var(--r) + 10deg)) scale(1.18);
		}
		to {
			opacity: 1;
			transform: translate(var(--x), var(--y)) rotate(var(--r)) scale(1);
		}
	}

	/* ---------- Pinnwand ---------- */
	/* fotorealistische Oberflächen: Rauschtexturen als statische SVG-Kacheln (einmal gerechnet, keine Animation) */
	.brett.wand-kork {
		background-color: #b58552;
		background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='a'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' seed='4' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .27 0 0 0 0 .15 0 0 0 0 .06 1.9 0 0 0 -.78'/></filter><filter id='b'><feTurbulence type='fractalNoise' baseFrequency='.7' numOctaves='2' seed='9' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 .9 0 0 0 0 .72 0 0 1.8 0 -.95'/></filter><rect width='100%' height='100%' filter='url(%23a)'/><rect width='100%' height='100%' filter='url(%23b)'/></svg>"), url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='520' height='520'><filter id='c'><feTurbulence type='fractalNoise' baseFrequency='.012' numOctaves='3' seed='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .35 0 0 0 0 .2 0 0 0 0 .08 0 0 0 .9 -.25'/></filter><rect width='100%' height='100%' filter='url(%23c)'/></svg>");
		background-size:
			240px 240px,
			520px 520px;
	}
	/* Holzrahmen mit Maserung und Schattenkante auf den Kork */
	.holz {
		border: 2.4cqh solid #6a4424;
		border-image: repeating-linear-gradient(92deg, #5c391c 0 2px, #74492a 2px 6px, #6a4424 6px 9px, #82552f 9px 11px, #613d20 11px 15px) 24;
		box-shadow:
			inset 0.5cqh 0.8cqh 1.6cqh rgba(0, 0, 0, 0.55),
			inset 0 0 0 1px rgba(0, 0, 0, 0.6);
		z-index: 35;
	}
	.holz::after {
		content: '';
		position: absolute;
		inset: -2.4cqh;
		box-shadow:
			inset 0.35cqh 0.35cqh 0 rgba(255, 220, 170, 0.22),
			inset -0.35cqh -0.35cqh 0 rgba(0, 0, 0, 0.4);
	}
	/* Licht von oben links, Ränder dunkler */
	.licht {
		background:
			radial-gradient(110% 85% at 22% 12%, rgba(255, 244, 222, 0.22), transparent 55%),
			radial-gradient(140% 110% at 50% 45%, transparent 58%, rgba(20, 10, 2, 0.42));
	}
	/* durchsichtig: Seitenhintergrund bleibt sichtbar, nur die Fotos liegen darauf */
	.fr.durchsichtig {
		background: none;
	}
	.brett.wand-hell {
		background-color: #e9e4da;
		background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='l'><feTurbulence type='fractalNoise' baseFrequency='.9 .06' numOctaves='2' seed='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .3 0 0 0 0 .27 0 0 0 0 .22 0 0 0 .55 -.18'/></filter><filter id='m'><feTurbulence type='fractalNoise' baseFrequency='.06 .9' numOctaves='2' seed='5' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .3 0 0 0 0 .27 0 0 0 0 .22 0 0 0 .5 -.18'/></filter><rect width='100%' height='100%' filter='url(%23l)'/><rect width='100%' height='100%' filter='url(%23m)'/></svg>");
		background-size: 200px 200px;
	}
	.brett.wand-dunkel {
		background-color: #2a2e38;
		background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='f'><feTurbulence type='fractalNoise' baseFrequency='1.2' numOctaves='3' seed='8' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .55 0 0 0 0 .58 0 0 0 0 .65 0 0 0 .7 -.22'/></filter><rect width='100%' height='100%' filter='url(%23f)'/></svg>");
		background-size: 220px 220px;
	}
	.pin-karte {
		position: absolute;
		transform: translate(-50%, -50%) rotate(var(--r)) perspective(1100px) rotateX(var(--rx)) rotateY(var(--ry));
		transition: opacity 0.25s;
		animation: anpinnen 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
	}
	.pin-karte.weg {
		opacity: 0;
	}
	@keyframes anpinnen {
		from {
			opacity: 0;
			transform: translate(-50%, -58%) rotate(calc(var(--r) + 8deg)) perspective(1100px) rotateX(var(--rx)) rotateY(var(--ry)) scale(1.12);
		}
		to {
			opacity: 1;
			transform: translate(-50%, -50%) rotate(var(--r)) perspective(1100px) rotateX(var(--rx)) rotateY(var(--ry)) scale(1);
		}
	}
	/* 3D-Optik: Schatten nach unten rechts (Licht von oben links), Glanz und leicht abstehende Ecke */
	.foto3d {
		position: relative;
		box-shadow:
			0 1px 1px rgba(0, 0, 0, 0.35),
			0.5cqh 1cqh 1.4cqh rgba(0, 0, 0, 0.32),
			1.2cqh 2.4cqh 3.2cqh rgba(0, 0, 0, 0.22);
	}
	.foto3d::after {
		content: '';
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: linear-gradient(128deg, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0.04) 38%, transparent 55%, rgba(0, 0, 0, 0.1));
	}
	.foto3d::before {
		content: '';
		position: absolute;
		right: 4%;
		bottom: 3%;
		width: 42%;
		height: 14%;
		z-index: -1;
		transform: rotate(4deg) skewX(12deg);
		box-shadow: 0.8cqh 1.6cqh 1.6cqh rgba(0, 0, 0, 0.42);
	}
	.foto3d.abzug {
		border-radius: 1px;
		background: #fff;
		padding: 1.2%;
	}
	.polaroid.klein {
		padding: 5% 5% 0;
	}
	/* bis zu zwei Zeilen Notiz unter der kleinen Karte */
	.polaroid.klein .hand {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		white-space: normal;
		height: 2.5em;
		padding: 0.1em 0.2em 0;
		line-height: 1.12;
		font-size: clamp(11px, 2.2cqh, 24px);
	}
	/* Klebefilm: halbdurchsichtig, matt glänzend, gezackte Abrisskanten */
	.tape {
		position: absolute;
		width: 32%;
		height: 3.8cqh;
		z-index: 2;
		filter: drop-shadow(0 0.25cqh 0.35cqh rgba(0, 0, 0, 0.22));
	}
	.tape i {
		position: absolute;
		inset: 0;
		background:
			linear-gradient(180deg, rgba(255, 255, 255, 0.42), rgba(255, 255, 255, 0.1) 45%, rgba(255, 255, 255, 0.22)),
			rgba(236, 230, 212, 0.46);
		clip-path: polygon(0 0, 100% 0, 97% 14%, 100% 28%, 97% 42%, 100% 57%, 97% 71%, 100% 86%, 97% 100%, 0 100%, 3% 86%, 0 71%, 3% 57%, 0 42%, 3% 28%, 0 14%);
	}
	.t-mitte {
		top: -1.7cqh;
		left: 50%;
		width: 38%;
		transform: translateX(-50%) rotate(var(--tr));
	}
	.t-ol {
		top: 0.2cqh;
		left: -6%;
		transform: rotate(-40deg);
	}
	.t-or {
		top: 0.2cqh;
		right: -6%;
		transform: rotate(40deg);
	}
	.t-ur {
		bottom: 0.2cqh;
		right: -6%;
		transform: rotate(-40deg);
	}
	/* nur das Foto, ohne Polaroid-Rahmen – wie ein angepinnter Abzug */
	.gross-karte.nur-foto {
		padding: 0;
		background: none;
		box-shadow: none;
	}
	.gross-karte.nur-foto img {
		border-radius: 3px;
		box-shadow: 0 30px 80px rgba(0, 0, 0, 0.6);
	}
	.gross-karte.nur-foto .hand {
		color: #fff;
		text-shadow: 0 2px 12px rgba(0, 0, 0, 0.8);
	}
	.gross-karte.weich,
	.gross-karte .weich {
		box-shadow: none;
	}
	.gross-karte {
		padding: 2cqh 2cqh 0;
		will-change: transform;
		box-shadow: 0 30px 80px rgba(0, 0, 0, 0.6);
	}
	.gross-karte .hand {
		height: 9cqh;
		line-height: 9cqh;
		font-size: 5.4cqh;
		max-width: 80cqw;
	}
</style>
