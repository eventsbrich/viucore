<script lang="ts">
	// Horizont als Bleistiftzeichnung (zur Hauszeichnung im Hintergrund passend).
	// Ein Rundum-Panorama: dreht die Kamera um das Haus, wandert der Horizont mit (ferne Hügel langsamer als der Vordergrund).
	// Jede Ebene ist ein 2× bildschirmbreiter Streifen, der per CSS verschoben und nur selten neu gezeichnet wird.
	import { onMount, tick, untrack } from 'svelte';
	import { bgView } from '#lib/house/bgView.ts';

	let { width = 1280, ink = '#ffffff', opacity = 55, gain = 1 }: { width?: number; ink?: string; opacity?: number; gain?: number } = $props();

	const H = 260; // Höhe des Streifens (wie die alten Hügel)
	const STEP = 10;
	type Layer = {
		period: number; // Panorama-Breite in px für eine volle Umdrehung
		speed: number; // Parallaxe
		base: number; // Kammhöhe (y im Streifen)
		amp: number;
		waves: [number, number, number][]; // [Frequenz, Anteil, Phase]
		seed: number;
		weight: number; // Strichstärke-Faktor (fern = zarter)
		fill: number;
		hatch: number;
		furrows: number[]; // Ackerfurchen unter dem Kamm (Abstand in px)
	};
	const round = (v: number) => Math.round(v / STEP) * STEP;
	let layers = $derived<Layer[]>([
		{ period: round(width * 4), speed: 1, base: 118, amp: 28, waves: [[2, 0.5, 0.3], [3, 0.3, 1.9], [5, 0.25, 4.1], [9, 0.12, 2.2], [14, 0.06, 0.7]], seed: 3, weight: 0.6, fill: 0.04, hatch: 0.16, furrows: [] },
		{ period: round(width * 6), speed: 1.5, base: 186, amp: 14, waves: [[2, 0.45, 2.4], [4, 0.35, 0.2], [7, 0.2, 3.3], [11, 0.1, 5.1], [17, 0.05, 1.4]], seed: 11, weight: 1, fill: 0.07, hatch: 0.3, furrows: [24, 46] }
	]);

	const hash = (n: number, seed: number) => {
		const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
		return x - Math.floor(x);
	};
	const crest = (L: Layer, x: number) => {
		let y = 0;
		for (const [k, a, ph] of L.waves) y += a * Math.sin((2 * Math.PI * k * x) / L.period + ph);
		return L.base - y * L.amp;
	};
	const f1 = (v: number) => Math.round(v * 10) / 10;

	/** Zeichnet den Ausschnitt [start, start + 2·Breite) des Panoramas */
	function draw(L: Layer, start: number) {
		const n = L.period / STEP;
		const i0 = Math.round(start / STEP);
		const i1 = i0 + Math.ceil((2 * width) / STEP) + 1;
		const gi = (i: number) => ((i % n) + n) % n;
		const at = (i: number) => (i * STEP) % L.period;
		const sx = (i: number) => i * STEP - start;
		// drei Strichlagen wie beim Haus: kräftig, mittel, zart – zarte Lagen setzen ab und zu ab
		const strokes = [
			{ dy: 0, jit: 0.5, op: 0.75, gap: 0 },
			{ dy: 1.4, jit: 1.1, op: 0.38, gap: 0.22 },
			{ dy: -1, jit: 1.8, op: 0.2, gap: 0.35 }
		].map((st, si) => {
			let d = '';
			let pen = false;
			for (let i = i0; i <= i1; i++) {
				const g = gi(i);
				const lift = st.gap > 0 && hash(Math.floor(g / 9) + si * 1000, L.seed) < st.gap;
				if (lift) {
					pen = false;
					continue;
				}
				const y = crest(L, at(i)) + st.dy + (hash(g + si * 7919, L.seed) - 0.5) * 2 * st.jit;
				d += `${pen ? 'L' : 'M'}${f1(sx(i))} ${f1(y)}`;
				pen = true;
			}
			return { d, op: st.op };
		});
		// Fläche unter dem Kamm, kaum sichtbar
		let fill = `M${f1(sx(i0))} ${H}`;
		for (let i = i0; i <= i1; i++) fill += `L${f1(sx(i))} ${f1(crest(L, at(i)))}`;
		fill += `L${f1(sx(i1))} ${H}Z`;
		// Schraffur: kurze schräge Striche in Gruppen unter dem Kamm
		let hatch = '';
		for (let i = i0; i <= i1; i++) {
			const g = gi(i);
			const x = at(i);
			const cl = Math.sin((2 * Math.PI * 13 * x) / L.period + L.seed) + Math.sin((2 * Math.PI * 29 * x) / L.period + 1.7 * L.seed);
			if (cl < 0.7 || hash(g + 31, L.seed) < 0.35) continue;
			const r = hash(g + 77, L.seed);
			const y = crest(L, x) + 4 + r * 5;
			const len = 6 + r * 9;
			hatch += `M${f1(sx(i) + r * 4)} ${f1(y)}l${f1(-len * 0.55)} ${f1(len)}`;
		}
		// Furchen: lockere, unterbrochene Linien parallel zum Kamm
		let furrow = '';
		for (const [fi, off] of L.furrows.entries()) {
			let pen = false;
			for (let i = i0; i <= i1; i += 2) {
				const g = gi(i);
				if (hash(Math.floor(g / 14) + fi * 500, L.seed) < 0.45) {
					pen = false;
					continue;
				}
				const y = crest(L, at(i)) + off + (hash(g + fi * 13, L.seed) - 0.5) * 1.6;
				furrow += `${pen ? 'L' : 'M'}${f1(sx(i))} ${f1(Math.min(H - 2, y))}`;
				pen = true;
			}
		}
		return { strokes, fill, hatch, furrow };
	}

	type View = { start: number; art: ReturnType<typeof draw> };
	let views = $state<View[]>([]);
	let els: SVGSVGElement[] = $state([]);
	let yaw = 0;

	function apply() {
		const ls = layers;
		const next = [...views];
		let changed = next.length !== ls.length;
		ls.forEach((L, k) => {
			// Panorama-Position am linken Bildrand; positive Drehung schiebt den Horizont nach rechts
			const left = (-yaw * L.speed * L.period) / (2 * Math.PI);
			let v = next[k];
			if (!v || left < v.start || left + width > v.start + 2 * width) {
				const start = Math.floor((left - width / 2) / STEP) * STEP;
				v = next[k] = { start, art: draw(L, start) };
				changed = true;
			}
		});
		if (changed) {
			views = next;
			tick().then(place);
		} else place();
	}
	function place() {
		layers.forEach((L, k) => {
			const el = els[k];
			const v = views[k];
			if (el && v) el.style.transform = `translate3d(${(v.start + (yaw * L.speed * L.period) / (2 * Math.PI)).toFixed(1)}px,0,0)`;
		});
	}

	$effect(() => {
		void layers;
		untrack(() => {
			views = [];
			apply();
		});
	});
	onMount(() =>
		bgView.on((v) => {
			yaw = v;
			apply();
		})
	);
</script>

<div class="pointer-events-none absolute bottom-0 left-0 overflow-hidden" style="width:{width}px;height:{H}px;opacity:{Math.max(0.5, Math.min(1, opacity / 100 + 0.4))}" aria-hidden="true">
	{#each views as v, k (k)}
		{@const L = layers[k]}
		<svg bind:this={els[k]} class="absolute top-0 left-0" width={width * 2} height={H} style="will-change:transform" fill="none" stroke={ink} stroke-linecap="round" stroke-linejoin="round">
			<path d={v.art.fill} fill={ink} fill-opacity={L.fill} stroke="none" />
			<path d={v.art.furrow} stroke-width={0.9 * L.weight} stroke-opacity={Math.min(1, 0.22 * gain)} />
			<path d={v.art.hatch} stroke-width={0.9 * L.weight} stroke-opacity={Math.min(1, L.hatch * gain)} />
			{#each v.art.strokes as st}
				<path d={st.d} stroke-width={1.5 * L.weight + 0.3} stroke-opacity={Math.min(1, st.op * (0.55 + 0.45 * L.weight) * gain)} />
			{/each}
		</svg>
	{/each}
</div>
