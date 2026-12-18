<script lang="ts">
	// Haus als freigestellte Bleistift-Kantenzeichnung über dem Seitenhintergrund (nicht bedienbar, nur Deko)
	import { onMount } from 'svelte';
	import View3D from './View3D.svelte';
	import type { HouseModel } from './model';
	import type { BgHouse } from '#lib/types.ts';
	import { inkGain, lineInk } from './lineStyles.ts';

	let { cfg, light = false, w = 1280, h = 800 }: { cfg: BgHouse; light?: boolean; w?: number; h?: number } = $props();
	let model = $state<HouseModel | null>(null);
	onMount(() => {
		const load = () =>
			fetch('/api/house')
				.then((r) => (r.ok ? r.json() : null))
				.then((m: HouseModel | null) => {
					if (m && m.updated !== model?.updated) model = m;
				})
				.catch(() => {});
		load();
		const t = setInterval(load, 15 * 60_000);
		return () => clearInterval(t);
	});
	let opts = $derived({ mode: 'linien' as const, interactive: false, autoRotate: cfg.rotate === true, intro: false, quality: 'sparsam' as const, lineStyle: cfg.style ?? 'standard', ink: lineInk(cfg.style, !light, cfg.sat ?? 100), inkGain: inkGain(cfg.dark ?? 50) });
	// Der vordere Hügel des Himmels liegt ~74 px über der Unterkante (Sky.svelte: SVG 260 px, Kamm bei y≈186)
	const GROUND = 70;
	let boxH = $derived(Math.round(((Math.max(30, Math.min(100, cfg.size ?? 70)) / 100) * (h - GROUND))));
	// Höhe verstellbar: + nach oben, − nach unten (Haus darf unten aus dem Bild ragen)
	// Unten ↕ oben: 0 = Hügelkamm, 100 = Oberkante am oberen Bildrand, negativ = sinkt (Anteil der Kastenhöhe) aus dem Bild
	let bottom = $derived.by(() => {
		const l = Math.max(-60, Math.min(100, cfg.lift ?? 0));
		return Math.round(GROUND + (l >= 0 ? (l / 100) * Math.max(0, h - GROUND - boxH) : (l / 100) * boxH));
	});
	let boxW = $derived(Math.min(w, Math.round(boxH * 1.55)));
	// Links ↔ rechts: 0 = bündig links, 100 = bündig rechts, darüber hinaus ragt es (Anteil der Kastenbreite) seitlich hinaus
	const xPos = (x: number) => {
		const v = Math.max(-50, Math.min(150, x));
		const free = Math.max(0, w - boxW);
		return Math.round(v < 0 ? (v / 100) * boxW : v > 100 ? free + ((v - 100) / 100) * boxW : (v / 100) * free);
	};
	let left = $derived(cfg.x != null ? xPos(cfg.x) : cfg.pos === 'links' ? Math.round(w * 0.02) : cfg.pos === 'rechts' ? w - boxW - Math.round(w * 0.02) : Math.round((w - boxW) / 2));
</script>

{#if model}
	<div class="pointer-events-none absolute" style="left:{left}px;bottom:{bottom}px;width:{boxW}px;height:{boxH}px;opacity:{(cfg.opacity ?? 60) / 100}" aria-hidden="true">
		<View3D {model} {opts} />
	</div>
{/if}
