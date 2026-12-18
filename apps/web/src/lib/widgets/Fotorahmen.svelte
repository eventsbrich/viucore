<script lang="ts">
	import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
	// Fotorahmen: Fotos aus dem ViuCore-Album oder aus Immich, weich überblendet – ideal als Bildschirmschoner-Seite
	import { onMount } from 'svelte';

	let {
		quelle = 'viucore',
		intervall = '20',
		effekt = 'kenburns',
		reihenfolge = 'zufall',
		uhr = 'ja',
		rahmen = 'nein'
	}: { quelle?: string; intervall?: string; effekt?: string; reihenfolge?: string; uhr?: string; rahmen?: string } = $props();

	let items = $state<string[]>([]);
	let order = $state<number[]>([]);
	let pos = $state(0);
	// zwei Ebenen für die Überblendung
	let layers = $state<{ src: string; key: number }[]>([]);
	let failed = $state(false);
	let now = $state(new Date());

	const shuffle = (n: number) => {
		const a = [...Array(n).keys()];
		for (let i = a.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[a[i], a[j]] = [a[j], a[i]];
		}
		return a;
	};
	async function load() {
		try {
			const r = await fetch('/api/fotorahmen?quelle=' + encodeURIComponent(quelle));
			if (!r.ok) throw new Error();
			const j = (await r.json()) as { items: string[] };
			const changed = j.items.join('|') !== items.join('|');
			items = j.items;
			failed = false;
			if (changed) {
				order = reihenfolge === 'zufall' ? shuffle(items.length) : [...items.keys()];
				pos = 0;
				if (items.length) show();
			}
		} catch {
			failed = true;
		}
	}
	let key = 0;
	function show() {
		if (!items.length) return;
		const src = items[order[pos % order.length]];
		// vorladen, dann einblenden (kein Flackern bei langsamen Bildern)
		const img = new Image();
		img.onload = img.onerror = () => {
			layers = [...layers.slice(-1), { src, key: ++key }];
		};
		img.src = src;
	}
	function next() {
		if (!items.length) return;
		pos++;
		if (pos >= order.length && reihenfolge === 'zufall') {
			order = shuffle(items.length);
			pos = 0;
		}
		show();
	}
	$effect(() => {
		void quelle;
		items = [];
		layers = [];
		load();
	});
	onMount(() => {
		const sec = Math.max(5, Number(intervall) || 20);
		const a = setInterval(next, sec * 1000);
		const b = setInterval(load, 10 * 60_000);
		const c = setInterval(() => (now = new Date()), 15_000);
		return () => (clearInterval(a), clearInterval(b), clearInterval(c));
	});
	let dur = $derived(Math.max(5, Number(intervall) || 20) + 2);
</script>

<div class="relative h-full w-full overflow-hidden bg-black {rahmen === 'ja' ? 'rounded-[22px]' : ''}">
	{#each layers as l, i (l.key)}
		<img
			src={l.src}
			alt=""
			class="layer absolute inset-0 h-full w-full object-cover {effekt === 'kenburns' ? 'kb' : ''} {i === layers.length - 1 ? 'in' : ''}"
			style="--dur:{dur}s;--ox:{(l.key * 37) % 100}%;--oy:{(l.key * 61) % 100}%"
		/>
	{/each}
	{#if !items.length}
		<div class="absolute inset-0 grid place-items-center p-6 text-center text-white/70">
			{failed ? tr('Fotos nicht erreichbar') : quelle === 'viucore' || quelle === 'walldeck' ? tr('Noch keine Fotos – in der Verwaltung unter „Fotos“ hochladen') : tr('Keine Fotos aus dieser Quelle – in der Verwaltung unter „Fotos“ einrichten')}
		</div>
	{/if}
	{#if uhr === 'ja'}
		<div class="pointer-events-none absolute bottom-6 left-8 text-white" style="text-shadow:0 2px 18px rgba(0,0,0,.6)">
			<div class="font-mono text-[64px] leading-none font-medium tabular-nums">{now.toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' })}</div>
			<div class="mt-1 text-[18px] opacity-90">{now.toLocaleDateString(gebiet(), { weekday: 'long', day: 'numeric', month: 'long' })}</div>
		</div>
	{/if}
</div>

<style>
	.layer {
		opacity: 0;
		transition: opacity 1.6s ease;
		transform-origin: var(--ox) var(--oy);
	}
	.layer.in {
		opacity: 1;
	}
	/* langsames Heranfahren (nur transform – flüssig auch auf älteren Tablets) */
	.kb.in {
		animation: kb var(--dur) linear forwards;
	}
	@keyframes kb {
		from {
			transform: scale(1);
		}
		to {
			transform: scale(1.08);
		}
	}
</style>
