<script lang="ts">
	import { t as tr } from '#lib/i18n.svelte.ts';
	// Haus-Editor: Grundstück, Etagen (Außen-/Innenwände), Lampen, Netzwerk (Mesh), Dach & PV – Grundriss + 3D-Vorschau
	import { onMount } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import type { PageProps } from './$types';
	import View3D from '#lib/house/View3D.svelte';
	import EntityPicker from '#lib/editor/EntityPicker.svelte';
	import type { HaState } from '#lib/types.ts';
	import {
		area,
		bbox,
		dist,
		inside,
		newNet,
		newRobot,
		newObject,
		OBJ_LABEL,
		type ObjKind,
		gateW,
		gateXs,
		newObjOpening,
		stairSteps,
		SIDE_WALL_LABEL,
		type SideWall,
		objOpeningPos,
		OBJ_SIDE_LABEL,
		type ObjSide,
		autoOpenings,
		floorOpenings,
		onOutline,
		OPENING_LABEL,
		OPENING_SIZE,
		ATTACHED_LABEL,
		GAUBE_LABEL,
		newRoofItem,
		type GaubeStyle,
		type Attached,
		doorGeom,
		newInnerDoor,
		newInnerStair,
		stairCorners,
		floorAbove,
		floorBelow,
		type InnerDoor,
		type Wall,
		isDoor,
		type Opening,
		type OpeningKind,
		houseEntities,
		rectFloor,
		rid,
		rssiAt,
		rssiColor,
		sortedFloors,
		AREA_COLOR,
		AREA_LABEL,
		KINDS,
		MEDIUM_COLOR,
		VENDOR_COLOR,
		VENDORS,
		type AreaKind,
		type Floor,
		type HouseModel,
		type Medium,
		type NetDevice,
		type P
	} from '#lib/house/model.ts';
	import type { Mode } from '#lib/house/scene.ts';
	import { inkGain, lineInk, type LineStyle } from '#lib/house/lineStyles.ts';

	let { data }: PageProps = $props();
	let model = $state<HouseModel>(structuredClone(data.model));
	let dirty = $state(data.isNew);
	let message = $state('');
	let saving = $state(false);
	let version = $state(0); // erhöht sich bei jeder Änderung → 3D neu aufbauen

	// ---------- Live-Zustände (Lampen, Geräte) ----------
	const states = new SvelteMap<string, HaState>(data.states.map((s) => [s.entity_id, s]));
	const get = (id: string) => states.get(id);

	// ---------- Rückgängig ----------
	let past: string[] = [];
	let future: string[] = [];
	function snap() {
		past.push(JSON.stringify(model));
		if (past.length > 80) past.shift();
		future = [];
	}
	function changed() {
		dirty = true;
		version++;
	}
	function edit(fn: () => void) {
		snap();
		fn();
		changed();
	}
	function undo() {
		const s = past.pop();
		if (!s) return;
		future.push(JSON.stringify(model));
		model = JSON.parse(s);
		sel = null;
		changed();
	}
	function redo() {
		const s = future.pop();
		if (!s) return;
		past.push(JSON.stringify(model));
		model = JSON.parse(s);
		changed();
	}
	async function save() {
		saving = true;
		message = '';
		try {
			const r = await fetch('/api/house', { method: tr('PUT'), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(model) });
			if (!r.ok) throw new Error(await r.text());
			dirty = false;
			message = tr('Gespeichert');
			setTimeout(() => (message = ''), 2500);
		} catch (e) {
			message = tr('Speichern fehlgeschlagen: ') + (e as Error).message;
		} finally {
			saving = false;
		}
	}

	// ---------- Ebene, Werkzeug, Auswahl ----------
	let layer = $state<string>(model.floors.find((f) => f.level === 0)?.id ?? model.floors[0]?.id ?? 'grundstueck');
	let floor = $derived(model.floors.find((f) => f.id === layer));
	type Tool = 'auswahl' | 'umriss' | 'wand' | 'innentuer' | 'innentreppe' | 'fenster' | 'lampe' | 'netz' | 'link' | 'flaeche' | 'baum' | 'grenze' | 'massstab' | 'unterlage' | 'roboter' | 'ueberdachung' | 'garage' | 'carport' | 'gartenhaus' | 'treppe' | 'beet' | 'grill' | 'regner';
	let tool = $state<Tool>('auswahl');
	let areaKind = $state<AreaKind>('rasen');
	type Sel =
		| { t: 'wall'; id: string }
		| { t: 'lamp'; id: string }
		| { t: 'net'; id: string }
		| { t: 'area'; id: string }
		| { t: 'tree'; id: string }
		| { t: 'robot'; id: string }
		| { t: 'obj'; id: string }
		| { t: 'opening'; id: string }
		| { t: 'idoor'; id: string }
		| { t: 'stair'; id: string }
		| { t: 'vertex'; poly: 'outline' | 'plot' | string; i: number }
		| null;
	let sel = $state<Sel>(null);
	let openKind = $state<OpeningKind>('fenster');
	let snapOn = $state(true);
	let showHeat = $state(true);
	let view = $state<'beides' | 'plan' | '3d'>('beides');
	let mode3d = $state<Mode>('haus');
	let style3d = $state<LineStyle>('architektur');
	let tab = $state<'ebene' | 'dach' | 'netz'>('ebene');

	const TOOLS_FLOOR: { id: Tool; label: string; key: string; icon: string }[] = [
		{ id: 'auswahl', label: tr('Auswählen & verschieben'), key: 'V', icon: 'M4 4l7 17 2.5-7.5L21 11z' },
		{ id: 'umriss', label: tr('Außenwände (Umriss) zeichnen'), key: 'U', icon: 'M3 3h18v18H3z' },
		{ id: 'wand', label: tr('Innenwand ziehen'), key: 'W', icon: 'M4 20L20 4' },
		{ id: 'innentreppe', label: tr('Treppe nach oben setzen (Antritt unten)'), key: 'S', icon: 'M4 20h4v-4h4v-4h4V8h4M4 20V4' },
		{ id: 'innentuer', label: tr('Innentür setzen (auf Innenwand klicken)'), key: 'T', icon: 'M6 21V3h9v18M15 21h4M12 12h.01M3 21h3' },
		{ id: 'fenster', label: tr('Fenster / Tür setzen (auf Außenwand klicken)'), key: 'F', icon: 'M4 3h16v18H4zM12 3v18M4 12h16' },
		{ id: 'lampe', label: tr('Lampe setzen'), key: 'L', icon: 'M9 18h6M10 22h4M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14' },
		{ id: 'netz', label: tr('Router / Access Point setzen'), key: 'N', icon: 'M12 20h.01M8.5 16.43a5 5 0 0 1 7 0M5 12.86a10 10 0 0 1 14 0M2 8.82a15 15 0 0 1 20 0' },
		{ id: 'link', label: tr('Verbindung zwischen Geräten'), key: 'K', icon: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' },
		{ id: 'roboter', label: tr('Saugroboter (Ladestation) setzen'), key: 'R', icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M9 10h.01M15 10h.01M8 15h8' }
	];
	const TOOLS_PLOT: { id: Tool; label: string; key: string; icon: string }[] = [
		{ id: 'auswahl', label: tr('Auswählen & verschieben (Haus ziehen verschiebt alle Etagen)'), key: 'V', icon: 'M4 4l7 17 2.5-7.5L21 11z' },
		{ id: 'grenze', label: tr('Grundstücksgrenze zeichnen'), key: 'G', icon: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z' },
		{ id: 'flaeche', label: tr('Fläche zeichnen (Rasen, Beet, Weg …)'), key: 'F', icon: 'M12 22c4-4 8-7.6 8-12a8 8 0 0 0-16 0c0 4.4 4 8 8 12z' },
		{ id: 'baum', label: tr('Baum setzen'), key: 'B', icon: 'M12 22v-7M8 15h8l-4-11z' },
		{ id: 'roboter', label: tr('Mähroboter (Ladestation) oder GPS-Tracker setzen'), key: 'R', icon: 'M4 16h16v3H4zM6 16l2-6h8l2 6M7 19v2M17 19v2' },
		{ id: 'garage', label: tr('Garage setzen (hintere linke Ecke, Tor vorne)'), key: 'A', icon: 'M3 21V9l9-5 9 5v12M7 21v-8h10v8M7 16h10' },
		{ id: 'carport', label: tr('Carport setzen (hintere linke Ecke, Einfahrt vorne)'), key: 'C', icon: 'M2 8l10-4 10 4M4 8v12M20 8v12M7 17h10M8 17l1-3h6l1 3' },
		{ id: 'gartenhaus', label: tr('Gartenhütte setzen (hintere linke Ecke, Tür vorne)'), key: 'H', icon: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6' },
		{ id: 'treppe', label: tr('Außentreppe setzen (vordere Stufe unten, oben hinten)'), key: 'T', icon: 'M3 20h5v-5h5v-5h5V5h3' },
		{ id: 'beet', label: tr('Beet setzen (Rechteck, Maße danach eintippen)'), key: 'P', icon: 'M3 15h18v5H3zM7 15c0-3 1-5 3-6M12 15c0-4 1-6 3-8M17 15c0-2 0-4-2-5' },
		{ id: 'ueberdachung', label: tr('Terrassenüberdachung setzen (Ecke an der Hauswand)'), key: 'D', icon: 'M3 9l18-4M5 8.5V20M19 5.5V20M3 20h18' },
		{ id: 'lampe', label: tr('Gartenlampe setzen (Weg, Terrasse, Einfahrt)'), key: 'L', icon: 'M9 18h6M10 22h4M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14' },
		{ id: 'grill', label: tr('Grill setzen'), key: 'Q', icon: 'M4 10h16a8 8 0 0 1-16 0zM8 18l-2 4M16 18l2 4M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2' },
		{ id: 'regner', label: tr('Unterflur-Regner setzen'), key: 'E', icon: 'M12 21v-6M12 15c-4 0-7-3-8-7M12 15c4 0 7-3 8-7M12 15V5M8 9l-2-3M16 9l2-3' },
		{ id: 'unterlage', label: tr('Luftbild verschieben'), key: 'M', icon: 'M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20' },
		{ id: 'massstab', label: tr('Maßstab: zwei Punkte mit bekanntem Abstand klicken'), key: 'S', icon: 'M2 12h20M2 8v8M22 8v8M7 10v4M12 10v4M17 10v4' }
	];
	let tools = $derived(layer === 'grundstueck' ? TOOLS_PLOT : TOOLS_FLOOR);

	// ---------- Ansicht (SVG in Metern) ----------
	let svg = $state<SVGSVGElement>();
	let vb = $state({ x: -4, y: -4, w: 30, h: 22 });
	let pxPerM = $state(30);
	function fitPlan() {
		const pts: P[] = layer === 'grundstueck' ? [...model.plot, ...model.floors.flatMap((f) => f.outline)] : (floor?.outline ?? []);
		if (pts.length < 2) return;
		const b = bbox(pts);
		const pad = Math.max(b.w, b.d) * 0.15 + 1;
		const rect = svg?.getBoundingClientRect();
		const ar = rect && rect.height ? rect.width / rect.height : 1.4;
		let w = b.w + pad * 2;
		let h = b.d + pad * 2;
		if (w / h < ar) w = h * ar;
		else h = w / ar;
		vb = { x: b.x0 + b.w / 2 - w / 2, y: b.z0 + b.d / 2 - h / 2, w, h };
	}
	$effect(() => {
		void layer;
		queueMicrotask(fitPlan);
	});
	$effect(() => {
		if (!svg) return;
		const ro = new ResizeObserver(() => {
			pxPerM = svg!.clientWidth / vb.w;
			const ar = svg!.clientWidth / Math.max(1, svg!.clientHeight);
			vb = { ...vb, h: vb.w / ar };
		});
		ro.observe(svg);
		return () => ro.disconnect();
	});
	$effect(() => {
		if (svg) pxPerM = svg.clientWidth / vb.w;
	});
	let fs = $derived(vb.w / 75); // Schriftgröße in Metern
	let sw = $derived(vb.w / 600); // Linienstärke

	function toM(e: { clientX: number; clientY: number }): P {
		const pt = svg!.createSVGPoint();
		pt.x = e.clientX;
		pt.y = e.clientY;
		const r = pt.matrixTransform(svg!.getScreenCTM()!.inverse());
		return [r.x, r.y];
	}
	const r2 = (v: number) => Math.round(v * 100) / 100;
	const grid = (v: number) => (snapOn ? Math.round(v / 0.05) * 0.05 : v);
	function vertices(): P[] {
		if (layer === 'grundstueck') return [...model.plot, ...model.areas.flatMap((a) => a.poly), ...model.floors.flatMap((f) => f.outline)];
		const f = floor;
		if (!f) return [];
		const below = sortedFloors(model).filter((g) => g.id !== f.id);
		return [...f.outline, ...f.walls.flatMap((w) => [w.a, w.b]), ...below.flatMap((g) => g.outline)];
	}
	function snapP(p: P, skip?: P): P {
		if (snapOn) {
			const tol = 12 / pxPerM;
			let best: P | null = null;
			let bd = tol;
			for (const q of vertices()) {
				if (q === skip) continue;
				const d = dist(p, q);
				if (d < bd) {
					bd = d;
					best = q;
				}
			}
			if (best) return [best[0], best[1]];
			// an Wandlinien rechtwinklig ausrichten: auf Achse des letzten Punktes einrasten
			const last = draft.at(-1) ?? (wallStart ? wallStart : null);
			if (last) {
				if (Math.abs(p[0] - last[0]) < tol) p = [last[0], p[1]];
				if (Math.abs(p[1] - last[1]) < tol) p = [p[0], last[1]];
			}
		}
		return [r2(grid(p[0])), r2(grid(p[1]))];
	}

	// ---------- Zeichnen ----------
	let draft = $state<P[]>([]);
	let wallStart = $state<P | null>(null);
	let cursor = $state<P | null>(null);
	let linkFrom = $state<string | null>(null);
	let scaleA = $state<P | null>(null);

	function finishPoly() {
		if (draft.length < 3) return void (draft = []);
		const pts = draft.map((p) => [p[0], p[1]] as P);
		if (tool === 'umriss' && floor) edit(() => (floor!.outline = pts));
		else if (tool === 'grenze') edit(() => (model.plot = pts));
		else if (tool === 'flaeche') edit(() => model.areas.push({ id: rid(), kind: areaKind, poly: pts }));
		draft = [];
	}
	function cancel() {
		draft = [];
		wallStart = null;
		linkFrom = null;
		scaleA = null;
	}
	$effect(() => {
		void tool;
		void layer;
		cancel();
	});

	// ---------- Ziehen ----------
	type Drag =
		| { k: 'pan'; sx: number; sy: number; vx: number; vy: number }
		| { k: 'pt'; ref: P }
		| { k: 'obj'; ref: P; off: P }
		| { k: 'wall'; a: P; b: P; start: P; a0: P; b0: P }
		| { k: 'house'; start: P; snap: string }
		| { k: 'underlay'; start: P; at0: P }
		| { k: 'map'; start: P; at0: P }
		| { k: 'mapsize' }
		| { k: 'opening'; o: Opening }
		| { k: 'idoor'; d: InnerDoor }
		| { k: 'maprot' }
		| null;
	let drag: Drag = null;

	// ---------- Rechtecke (Grundstück, Flächen) ----------
	const rectPoly = (at: P, w: number, d: number): P[] => [at, [r2(at[0] + w), at[1]], [r2(at[0] + w), r2(at[1] + d)], [at[0], r2(at[1] + d)]];
	/** Fläche als Rechteck mit neuen Maßen (linke obere Ecke bleibt) */
	function rectArea(poly: P[], w: number, d: number): P[] {
		const b = bbox(poly);
		return rectPoly([r2(b.x0), r2(b.z0)], Math.max(0.2, w), Math.max(0.2, d));
	}
	let plotW = $state(0);
	let plotD = $state(0);
	$effect(() => {
		const b = model.plot.length >= 3 ? bbox(model.plot) : null;
		plotW = b ? r2(b.w) : 30;
		plotD = b ? r2(b.d) : 25;
	});
	/** Grundstück als Rechteck Breite × Länge, mittig um das bisherige Grundstück bzw. das Haus */
	function rectPlot() {
		const base = model.plot.length >= 3 ? model.plot : model.floors.flatMap((f) => f.outline);
		const b = base.length ? bbox(base) : { x0: 0, z0: 0, w: 0, d: 0 };
		const cx = b.x0 + b.w / 2;
		const cz = b.z0 + b.d / 2;
		edit(() => (model.plot = rectPoly([r2(cx - plotW / 2), r2(cz - plotD / 2)], plotW, plotD)));
	}

	// ---------- Innentüren ----------
	/** Nächste Innenwand zu einem Punkt (Lage 0..1, Abstand) */
	function nearWall(p: P): { w: Wall; k: number; d: number } | null {
		let best: { w: Wall; k: number; d: number } | null = null;
		for (const w of floor?.walls ?? []) {
			const len = dist(w.a, w.b);
			if (len < 0.5) continue;
			const k = Math.max(0, Math.min(1, ((p[0] - w.a[0]) * (w.b[0] - w.a[0]) + (p[1] - w.a[1]) * (w.b[1] - w.a[1])) / (len * len)));
			const d = dist(p, [w.a[0] + (w.b[0] - w.a[0]) * k, w.a[1] + (w.b[1] - w.a[1]) * k]);
			if (!best || d < best.d) best = { w, k, d };
		}
		return best;
	}
	function addInnerDoor(p: P) {
		if (!floor) return;
		const n = nearWall(p);
		if (!n || n.d > 0.8) return;
		const d = newInnerDoor(n.w.id, Math.round(n.k * 1000) / 1000);
		edit(() => (floor!.doors = [...(floor!.doors ?? []), d]));
		sel = { t: 'idoor', id: d.id };
	}
	function startInnerDoor(e: PointerEvent, d: InnerDoor) {
		if (!floor || e.button !== 0 || (tool !== 'auswahl' && tool !== 'innentuer')) return;
		e.stopPropagation();
		snap();
		sel = { t: 'idoor', id: d.id };
		drag = { k: 'idoor', d };
		svg!.setPointerCapture(e.pointerId);
	}
	const wallOf = (d: InnerDoor) => floor?.walls.find((w) => w.id === d.wall);

	// ---------- Fenster & Türen ----------
	/** Automatisch verteilte Fenster in eine bearbeitbare Liste übernehmen */
	function ownOpenings(f: Floor): Opening[] {
		if (!f.openings) f.openings = autoOpenings(f);
		return f.openings;
	}
	function addOpening(p: P) {
		if (!floor) return;
		const near = onOutline(floor, p);
		if (near.i < 0 || near.d > 1.2) return;
		const o: Opening = { id: rid(), kind: openKind, at: [r2(near.at[0]), r2(near.at[1])], ...OPENING_SIZE[openKind] };
		edit(() => ownOpenings(floor!).push(o));
		sel = { t: 'opening', id: o.id };
	}
	function startOpening(e: PointerEvent, o: Opening) {
		if (!floor || e.button !== 0 || (tool !== 'auswahl' && tool !== 'fenster')) return;
		e.stopPropagation();
		snap();
		// automatische Fenster erst übernehmen, dann das passende greifen
		if (!floor.openings) {
			const list = ownOpenings(floor);
			o = list.find((x) => x.at[0] === o.at[0] && x.at[1] === o.at[1] && x.kind === o.kind) ?? o;
		}
		sel = { t: 'opening', id: o.id };
		drag = { k: 'opening', o };
		svg!.setPointerCapture(e.pointerId);
	}
	/** Strecke eines Fensters im Plan (entlang seiner Wand) */
	function openingLine(f: Floor, o: Opening): [P, P] | null {
		const n = onOutline(f, o.at);
		if (n.i < 0) return null;
		const a = f.outline[n.i];
		const b = f.outline[(n.i + 1) % f.outline.length];
		const dx = (b[0] - a[0]) / n.len;
		const dz = (b[1] - a[1]) / n.len;
		const h = Math.min(o.w, n.len) / 2;
		return [
			[n.at[0] - dx * h, n.at[1] - dz * h],
			[n.at[0] + dx * h, n.at[1] + dz * h]
		];
	}
	const OPENING_COLOR: Record<OpeningKind, string> = { fenster: '#7EE8F0', bodentief: '#9DB8FF', terrasse: '#C9A7FF', tuer: '#FFB878', nebentuer: '#E8C38A' };

	// ---------- Saugroboter-Karte auf dem Grundriss: verschieben, skalieren, drehen ----------
	let mapAdj = $state(false);
	let mapAspect = $state(1);
	let mapUrl = $derived.by(() => {
		const pic = floor?.map?.entity ? get(floor.map.entity)?.attributes.entity_picture : '';
		return pic ? '/api/ha-image?p=' + encodeURIComponent(String(pic).replace(/^https?:\/\/[^/]+/, '')) : '';
	});
	$effect(() => {
		if (!mapUrl) return;
		const img = new Image();
		img.onload = () => img.naturalWidth && (mapAspect = img.naturalHeight / img.naturalWidth);
		img.src = mapUrl;
	});
	/** Punkt in Karten-Koordinaten (ungedreht, relativ zur linken oberen Ecke) */
	function mapLocal(m: P): P {
		const mp = floor!.map!;
		const a = (-mp.rot * Math.PI) / 180;
		const dx = m[0] - mp.at[0];
		const dz = m[1] - mp.at[1];
		return [dx * Math.cos(a) - dz * Math.sin(a), dx * Math.sin(a) + dz * Math.cos(a)];
	}
	function startMap(e: PointerEvent, k: 'map' | 'mapsize' | 'maprot') {
		if (!floor?.map || e.button !== 0) return;
		e.stopPropagation();
		snap();
		drag = k === 'map' ? { k, start: toM(e), at0: [...floor.map.at] as P } : { k };
		svg!.setPointerCapture(e.pointerId);
	}
	/** Größe in Schritten ändern – die Mitte bleibt, wo sie ist */
	function scaleMap(f: number) {
		const mp = floor?.map;
		if (!mp) return;
		edit(() => {
			const a = (mp.rot * Math.PI) / 180;
			const w = mp.w;
			const h = w * mapAspect;
			const cx = mp.at[0] + (w / 2) * Math.cos(a) - (h / 2) * Math.sin(a);
			const cz = mp.at[1] + (w / 2) * Math.sin(a) + (h / 2) * Math.cos(a);
			const nw = r2(Math.max(0.5, Math.min(200, w * f)));
			const nh = nw * mapAspect;
			mp.w = nw;
			mp.at = [r2(cx - (nw / 2) * Math.cos(a) + (nh / 2) * Math.sin(a)), r2(cz - (nw / 2) * Math.sin(a) - (nh / 2) * Math.cos(a))];
		});
	}
	/** Karte auf den Umriss der Etage einpassen (ohne Drehung) */
	function fitMap() {
		const mp = floor?.map;
		if (!mp || !floor) return;
		const b = bbox(floor.outline);
		edit(() => {
			mp.rot = 0;
			const w = Math.min(b.w, b.d / mapAspect);
			mp.w = r2(w);
			mp.at = [r2(b.x0 + (b.w - w) / 2), r2(b.z0 + (b.d - w * mapAspect) / 2)];
		});
	}

	function down(e: PointerEvent) {
		if (e.button === 1 || (e.button === 0 && tool === 'auswahl' && e.target === svg) || e.button === 2) {
			drag = { k: 'pan', sx: e.clientX, sy: e.clientY, vx: vb.x, vy: vb.y };
			if (tool === 'auswahl' && e.button === 0) sel = null;
			svg!.setPointerCapture(e.pointerId);
			return;
		}
		if (e.button !== 0) return;
		const p = snapP(toM(e));
		switch (tool) {
			case 'umriss':
			case 'grenze':
			case 'flaeche':
				if (draft.length >= 3 && dist(p, draft[0]) < 12 / pxPerM) finishPoly();
				else draft = [...draft, p];
				break;
			case 'wand':
				if (!floor) break;
				if (!wallStart) wallStart = p;
				else if (dist(wallStart, p) > 0.05) {
					const a = wallStart;
					edit(() => floor!.walls.push({ id: rid(), a, b: p, t: 0.115 }));
					wallStart = p;
				}
				break;
			case 'fenster':
				addOpening(p);
				break;
			case 'innentuer':
				addInnerDoor(p);
				break;
			case 'innentreppe': {
				if (!floor) break;
				const st = newInnerStair([r2(p[0]), r2(p[1])]);
				edit(() => (floor!.stairs = [...(floor!.stairs ?? []), st]));
				sel = { t: 'stair', id: st.id };
				tool = 'auswahl';
				break;
			}
			case 'lampe': {
				if (!floor && layer !== 'grundstueck') break;
				const id = rid();
				edit(() => {
					const list = lampsHere();
					list.push({ id, name: `${layer === 'grundstueck' ? tr('Gartenlampe') : tr('Lampe')} ${list.length + 1}`, at: p, entity: '' });
				});
				sel = { t: 'lamp', id };
				tool = 'auswahl';
				break;
			}
			case 'netz': {
				if (!floor) break;
				const first = !model.floors.some((f) => f.net.length);
				const d = newNet(p, 'fritz', first ? 'router' : 'ap');
				edit(() => floor!.net.push(d));
				sel = { t: 'net', id: d.id };
				tab = 'netz';
				tool = 'auswahl';
				break;
			}
			case 'baum':
				edit(() => model.trees.push({ id: rid(), at: p, r: 2 }));
				break;
			case 'beet': {
				const a = { id: rid(), kind: 'beet' as AreaKind, poly: rectPoly([r2(p[0] - 1.5), r2(p[1] - 0.6)], 3, 1.2) };
				edit(() => model.areas.push(a));
				sel = { t: 'area', id: a.id };
				tool = 'auswahl';
				break;
			}
			case 'ueberdachung':
			case 'carport':
			case 'gartenhaus':
			case 'treppe':
			case 'garage':
			case 'grill':
			case 'regner': {
				const ob = newObject(tool as ObjKind, p);
				edit(() => (model.objects = [...(model.objects ?? []), ob]));
				sel = { t: 'obj', id: ob.id };
				tab = 'ebene';
				if (tool !== 'regner') tool = 'auswahl';
				break;
			}
			case 'roboter': {
				const r = newRobot(layer === 'grundstueck' ? 'maeher' : 'sauger', p, layer === 'grundstueck' ? '' : layer);
				edit(() => (model.robots = [...(model.robots ?? []), r]));
				sel = { t: 'robot', id: r.id };
				tab = 'ebene';
				tool = 'auswahl';
				break;
			}
			case 'massstab':
				if (!model.underlay) break;
				if (!scaleA) scaleA = toM(e);
				else {
					const b = toM(e);
					const cur = dist(scaleA, b);
					const real = Number(prompt(tr('Wie lang ist diese Strecke in Wirklichkeit (Meter)?'), cur.toFixed(2))?.replace(',', '.'));
					if (real > 0 && cur > 0) {
						const f = real / cur;
						const a = scaleA;
						edit(() => {
							const u = model.underlay!;
							// um Punkt A skalieren
							u.at = [r2(a[0] + (u.at[0] - a[0]) * f), r2(a[1] + (u.at[1] - a[1]) * f)];
							u.mpp = u.mpp * f;
						});
					}
					scaleA = null;
				}
				break;
			case 'unterlage':
				if (model.underlay) {
					snap();
					drag = { k: 'underlay', start: toM(e), at0: [...model.underlay.at] as P };
					svg!.setPointerCapture(e.pointerId);
				}
				break;
		}
	}
	function startPt(e: PointerEvent, ref: P, s: Sel) {
		if (tool !== 'auswahl' || e.button !== 0) return;
		e.stopPropagation();
		snap();
		sel = s;
		drag = { k: 'pt', ref };
		svg!.setPointerCapture(e.pointerId);
	}
	function startObj(e: PointerEvent, ref: P, s: Sel) {
		if (tool === 'link' && s?.t === 'net') {
			e.stopPropagation();
			if (!linkFrom) linkFrom = s.id;
			else if (linkFrom !== s.id) {
				const a = linkFrom;
				const b = s.id;
				if (!model.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) edit(() => model.links.push({ id: rid(), a, b, medium: 'lan' }));
				linkFrom = null;
				tab = 'netz';
			}
			return;
		}
		if (tool !== 'auswahl' || e.button !== 0) return;
		e.stopPropagation();
		snap();
		sel = s;
		const m = toM(e);
		drag = { k: 'obj', ref, off: [ref[0] - m[0], ref[1] - m[1]] };
		svg!.setPointerCapture(e.pointerId);
	}
	function startWall(e: PointerEvent, w: { id: string; a: P; b: P }) {
		if (tool !== 'auswahl' || e.button !== 0) return;
		e.stopPropagation();
		snap();
		sel = { t: 'wall', id: w.id };
		drag = { k: 'wall', a: w.a, b: w.b, start: toM(e), a0: [...w.a] as P, b0: [...w.b] as P };
		svg!.setPointerCapture(e.pointerId);
	}
	function startHouse(e: PointerEvent) {
		if (tool !== 'auswahl' || e.button !== 0 || layer !== 'grundstueck') return;
		e.stopPropagation();
		drag = { k: 'house', start: toM(e), snap: JSON.stringify(model.floors) };
		snap();
		svg!.setPointerCapture(e.pointerId);
	}
	function move(e: PointerEvent) {
		const m = toM(e);
		cursor = tool === 'auswahl' ? null : snapP(m);
		if (!drag) return;
		if (drag.k === 'pan') {
			const k = vb.w / svg!.clientWidth;
			vb = { ...vb, x: drag.vx - (e.clientX - drag.sx) * k, y: drag.vy - (e.clientY - drag.sy) * k };
			return;
		}
		if (drag.k === 'pt') {
			const p = snapP(m, drag.ref);
			drag.ref[0] = p[0];
			drag.ref[1] = p[1];
		} else if (drag.k === 'obj') {
			const p = snapP([m[0] + drag.off[0], m[1] + drag.off[1]], drag.ref);
			drag.ref[0] = p[0];
			drag.ref[1] = p[1];
		} else if (drag.k === 'wall') {
			const dx = r2(grid(m[0] - drag.start[0]));
			const dz = r2(grid(m[1] - drag.start[1]));
			drag.a[0] = r2(drag.a0[0] + dx);
			drag.a[1] = r2(drag.a0[1] + dz);
			drag.b[0] = r2(drag.b0[0] + dx);
			drag.b[1] = r2(drag.b0[1] + dz);
		} else if (drag.k === 'house') {
			const dx = r2(grid(m[0] - drag.start[0]));
			const dz = r2(grid(m[1] - drag.start[1]));
			const orig = JSON.parse(drag.snap) as Floor[];
			const sh = (p: P): P => [r2(p[0] + dx), r2(p[1] + dz)];
			model.floors = orig.map((f) => ({
				...f,
				outline: f.outline.map(sh),
				walls: f.walls.map((w) => ({ ...w, a: sh(w.a), b: sh(w.b) })),
				lamps: f.lamps.map((l) => ({ ...l, at: sh(l.at) })),
				net: f.net.map((d) => ({ ...d, at: sh(d.at) }))
			}));
		} else if (drag.k === 'idoor' && floor) {
			const w = floor.walls.find((x) => x.id === (drag as { d: InnerDoor }).d.wall);
			if (w) {
				const len = dist(w.a, w.b) || 1;
				let k = ((m[0] - w.a[0]) * (w.b[0] - w.a[0]) + (m[1] - w.a[1]) * (w.b[1] - w.a[1])) / (len * len);
				if (snapOn) k = Math.round((k * len) / 0.05) * (0.05 / len);
				drag.d.k = Math.round(Math.max(0, Math.min(1, k)) * 1000) / 1000;
			}
		} else if (drag.k === 'opening' && floor) {
			const n = onOutline(floor, snapOn ? [grid(m[0]), grid(m[1])] : m);
			if (n.i >= 0) drag.o.at = [r2(n.at[0]), r2(n.at[1])];
		} else if (drag.k === 'map' && floor?.map) {
			floor.map.at = [r2(drag.at0[0] + m[0] - drag.start[0]), r2(drag.at0[1] + m[1] - drag.start[1])];
		} else if (drag.k === 'mapsize' && floor?.map) {
			// Ecke unten rechts: Projektion auf die Diagonale → Seitenverhältnis bleibt
			const l = mapLocal(m);
			const w = floor.map.w;
			const dw = (l[0] * w + l[1] * w * mapAspect) / (w * w + (w * mapAspect) ** 2);
			floor.map.w = r2(Math.max(0.5, Math.min(200, dw * w)));
		} else if (drag.k === 'maprot' && floor?.map) {
			let deg = (Math.atan2(m[1] - floor.map.at[1], m[0] - floor.map.at[0]) * 180) / Math.PI;
			if (snapOn) deg = Math.round(deg / 5) * 5;
			floor.map.rot = Math.round(deg * 10) / 10;
		} else if (drag.k === 'underlay' && model.underlay) {
			model.underlay.at = [r2(drag.at0[0] + m[0] - drag.start[0]), r2(drag.at0[1] + m[1] - drag.start[1])];
		}
	}
	function up() {
		if (drag && drag.k !== 'pan') changed();
		drag = null;
	}
	function wheel(e: WheelEvent) {
		e.preventDefault();
		const m = toM(e);
		const f = e.deltaY > 0 ? 1.15 : 1 / 1.15;
		const w = Math.min(400, Math.max(3, vb.w * f));
		const k = w / vb.w;
		vb = { x: m[0] - (m[0] - vb.x) * k, y: m[1] - (m[1] - vb.y) * k, w, h: vb.h * k };
	}
	function dbl() {
		if (['umriss', 'grenze', 'flaeche'].includes(tool)) finishPoly();
		if (tool === 'wand') wallStart = null;
	}

	// ---------- Auswahl bearbeiten ----------
	function del() {
		if (!sel) return;
		const s = sel;
		edit(() => {
			const f = floor;
			if (s.t === 'wall' && f) {
				f.walls = f.walls.filter((w) => w.id !== s.id);
				if (f.doors) f.doors = f.doors.filter((d) => d.wall !== s.id);
			}
			if (s.t === 'idoor' && f?.doors) f.doors = f.doors.filter((d) => d.id !== s.id);
			if (s.t === 'stair' && f?.stairs) f.stairs = f.stairs.filter((d) => d.id !== s.id);
			if (s.t === 'lamp' && f) f.lamps = f.lamps.filter((l) => l.id !== s.id);
			if (s.t === 'lamp' && layer === 'grundstueck') model.lamps = (model.lamps ?? []).filter((l) => l.id !== s.id);
			if (s.t === 'net') {
				for (const g of model.floors) g.net = g.net.filter((d) => d.id !== s.id);
				model.links = model.links.filter((l) => l.a !== s.id && l.b !== s.id);
			}
			if (s.t === 'area') model.areas = model.areas.filter((a) => a.id !== s.id);
			if (s.t === 'tree') model.trees = model.trees.filter((t) => t.id !== s.id);
			if (s.t === 'obj') model.objects = (model.objects ?? []).filter((o) => o.id !== s.id);
			if (s.t === 'robot') model.robots = (model.robots ?? []).filter((r) => r.id !== s.id);
			if (s.t === 'opening' && f?.openings) f.openings = f.openings.filter((o) => o.id !== s.id);
			if (s.t === 'vertex') {
				const poly = s.poly === 'outline' ? f?.outline : s.poly === 'plot' ? model.plot : model.areas.find((a) => a.id === s.poly)?.poly;
				if (poly && poly.length > 3) poly.splice(s.i, 1);
			}
		});
		sel = null;
	}
	let selId = $derived(sel && 'id' in sel ? sel.id : '');
	let selWall = $derived(sel?.t === 'wall' ? floor?.walls.find((w) => w.id === selId) : undefined);
	/** Lampen der aktuellen Ebene: Etage oder Grundstück (Gartenlampen) */
	const lampsHere = () => (layer === 'grundstueck' ? (model.lamps ??= []) : (floor?.lamps ?? []));
	let selLamp = $derived(sel?.t === 'lamp' ? (layer === 'grundstueck' ? model.lamps : floor?.lamps)?.find((l) => l.id === selId) : undefined);
	let selStair = $derived(sel?.t === 'stair' ? floor?.stairs?.find((d) => d.id === selId) : undefined);
	let selDoor = $derived(sel?.t === 'idoor' ? floor?.doors?.find((d) => d.id === selId) : undefined);
	let selOpening = $derived(sel?.t === 'opening' ? floor?.openings?.find((o) => o.id === selId) : undefined);
	let selNet = $derived(sel?.t === 'net' ? model.floors.flatMap((f) => f.net).find((d) => d.id === selId) : undefined);
	let selArea = $derived(sel?.t === 'area' ? model.areas.find((a) => a.id === selId) : undefined);
	let selAreaBox = $derived(selArea ? bbox(selArea.poly) : null);
	let selObj = $derived(sel?.t === 'obj' ? (model.objects ?? []).find((o) => o.id === selId) : undefined);
	let selRobot = $derived(sel?.t === 'robot' ? (model.robots ?? []).find((r) => r.id === selId) : undefined);
	let selTree = $derived(sel?.t === 'tree' ? model.trees.find((t) => t.id === selId) : undefined);
	function setWallLen(len: number) {
		const w = selWall;
		if (!w || !(len > 0)) return;
		edit(() => {
			const d = dist(w.a, w.b) || 1;
			w.b = [r2(w.a[0] + ((w.b[0] - w.a[0]) / d) * len), r2(w.a[1] + ((w.b[1] - w.a[1]) / d) * len)];
		});
	}
	/** Kante i des Umrisses auf eine Länge bringen (verschiebt den Endpunkt und alle folgenden nicht) */
	function setEdgeLen(poly: P[], i: number, len: number) {
		if (!(len > 0)) return;
		edit(() => {
			const a = poly[i];
			const b = poly[(i + 1) % poly.length];
			const d = dist(a, b) || 1;
			const nb: P = [r2(a[0] + ((b[0] - a[0]) / d) * len), r2(a[1] + ((b[1] - a[1]) / d) * len)];
			const dx = nb[0] - b[0];
			const dz = nb[1] - b[1];
			// rechteckige Häuser bleiben rechteckig: alle Punkte auf der Seite von b mitziehen
			const axis = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? 0 : 1;
			const ref = b[axis];
			for (const p of poly) if (Math.abs(p[axis] - ref) < 0.01) axis === 0 ? (p[0] = r2(p[0] + dx)) : (p[1] = r2(p[1] + dz));
		});
	}

	async function setGeo() {
		const r = await fetch('/api/house/home');
		const h = r.ok ? ((await r.json()) as { lat: number; lon: number } | null) : null;
		if (!h || !Number.isFinite(h.lat)) return void (message = tr('Home-Zone in Home Assistant nicht gefunden.'));
		const eg = model.floors.find((f) => f.level === 0) ?? model.floors[0];
		const b = bbox(eg?.outline.length ? eg.outline : model.plot);
		edit(() => (model.geo = { lat: h.lat, lon: h.lon, at: [r2(b.x0 + b.w / 2), r2(b.z0 + b.d / 2)] }));
		message = tr('Standort übernommen.');
	}

	// ---------- Etagen ----------
	function addFloor(down = false) {
		const fl = sortedFloors(model);
		const base = down ? fl.find((f) => f.level === 0) ?? fl[0] : fl.at(-1);
		const level = down ? Math.min(0, fl[0]?.level ?? 0) - 1 : (fl.at(-1)?.level ?? -1) + 1;
		const name = level < 0 ? (level === -1 ? tr('Keller') : tr('Keller {p0}', { p0: -level })) : level === 0 ? tr('Erdgeschoss') : level === 1 ? tr('Obergeschoss') : level === 2 ? tr('Dachgeschoss') : `${level}. Stock`;
		const f = rectFloor(name, level, 0, 0, 10, 8, level < 0 ? 2.4 : 2.75);
		if (base) f.outline = base.outline.map((p) => [p[0], p[1]] as P);
		edit(() => model.floors.push(f));
		layer = f.id;
	}
	function removeFloor() {
		if (!floor || model.floors.length < 2) return;
		if (!confirm(tr('Etage „{name}“ mit allen Wänden, Lampen und Geräten löschen?', { name: floor.name }))) return;
		const id = floor.id;
		const gone = new Set(floor.net.map((d) => d.id));
		edit(() => {
			model.floors = model.floors.filter((f) => f.id !== id);
			model.links = model.links.filter((l) => !gone.has(l.a) && !gone.has(l.b));
		});
		layer = model.floors[0].id;
	}

	// ---------- Luftbild ----------
	let uploading = $state(false);
	async function shrink(file: File, max = 2400): Promise<Blob> {
		const img = await createImageBitmap(file);
		const k = Math.min(1, max / Math.max(img.width, img.height));
		const c = document.createElement('canvas');
		c.width = Math.round(img.width * k);
		c.height = Math.round(img.height * k);
		c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
		return new Promise((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.86));
	}
	async function uploadUnderlay(e: Event) {
		const f = (e.currentTarget as HTMLInputElement).files?.[0];
		if (!f) return;
		uploading = true;
		try {
			const blob = await shrink(f);
			const r = await fetch('/api/house/upload', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
			if (!r.ok) throw new Error(await r.text());
			const { url } = await r.json();
			const b = bbox(model.plot.length ? model.plot : [[0, 0], [30, 30]]);
			const img = await createImageBitmap(blob);
			edit(() => (model.underlay = { file: url, mpp: (b.w * 1.4) / img.width, at: [b.x0 - b.w * 0.2, b.z0 - b.w * 0.2], rot: 0, opacity: 0.75 }));
			message = tr('Luftbild geladen – jetzt mit „Maßstab“ zwei Punkte mit bekanntem Abstand anklicken.');
		} catch (err) {
			message = tr('Hochladen fehlgeschlagen: ') + (err as Error).message;
		} finally {
			uploading = false;
		}
	}

	let ulSize = $state<[number, number]>([0, 0]);
	$effect(() => {
		const f = model.underlay?.file;
		if (!f) return;
		const i = new Image();
		i.onload = () => (ulSize = [i.naturalWidth, i.naturalHeight]);
		i.src = f;
	});

	// ---------- Dachflächen für PV ----------
	let faceNames = $state<string[]>([]);
	$effect(() => {
		void version;
		const m = $state.snapshot(model) as HouseModel;
		import('#lib/house/scene.ts').then(({ roofFaces, faceCompass }) => {
			faceNames = roofFaces(m, 0).map((f, i) => tr('Fläche {p0} ({p1})', { p0: i + 1, p1: faceCompass(f, m.north) }));
		});
	});

	// ---------- WLAN-Ausleuchtung im Grundriss ----------
	let heatUrl = $state('');
	let heatBox = $state({ x: 0, y: 0, w: 0, h: 0 });
	$effect(() => {
		void version;
		const f = floor;
		if (!f || !showHeat || f.outline.length < 3 || !model.floors.some((g) => g.net.length)) return void (heatUrl = '');
		const m = $state.snapshot(model) as HouseModel;
		const ff = m.floors.find((g) => g.id === f.id)!;
		const b = bbox(ff.outline);
		const res = 0.25;
		const cw = Math.ceil(b.w / res);
		const ch = Math.ceil(b.d / res);
		const c = document.createElement('canvas');
		c.width = cw;
		c.height = ch;
		const g = c.getContext('2d')!;
		for (let i = 0; i < cw; i++)
			for (let j = 0; j < ch; j++) {
				const p: P = [b.x0 + (i + 0.5) * res, b.z0 + (j + 0.5) * res];
				if (!inside(p, ff.outline)) continue;
				g.fillStyle = rssiColor(rssiAt(m, ff, p).rssi);
				g.fillRect(i, j, 1, 1);
			}
		heatUrl = c.toDataURL();
		heatBox = { x: b.x0, y: b.z0, w: cw * res, h: ch * res };
	});

	// ---------- Netzwerk: Entitäten automatisch ----------
	let autoTerm = $state('');
	async function autofill(d: NetDevice) {
		const r = await fetch('/api/house/autofill?term=' + encodeURIComponent(autoTerm || d.name));
		if (!r.ok) return;
		const found = (await r.json()) as Record<string, string>;
		edit(() => {
			for (const [k, v] of Object.entries(found)) if (v && !(d as unknown as Record<string, string>)[k]) (d as unknown as Record<string, string>)[k] = v;
		});
		message = Object.values(found).some(Boolean) ? tr('Entitäten zugeordnet – bitte prüfen.') : tr('Nichts gefunden – Suchbegriff anpassen (z. B. fritz_box_7590, u6_lite, hap_ax3).');
	}
	const MATCH_HINT: Record<string, string> = {
		unifi: tr('ap_mac=aa:bb:cc:dd:ee:ff (MAC des Access Points)'),
		mikrotik: 'interface=wlan2 oder host=192.168.88.2',
		fritz: tr('meist leer – FRITZ! liefert keine Zuordnung je Gerät'),
		andere: tr('Attribut=Wert eines device_tracker')
	};
	const allNet = $derived(model.floors.flatMap((f) => f.net.map((d) => ({ d, f }))));
	const netName = (id: string) => allNet.find((x) => x.d.id === id)?.d.name ?? '?';

	// ---------- Tastatur ----------
	function key(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
		if ((e.ctrlKey || e.metaKey) && e.key === 's') return void (e.preventDefault(), save());
		if ((e.ctrlKey || e.metaKey) && e.key === 'z') return void (e.preventDefault(), e.shiftKey ? redo() : undo());
		if ((e.ctrlKey || e.metaKey) && e.key === 'y') return void (e.preventDefault(), redo());
		if (e.key === 'Escape') return cancel(), (sel = null), (tool = 'auswahl');
		if (e.key === 'Enter') return finishPoly();
		if (e.key === 'Delete' || e.key === 'Backspace') return del();
		const tl = tools.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
		if (tl) tool = tl.id;
	}
	onMount(() => {
		const leave = (e: BeforeUnloadEvent) => {
			if (dirty) e.preventDefault();
		};
		window.addEventListener('beforeunload', leave);
		// Live-Werte für die Vorschau (Lampen, Geräte)
		let es: EventSource | null = null;
		const ids = () => houseEntities($state.snapshot(model) as HouseModel);
		const open = () => {
			es?.close();
			const list = ids();
			if (!list.length) return;
			es = new EventSource('/api/stream?e=' + encodeURIComponent(list.join(',')));
			const put = (s: HaState) => states.set(s.entity_id, s);
			es.addEventListener('snapshot', (e) => (JSON.parse((e as MessageEvent).data) as HaState[]).forEach(put));
			es.addEventListener('state', (e) => put(JSON.parse((e as MessageEvent).data)));
		};
		open();
		const t = setInterval(open, 60_000);
		return () => {
			window.removeEventListener('beforeunload', leave);
			es?.close();
			clearInterval(t);
		};
	});
	let stamp = $derived([...states.values()].map((s) => s.last_updated).join());

	const field = 'w-full rounded-lg border-white/15 bg-white/5 px-2.5 py-1.5 text-sm focus:border-glow focus:ring-glow';
	const fieldSel = 'w-full rounded-lg border-white/15 bg-[#1a1930] px-2.5 py-1.5 text-sm focus:border-glow focus:ring-glow';
	const num = (v: string) => Number(String(v).replace(',', '.'));
	const fmt = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
	let demo = $state<{ id: string; start: number } | null>(null);
	// Vorschau standardmäßig bei Tageslicht – „Echtzeit“ zeigt den echten Sonnenstand (abends Nacht)
	let day3d = $state(true);
	let opts3d = $derived({ demo, day: day3d, mode: mode3d, lineStyle: style3d, ink: lineInk(style3d, true, 100), inkGain: inkGain(50), interactive: true, autoRotate: false, floor: layer === 'grundstueck' || mode3d !== 'netz' ? '' : layer, fit: layer === 'grundstueck' ? ('grundstueck' as const) : ('haus' as const) });
	const ghosts = $derived(sortedFloors(model).filter((g) => floor && g.id !== floor.id && Math.abs(g.level - floor.level) === 1));
</script>

<svelte:head><title>Haus &amp; Netzwerk bearbeiten – ViuCore</title></svelte:head>
<svelte:window onkeydown={key} />

<div class="flex h-dvh flex-col bg-night text-ink">
	<header class="flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2">
		<a href="/admin/haus" class="rounded-lg px-2.5 py-1.5 text-sm text-white/80 hover:bg-white/10">{tr('← Zurück')}</a>
		<input bind:value={model.name} oninput={() => (dirty = true)} aria-label={tr('Name')} class="w-40 rounded-lg border-white/10 bg-white/5 px-2.5 py-1.5 text-sm" />
		<nav class="flex flex-wrap gap-1" aria-label={tr('Ebenen')}>
			<button class="rounded-lg px-3 py-1.5 text-sm {layer === 'grundstueck' ? 'bg-glow font-semibold text-night' : 'bg-white/5 hover:bg-white/10'}" onclick={() => (layer = 'grundstueck')}>{tr('Grundstück')}</button>
			{#each sortedFloors(model).toReversed() as f (f.id)}
				<button class="rounded-lg px-3 py-1.5 text-sm {layer === f.id ? 'bg-glow font-semibold text-night' : 'bg-white/5 hover:bg-white/10'}" onclick={() => (layer = f.id)}>{f.name}</button>
			{/each}
			<button class="rounded-lg bg-white/5 px-2.5 py-1.5 text-sm hover:bg-white/10" onclick={() => addFloor(false)} title={tr('Etage oben hinzufügen')}>{tr('+ Etage')}</button>
			<button class="rounded-lg bg-white/5 px-2.5 py-1.5 text-sm hover:bg-white/10" onclick={() => addFloor(true)} title={tr('Keller hinzufügen')}>{tr('+ Keller')}</button>
		</nav>
		<div class="ml-auto flex items-center gap-1.5">
			<div class="flex rounded-lg bg-white/5 p-0.5 text-sm" role="group" aria-label={tr('Ansicht')}>
				{#each [['plan', tr('Plan')], ['beides', tr('Plan + 3D')], ['3d', '3D']] as [v, l] (v)}
					<button class="rounded-md px-2.5 py-1 {view === v ? 'bg-white/15 font-medium' : 'text-white/70'}" onclick={() => (view = v as typeof view)}>{l}</button>
				{/each}
			</div>
			<button class="rounded-lg px-2.5 py-1.5 text-sm text-white/80 hover:bg-white/10 disabled:opacity-40" onclick={undo} disabled={!past.length && !dirty} title={tr('Rückgängig (Strg+Z)')}>↶</button>
			<button class="rounded-lg px-2.5 py-1.5 text-sm text-white/80 hover:bg-white/10" onclick={redo} title={tr('Wiederholen (Strg+Y)')}>↷</button>
			<span role="status" class="max-w-72 truncate text-right text-xs {message.includes('fehlgeschlagen') ? 'text-red-200' : 'text-mint'}">{message || (dirty ? tr('Nicht gespeichert') : '')}</span>
			<button onclick={save} disabled={saving || !dirty} class="h-9 rounded-xl bg-glow px-4 text-sm font-semibold text-night disabled:opacity-50">{tr('Speichern')}</button>
		</div>
	</header>

	<div class="flex min-h-0 flex-1">
		<!-- Werkzeuge -->
		<aside class="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-white/10 py-2" aria-label={tr('Werkzeuge')}>
			{#each tools as t (t.id)}
				<button class="grid h-10 w-10 place-items-center rounded-xl {tool === t.id ? 'bg-glow text-night' : 'text-white/80 hover:bg-white/10'}" title="{tr(t.label ?? '')} ({t.key})" aria-label={tr(t.label ?? '')} aria-pressed={tool === t.id} onclick={() => (tool = t.id)}>
					<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d={t.icon} /></svg>
				</button>
			{/each}
			<div class="my-1 h-px w-8 bg-white/10"></div>
			<button class="grid h-10 w-10 place-items-center rounded-xl text-[11px] font-semibold {snapOn ? 'bg-white/15' : 'text-white/50 hover:bg-white/10'}" title={tr('Einrasten (5-cm-Raster, Ecken, rechte Winkel)')} aria-pressed={snapOn} onclick={() => (snapOn = !snapOn)}>⌗</button>
			{#if layer !== 'grundstueck'}
				<button class="grid h-10 w-10 place-items-center rounded-xl text-[11px] font-semibold {showHeat ? 'bg-white/15' : 'text-white/50 hover:bg-white/10'}" title={tr('WLAN-Ausleuchtung anzeigen')} aria-pressed={showHeat} onclick={() => (showHeat = !showHeat)}>📶</button>
			{/if}
			<button class="grid h-10 w-10 place-items-center rounded-xl text-white/70 hover:bg-white/10" title={tr('Ansicht einpassen')} onclick={fitPlan}>⤢</button>
		</aside>

		<!-- Plan + 3D -->
		<main class="flex min-w-0 flex-1 {view === 'beides' ? 'flex-col xl:flex-row' : ''}">
			{#if view !== '3d'}
				<div class="relative min-h-0 min-w-0 flex-1">
					<svg
						bind:this={svg}
						class="absolute inset-0 h-full w-full touch-none select-none {tool === 'auswahl' ? 'cursor-default' : 'cursor-crosshair'}"
						viewBox="{vb.x} {vb.y} {vb.w} {vb.h}"
						preserveAspectRatio="xMidYMid meet"
						role="application"
						aria-label={tr('Grundriss')}
						onpointerdown={down}
						onpointermove={move}
						onpointerup={up}
						onpointerleave={() => (cursor = null)}
						onwheel={wheel}
						ondblclick={dbl}
						oncontextmenu={(e) => e.preventDefault()}
					>
						<defs>
							<pattern id="g1" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M1 0H0V1" fill="none" stroke="rgba(255,255,255,.06)" stroke-width={sw} /></pattern>
							<pattern id="g5" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M5 0H0V5" fill="none" stroke="rgba(255,255,255,.12)" stroke-width={sw * 1.5} /></pattern>
						</defs>
						<rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#g1)" pointer-events="none" />
						<rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#g5)" pointer-events="none" />

						{#if model.underlay}
							<image href={model.underlay.file} x={model.underlay.at[0]} y={model.underlay.at[1]} width={ulSize[0] * model.underlay.mpp} height={ulSize[1] * model.underlay.mpp} opacity={layer === 'grundstueck' ? model.underlay.opacity : model.underlay.opacity * 0.25} transform="rotate({model.underlay.rot} {model.underlay.at[0]} {model.underlay.at[1]})" pointer-events="none" preserveAspectRatio="none" />
						{/if}
						<!-- Saugroboter-Karte unter den Wänden (beim Anpassen obenauf) -->
						{#if floor?.map?.entity && mapUrl && !mapAdj}
							{@const mp = floor.map}
							<image href={mapUrl} x={mp.at[0]} y={mp.at[1]} width={mp.w} height={mp.w * mapAspect} preserveAspectRatio="none" opacity={mp.opacity} transform="rotate({mp.rot} {mp.at[0]} {mp.at[1]})" pointer-events="none" />
						{/if}

						<!-- Grundstück -->
						{#if model.plot.length >= 3}
							<polygon points={model.plot.map((p) => p.join(',')).join(' ')} fill={layer === 'grundstueck' ? 'rgba(80,160,90,.08)' : 'none'} stroke="#8FF0C4" stroke-width={sw * 2.5} stroke-dasharray="{sw * 10} {sw * 6}" opacity={layer === 'grundstueck' ? 1 : 0.25} pointer-events="none" />
						{/if}
						{#each model.areas as a (a.id)}
							<polygon
								points={a.poly.map((p) => p.join(',')).join(' ')}
								fill={AREA_COLOR[a.kind]}
								fill-opacity={layer === 'grundstueck' ? 0.55 : 0.12}
								stroke={sel?.t === 'area' && sel.id === a.id ? '#FFB878' : AREA_COLOR[a.kind]}
								stroke-width={sw * 2}
								pointer-events={layer === 'grundstueck' ? 'auto' : 'none'}
								onpointerdown={(e) => {
									if (tool !== 'auswahl') return;
									e.stopPropagation();
									sel = { t: 'area', id: a.id };
								}}
							/>
						{/each}

						<!-- Etagen darunter/darüber als Hilfe -->
						{#if layer !== 'grundstueck'}
							{#each ghosts as g (g.id)}
								<polygon points={g.outline.map((p) => p.join(',')).join(' ')} fill="none" stroke="rgba(255,255,255,.35)" stroke-width={sw * 2} stroke-dasharray="{sw * 5} {sw * 5}" pointer-events="none" />
							{/each}
						{/if}

						<!-- Haus im Grundstück -->
						{#if layer === 'grundstueck'}
							{#each sortedFloors(model).filter((f) => f.level >= 0).slice(0, 1) as f (f.id)}
								<polygon points={f.outline.map((p) => p.join(',')).join(' ')} fill="rgba(255,184,120,.35)" stroke="#FFB878" stroke-width={sw * 3} class={tool === 'auswahl' ? 'cursor-move' : ''} role="presentation" onpointerdown={startHouse} />
								{@const b = bbox(f.outline)}
								<text x={b.x0 + b.w / 2} y={b.z0 + b.d / 2} font-size={fs * 1.3} fill="#fff" text-anchor="middle" dominant-baseline="middle" pointer-events="none">{tr('Haus ·')} {fmt(area(f.outline))} m²</text>
							{/each}
							{#each model.lamps ?? [] as l (l.id)}
								{@const on = get(l.entity)?.state === 'on'}
								<g class="cursor-move" role="presentation" onpointerdown={(e) => startObj(e, l.at, { t: 'lamp', id: l.id })}>
									<circle cx={l.at[0]} cy={l.at[1]} r={0.3} fill={on ? '#FFD36E' : 'rgba(255,211,110,.25)'} stroke={sel?.t === 'lamp' && sel.id === l.id ? '#fff' : '#FFD36E'} stroke-width={sw * 2.5} />
									<text x={l.at[0]} y={l.at[1]} dy={fs * 1.5} font-size={fs * 0.85} fill="#FFD36E" text-anchor="middle" pointer-events="none">{l.name}</text>
								</g>
							{/each}
							{#each model.trees as t (t.id)}
								<circle cx={t.at[0]} cy={t.at[1]} r={t.r} fill="rgba(70,140,70,.55)" stroke={sel?.t === 'tree' && sel.id === t.id ? '#FFB878' : '#3d7a3a'} stroke-width={sw * 2} class="cursor-move" role="presentation" onpointerdown={(e) => startObj(e, t.at, { t: 'tree', id: t.id })} />
							{/each}
						{/if}

						<!-- aktuelle Etage -->
						{#if floor}
							{#if heatUrl}
								<image href={heatUrl} x={heatBox.x} y={heatBox.y} width={heatBox.w} height={heatBox.h} opacity="0.5" preserveAspectRatio="none" style="image-rendering:auto" pointer-events="none" />
							{/if}
							{#if floor.outline.length >= 3}
								<polygon points={floor.outline.map((p) => p.join(',')).join(' ')} fill="rgba(255,255,255,.04)" stroke="#e9e4da" stroke-width={floor.outer} stroke-linejoin="miter" pointer-events="none" />
								{#each floor.outline as p, i (i)}
									{@const q = floor.outline[(i + 1) % floor.outline.length]}
									<text x={(p[0] + q[0]) / 2} y={(p[1] + q[1]) / 2} dy={-fs * 0.9} font-size={fs} fill="#7EE8F0" text-anchor="middle" pointer-events="none">{fmt(dist(p, q))} m</text>
								{/each}
							{/if}
							{#each floorOpenings(floor) as o (o.id)}
								{@const ln = openingLine(floor, o)}
								{#if ln}
									{@const isSel = sel?.t === 'opening' && sel.id === o.id}
									<line x1={ln[0][0]} y1={ln[0][1]} x2={ln[1][0]} y2={ln[1][1]} stroke={isSel ? '#fff' : OPENING_COLOR[o.kind]} stroke-width={floor.outer * 0.75} opacity={floor.openings ? 1 : 0.55} stroke-dasharray={floor.openings ? '' : `${sw * 6} ${sw * 4}`} class={tool === 'auswahl' || tool === 'fenster' ? 'cursor-ew-resize' : ''} role="presentation" onpointerdown={(e) => startOpening(e, o)} />
									{#if o.kind !== 'fenster'}<text x={o.at[0]} y={o.at[1]} dy={fs * 1.9} font-size={fs * 0.85} fill={OPENING_COLOR[o.kind]} text-anchor="middle" pointer-events="none">{o.kind === 'tuer' ? tr('Haustür') : o.kind === 'nebentuer' ? tr('Tür') : o.kind === 'terrasse' ? tr('Terrasse') : 'bodentief'}</text>{/if}
								{/if}
							{/each}
							{#each floor.walls as w (w.id)}
								<line x1={w.a[0]} y1={w.a[1]} x2={w.b[0]} y2={w.b[1]} stroke={sel?.t === 'wall' && sel.id === w.id ? '#FFB878' : '#cfc8ba'} stroke-width={w.t} stroke-linecap="square" class={tool === 'auswahl' ? 'cursor-move' : ''} role="presentation" onpointerdown={(e) => startWall(e, w)} />
								<text x={(w.a[0] + w.b[0]) / 2} y={(w.a[1] + w.b[1]) / 2} dy={fs * 1.6} font-size={fs * 0.85} fill="rgba(255,255,255,.6)" text-anchor="middle" pointer-events="none">{fmt(dist(w.a, w.b))}</text>
							{/each}
							{#each floor.doors ?? [] as d (d.id)}
								{@const w = wallOf(d)}
								{#if w}
									{@const g = doorGeom(w, d)}
									{@const dw = dist(g.p0, g.p1)}
									{@const leaf = [g.p0[0] + g.n[0] * dw, g.p0[1] + g.n[1] * dw]}
									{@const isSel = sel?.t === 'idoor' && sel.id === d.id}
									{@const col = isSel ? '#fff' : '#E8C38A'}
									<g class={tool === 'auswahl' || tool === 'innentuer' ? 'cursor-ew-resize' : ''} role="presentation" onpointerdown={(e) => startInnerDoor(e, d)}>
										<line x1={g.p0[0]} y1={g.p0[1]} x2={g.p1[0]} y2={g.p1[1]} stroke="#16151f" stroke-width={w.t + 0.03} />
										<line x1={g.p0[0]} y1={g.p0[1]} x2={leaf[0]} y2={leaf[1]} stroke={col} stroke-width={sw * 3} />
										<path d="M{leaf[0]} {leaf[1]} A{dw} {dw} 0 0 {(g.p1[0] - g.p0[0]) * g.n[1] - (g.p1[1] - g.p0[1]) * g.n[0] > 0 ? 0 : 1} {g.p1[0]} {g.p1[1]}" fill="rgba(232,195,138,.08)" stroke={col} stroke-width={sw * 1.5} stroke-dasharray="{sw * 5} {sw * 3}" />
									</g>
								{/if}
							{/each}
							{@const fb = floorBelow(model, floor)}
							{#each fb?.stairs ?? [] as st (st.id)}
								<polygon points={stairCorners(st).map((p) => p.join(',')).join(' ')} fill="rgba(176,138,94,.12)" stroke="#C9A57A" stroke-width={sw * 2} stroke-dasharray="{sw * 6} {sw * 4}" pointer-events="none" />
								<text x={stairCorners(st)[0][0]} y={stairCorners(st)[0][1]} dx={fs * 0.4} dy={fs * 1.3} font-size={fs * 0.8} fill="#C9A57A" pointer-events="none">{tr('Treppe von unten')}</text>
							{/each}
							{#each floor.stairs ?? [] as st (st.id)}
								{@const isSel = sel?.t === 'stair' && sel.id === st.id}
								{@const nS = Math.max(2, Math.round(floor.height / 0.18)) - 1}
								<g class="cursor-move" role="presentation" transform="rotate({st.rot} {st.at[0]} {st.at[1]})" onpointerdown={(e) => startObj(e, st.at, { t: 'stair', id: st.id })}>
									<rect x={st.at[0]} y={st.at[1]} width={st.w} height={st.d} fill="rgba(176,138,94,.3)" stroke={isSel ? '#fff' : '#C9A57A'} stroke-width={sw * 3} />
									{#if st.shape === 'u'}
										{@const pd = Math.min(st.d * 0.4, Math.max(0.9, (st.w - 0.06) / 2))}
										<line x1={st.at[0] + st.w / 2} y1={st.at[1] + pd} x2={st.at[0] + st.w / 2} y2={st.at[1] + st.d} stroke="#C9A57A" stroke-width={sw * 2} pointer-events="none" />
										<line x1={st.at[0]} y1={st.at[1] + pd} x2={st.at[0] + st.w} y2={st.at[1] + pd} stroke="#C9A57A" stroke-width={sw * 1.5} pointer-events="none" />
										<path d="M{st.at[0] + st.w / 4} {st.at[1] + st.d - 0.2} L{st.at[0] + st.w / 4} {st.at[1] + pd / 2} L{st.at[0] + (st.w * 3) / 4} {st.at[1] + pd / 2} L{st.at[0] + (st.w * 3) / 4} {st.at[1] + st.d - 0.25}" stroke="#FFB878" stroke-width={sw * 2.5} fill="none" pointer-events="none" />
									{:else}
										{#each Array.from({ length: nS - 1 }, (_, i) => i + 1) as i (i)}
											<line x1={st.at[0]} y1={st.at[1] + st.d - (i * st.d) / nS} x2={st.at[0] + st.w} y2={st.at[1] + st.d - (i * st.d) / nS} stroke="rgba(255,255,255,.45)" stroke-width={sw * 1.2} pointer-events="none" />
										{/each}
										<path d="M{st.at[0] + st.w / 2} {st.at[1] + st.d - 0.15} L{st.at[0] + st.w / 2} {st.at[1] + 0.25} M{st.at[0] + st.w / 2 - 0.18} {st.at[1] + 0.45} L{st.at[0] + st.w / 2} {st.at[1] + 0.2} L{st.at[0] + st.w / 2 + 0.18} {st.at[1] + 0.45}" stroke="#FFB878" stroke-width={sw * 2.5} fill="none" pointer-events="none" />
									{/if}
									<text x={st.at[0] + st.w / 2} y={st.at[1] + st.d} dy={fs * 1.3} font-size={fs * 0.85} fill="#FFB878" text-anchor="middle" pointer-events="none">{tr('hoch')}</text>
								</g>
							{/each}
							{#each floor.lamps as l (l.id)}
								{@const on = get(l.entity)?.state === 'on'}
								<circle cx={l.at[0]} cy={l.at[1]} r={0.28} fill={on ? '#FFD36E' : 'rgba(255,211,110,.25)'} stroke={sel?.t === 'lamp' && sel.id === l.id ? '#fff' : '#FFD36E'} stroke-width={sw * 2.5} class="cursor-move" role="presentation" onpointerdown={(e) => startObj(e, l.at, { t: 'lamp', id: l.id })} />
							{/each}
							{#each model.links as lk (lk.id)}
								{@const a = allNet.find((x) => x.d.id === lk.a)}
								{@const b = allNet.find((x) => x.d.id === lk.b)}
								{#if a && b && (a.f.id === floor.id || b.f.id === floor.id)}
									<line x1={a.d.at[0]} y1={a.d.at[1]} x2={b.d.at[0]} y2={b.d.at[1]} stroke={MEDIUM_COLOR[lk.medium]} stroke-width={sw * 3} stroke-dasharray={lk.medium === 'wlan' ? `${sw * 8} ${sw * 6}` : ''} opacity={a.f.id === b.f.id ? 1 : 0.5} pointer-events="none" />
								{/if}
							{/each}
							<!-- Geräte anderer Etagen (für Verbindungen) -->
							{#each allNet.filter((x) => x.f.id !== floor.id) as x (x.d.id)}
								<g opacity="0.4" class="cursor-pointer" role="presentation" onpointerdown={(e) => tool === 'link' && startObj(e, x.d.at, { t: 'net', id: x.d.id })}>
									<circle cx={x.d.at[0]} cy={x.d.at[1]} r={0.32} fill="none" stroke={VENDOR_COLOR[x.d.vendor]} stroke-width={sw * 3} stroke-dasharray="{sw * 4} {sw * 3}" />
									<text x={x.d.at[0]} y={x.d.at[1] - 0.5} font-size={fs * 0.8} fill="#fff" text-anchor="middle">{x.d.name} ({x.f.name})</text>
								</g>
							{/each}
							{#each floor.net as d (d.id)}
								<g class="cursor-move" role="presentation" onpointerdown={(e) => startObj(e, d.at, { t: 'net', id: d.id })}>
									<circle cx={d.at[0]} cy={d.at[1]} r={0.36} fill={VENDOR_COLOR[d.vendor]} stroke={(sel?.t === 'net' && sel.id === d.id) || linkFrom === d.id ? '#fff' : 'rgba(0,0,0,.5)'} stroke-width={sw * 3} />
									<text x={d.at[0]} y={d.at[1] + 0.12} font-size={fs * 0.9} fill="#0b0e13" font-weight="700" text-anchor="middle" pointer-events="none">{d.kind === 'router' ? 'R' : d.kind === 'switch' ? 'S' : d.kind === 'powerline' ? 'P' : tr('AP')}</text>
									<text x={d.at[0]} y={d.at[1] - 0.55} font-size={fs} fill="#fff" text-anchor="middle" pointer-events="none">{d.name}</text>
								</g>
							{/each}
						{/if}

						<!-- Gartenobjekte -->
						{#if layer === 'grundstueck'}
							{#each model.objects ?? [] as ob (ob.id)}
								{@const on = sel?.t === 'obj' && selId === ob.id}
								<g class="cursor-move" role="presentation" transform="rotate({ob.rot} {ob.at[0]} {ob.at[1]})" onpointerdown={(e) => startObj(e, ob.at, { t: 'obj', id: ob.id })}>
									{#if ob.kind === 'ueberdachung'}
										<rect x={ob.at[0]} y={ob.at[1]} width={ob.w} height={ob.d} fill="rgba(200,225,255,.25)" stroke={on ? '#fff' : '#9DB8FF'} stroke-width={sw * 3} stroke-dasharray="{sw * 8} {sw * 4}" />
										<text x={ob.at[0] + ob.w / 2} y={ob.at[1] + ob.d / 2} font-size={fs} fill="#fff" text-anchor="middle" dominant-baseline="middle" pointer-events="none">{ob.name}</text>
									{:else if ob.kind === 'treppe'}
										{@const st = stairSteps(ob.h, ob.d)}
										<rect x={ob.at[0]} y={ob.at[1]} width={ob.w} height={ob.d} fill="rgba(185,181,172,.35)" stroke={on ? '#fff' : '#b9b5ac'} stroke-width={sw * 3} />
										{#each Array.from({ length: st.n - 1 }, (_, i) => i + 1) as i (i)}
											<line x1={ob.at[0]} y1={ob.at[1] + ob.d - i * st.tread} x2={ob.at[0] + ob.w} y2={ob.at[1] + ob.d - i * st.tread} stroke="rgba(255,255,255,.55)" stroke-width={sw * 1.5} pointer-events="none" />
										{/each}
										<path d="M{ob.at[0] + ob.w / 2} {ob.at[1] + ob.d - 0.15} L{ob.at[0] + ob.w / 2} {ob.at[1] + 0.25} M{ob.at[0] + ob.w / 2 - 0.18} {ob.at[1] + 0.45} L{ob.at[0] + ob.w / 2} {ob.at[1] + 0.2} L{ob.at[0] + ob.w / 2 + 0.18} {ob.at[1] + 0.45}" stroke="#FFB878" stroke-width={sw * 2.5} fill="none" pointer-events="none" />
									{:else if ob.kind === 'carport' || ob.kind === 'gartenhaus'}
										{#if ob.kind === 'carport' && (ob.storeD ?? 0) > 0.3}
											<rect x={ob.at[0]} y={ob.at[1]} width={ob.w} height={Math.min(ob.d - 1, ob.storeD ?? 0)} fill="rgba(120,110,95,.45)" stroke="#c9c4b8" stroke-width={sw * 2} pointer-events="none" />
											<text x={ob.at[0] + ob.w / 2} y={ob.at[1] + Math.min(ob.d - 1, ob.storeD ?? 0) / 2} font-size={fs * 0.8} fill="#fff" text-anchor="middle" dominant-baseline="middle" pointer-events="none">{tr('Geräteraum')}</text>
										{/if}
										{#if ob.kind === 'carport'}
											{#each [['links', ob.at[0], ob.at[1], ob.at[0], ob.at[1] + ob.d], ['rechts', ob.at[0] + ob.w, ob.at[1], ob.at[0] + ob.w, ob.at[1] + ob.d], ['hinten', ob.at[0], ob.at[1], ob.at[0] + ob.w, ob.at[1]]] as [k, x1, y1, x2, y2] (k)}
												{@const wk = ob.walls?.[k as 'links' | 'rechts' | 'hinten']}
												{#if wk && wk !== 'offen'}<line x1={Number(x1)} y1={Number(y1)} x2={Number(x2)} y2={Number(y2)} stroke="#e9e4da" stroke-width={sw * 6} stroke-dasharray={wk === 'lamellen' ? `${sw * 3} ${sw * 3}` : ''} pointer-events="none" />{/if}
											{/each}
										{/if}
										{#if ob.kind === 'gartenhaus'}
											{#each ob.openings ?? [] as op (op.id)}
												{@const pp = objOpeningPos(ob, op)}
												{@const hw = Math.min(op.w, pp.len - 0.2) / 2}
												<line x1={ob.at[0] + pp.at[0] - pp.dir[0] * hw} y1={ob.at[1] + pp.at[1] - pp.dir[1] * hw} x2={ob.at[0] + pp.at[0] + pp.dir[0] * hw} y2={ob.at[1] + pp.at[1] + pp.dir[1] * hw} stroke={op.kind === 'tuer' ? '#E8C38A' : '#7EE8F0'} stroke-width={sw * 6} pointer-events="none" />
											{/each}
										{/if}
										<rect x={ob.at[0]} y={ob.at[1]} width={ob.w} height={ob.d} fill={ob.kind === 'carport' ? 'rgba(154,150,140,.25)' : 'rgba(176,138,94,.35)'} stroke={on ? '#fff' : ob.kind === 'carport' ? '#c9c4b8' : '#C9A57A'} stroke-width={sw * 3} stroke-dasharray={ob.kind === 'carport' ? `${sw * 8} ${sw * 4}` : ''} />
										<line x1={ob.at[0] + ob.w * 0.25} y1={ob.at[1] + ob.d} x2={ob.at[0] + ob.w * 0.75} y2={ob.at[1] + ob.d} stroke="#FFB878" stroke-width={sw * 5} pointer-events="none" />
										<text x={ob.at[0] + ob.w / 2} y={ob.at[1] + ob.d / 2} font-size={fs} fill="#fff" text-anchor="middle" dominant-baseline="middle" pointer-events="none">{ob.name}</text>
									{:else if ob.kind === 'garage'}
										{@const gw = gateW(ob)}
										<rect x={ob.at[0]} y={ob.at[1]} width={ob.w} height={ob.d} fill="rgba(239,234,224,.22)" stroke={on ? '#fff' : '#efeae0'} stroke-width={sw * 4} />
										{#if (ob.roof ?? 'flach') === 'sattel'}<line x1={ob.at[0] + ob.w / 2} y1={ob.at[1]} x2={ob.at[0] + ob.w / 2} y2={ob.at[1] + ob.d} stroke="rgba(255,255,255,.35)" stroke-width={sw * 2} stroke-dasharray="{sw * 6} {sw * 4}" pointer-events="none" />{/if}
										{#each gateXs(ob) as gx (gx)}
											<line x1={ob.at[0] + gx - gw / 2} y1={ob.at[1] + ob.d} x2={ob.at[0] + gx + gw / 2} y2={ob.at[1] + ob.d} stroke="#FFB878" stroke-width={sw * 7} pointer-events="none" />
										{/each}
										{#each ob.openings ?? [] as op (op.id)}
											{@const pp = objOpeningPos(ob, op)}
											{@const hw = Math.min(op.w, pp.len - 0.2) / 2}
											<line x1={ob.at[0] + pp.at[0] - pp.dir[0] * hw} y1={ob.at[1] + pp.at[1] - pp.dir[1] * hw} x2={ob.at[0] + pp.at[0] + pp.dir[0] * hw} y2={ob.at[1] + pp.at[1] + pp.dir[1] * hw} stroke={op.kind === 'tuer' ? '#E8C38A' : '#7EE8F0'} stroke-width={sw * 6} pointer-events="none" />
										{/each}
										<text x={ob.at[0] + ob.w / 2} y={ob.at[1] + ob.d / 2} font-size={fs} fill="#fff" text-anchor="middle" dominant-baseline="middle" pointer-events="none">{ob.name}</text>
										<text x={ob.at[0] + ob.w / 2} y={ob.at[1] + ob.d} dy={fs * 1.5} font-size={fs * 0.85} fill="#FFB878" text-anchor="middle" pointer-events="none">{tr('Tor')}</text>
									{:else if ob.kind === 'grill'}
										<rect x={ob.at[0] - 0.75} y={ob.at[1] - 0.3} width="1.5" height="0.6" rx="0.1" fill="#2b2b30" stroke={on ? '#fff' : '#FF7A2A'} stroke-width={sw * 3} />
										<text x={ob.at[0]} y={ob.at[1] - 0.6} font-size={fs} fill="#fff" text-anchor="middle" pointer-events="none">{ob.name}</text>
									{:else}
										{@const a = Math.min(360, Math.max(10, ob.arc))}
										{#if a >= 359}
											<circle cx={ob.at[0]} cy={ob.at[1]} r={ob.r} fill="rgba(126,200,255,.12)" stroke={on ? '#fff' : '#7EC8FF'} stroke-width={sw * 2} stroke-dasharray="{sw * 6} {sw * 4}" />
										{:else}
											{@const x2 = ob.at[0] + Math.cos((a * Math.PI) / 180) * ob.r}
											{@const y2 = ob.at[1] + Math.sin((a * Math.PI) / 180) * ob.r}
											<path d="M{ob.at[0]} {ob.at[1]} L{ob.at[0] + ob.r} {ob.at[1]} A{ob.r} {ob.r} 0 {a > 180 ? 1 : 0} 1 {x2} {y2} Z" fill="rgba(126,200,255,.12)" stroke={on ? '#fff' : '#7EC8FF'} stroke-width={sw * 2} stroke-dasharray="{sw * 6} {sw * 4}" />
										{/if}
										<circle cx={ob.at[0]} cy={ob.at[1]} r={0.22} fill="#7EC8FF" stroke="#0b0e13" stroke-width={sw * 2} />
									{/if}
								</g>
							{/each}
						{/if}

						<!-- Roboter / Tracker -->
						{#each (model.robots ?? []).filter((r) => (layer === 'grundstueck' ? r.kind !== 'sauger' : r.floor === layer)) as r (r.id)}
							<g class="cursor-move" role="presentation" onpointerdown={(e) => startObj(e, r.dock, { t: 'robot', id: r.id })}>
								<rect x={r.dock[0] - 0.4} y={r.dock[1] - 0.4} width="0.8" height="0.8" rx="0.2" fill={r.kind === 'maeher' ? '#f39200' : r.kind === 'sauger' ? '#e6e6ee' : '#7EE8F0'} stroke={sel?.t === 'robot' && selId === r.id ? '#fff' : 'rgba(0,0,0,.5)'} stroke-width={sw * 3} />
								<text x={r.dock[0]} y={r.dock[1] + 0.14} font-size={fs * 0.9} fill="#0b0e13" font-weight="700" text-anchor="middle" pointer-events="none">{r.kind === 'maeher' ? 'M' : r.kind === 'sauger' ? 'S' : 'T'}</text>
								<text x={r.dock[0]} y={r.dock[1] - 0.6} font-size={fs} fill="#fff" text-anchor="middle" pointer-events="none">{r.name}</text>
							</g>
						{/each}
						{#if floor?.map?.entity && mapUrl && mapAdj}
							{@const mp = floor.map}
							{@const mh = mp.w * mapAspect}
							<g transform="rotate({mp.rot} {mp.at[0]} {mp.at[1]})">
								<image href={mapUrl} x={mp.at[0]} y={mp.at[1]} width={mp.w} height={mh} preserveAspectRatio="none" opacity={mp.opacity} pointer-events="none" />
								{#if mapAdj}
									<rect x={mp.at[0]} y={mp.at[1]} width={mp.w} height={mh} fill="rgba(126,232,240,.06)" stroke="#7EE8F0" stroke-width={sw * 2} stroke-dasharray="{sw * 8} {sw * 5}" class="cursor-move" role="presentation" onpointerdown={(e) => startMap(e, 'map')} />
									<!-- Größe (Ecke unten rechts) -->
									<rect x={mp.at[0] + mp.w - sw * 9} y={mp.at[1] + mh - sw * 9} width={sw * 18} height={sw * 18} rx={sw * 4} fill="#7EE8F0" stroke="#0b0e13" stroke-width={sw * 2} class="cursor-nwse-resize" role="presentation" onpointerdown={(e) => startMap(e, 'mapsize')} />
									<!-- Drehen (Ecke oben rechts) -->
									<circle cx={mp.at[0] + mp.w} cy={mp.at[1]} r={sw * 10} fill="#FFB878" stroke="#0b0e13" stroke-width={sw * 2} class="cursor-grab" role="presentation" onpointerdown={(e) => startMap(e, 'maprot')} />
									<circle cx={mp.at[0]} cy={mp.at[1]} r={sw * 5} fill="#7EE8F0" pointer-events="none" />
								{/if}
							</g>
						{/if}

						<!-- Eckpunkte (ziehbar) -->
						{#if tool === 'auswahl'}
							{#if floor}
								{#each floor.outline as p, i (i)}
									<circle cx={p[0]} cy={p[1]} r={7 / pxPerM} fill={sel?.t === 'vertex' && sel.poly === 'outline' && sel.i === i ? '#FFB878' : '#fff'} stroke="#0b0e13" stroke-width={sw * 2} class="cursor-grab" role="presentation" onpointerdown={(e) => startPt(e, p, { t: 'vertex', poly: 'outline', i })} />
								{/each}
								{#each floor.walls as w (w.id)}
									{#each [w.a, w.b] as p, i (i)}
										<circle cx={p[0]} cy={p[1]} r={5 / pxPerM} fill="#cfc8ba" stroke="#0b0e13" stroke-width={sw * 1.5} class="cursor-grab" role="presentation" onpointerdown={(e) => startPt(e, p, { t: 'wall', id: w.id })} />
									{/each}
								{/each}
							{:else}
								{#each model.plot as p, i (i)}
									<circle cx={p[0]} cy={p[1]} r={7 / pxPerM} fill="#8FF0C4" stroke="#0b0e13" stroke-width={sw * 2} class="cursor-grab" role="presentation" onpointerdown={(e) => startPt(e, p, { t: 'vertex', poly: 'plot', i })} />
								{/each}
								{#each model.plot as p, i (i)}
									{@const q = model.plot[(i + 1) % model.plot.length]}
									<text x={(p[0] + q[0]) / 2} y={(p[1] + q[1]) / 2} dy={-fs * 0.8} font-size={fs} fill="#8FF0C4" text-anchor="middle" pointer-events="none">{fmt(dist(p, q))} m</text>
								{/each}
								{#if sel?.t === 'area'}
									{#each model.areas.find((a) => a.id === selId)?.poly ?? [] as p, i (i)}
										<circle cx={p[0]} cy={p[1]} r={6 / pxPerM} fill="#FFB878" stroke="#0b0e13" stroke-width={sw * 2} class="cursor-grab" role="presentation" onpointerdown={(e) => startPt(e, p, { t: 'area', id: selId })} />
									{/each}
								{/if}
							{/if}
						{/if}

						<!-- Zeichnen-Vorschau -->
						{#if draft.length}
							<polyline points={[...draft, ...(cursor ? [cursor] : [])].map((p) => p.join(',')).join(' ')} fill="none" stroke="#FFB878" stroke-width={sw * 3} />
							{#each draft as p, i (i)}<circle cx={p[0]} cy={p[1]} r={5 / pxPerM} fill={i === 0 ? '#FFB878' : '#fff'} />{/each}
							{#if cursor}<text x={cursor[0]} y={cursor[1]} dx={fs} dy={-fs} font-size={fs} fill="#FFB878">{fmt(dist(draft.at(-1)!, cursor))} m</text>{/if}
						{/if}
						{#if wallStart && cursor}
							<line x1={wallStart[0]} y1={wallStart[1]} x2={cursor[0]} y2={cursor[1]} stroke="#FFB878" stroke-width={0.115} />
							<text x={cursor[0]} y={cursor[1]} dx={fs} dy={-fs} font-size={fs} fill="#FFB878">{fmt(dist(wallStart, cursor))} m</text>
						{/if}
						{#if scaleA && cursor}
							<line x1={scaleA[0]} y1={scaleA[1]} x2={cursor[0]} y2={cursor[1]} stroke="#FFB878" stroke-width={sw * 3} />
						{/if}
						{#if cursor && tool !== 'auswahl'}
							<circle cx={cursor[0]} cy={cursor[1]} r={4 / pxPerM} fill="#FFB878" pointer-events="none" />
						{/if}
					</svg>
					<div class="pointer-events-none absolute bottom-2 left-2 rounded-lg bg-black/50 px-2.5 py-1 text-xs text-white/80">
						{#if tool === 'umriss' || tool === 'grenze' || tool === 'flaeche'}{tr('Punkte klicken · ersten Punkt oder Enter/Doppelklick schließt · Esc bricht ab')}
						{:else if tool === 'innentreppe'}{tr('Klicken = Treppe nach oben setzen (danach Größe, Form und Richtung rechts einstellen)')}
						{:else if tool === 'innentuer'}{floor?.walls.length ? tr('Auf eine Innenwand klicken = Innentür setzen · vorhandene entlang der Wand ziehen') : tr('Erst Innenwände ziehen (Werkzeug Innenwand, W)')}
						{:else if tool === 'fenster'}{tr('Auf eine Außenwand klicken =')} {OPENING_LABEL[openKind]} {tr('setzen · vorhandene entlang der Wand ziehen')}
						{:else if tool === 'wand'}{tr('Anfang und Ende klicken · weiterzeichnen · Doppelklick/Esc beendet')}
						{:else if tool === 'link'}{linkFrom ? tr('Von „{p0}“ – jetzt Ziel-Gerät klicken (auch auf anderen Etagen)', { p0: netName(linkFrom) }) : tr('Erstes Gerät klicken')}
						{:else if tool === 'massstab'}{model.underlay ? (scaleA ? tr('Zweiten Punkt klicken') : tr('Ersten Punkt einer bekannten Strecke klicken (z. B. Hauswand)')) : tr('Erst ein Luftbild laden')}
						{:else}{tr('Ziehen verschiebt · Leere Fläche ziehen = Ansicht verschieben · Mausrad = Zoom · Entf löscht')}{/if}
					</div>
				</div>
			{/if}
			{#if view !== 'plan'}
				<div class="relative min-h-[280px] min-w-0 flex-1 border-white/10 {view === 'beides' ? 'border-t xl:border-t-0 xl:border-l' : ''}">
					<View3D {model} opts={opts3d} {get} {version} {stamp} />
					<div class="absolute top-2 left-2 flex rounded-lg bg-black/50 p-0.5 text-xs" role="group" aria-label={tr('3D-Ansicht')}>
						{#each [['haus', tr('Haus')], ['grundriss', tr('Grundriss')], ['netz', tr('WLAN-Mesh')], ['energie', 'PV'], ['skizze', tr('Skizze')]] as [v, l] (v)}
							<button class="rounded-md px-2.5 py-1 whitespace-nowrap {mode3d === v ? 'bg-white/20 font-semibold' : 'text-white/75'}" onclick={() => (mode3d = v as Mode)}>{l}</button>
						{/each}
					</div>
					<div class="absolute top-11 left-2 flex flex-wrap rounded-lg bg-black/50 p-0.5 text-xs" role="group" aria-label={tr('Bleistift-Zeichnung')}>
						{#each [['architektur', tr('Architektur')], ['handskizze', tr('Hand')], ['blaupause', tr('Blaupause')], ['konstruktion', tr('Konstruktion')]] as [v, l] (v)}
							<button class="rounded-md px-2.5 py-1 {mode3d === 'linien' && style3d === v ? 'bg-white/20 font-semibold' : 'text-white/75'}" title={tr('Bleistift-Zeichnung: {l}', { l: l })} onclick={() => ((mode3d = 'linien'), (style3d = v as LineStyle))}>✎ {l}</button>
						{/each}
					</div>
					<div class="absolute top-2 right-2 flex rounded-lg bg-black/50 p-0.5 text-xs" role="group" aria-label={tr('Licht')}>
						<button class="rounded-md px-2.5 py-1 {day3d ? 'bg-white/20 font-semibold' : 'text-white/75'}" onclick={() => (day3d = true)} title={tr('Vorschau bei Tageslicht')}>{tr('☀ Tag')}</button>
						<button class="rounded-md px-2.5 py-1 {!day3d ? 'bg-white/20 font-semibold' : 'text-white/75'}" onclick={() => (day3d = false)} title={tr('Echter Sonnenstand aus Home Assistant (abends Nacht)')}>{tr('Echtzeit')}</button>
					</div>
				</div>
			{/if}
		</main>

		<!-- Eigenschaften -->
		<aside class="flex w-80 shrink-0 flex-col overflow-y-auto border-l border-white/10" aria-label={tr('Eigenschaften')}>
			<div class="flex border-b border-white/10 text-sm" role="tablist">
				{#each [['ebene', layer === 'grundstueck' ? tr('Grundstück') : tr('Etage')], ['dach', tr('Dach & PV')], ['netz', tr('Netzwerk')]] as [v, l] (v)}
					<button role="tab" aria-selected={tab === v} class="flex-1 px-2 py-2.5 {tab === v ? 'border-b-2 border-glow font-semibold' : 'text-white/65'}" onclick={() => (tab = v as typeof tab)}>{l}</button>
				{/each}
			</div>
			<div class="grid gap-4 p-4">
				<!-- Auswahl -->
				{#if selWall}
					<section class="grid gap-2 rounded-xl bg-white/5 p-3">
						<h3 class="text-sm font-semibold">{tr('Innenwand')}</h3>
						<label class="grid gap-1 text-xs">{tr('Länge (m)')}<input class={field} type="number" step="0.01" value={r2(dist(selWall.a, selWall.b))} onchange={(e) => setWallLen(num(e.currentTarget.value))} /></label>
						<label class="grid gap-1 text-xs">{tr('Dicke (m)')}<input class={field} type="number" step="0.005" value={selWall.t} onchange={(e) => edit(() => (selWall!.t = num(e.currentTarget.value) || 0.115))} /></label>
						<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={del}>{tr('Wand löschen')}</button>
					</section>
				{:else if selStair}
					{@const above = floor ? floorAbove(model, floor) : undefined}
					{@const H = floor?.height ?? 2.8}
					{@const nS = Math.max(2, Math.round(H / 0.18))}
					<section class="grid gap-2 rounded-xl bg-white/5 p-3">
						<h3 class="text-sm font-semibold">{tr('Treppe nach')} {above?.name ?? 'oben'}</h3>
						{#if !above}<p class="text-xs text-[#FFB878]">{tr('Über dieser Etage gibt es keine weitere – die Treppe wird erst mit einer Etage darüber gezeichnet.')}</p>{/if}
						<div class="grid grid-cols-2 gap-2">
							<label class="grid gap-1 text-xs">{tr('Form')}
								<select class={fieldSel} value={selStair.shape} onchange={(e) => edit(() => { selStair!.shape = e.currentTarget.value as 'gerade' | 'u'; if (selStair!.shape === 'u' && selStair!.w < 2) { selStair!.w = 2.2; selStair!.d = 2.6; } })}>
									<option value="gerade">{tr('gerade')}</option><option value="u">{tr('U-förmig mit Podest')}</option>
								</select>
							</label>
							<label class="grid gap-1 text-xs">{tr('Drehung')}
								<select class={fieldSel} value={String(((selStair.rot % 360) + 360) % 360)} onchange={(e) => edit(() => (selStair!.rot = Number(e.currentTarget.value)))}>
									<option value="0">{tr('hoch nach oben (Plan)')}</option><option value="90">{tr('hoch nach rechts')}</option><option value="180">{tr('hoch nach unten')}</option><option value="270">{tr('hoch nach links')}</option>
								</select>
							</label>
							<label class="grid gap-1 text-xs">{tr('Breite (m)')}<input class={field} type="number" step="0.05" min="0.6" value={selStair.w} onchange={(e) => edit(() => (selStair!.w = Math.max(0.6, num(e.currentTarget.value) || 1)))} /></label>
							<label class="grid gap-1 text-xs">{tr('Lauflänge (m)')}<input class={field} type="number" step="0.05" min="1" value={selStair.d} onchange={(e) => edit(() => (selStair!.d = Math.max(1, num(e.currentTarget.value) || 3.2)))} /></label>
						</div>
						<p class="text-xs text-white/70">{nS} {tr('Steigungen à')} {String(Math.round((H / nS) * 1000) / 10).replace('.', ',')} {tr('cm · Geschosshöhe')} {String(H).replace('.', ',')} m</p>
						<label class="flex items-center gap-2 text-xs"><input type="checkbox" checked={selStair.rail !== false} onchange={(e) => edit(() => (selStair!.rail = e.currentTarget.checked))} /> {tr('Geländer')}</label>
						<p class="text-xs text-white/55">{tr('Ziehen verschiebt · Antritt (unten) ist an der Seite mit „hoch“. In der Decke darüber entsteht das Treppenloch.')}</p>
						<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={del}>{tr('Treppe löschen')}</button>
					</section>
				{:else if selDoor}
					<section class="grid gap-2 rounded-xl bg-white/5 p-3">
						<h3 class="text-sm font-semibold">{tr('Innentür')}</h3>
						<div class="flex flex-wrap gap-1">
							{#each [[0.635, '63,5'], [0.76, '76'], [0.885, '88,5'], [1.01, '101'], [1.26, '126']] as [v, l] (v)}
								<button class="rounded-lg px-2.5 py-1 text-xs {Math.abs(selDoor.w - Number(v)) < 0.001 ? 'bg-glow font-semibold text-night' : 'bg-white/10 hover:bg-white/15'}" onclick={() => edit(() => (selDoor!.w = Number(v)))}>{l} cm</button>
							{/each}
						</div>
						<div class="grid grid-cols-2 gap-2">
							<label class="grid gap-1 text-xs">{tr('Breite (m)')}<input class={field} type="number" step="0.01" min="0.4" value={selDoor.w} onchange={(e) => edit(() => (selDoor!.w = Math.max(0.4, num(e.currentTarget.value) || 0.885)))} /></label>
							<label class="grid gap-1 text-xs">{tr('Höhe (m)')}<input class={field} type="number" step="0.01" min="1.5" value={selDoor.h} onchange={(e) => edit(() => (selDoor!.h = Math.max(1.5, num(e.currentTarget.value) || 2.01)))} /></label>
						</div>
						<div class="flex flex-wrap gap-2">
							<button class="rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/15" onclick={() => edit(() => (selDoor!.hinge = selDoor!.hinge === 'links' ? 'rechts' : 'links'))}>{tr('Anschlag wechseln')}</button>
							<button class="rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/15" onclick={() => edit(() => (selDoor!.side = selDoor!.side === 1 ? -1 : 1))}>{tr('Aufschlag andere Seite')}</button>
						</div>
						<p class="text-xs text-white/60">{tr('Entlang der Wand ziehen zum Verschieben · Entf löscht. Breiten sind Rohbau-Richtmaße.')}</p>
						<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={del}>{tr('Tür löschen')}</button>
					</section>
				{:else if selOpening}
					<section class="grid gap-2 rounded-xl bg-white/5 p-3">
						<h3 class="text-sm font-semibold">{OPENING_LABEL[selOpening.kind]}</h3>
						<select class={fieldSel} value={selOpening.kind} onchange={(e) => edit(() => { const k = e.currentTarget.value as OpeningKind; Object.assign(selOpening!, { kind: k, ...OPENING_SIZE[k] }); })}>
							{#each Object.entries(OPENING_LABEL) as [k, l] (k)}<option value={k}>{l}</option>{/each}
						</select>
						<div class="grid grid-cols-3 gap-2">
							<label class="grid gap-1 text-xs">{tr('Breite (m)')}<input class={field} type="number" step="0.05" min="0.3" value={selOpening.w} onchange={(e) => edit(() => (selOpening!.w = Math.max(0.3, num(e.currentTarget.value) || 1)))} /></label>
							<label class="grid gap-1 text-xs">{tr('Höhe (m)')}<input class={field} type="number" step="0.05" min="0.3" value={selOpening.h} onchange={(e) => edit(() => (selOpening!.h = Math.max(0.3, num(e.currentTarget.value) || 1)))} /></label>
							<label class="grid gap-1 text-xs">{tr('Brüstung (m)')}<input class={field} type="number" step="0.05" min="0" value={selOpening.sill} onchange={(e) => edit(() => (selOpening!.sill = Math.max(0, num(e.currentTarget.value))))} /></label>
						</div>
						<p class="text-xs text-white/60">{tr('Im Plan entlang der Wand ziehen zum Verschieben · Entf löscht.')}</p>
						<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={del}>{isDoor(selOpening.kind) || selOpening.kind === 'terrasse' ? tr('Tür') : tr('Fenster')} {tr('löschen')}</button>
					</section>
				{:else if selLamp}
					<section class="grid gap-2 rounded-xl bg-white/5 p-3">
						<h3 class="text-sm font-semibold">{tr('Lampe')}</h3>
						<label class="grid gap-1 text-xs">{tr('Name')}<input class={field} value={selLamp.name} onchange={(e) => edit(() => (selLamp!.name = e.currentTarget.value))} /></label>
						<span class="text-xs">{tr('Licht in Home Assistant')}</span>
						<EntityPicker value={selLamp.entity} domains={['light', 'switch']} onpick={(id) => edit(() => (selLamp!.entity = id))} />
						<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={del}>{tr('Lampe löschen')}</button>
					</section>
				{:else if selArea}
					<section class="grid gap-2 rounded-xl bg-white/5 p-3">
						<h3 class="text-sm font-semibold">{tr('Fläche ·')} {fmt(area(selArea.poly))} m²</h3>
						<select class={fieldSel} value={selArea.kind} onchange={(e) => edit(() => (selArea!.kind = e.currentTarget.value as AreaKind))}>
							{#each Object.entries(AREA_LABEL) as [k, l] (k)}<option value={k}>{l}</option>{/each}
						</select>
						<div class="grid grid-cols-2 gap-2">
							<label class="grid gap-1 text-xs">{tr('Breite (m)')}<input class={field} type="number" step="0.1" min="0.2" value={r2(selAreaBox?.w ?? 0)} onchange={(e) => edit(() => (selArea!.poly = rectArea(selArea!.poly, num(e.currentTarget.value), bbox(selArea!.poly).d)))} /></label>
							<label class="grid gap-1 text-xs">{tr('Länge (m)')}<input class={field} type="number" step="0.1" min="0.2" value={r2(selAreaBox?.d ?? 0)} onchange={(e) => edit(() => (selArea!.poly = rectArea(selArea!.poly, bbox(selArea!.poly).w, num(e.currentTarget.value))))} /></label>
						</div>
						<p class="text-xs text-white/55">{tr('Maße eintippen macht die Fläche zum Rechteck (linke obere Ecke bleibt). Eckpunkte lassen sich weiter einzeln ziehen.')}</p>
						<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={del}>{tr('Fläche löschen')}</button>
					</section>
				{:else if selObj}
					{@const ob = selObj}
					<section class="grid gap-2 rounded-xl bg-white/5 p-3">
						<h3 class="text-sm font-semibold">{OBJ_LABEL[ob.kind]}</h3>
						<label class="grid gap-1 text-xs">{tr('Name')}<input class={field} value={ob.name} onchange={(e) => edit(() => (ob.name = e.currentTarget.value))} /></label>
						<div class="grid grid-cols-2 gap-2">
							<label class="grid gap-1 text-xs">{tr('Drehung (°)')}<input class={field} type="number" step="5" value={ob.rot} onchange={(e) => edit(() => (ob.rot = num(e.currentTarget.value)))} /></label>
							{#if ob.kind === 'ueberdachung'}
								<label class="grid gap-1 text-xs">{tr('Höhe vorne (m)')}<input class={field} type="number" step="0.05" value={ob.h} onchange={(e) => edit(() => (ob.h = num(e.currentTarget.value) || 2.4))} /></label>
								<label class="grid gap-1 text-xs">{tr('Breite (m)')}<input class={field} type="number" step="0.1" value={ob.w} onchange={(e) => edit(() => (ob.w = num(e.currentTarget.value) || 4))} /></label>
								<label class="grid gap-1 text-xs">{tr('Tiefe (m)')}<input class={field} type="number" step="0.1" value={ob.d} onchange={(e) => edit(() => (ob.d = num(e.currentTarget.value) || 3))} /></label>
							{:else if ob.kind === 'treppe'}
								{@const st = stairSteps(ob.h, ob.d)}
								<label class="grid gap-1 text-xs">{tr('Höhe gesamt (m)')}<input class={field} type="number" step="0.05" min="0.15" value={ob.h} onchange={(e) => edit(() => (ob.h = Math.max(0.15, num(e.currentTarget.value) || 0.9)))} /></label>
								<label class="grid gap-1 text-xs">{tr('Breite (m)')}<input class={field} type="number" step="0.05" min="0.6" value={ob.w} onchange={(e) => edit(() => (ob.w = Math.max(0.6, num(e.currentTarget.value) || 1.2)))} /></label>
								<label class="grid gap-1 text-xs">{tr('Lauflänge (m)')}<input class={field} type="number" step="0.05" min="0.25" value={ob.d} onchange={(e) => edit(() => (ob.d = Math.max(0.25, num(e.currentTarget.value) || 2.4)))} /></label>
								<span class="self-end pb-2 text-xs text-white/70">{st.n} {tr('Stufen ·')} {Math.round(st.rise * 100)} × {Math.round(st.tread * 100)} cm</span>
								<label class="col-span-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={ob.rail !== false} onchange={(e) => edit(() => (ob.rail = e.currentTarget.checked))} /> {tr('Geländer beidseitig')}</label>
							{:else if ob.kind === 'carport' || ob.kind === 'gartenhaus'}
								<label class="grid gap-1 text-xs">{ob.kind === 'carport' ? tr('Durchfahrtshöhe (m)') : tr('Wandhöhe (m)')}<input class={field} type="number" step="0.05" value={ob.h} onchange={(e) => edit(() => (ob.h = Math.max(1.6, num(e.currentTarget.value) || 2.2)))} /></label>
								<label class="grid gap-1 text-xs">{tr('Breite (m)')}<input class={field} type="number" step="0.1" value={ob.w} onchange={(e) => edit(() => (ob.w = Math.max(1, num(e.currentTarget.value) || 3)))} /></label>
								<label class="grid gap-1 text-xs">{tr('Tiefe (m)')}<input class={field} type="number" step="0.1" value={ob.d} onchange={(e) => edit(() => (ob.d = Math.max(1, num(e.currentTarget.value) || 3)))} /></label>
								<label class="grid gap-1 text-xs">{tr('Dach')}
									<select class={fieldSel} value={ob.roof ?? (ob.kind === 'carport' ? 'flach' : 'sattel')} onchange={(e) => edit(() => (ob.roof = e.currentTarget.value as 'flach' | 'sattel' | 'pult'))}>
										<option value="flach">{tr('Flachdach')}{ob.kind === 'carport' ? tr(' (Alu)') : ''}</option><option value="pult">{tr('Pultdach')}</option><option value="sattel">{tr('Satteldach')}{ob.kind === 'carport' ? tr(' (Holz)') : ''}</option>
									</select>
								</label>
							{:else if ob.kind === 'garage'}
								<label class="grid gap-1 text-xs">{tr('Wandhöhe (m)')}<input class={field} type="number" step="0.05" value={ob.h} onchange={(e) => edit(() => (ob.h = Math.max(2.3, num(e.currentTarget.value) || 2.6)))} /></label>
								<label class="grid gap-1 text-xs">{tr('Breite (m)')}<input class={field} type="number" step="0.1" value={ob.w} onchange={(e) => edit(() => (ob.w = Math.max(2.4, num(e.currentTarget.value) || 3.5)))} /></label>
								<label class="grid gap-1 text-xs">{tr('Tiefe (m)')}<input class={field} type="number" step="0.1" value={ob.d} onchange={(e) => edit(() => (ob.d = Math.max(3, num(e.currentTarget.value) || 6.5)))} /></label>
								<label class="grid gap-1 text-xs">{tr('Dach')}
									<select class={fieldSel} value={ob.roof ?? 'flach'} onchange={(e) => edit(() => (ob.roof = e.currentTarget.value as 'flach' | 'sattel' | 'pult'))}>
										<option value="flach">{tr('Flachdach')}</option><option value="pult">{tr('Pultdach')}</option><option value="sattel">{tr('Satteldach')}</option>
									</select>
								</label>
								<label class="grid gap-1 text-xs">{tr('Tore')}
									<select class={fieldSel} value={String(ob.gates ?? 1)} onchange={(e) => edit(() => (ob.gates = Number(e.currentTarget.value)))}>
										<option value="1">{tr('1 Tor')}</option><option value="2">{tr('2 Tore')}</option><option value="3">{tr('3 Tore')}</option>
									</select>
								</label>
								<label class="grid gap-1 text-xs">{tr('Torbreite (m)')}<input class={field} type="number" step="0.05" value={ob.gw ?? 2.5} onchange={(e) => edit(() => (ob.gw = Math.max(0.8, num(e.currentTarget.value) || 2.5)))} /></label>
							{:else if ob.kind === 'regner'}
								<label class="grid gap-1 text-xs">{tr('Wurfweite (m)')}<input class={field} type="number" step="0.5" value={ob.r} onchange={(e) => edit(() => (ob.r = num(e.currentTarget.value) || 5))} /></label>
								<label class="grid gap-1 text-xs">{tr('Sektor (°)')}
									<select class={fieldSel} value={String(ob.arc)} onchange={(e) => edit(() => (ob.arc = Number(e.currentTarget.value)))}>
										{#each [90, 180, 270, 360] as a (a)}<option value={String(a)}>{a === 360 ? tr('Vollkreis') : a + '°'}</option>{/each}
									</select>
								</label>
							{/if}
						</div>
						{#if ob.kind === 'carport'}
							<div class="grid grid-cols-2 gap-2">
								<label class="grid gap-1 text-xs">{tr('Geräteraum hinten (Tiefe m, 0 = keiner)')}<input class={field} type="number" step="0.1" min="0" value={ob.storeD ?? 0} onchange={(e) => edit(() => (ob.storeD = Math.max(0, num(e.currentTarget.value))))} /></label>
								<label class="grid gap-1 text-xs">{tr('Tür Geräteraum')}
									<select class={fieldSel} value={ob.storeDoor ?? 'vorne'} disabled={!(ob.storeD ?? 0)} onchange={(e) => edit(() => (ob.storeDoor = e.currentTarget.value as 'vorne' | 'links' | 'rechts'))}>
										<option value="vorne">{tr('zum Stellplatz')}</option><option value="links">{tr('links außen')}</option><option value="rechts">{tr('rechts außen')}</option>
									</select>
								</label>
								{#each ['links', 'rechts', 'hinten'] as sd (sd)}
									<label class="grid gap-1 text-xs">{tr('Seitenwand')} {sd}
										<select class={fieldSel} value={ob.walls?.[sd as 'links' | 'rechts' | 'hinten'] ?? 'offen'} onchange={(e) => edit(() => (ob.walls = { ...(ob.walls ?? {}), [sd]: e.currentTarget.value as SideWall }))}>
											{#each Object.entries(SIDE_WALL_LABEL) as [k, l] (k)}<option value={k}>{l}</option>{/each}
										</select>
									</label>
								{/each}
							</div>
							<div class="flex flex-wrap gap-1">
								<button class="rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15" onclick={() => edit(() => Object.assign(ob, { w: 3.2, d: 5.5 }))}>{tr('Einzelcarport')}</button>
								<button class="rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15" onclick={() => edit(() => Object.assign(ob, { w: 6, d: 5.5 }))}>{tr('Doppelcarport')}</button>
							</div>
						{:else if ob.kind === 'gartenhaus'}
							<div class="flex flex-wrap gap-1">
								<button class="rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15" onclick={() => edit(() => Object.assign(ob, { w: 2, d: 2 }))}>{tr('Klein 2 × 2')}</button>
								<button class="rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15" onclick={() => edit(() => Object.assign(ob, { w: 3, d: 2.5 }))}>{tr('Mittel 3 × 2,5')}</button>
								<button class="rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15" onclick={() => edit(() => Object.assign(ob, { w: 4, d: 3 }))}>{tr('Groß 4 × 3')}</button>
							</div>
						{/if}
						{#if ob.kind === 'garage'}
							<div class="flex flex-wrap gap-1">
								<button class="rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15" onclick={() => edit(() => Object.assign(ob, { w: 3.5, d: 6.5, gates: 1, gw: 2.5 }))}>{tr('Einzelgarage')}</button>
								<button class="rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15" onclick={() => edit(() => Object.assign(ob, { w: 6, d: 6.5, gates: 1, gw: 5 }))}>{tr('Doppelgarage, 1 Tor')}</button>
								<button class="rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15" onclick={() => edit(() => Object.assign(ob, { w: 6, d: 6.5, gates: 2, gw: 2.5 }))}>{tr('Doppelgarage, 2 Tore')}</button>
							</div>
						{/if}
						{#if ob.kind !== 'treppe'}<span class="text-xs">{ob.kind === 'carport' || ob.kind === 'gartenhaus' ? tr('Licht (optional)') : ob.kind === 'garage' ? tr('Garagentor (Antrieb oder Tor-Sensor, optional)') : ob.kind === 'ueberdachung' ? tr('LED-Beleuchtung (optional)') : ob.kind === 'grill' ? tr('Temperatur (raucht ab 60 °C)') : tr('Ventil / Bewässerungszone')}</span>
						<EntityPicker value={ob.entity} domains={ob.kind === 'carport' || ob.kind === 'gartenhaus' ? ['light', 'switch'] : ob.kind === 'garage' ? ['cover', 'binary_sensor', 'sensor', 'event'] : ob.kind === 'ueberdachung' ? ['light', 'switch'] : ob.kind === 'grill' ? ['sensor'] : ['switch', 'valve', 'input_boolean']} onpick={(id) => edit(() => (ob.entity = id))} />{/if}
						{#if ob.kind === 'garage' || ob.kind === 'gartenhaus'}
							<div class="grid gap-2 border-t border-white/10 pt-2">
								<div class="flex items-center justify-between gap-2">
									<span class="text-xs font-semibold">Fenster & Türen</span>
									<span class="flex gap-1">
										<button class="rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15" onclick={() => edit(() => (ob.openings = [...(ob.openings ?? []), newObjOpening('fenster')]))}>{tr('+ Fenster')}</button>
										<button class="rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15" onclick={() => edit(() => (ob.openings = [...(ob.openings ?? []), newObjOpening('tuer')]))}>{tr('+ Tür')}</button>
									</span>
								</div>
								{#each ob.openings ?? [] as op, i (op.id)}
									<div class="grid gap-2 rounded-lg bg-white/5 p-2">
										<div class="flex items-center justify-between">
											<span class="text-xs">{op.kind === 'tuer' ? tr('Tür') : tr('Fenster')} {i + 1}</span>
											<button class="text-xs text-red-200 hover:underline" onclick={() => edit(() => (ob.openings = (ob.openings ?? []).filter((x) => x.id !== op.id)))}>{tr('Entfernen')}</button>
										</div>
										<div class="grid grid-cols-2 gap-2">
											<label class="grid gap-1 text-xs">{tr('Wand')}
												<select class={fieldSel} value={op.side} onchange={(e) => edit(() => (op.side = e.currentTarget.value as ObjSide))}>
													{#each Object.entries(OBJ_SIDE_LABEL) as [k, l] (k)}<option value={k}>{l}</option>{/each}
												</select>
											</label>
											<label class="grid gap-1 text-xs">{tr('Breite (m)')}<input class={field} type="number" step="0.05" min="0.3" value={op.w} onchange={(e) => edit(() => (op.w = Math.max(0.3, num(e.currentTarget.value) || 0.8)))} /></label>
											<label class="grid gap-1 text-xs">{tr('Höhe (m)')}<input class={field} type="number" step="0.05" min="0.3" value={op.h} onchange={(e) => edit(() => (op.h = Math.max(0.3, num(e.currentTarget.value) || 1)))} /></label>
											{#if op.kind === 'fenster'}<label class="grid gap-1 text-xs">{tr('Brüstung (m)')}<input class={field} type="number" step="0.05" min="0.1" value={op.sill} onchange={(e) => edit(() => (op.sill = Math.max(0.1, num(e.currentTarget.value))))} /></label>{/if}
										</div>
										<label class="grid gap-1 text-xs">{tr('Links ↔ rechts (von außen gesehen)')}<input type="range" min="0" max="1" step="0.01" value={op.u} oninput={(e) => ((op.u = num(e.currentTarget.value)), (dirty = true))} onchange={changed} /></label>
									</div>
								{/each}
								{#if ob.kind === 'garage'}<p class="text-xs text-white/55">{tr('„Vorne“ ist die Torseite – dort nur neben den Toren Platz lassen.')}</p>{/if}
							</div>
						{/if}
						{#if ob.kind === 'garage' && ob.entity}
							<label class="flex items-center gap-2 text-xs"><input type="checkbox" checked={!!ob.invert} onchange={(e) => edit(() => (ob.invert = e.currentTarget.checked))} /> {tr('Tor-Signal umkehren (zeigt offen, wenn es zu ist)')}</label>
						{/if}
						{#if ob.kind === 'garage'}
							<span class="text-xs">{tr('Außenlicht (optional)')}</span>
							<EntityPicker value={ob.entity2} domains={['light', 'switch']} onpick={(id) => edit(() => (ob.entity2 = id))} />
						{/if}
						{#if ob.kind === 'grill'}
							<span class="text-xs">{tr('Brenner oder Licht (optional)')}</span>
							<EntityPicker value={ob.entity2} domains={['switch', 'light', 'binary_sensor', 'input_boolean']} onpick={(id) => edit(() => (ob.entity2 = id))} />
						{/if}
						<p class="text-xs text-white/55">{ob.kind === 'treppe' ? tr('Der Punkt ist die linke obere Ecke: unten ist vorne (Pfeil zeigt nach oben). Mit „Drehung“ ausrichten, z. B. an Carport, Haustür oder Terrasse.') : ob.kind === 'carport' ? tr('Der Punkt ist die hintere linke Ecke, die Einfahrt liegt vorne (orange). Drehung anpassen.') : ob.kind === 'gartenhaus' ? tr('Der Punkt ist die hintere linke Ecke, die Tür liegt vorne (orange). Drehung anpassen.') : ob.kind === 'garage' ? tr('Der Punkt ist die hintere linke Ecke, das Tor liegt vorne (Drehung anpassen). Mit Antrieb, Sensor oder Ereignis (event.*: letzter Typ z. B. „opened“/„closed“) fährt das Tor im 3D auf und zu.') : ob.kind === 'ueberdachung' ? tr('Der Punkt ist die Ecke an der Hauswand; die Überdachung geht nach vorne (Drehung anpassen).') : ob.kind === 'regner' ? tr('Ist das Ventil offen, sprüht der Regner in 3D und der Rasen wird nass. Mehrere Regner können dieselbe Zone haben.') : tr('Bei Hitze raucht der Grill und glüht.')}</p>
						<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={del}>{tr('Entfernen')}</button>
					</section>
				{:else if selRobot}
					{@const rb = selRobot}
					<section class="grid gap-2 rounded-xl bg-white/5 p-3">
						<h3 class="text-sm font-semibold">{rb.kind === 'maeher' ? tr('Mähroboter') : rb.kind === 'sauger' ? tr('Saugroboter') : tr('GPS-Tracker')}</h3>
						<label class="grid gap-1 text-xs">{tr('Name')}<input class={field} value={rb.name} onchange={(e) => edit(() => (rb.name = e.currentTarget.value))} /></label>
						<label class="grid gap-1 text-xs">{tr('Art')}
							<select class={fieldSel} value={rb.kind} onchange={(e) => edit(() => (rb.kind = e.currentTarget.value as typeof rb.kind))}>
								<option value="maeher">{tr('Mähroboter')}</option><option value="sauger">{tr('Saugroboter')}</option><option value="tracker">{tr('GPS-Tracker (Auto, Handy …)')}</option>
							</select>
						</label>
						<span class="text-xs">{rb.kind === 'tracker' ? tr('Person oder Tracker') : tr('Gerät in Home Assistant')}</span>
						<EntityPicker value={rb.entity} domains={rb.kind === 'maeher' ? ['lawn_mower', 'device_tracker', 'vacuum'] : rb.kind === 'sauger' ? ['vacuum'] : ['device_tracker', 'person']} onpick={(id) => edit(() => (rb.entity = id))} />
						{#if rb.kind !== 'tracker'}
							<span class="text-xs">{tr('Akku (falls nicht im Gerät)')}</span>
							<EntityPicker value={rb.batteryEntity} domains={['sensor']} onpick={(id) => edit(() => (rb.batteryEntity = id))} />
							<span class="text-xs">{tr('Fehler-Sensor (optional)')}</span>
							<EntityPicker value={rb.errorEntity} domains={['sensor']} onpick={(id) => edit(() => (rb.errorEntity = id))} />
						{/if}
						{#if rb.kind === 'maeher'}
							<span class="text-xs">{tr('Mähflächen (keine Auswahl = alle Rasenflächen)')}</span>
							{#each model.areas.filter((a) => a.kind === 'rasen') as a, i (a.id)}
								<label class="flex items-center gap-2 text-sm"><input type="checkbox" class="rounded" checked={rb.areas.includes(a.id)} onchange={(e) => edit(() => (rb.areas = e.currentTarget.checked ? [...rb.areas, a.id] : rb.areas.filter((x) => x !== a.id)))} /> {tr('Rasen')} {i + 1} · {fmt(area(a.poly))} m²</label>
							{/each}
						{/if}
						{#if rb.kind !== 'tracker'}<button class="rounded-xl bg-white/10 px-3 py-2 text-sm hover:bg-white/15" onclick={() => { demo = demo?.id === rb.id ? null : { id: rb.id, start: Date.now() }; if (view === 'plan') view = 'beides'; }}>{demo?.id === rb.id ? tr('Vorführung beenden') : tr('Bahnen vorführen (Zeitraffer)')}</button>{/if}
						<p class="text-xs text-white/55">{rb.kind === 'tracker' ? tr('Wird an der GPS-Position angezeigt – dafür unter „Grundstück“ den Standort festlegen.') : tr('Das Quadrat ist die Ladestation. Hat das Gerät GPS, wird die echte Position gezeigt; sonst fährt es in 3D geschätzte Bahnen und hinterlässt gemähte Streifen.')}</p>
						<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={del}>{tr('Entfernen')}</button>
					</section>
				{:else if selTree}
					<section class="grid gap-2 rounded-xl bg-white/5 p-3">
						<h3 class="text-sm font-semibold">{tr('Baum')}</h3>
						<label class="grid gap-1 text-xs">{tr('Kronenradius (m)')}<input class={field} type="number" step="0.5" value={selTree.r} onchange={(e) => edit(() => (selTree!.r = num(e.currentTarget.value) || 2))} /></label>
						<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={del}>{tr('Baum löschen')}</button>
					</section>
				{:else if sel?.t === 'vertex'}
					{@const poly = sel.poly === 'outline' ? floor?.outline : model.plot}
					{#if poly && poly[sel.i]}
						{@const i = sel.i}
						<section class="grid gap-2 rounded-xl bg-white/5 p-3">
							<h3 class="text-sm font-semibold">{tr('Eckpunkt')} {i + 1}</h3>
							<div class="grid grid-cols-2 gap-2">
								<label class="grid gap-1 text-xs">X (m)<input class={field} type="number" step="0.01" value={poly[i][0]} onchange={(e) => edit(() => (poly[i][0] = num(e.currentTarget.value)))} /></label>
								<label class="grid gap-1 text-xs">Y (m)<input class={field} type="number" step="0.01" value={poly[i][1]} onchange={(e) => edit(() => (poly[i][1] = num(e.currentTarget.value)))} /></label>
							</div>
							<label class="grid gap-1 text-xs">{tr('Länge zur nächsten Ecke (m)')}<input class={field} type="number" step="0.01" value={r2(dist(poly[i], poly[(i + 1) % poly.length]))} onchange={(e) => setEdgeLen(poly, i, num(e.currentTarget.value))} /></label>
							<button class="justify-self-start text-sm text-white/80 hover:underline" onclick={() => edit(() => poly.splice(i + 1, 0, [r2((poly[i][0] + poly[(i + 1) % poly.length][0]) / 2), r2((poly[i][1] + poly[(i + 1) % poly.length][1]) / 2)]))}>{tr('Punkt dahinter einfügen')}</button>
							<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={del} disabled={poly.length <= 3}>{tr('Eckpunkt löschen')}</button>
						</section>
					{/if}
				{/if}

				{#if tab === 'ebene' && layer === 'grundstueck'}
					<section class="grid gap-2">
						<h3 class="text-sm font-semibold">{tr('Grundstück ·')} {fmt(area(model.plot))} m²</h3>
						<div class="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
							<label class="grid gap-1 text-xs">{tr('Breite Ost–West (m)')}<input class={field} type="number" step="0.5" min="1" bind:value={plotW} /></label>
							<span class="pb-2 text-white/50">×</span>
							<label class="grid gap-1 text-xs">{tr('Länge Nord–Süd (m)')}<input class={field} type="number" step="0.5" min="1" bind:value={plotD} /></label>
						</div>
						<button class="justify-self-start rounded-lg bg-glow px-3 py-1.5 text-sm font-semibold text-night disabled:opacity-40" disabled={!(plotW > 0 && plotD > 0)} onclick={rectPlot}>{tr('Als Rechteck übernehmen (')}{fmt(plotW * plotD)} m²)</button>
						<p class="text-xs text-white/60">{tr('Rechteck mittig ums Haus bzw. ums bisherige Grundstück. Für schiefe Grundstücke: Werkzeug „Grundstücksgrenze“, Eckpunkte ziehen oder Längen eintippen. Das Haus (orange) lässt sich als Ganzes verschieben.')}</p>
						<label class="grid gap-1 text-xs">{tr('Norden (Grad, Drehung des Plans)')}<input class={field} type="number" step="1" value={model.north} onchange={(e) => edit(() => (model.north = num(e.currentTarget.value) || 0))} /></label>
						<label class="grid gap-1 text-xs">{tr('Neue Fläche zeichnen als')}
							<select class={fieldSel} bind:value={areaKind} onchange={() => (tool = 'flaeche')}>
								{#each Object.entries(AREA_LABEL) as [k, l] (k)}<option value={k}>{l}</option>{/each}
							</select>
						</label>
						<ul class="grid gap-1 text-sm">
							{#each model.areas as a (a.id)}
								<li><button class="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-white/5 {sel?.t === 'area' && sel.id === a.id ? 'bg-white/10' : ''}" onclick={() => (sel = { t: 'area', id: a.id })}><i class="h-3 w-3 rounded" style="background:{AREA_COLOR[a.kind]}"></i>{AREA_LABEL[a.kind]}<span class="ml-auto text-xs text-white/60">{fmt(area(a.poly))} m²</span></button></li>
							{/each}
						</ul>
					</section>
					<section class="grid gap-2 border-t border-white/10 pt-4">
						<h3 class="text-sm font-semibold">{tr('Standort (für GPS-Positionen)')}</h3>
						{#if model.geo}
							<p class="text-xs text-white/60">{model.geo.lat.toFixed(6)}, {model.geo.lon.toFixed(6)} {tr('liegt bei Plan-Punkt')} {fmt(model.geo.at[0])} / {fmt(model.geo.at[1])}{tr('. Norden mit „Norden (Grad)“ ausrichten.')}</p>
						{:else}
							<p class="text-xs text-white/60">{tr('Nötig, damit Mäher mit GPS, Autos oder Handys an der richtigen Stelle erscheinen.')}</p>
						{/if}
						<button class="rounded-xl bg-white/10 px-3 py-2 text-sm hover:bg-white/15" onclick={setGeo}>{tr('Hausmitte = Home-Zone aus Home Assistant')}</button>
					</section>
					<section class="grid gap-2 border-t border-white/10 pt-4">
						<h3 class="text-sm font-semibold">{tr('Luftbild als Vorlage')}</h3>
						<label class="cursor-pointer rounded-xl bg-white/10 px-3 py-2 text-center text-sm hover:bg-white/15">
							{uploading ? tr('Lädt …') : model.underlay ? tr('Anderes Luftbild laden') : tr('Luftbild laden')}
							<input type="file" accept="image/*" class="sr-only" onchange={uploadUnderlay} disabled={uploading} />
						</label>
						{#if model.underlay}
							<p class="text-xs text-white/60">{tr('Maßstab: Werkzeug „Maßstab“, zwei Punkte einer bekannten Strecke klicken. Verschieben: Werkzeug „Luftbild verschieben“.')}</p>
							<label class="grid gap-1 text-xs">{tr('Drehung (Grad)')}<input class={field} type="number" step="0.5" value={model.underlay.rot} onchange={(e) => edit(() => (model.underlay!.rot = num(e.currentTarget.value) || 0))} /></label>
							<label class="grid gap-1 text-xs">{tr('Deckkraft')}<input type="range" min="0.1" max="1" step="0.05" value={model.underlay.opacity} oninput={(e) => ((model.underlay!.opacity = num(e.currentTarget.value)), (dirty = true))} onchange={changed} /></label>
							<p class="text-xs text-white/50">{fmt(model.underlay.mpp * 100)} {tr('cm je Bildpunkt')}</p>
							<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={() => edit(() => (model.underlay = null))}>{tr('Luftbild entfernen')}</button>
						{/if}
					</section>
				{:else if tab === 'ebene' && floor}
					<section class="grid gap-2">
						<h3 class="text-sm font-semibold">{floor.name} · {fmt(area(floor.outline))} m²</h3>
						<label class="grid gap-1 text-xs">{tr('Name')}<input class={field} value={floor.name} onchange={(e) => edit(() => (floor!.name = e.currentTarget.value))} /></label>
						<div class="grid grid-cols-2 gap-2">
							<label class="grid gap-1 text-xs">{tr('Ebene')}<input class={field} type="number" step="1" value={floor.level} onchange={(e) => edit(() => (floor!.level = Math.round(num(e.currentTarget.value))))} /></label>
							<label class="grid gap-1 text-xs">{tr('Geschosshöhe (m)')}<input class={field} type="number" step="0.05" value={floor.height} onchange={(e) => edit(() => (floor!.height = num(e.currentTarget.value) || 2.75))} /></label>
							<label class="grid gap-1 text-xs">{tr('Decke (m)')}<input class={field} type="number" step="0.01" value={floor.slab} onchange={(e) => edit(() => (floor!.slab = num(e.currentTarget.value) || 0.2))} /></label>
							<label class="grid gap-1 text-xs">{tr('Außenwand (m)')}<input class={field} type="number" step="0.005" value={floor.outer} onchange={(e) => edit(() => (floor!.outer = num(e.currentTarget.value) || 0.3))} /></label>
						</div>
						<p class="text-xs text-white/60">{floor.walls.length} {tr('Innenwände ·')} {floor.lamps.length} {tr('Lampen ·')} {floor.net.length} {tr('Netzwerkgeräte. Ecke anklicken, um eine Seitenlänge genau einzutippen.')}</p>
						<button class="justify-self-start text-sm text-red-200 hover:underline disabled:opacity-40" onclick={removeFloor} disabled={model.floors.length < 2}>{tr('Etage löschen')}</button>
					</section>
					<section class="grid gap-2 border-t border-white/10 pt-4">
						<h3 class="text-sm font-semibold">Fenster & Türen</h3>
						{#if tool === 'fenster'}
							<div class="flex flex-wrap gap-1" role="group" aria-label={tr('Was setzen')}>
								{#each Object.entries(OPENING_LABEL) as [k, l] (k)}
									<button class="rounded-lg px-2.5 py-1 text-xs {openKind === k ? 'bg-glow font-semibold text-night' : 'bg-white/10 hover:bg-white/15'}" onclick={() => (openKind = k as OpeningKind)}>{l}</button>
								{/each}
							</div>
							<p class="text-xs text-white/60">{tr('Auf eine Außenwand klicken setzt ein')} {OPENING_LABEL[openKind]}.</p>
						{:else}
							<p class="text-xs text-white/60">
								{floor.openings ? tr('{length} eigene Fenster/Türen.', { length: floor.openings.length }) : tr('Automatisch verteilt (gestrichelt). Ein Fenster anfassen oder setzen übernimmt alle zum Bearbeiten.')}
								{tr('Werkzeug „Fenster“ (F) setzt neue.')}
							</p>
						{/if}
						<div class="flex flex-wrap gap-3">
							{#if !floor.openings}
								<button class="text-sm text-glow hover:underline" onclick={() => edit(() => ownOpenings(floor!))}>{tr('Zum Bearbeiten übernehmen')}</button>
							{:else}
								<button class="text-sm text-white/80 hover:underline" onclick={() => edit(() => (floor!.openings = []))}>{tr('Alle entfernen')}</button>
								<button class="text-sm text-white/80 hover:underline" onclick={() => edit(() => (floor!.openings = null))}>{tr('Wieder automatisch')}</button>
							{/if}
						</div>
					</section>
					<section class="grid gap-2 border-t border-white/10 pt-4">
						<h3 class="text-sm font-semibold">{tr('Live-Karte des Saugroboters')}</h3>
						<p class="text-xs text-white/60">{tr('Die Karte (z. B. von Ecovacs, Roborock, Dreame) zeigt die echte Position des Saugers. Auf den Grundriss legen und ausrichten.')}</p>
						<EntityPicker value={floor.map?.entity ?? ''} domains={['image', 'camera']} onpick={(id) => edit(() => { const b = bbox(floor!.outline); floor!.map = { entity: id, at: floor!.map?.at ?? [b.x0, b.z0], w: floor!.map?.w ?? b.w, rot: floor!.map?.rot ?? 0, opacity: floor!.map?.opacity ?? 0.85 }; })} />
						{#if floor.map}
							{@const mp = floor.map}
							<div class="grid grid-cols-2 gap-2">
								<label class="grid gap-1 text-xs">X (m)<input class={field} type="number" step="0.05" value={mp.at[0]} onchange={(e) => edit(() => (mp.at[0] = num(e.currentTarget.value)))} /></label>
								<label class="grid gap-1 text-xs">Y (m)<input class={field} type="number" step="0.05" value={mp.at[1]} onchange={(e) => edit(() => (mp.at[1] = num(e.currentTarget.value)))} /></label>
								<label class="grid gap-1 text-xs">{tr('Breite (m)')}<input class={field} type="number" step="0.1" value={mp.w} onchange={(e) => edit(() => (mp.w = num(e.currentTarget.value) || 1))} /></label>
								<label class="grid gap-1 text-xs">{tr('Drehung (°)')}<input class={field} type="number" step="1" value={mp.rot} onchange={(e) => edit(() => (mp.rot = num(e.currentTarget.value)))} /></label>
							</div>
							<label class="grid gap-1 text-xs">{tr('Deckkraft')}<input type="range" min="0.2" max="1" step="0.05" value={mp.opacity} onchange={(e) => edit(() => (mp.opacity = num(e.currentTarget.value)))} /></label>
							<div class="flex flex-wrap items-center gap-2">
								<button class="rounded-lg px-3 py-1.5 text-sm font-medium {mapAdj ? 'bg-[#7EE8F0] text-[#0b0e13]' : 'bg-white/10 hover:bg-white/15'}" onclick={() => (mapAdj = !mapAdj)}>{mapAdj ? tr('Fertig') : tr('Im Plan anpassen')}</button>
								<button class="h-8 w-8 rounded-lg bg-white/10 text-lg leading-none hover:bg-white/15" title={tr('Kleiner')} aria-label={tr('Karte kleiner')} onclick={() => scaleMap(1 / 1.05)}>−</button>
								<span class="min-w-[3.5rem] text-center text-xs tabular-nums">{mp.w.toFixed(2)} m</span>
								<button class="h-8 w-8 rounded-lg bg-white/10 text-lg leading-none hover:bg-white/15" title={tr('Größer')} aria-label={tr('Karte größer')} onclick={() => scaleMap(1.05)}>+</button>
								<button class="rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/15" onclick={fitMap}>{tr('Auf Umriss einpassen')}</button>
							</div>
							{#if mapAdj}<p class="text-xs text-white/60">{tr('Rahmen ziehen = verschieben · türkise Ecke = Größe (Seitenverhältnis bleibt) · orange Ecke = drehen (mit Raster in 5°-Schritten).')}</p>{/if}
							<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={() => edit(() => (floor!.map = null))}>{tr('Karte entfernen')}</button>
						{/if}
					</section>
				{:else if tab === 'dach'}
					<section class="grid gap-2">
						<h3 class="text-sm font-semibold">{tr('Dach (über der obersten Etage)')}</h3>
						<div class="grid grid-cols-2 gap-2">
							<label class="grid gap-1 text-xs">{tr('Form')}
								<select class={fieldSel} value={model.roof.type} onchange={(e) => edit(() => (model.roof.type = e.currentTarget.value as HouseModel['roof']['type']))}>
									<option value="sattel">{tr('Satteldach')}</option><option value="walm">{tr('Walmdach')}</option><option value="pult">{tr('Pultdach')}</option><option value="flach">{tr('Flachdach')}</option>
								</select>
							</label>
							<label class="grid gap-1 text-xs">{tr('Neigung (°)')}<input class={field} type="number" step="1" min="0" max="65" value={model.roof.pitch} onchange={(e) => edit(() => (model.roof.pitch = num(e.currentTarget.value)))} /></label>
							<label class="grid gap-1 text-xs">{tr('First')}
								<select class={fieldSel} value={model.roof.ridge} onchange={(e) => edit(() => (model.roof.ridge = e.currentTarget.value as 'x' | 'z'))}>
									<option value="x">{tr('waagerecht im Plan')}</option><option value="z">{tr('senkrecht im Plan')}</option>
								</select>
							</label>
							<label class="grid gap-1 text-xs">{tr('Überstand (m)')}<input class={field} type="number" step="0.05" value={model.roof.overhang} onchange={(e) => edit(() => (model.roof.overhang = num(e.currentTarget.value)))} /></label>
						</div>
						<label class="grid gap-1 text-xs">{tr('Haustyp')}
							<select class={fieldSel} value={model.roof.attached ?? ''} onchange={(e) => edit(() => (model.roof.attached = e.currentTarget.value as Attached))}>
								{#each Object.entries(ATTACHED_LABEL) as [k, l] (k)}<option value={k}>{l}</option>{/each}
							</select>
						</label>
						<div class="grid gap-2 border-t border-white/10 pt-3">
							<div class="flex items-center justify-between gap-2">
								<h4 class="text-sm font-semibold">Dachfenster & Gauben</h4>
								<span class="flex gap-1">
									<button class="rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15 disabled:opacity-40" disabled={model.roof.type === 'flach'} onclick={() => edit(() => (model.roof.items = [...(model.roof.items ?? []), newRoofItem('dachfenster')]))}>{tr('+ Dachfenster')}</button>
									<button class="rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15 disabled:opacity-40" disabled={model.roof.type === 'flach'} onclick={() => edit(() => (model.roof.items = [...(model.roof.items ?? []), newRoofItem('gaube')]))}>{tr('+ Gaube')}</button>
								</span>
							</div>
							{#if model.roof.type === 'flach'}<p class="text-xs text-white/55">{tr('Beim Flachdach gibt es keine Dachfenster oder Gauben.')}</p>{/if}
							{#each model.roof.items ?? [] as it, idx (it.id)}
								<div class="grid gap-2 rounded-xl bg-white/5 p-3">
									<div class="flex items-center justify-between">
										<span class="text-xs font-semibold">{it.kind === 'dachfenster' ? tr('Dachfenster') : GAUBE_LABEL[it.style ?? 'flach']} {idx + 1}</span>
										<button class="text-xs text-red-200 hover:underline" onclick={() => edit(() => (model.roof.items = (model.roof.items ?? []).filter((x) => x.id !== it.id)))}>{tr('Entfernen')}</button>
									</div>
									<div class="grid grid-cols-2 gap-2">
										<label class="grid gap-1 text-xs">{tr('Dachfläche')}
											<select class={fieldSel} value={String(it.face)} onchange={(e) => edit(() => (it.face = Number(e.currentTarget.value)))}>
												{#each faceNames as n, i (i)}<option value={String(i)}>{n}</option>{/each}
											</select>
										</label>
										{#if it.kind === 'gaube'}
											<label class="grid gap-1 text-xs">{tr('Form')}
												<select class={fieldSel} value={it.style ?? 'flach'} onchange={(e) => edit(() => (it.style = e.currentTarget.value as GaubeStyle))}>
													{#each Object.entries(GAUBE_LABEL) as [k, l] (k)}<option value={k}>{l}</option>{/each}
												</select>
											</label>
										{:else}<span></span>{/if}
										<label class="grid gap-1 text-xs">{tr('Breite (m)')}<input class={field} type="number" step="0.05" min="0.4" value={it.w} onchange={(e) => edit(() => (it.w = Math.max(0.4, num(e.currentTarget.value) || 1)))} /></label>
										<label class="grid gap-1 text-xs">{it.kind === 'dachfenster' ? tr('Länge (m)') : tr('Höhe Front (m)')}<input class={field} type="number" step="0.05" min="0.4" value={it.h} onchange={(e) => edit(() => (it.h = Math.max(0.4, num(e.currentTarget.value) || 1)))} /></label>
									</div>
									<label class="grid gap-1 text-xs">{tr('Links ↔ rechts')}<input type="range" min="0" max="1" step="0.01" value={it.u} oninput={(e) => ((it.u = num(e.currentTarget.value)), (dirty = true))} onchange={changed} /></label>
									<label class="grid gap-1 text-xs">{tr('Traufe ↕ First')}<input type="range" min="0" max="0.95" step="0.01" value={it.v} oninput={(e) => ((it.v = num(e.currentTarget.value)), (dirty = true))} onchange={changed} /></label>
								</div>
							{/each}
						</div>
						{#if model.roof.attached}<p class="text-xs text-white/55">{tr('An der angebauten Seite (links = Westkante, rechts = Ostkante im Plan) schließt das Dach bündig mit der Wand ab – ohne Überstand, ohne Walm, ohne Fallrohr.')}</p>{/if}
						<label class="flex items-center gap-2 text-xs">{tr('Farbe')}<input type="color" value={model.roof.color} onchange={(e) => edit(() => (model.roof.color = e.currentTarget.value))} class="h-8 w-14 rounded border-0 bg-transparent" /></label>
					</section>
					<section class="grid gap-3 border-t border-white/10 pt-4">
						<div class="flex items-center justify-between">
							<h3 class="text-sm font-semibold">{tr('PV-Anlage')}</h3>
							<button class="rounded-lg bg-white/10 px-2.5 py-1 text-sm hover:bg-white/15" onclick={() => edit(() => model.pv.push({ id: rid(), name: tr('Feld {p0}', { p0: model.pv.length + 1 }), side: 0, rows: 2, cols: 6, portrait: true, offset: [0, 0], powerEntity: '', kwp: 5 }))}>{tr('+ Modulfeld')}</button>
						</div>
						{#each model.pv as a (a.id)}
							<div class="grid gap-2 rounded-xl bg-white/5 p-3">
								<input class={field} value={a.name} onchange={(e) => edit(() => (a.name = e.currentTarget.value))} aria-label={tr('Name des Modulfelds')} />
								<label class="grid gap-1 text-xs">{model.roof.type === 'flach' ? tr('Ausrichtung (Grad, 0 = Süd)') : tr('Dachfläche')}
									{#if model.roof.type === 'flach'}
										<input class={field} type="number" step="5" value={a.side} onchange={(e) => edit(() => (a.side = num(e.currentTarget.value)))} />
									{:else}
										<select class={fieldSel} value={String(a.side)} onchange={(e) => edit(() => (a.side = Number(e.currentTarget.value)))}>
											{#each faceNames as n, i (i)}<option value={String(i)}>{n}</option>{/each}
										</select>
									{/if}
								</label>
								<div class="grid grid-cols-3 gap-2">
									<label class="grid gap-1 text-xs">{tr('Reihen')}<input class={field} type="number" min="1" max="12" value={a.rows} onchange={(e) => edit(() => (a.rows = Math.max(1, Math.round(num(e.currentTarget.value)))))} /></label>
									<label class="grid gap-1 text-xs">{tr('Spalten')}<input class={field} type="number" min="1" max="30" value={a.cols} onchange={(e) => edit(() => (a.cols = Math.max(1, Math.round(num(e.currentTarget.value)))))} /></label>
									<label class="grid gap-1 text-xs">{tr('kWp')}<input class={field} type="number" step="0.1" value={a.kwp} onchange={(e) => edit(() => (a.kwp = num(e.currentTarget.value)))} /></label>
								</div>
								<div class="grid grid-cols-3 gap-2">
									<label class="grid gap-1 text-xs">{tr('Lage')}<select class={fieldSel} value={a.portrait ? 'h' : 'q'} onchange={(e) => edit(() => (a.portrait = e.currentTarget.value === 'h'))}><option value="h">{tr('Hoch')}</option><option value="q">{tr('Quer')}</option></select></label>
									<label class="grid gap-1 text-xs">← → (m)<input class={field} type="number" step="0.1" value={a.offset[0]} onchange={(e) => edit(() => (a.offset[0] = num(e.currentTarget.value)))} /></label>
									<label class="grid gap-1 text-xs">↑ (m)<input class={field} type="number" step="0.1" value={a.offset[1]} onchange={(e) => edit(() => (a.offset[1] = num(e.currentTarget.value)))} /></label>
								</div>
								<span class="text-xs">{tr('Leistung (W/kW) für das Leuchten')}</span>
								<EntityPicker value={a.powerEntity} domains={['sensor']} onpick={(id) => edit(() => (a.powerEntity = id))} />
								<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={() => edit(() => (model.pv = model.pv.filter((x) => x.id !== a.id)))}>{tr('Modulfeld löschen')}</button>
							</div>
						{:else}
							<p class="text-xs text-white/60">{tr('Noch keine Module. Jedes Modulfeld liegt auf einer Dachfläche; die Module leuchten in 3D je nach Leistung.')}</p>
						{/each}
					</section>
				{:else if tab === 'netz'}
					{#if selNet}
						<section class="grid gap-2 rounded-xl bg-white/5 p-3">
							<h3 class="text-sm font-semibold">{tr('Netzwerkgerät')}</h3>
							<label class="grid gap-1 text-xs">{tr('Name')}<input class={field} value={selNet.name} onchange={(e) => edit(() => (selNet!.name = e.currentTarget.value))} /></label>
							<div class="grid grid-cols-2 gap-2">
								<label class="grid gap-1 text-xs">{tr('Hersteller')}<select class={fieldSel} value={selNet.vendor} onchange={(e) => edit(() => (selNet!.vendor = e.currentTarget.value as NetDevice['vendor']))}>{#each VENDORS as v (v.value)}<option value={v.value}>{tr(v.label ?? '')}</option>{/each}</select></label>
								<label class="grid gap-1 text-xs">{tr('Art')}<select class={fieldSel} value={selNet.kind} onchange={(e) => edit(() => (selNet!.kind = e.currentTarget.value as NetDevice['kind']))}>{#each KINDS as v (v.value)}<option value={v.value}>{tr(v.label ?? '')}</option>{/each}</select></label>
								<label class="grid gap-1 text-xs">{tr('Höhe über Boden (m)')}<input class={field} type="number" step="0.1" value={selNet.z ?? 1.8} onchange={(e) => edit(() => (selNet!.z = num(e.currentTarget.value)))} /></label>
								<label class="grid gap-1 text-xs" title={tr('Sendeleistung bei 1 m Abstand – höher = größere Reichweite')}>{tr('Pegel 1 m (dBm)')}<input class={field} type="number" step="1" value={selNet.power} onchange={(e) => edit(() => (selNet!.power = num(e.currentTarget.value) || -38))} /></label>
							</div>
							<div class="flex gap-2">
								<input class="{field} flex-1" placeholder={tr('Suchbegriff, z. B. fritz_box_6590')} bind:value={autoTerm} />
								<button class="rounded-lg bg-white/10 px-2.5 text-sm hover:bg-white/15" onclick={() => autofill(selNet!)}>{tr('Zuordnen')}</button>
							</div>
							{#each [['statusEntity', tr('Online-Status'), ['binary_sensor', 'sensor', 'update', 'device_tracker']], ['clientsEntity', tr('Anzahl Clients'), ['sensor']], ['downEntity', tr('Download'), ['sensor']], ['upEntity', tr('Upload'), ['sensor']], ['tempEntity', tr('Temperatur'), ['sensor']], ['restartEntity', tr('Neustart-Knopf'), ['button']]] as [k, l, doms] (k)}
								<span class="text-xs">{l}</span>
								<EntityPicker value={(selNet as unknown as Record<string, string>)[k as string]} domains={doms as string[]} onpick={(id) => edit(() => ((selNet as unknown as Record<string, string>)[k as string] = id))} />
							{/each}
							<label class="grid gap-1 text-xs">{tr('Clients zählen über Attribut')}<input class={field} value={selNet.match} placeholder={MATCH_HINT[selNet.vendor]} onchange={(e) => edit(() => (selNet!.match = e.currentTarget.value.trim()))} /></label>
							<button class="justify-self-start text-sm text-red-200 hover:underline" onclick={del}>{tr('Gerät löschen')}</button>
						</section>
					{/if}
					<section class="grid gap-2">
						<h3 class="text-sm font-semibold">{tr('Geräte')}</h3>
						<ul class="grid gap-1 text-sm">
							{#each allNet as x (x.d.id)}
								<li><button class="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-white/5 {sel?.t === 'net' && sel.id === x.d.id ? 'bg-white/10' : ''}" onclick={() => ((layer = x.f.id), (sel = { t: 'net', id: x.d.id }))}><i class="h-3 w-3 rounded-full" style="background:{VENDOR_COLOR[x.d.vendor]}"></i>{x.d.name}<span class="ml-auto text-xs text-white/55">{x.f.name}</span></button></li>
							{:else}
								<li class="text-xs text-white/60">{tr('Mit dem Werkzeug „Router / Access Point“ auf einer Etage platzieren.')}</li>
							{/each}
						</ul>
					</section>
					<section class="grid gap-2 border-t border-white/10 pt-4">
						<h3 class="text-sm font-semibold">{tr('Verbindungen (Mesh)')}</h3>
						{#each model.links as lk (lk.id)}
							<div class="flex items-center gap-2 text-sm">
								<span class="min-w-0 flex-1 truncate">{netName(lk.a)} ↔ {netName(lk.b)}</span>
								<select class="rounded-lg border-white/15 bg-[#1a1930] px-2 py-1 text-xs" value={lk.medium} onchange={(e) => edit(() => (lk.medium = e.currentTarget.value as Medium))}>
									<option value="lan">LAN</option><option value="wlan">WLAN</option><option value="powerline">{tr('Powerline')}</option>
								</select>
								<button class="text-red-200" aria-label={tr('Verbindung löschen')} onclick={() => edit(() => (model.links = model.links.filter((x) => x.id !== lk.id)))}>✕</button>
							</div>
						{:else}
							<p class="text-xs text-white/60">{tr('Mit dem Werkzeug „Verbindung“ zwei Geräte nacheinander anklicken.')}</p>
						{/each}
						<p class="text-xs text-white/50">{tr('Die farbige Ausleuchtung ist eine Schätzung (Abstand, Wände, Decken). Für echte Messwerte das Handy an verschiedenen Stellen prüfen und den Pegel der Geräte anpassen.')}</p>
					</section>
				{/if}
			</div>
		</aside>
	</div>
</div>
