<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Fotorahmen: Fotos aus dem ViuCore-Album, Immich, Synology, Google Fotos oder OneDrive – ideal als Bildschirmschoner-Seite.
	// Ansichten: Vollbild, Karussell, Fotostapel, Collage. Standard: ganzes Bild auf unscharfem Hintergrund (nichts abgeschnitten).
	// Animationen nur über transform/opacity (flüssig auf älteren Tablets); Unschärfe nur als statischer Filter, nie backdrop-filter.
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';

	let {
		quelle = 'viucore',
		intervall = '20',
		ansicht = 'vollbild',
		einpassen = 'ganz',
		hintergrund = 'unscharf',
		effekt = 'kenburns',
		reihenfolge = 'zufall',
		uhr = 'ja',
		rahmen = 'nein'
	}: { quelle?: string; intervall?: string; ansicht?: string; einpassen?: string; hintergrund?: string; effekt?: string; reihenfolge?: string; uhr?: string; rahmen?: string } = $props();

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
	function naechsteQuelle(): string {
		if (pos >= order.length) {
			order = reihenfolge === 'zufall' ? shuffle(items.length) : [...items.keys()];
			pos = 0;
		}
		return items[order[pos++]];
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
	async function load() {
		try {
			const r = await fetch('/api/fotorahmen?quelle=' + encodeURIComponent(quelle));
			if (!r.ok) throw new Error();
			const j = (await r.json()) as { items: string[]; hinweis?: string };
			hinweis = j.hinweis ?? '';
			const changed = j.items.join('|') !== items.join('|');
			items = j.items;
			failed = false;
			if (changed) {
				order = reihenfolge === 'zufall' ? shuffle(items.length) : [...items.keys()];
				pos = 0;
				liste = [];
				vorschau = null;
				if (items.length) {
					vorbereiten();
					await weiter();
				}
			}
		} catch {
			failed = true;
		}
	}
	$effect(() => {
		void quelle;
		items = [];
		liste = [];
		load();
	});
	onMount(() => {
		const sec = Math.max(5, Number(intervall) || 20);
		const a = setInterval(weiter, sec * 1000);
		const b = setInterval(load, 10 * 60_000);
		const c = setInterval(() => (now = new Date()), 15_000);
		return () => (clearInterval(a), clearInterval(b), clearInterval(c));
	});

	let dur = $derived(Math.max(5, Number(intervall) || 20) + 2);
	let ganz = $derived(einpassen !== 'fuellen');
	let unscharf = $derived(hintergrund !== 'dunkel');
	let aktuell = $derived(liste[liste.length - 1]);
	let kante = $derived(rahmen === 'weich' ? 'weich' : rahmen === 'ja' ? 'rund' : '');
	// leichte, pro Bild feste Drehung/Versatz für den Fotostapel
	const dreh = (k: number) => ((k * 47) % 11) - 5;
	const versatz = (k: number, m: number) => (((k * m) % 7) - 3) * 0.6;
</script>

{#snippet bg(src: string)}
	{#if unscharf}<img {src} alt="" class="bg" />{/if}
{/snippet}

<div class="fr relative h-full w-full overflow-hidden {rahmen === 'ja' ? 'rounded-[22px]' : ''}">
	{#if ansicht === 'karussell'}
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
				<div class="polaroid" class:oben={b.n === aktuell?.n} style="--r:{dreh(b.n)}deg;--x:{versatz(b.n, 13)}cqw;--y:{versatz(b.n, 29)}cqh">
					<img src={b.src} alt="" class="block max-h-[62cqh] max-w-[64cqw]" />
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
		<div class="absolute inset-0 grid place-items-center p-6 text-center text-white/70">
			{failed ? tr('Fotos nicht erreichbar') : hinweis ? tr(hinweis) : quelle === 'viucore' || quelle === 'walldeck' ? tr('Noch keine Fotos – in der Verwaltung unter „Fotos“ hochladen') : tr('Keine Fotos aus dieser Quelle – in der Verwaltung unter „Fotos“ einrichten')}
		</div>
	{/if}
	{#if uhr === 'ja'}
		<div class="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[34cqh] bg-gradient-to-t from-black/55 to-transparent"></div>
		<div class="pointer-events-none absolute bottom-[4cqh] left-[3.5cqw] z-30 text-white" style="text-shadow:0 2px 18px rgba(0,0,0,.6)">
			<div class="font-mono leading-none font-medium tabular-nums" style="font-size:clamp(28px,9cqh,72px)">{now.toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' })}</div>
			<div class="mt-1 opacity-90" style="font-size:clamp(12px,2.4cqh,20px)">{now.toLocaleDateString(gebiet(), { weekday: 'long', day: 'numeric', month: 'long' })}</div>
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
		-webkit-mask-image: linear-gradient(to right, transparent, #000 7%, #000 93%, transparent), linear-gradient(to bottom, transparent, #000 7%, #000 93%, transparent);
		-webkit-mask-composite: source-in;
		mask-image: linear-gradient(to right, transparent, #000 7%, #000 93%, transparent), linear-gradient(to bottom, transparent, #000 7%, #000 93%, transparent);
		mask-composite: intersect;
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

	/* ---------- Fotostapel ---------- */
	.polaroid {
		background: #fbfaf7;
		padding: 1.6cqh 1.6cqh 6cqh;
		border-radius: 4px;
		box-shadow: 0 18px 50px rgba(0, 0, 0, 0.5);
		transform: translate(var(--x), var(--y)) rotate(var(--r));
	}
	.polaroid.oben {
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
</style>
