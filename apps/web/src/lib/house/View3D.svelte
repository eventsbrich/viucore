<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// 3D-Ansicht als Komponente: lädt three.js erst bei Bedarf und passt sich der Größe an
	import { onMount } from 'svelte';
	import type { HaState } from '#lib/types.ts';
	import type { HouseModel } from './model';
	import type { DeviceHit, FloorAnchor, HouseScene, SceneOpts } from './scene';
	import FloorLabels from './FloorLabels.svelte';

	let {
		model,
		opts,
		get = () => undefined,
		clients = {},
		version = 0,
		stamp = '',
		selected = $bindable(null),
		labels = 'aus',
		labelsLight = false,
		ondevice
	}: { ondevice?: (d: DeviceHit) => void; model: HouseModel | null; opts: SceneOpts; get?: (id: string) => HaState | undefined; clients?: Record<string, { clients: number }>; version?: number; stamp?: string; selected?: string | null; labels?: string; labelsLight?: boolean } = $props();
	let anchors = $state.raw<FloorAnchor[]>([]);
	let bw = $state(0);
	let bh = $state(0);

	let canvas: HTMLCanvasElement;
	let box: HTMLDivElement;
	let scene = $state<HouseScene | null>(null);
	let failed = $state(false);

	onMount(() => {
		let ro: ResizeObserver | undefined;
		let s: HouseScene | undefined;
		import('./scene')
			.then(({ HouseScene }) => {
				try {
					s = new HouseScene(canvas, $state.snapshot(opts) as SceneOpts);
				} catch {
					failed = true;
					return;
				}
				ro = new ResizeObserver(() => {
					s!.resize(box.clientWidth, box.clientHeight);
					bw = box.clientWidth;
					bh = box.clientHeight;
				});
				bw = box.clientWidth;
				bh = box.clientHeight;
				ro.observe(box);
				s.resize(box.clientWidth, box.clientHeight);
				s.onFloor = (id) => ((lastSel = id), (selected = id));
				s.onAnchors = (a) => (anchors = a);
				// Geräte antippen → Widget öffnen (nur wenn die Ansicht das anbietet)
				if (ondevice) s.onDevice = (d) => ondevice?.(d);
				if (import.meta.env.DEV) (canvas as unknown as { __scene: unknown }).__scene = s; // Fehlersuche in der Entwicklung
				scene = s;
			})
			.catch(() => (failed = true));
		return () => {
			ro?.disconnect();
			s?.dispose();
		};
	});

	// Modell neu aufbauen (Kamera nur beim ersten Mal / bei neuem Haus einpassen)
	let fitted = false;
	$effect(() => {
		void version;
		const m = model;
		if (!scene || !m) return;
		scene.setModel($state.snapshot(m) as HouseModel, !fitted);
		fitted = true;
	});
	$effect(() => {
		const o = $state.snapshot(opts) as SceneOpts;
		scene?.setOpts(o);
	});
	$effect(() => {
		void stamp;
		scene?.setStates(get, clients);
	});

	// Auswahl von außen (Etagen-Leiste) an die Szene geben
	let lastSel: string | null = null;
	$effect(() => {
		const id = selected ?? null;
		if (!scene || id === lastSel) return;
		lastSel = id;
		scene.selectFloor(id);
	});

	export function refit() {
		scene?.fit();
	}
</script>

<div bind:this={box} class="relative h-full w-full touch-none overflow-hidden">
	<canvas bind:this={canvas} class="absolute inset-0 h-full w-full"></canvas>
	{#if labels !== 'aus'}<FloorLabels {anchors} stil={labels} light={labelsLight} width={bw} height={bh} />{/if}
	{#if failed}<p class="wd-sub absolute inset-0 grid place-items-center p-4 text-center text-sm">{tr('3D wird von diesem Gerät nicht unterstützt (WebGL fehlt).')}</p>{/if}
</div>
