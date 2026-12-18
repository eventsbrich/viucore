// Aus Formular + KI-Vorschlag ein Hausmodell bauen (Rechteck-Haus, Grundstück aus dem Luftbild, Dach, PV)
import { emptyModel, rectFloor, rid, bbox, OPENING_SIZE, type Attached, type Floor, type HouseModel, type Opening, type P, type RoofType } from './model';

/** Hausseiten: vorne = Straßenseite (im Plan unten, +z), hinten = Garten, links/rechts von vorne gesehen */
export type Side = 'vorne' | 'hinten' | 'links' | 'rechts';
export const SIDES: Side[] = ['vorne', 'hinten', 'links', 'rechts'];
export const SIDE_LABEL: Record<Side, string> = { vorne: 'Vorne (Straße)', hinten: 'Hinten (Garten)', links: 'Links', rechts: 'Rechts' };
export interface FacadeWindows {
	side: Side;
	perFloor: number[]; // Anzahl Fenster je Vollgeschoss (EG, OG …)
	w: number;
	h: number;
}
export interface Openings {
	windows: FacadeWindows[];
	frontDoor: Side | '';
	terrace: { side: Side | ''; count: number; w: number };
}
/** Startwerte wie die automatische Verteilung (je 2,4 m ein Fenster) */
export function defaultOpenings(width: number, depth: number, floors: number): Openings {
	const n = (len: number) => Math.max(0, Math.floor((len - 0.8) / 2.4));
	return {
		windows: SIDES.map((side) => {
			const len = side === 'vorne' || side === 'hinten' ? width : depth;
			return { side, perFloor: Array.from({ length: Math.max(1, floors) }, (_, i) => Math.max(0, n(len) - (i === 0 && side === 'vorne' ? 1 : 0))), w: 1.2, h: 1.35 };
		}),
		frontDoor: 'vorne',
		terrace: { side: 'hinten', count: 1, w: 2 }
	};
}
/** Kante einer Rechteck-Etage je Seite (rectFloor: [x,z] → [x+w,z] → [x+w,z+d] → [x,z+d]) */
function sideEdge(f: Floor, side: Side): [P, P] {
	const [a, b, c, d] = f.outline;
	return side === 'hinten' ? [a, b] : side === 'rechts' ? [b, c] : side === 'vorne' ? [c, d] : [d, a];
}
/** Fenster und Türen aus den Angaben verteilen: Türen in die mittleren Felder, Fenster in die übrigen */
export function placeOpenings(f: Floor, idx: number, o: Openings): Opening[] {
	const out: Opening[] = [];
	for (const side of SIDES) {
		const [a, b] = sideEdge(f, side);
		const fw = o.windows.find((x) => x.side === side);
		const nWin = Math.max(0, Math.round(fw?.perFloor[idx] ?? 0));
		const extra: Opening['kind'][] = [];
		if (idx === 0 && o.frontDoor === side) extra.push('tuer');
		if (idx === 0 && o.terrace.side === side) for (let i = 0; i < Math.max(0, o.terrace.count); i++) extra.push('terrasse');
		const total = nWin + extra.length;
		if (!total) continue;
		// Türen mittig, Fenster außen herum
		const order = Array.from({ length: total }, (_, i) => i).sort((x, y) => Math.abs(x - (total - 1) / 2) - Math.abs(y - (total - 1) / 2));
		const kinds: Opening['kind'][] = Array(total).fill('fenster');
		extra.forEach((k, i) => (kinds[order[i]] = k));
		for (let j = 0; j < total; j++) {
			const k = (j + 0.5) / total;
			const at: P = [Math.round((a[0] + (b[0] - a[0]) * k) * 100) / 100, Math.round((a[1] + (b[1] - a[1]) * k) * 100) / 100];
			const kind = kinds[j];
			if (kind === 'fenster') out.push({ id: rid(), kind, at, w: fw?.w ?? 1.2, h: fw?.h ?? 1.35, sill: 0.95 });
			else if (kind === 'terrasse') out.push({ id: rid(), kind, at, ...OPENING_SIZE.terrasse, w: o.terrace.w || 2 });
			else out.push({ id: rid(), kind, at, ...OPENING_SIZE[kind] });
		}
	}
	return out;
}

export interface Facts {
	width: number;
	depth: number;
	floors: number;
	floorHeight: number;
	basement: boolean;
	attic: boolean;
	roofType: RoofType;
	pitch: number;
	ridge: 'x' | 'z';
	plotW: number;
	plotD: number;
	houseX: number;
	houseZ: number;
	pv: boolean;
	pvSide: number;
	pvRows: number;
	pvCols: number;
	/** Fenster & Türen – fehlt es, verteilt die 3D-Ansicht automatisch */
	openings?: Openings;
	/** Doppel-/Reihenhaus: angebaute Seite */
	attached?: Attached;
}
export interface AerialHints {
	plot?: [number, number][];
	house?: [number, number][];
	lawn?: [number, number][][];
	trees?: [number, number][];
}

const ROOFS: RoofType[] = ['flach', 'sattel', 'walm', 'pult'];
export const asRoof = (s: string | undefined): RoofType => (ROOFS.includes(s as RoofType) ? (s as RoofType) : 'sattel');

export function buildModel(f: Facts, aerial?: { url: string; w: number; h: number; hints?: AerialHints | null }): HouseModel {
	const m = emptyModel();
	m.name = 'Mein Haus';
	let hx = f.houseX;
	let hz = f.houseZ;
	m.plot = [
		[0, 0],
		[f.plotW, 0],
		[f.plotW, f.plotD],
		[0, f.plotD]
	];
	m.areas = [];
	if (aerial) {
		const h = aerial.hints;
		// Maßstab: aus dem Hausumriss im Luftbild und der bekannten Hausbreite, sonst aus der Grundstücksbreite
		let mpp = f.plotW / aerial.w;
		if (h?.house && h.house.length >= 3) {
			const b = bbox(h.house.map(([u, v]) => [u * aerial.w, v * aerial.h] as P));
			const longPx = Math.max(b.w, b.d);
			if (longPx > 4) mpp = Math.max(f.width, f.depth) / longPx;
			hx = b.x0 * mpp;
			hz = b.z0 * mpp;
		} else if (h?.plot && h.plot.length >= 3) {
			const b = bbox(h.plot.map(([u, v]) => [u * aerial.w, v * aerial.h] as P));
			if (b.w > 4) mpp = f.plotW / b.w;
		}
		const toM = ([u, v]: [number, number]): P => [Math.round(u * aerial.w * mpp * 100) / 100, Math.round(v * aerial.h * mpp * 100) / 100];
		if (h?.plot && h.plot.length >= 3) m.plot = h.plot.map(toM);
		for (const l of h?.lawn ?? []) if (l.length >= 3) m.areas.push({ id: rid(), kind: 'rasen', poly: l.map(toM) });
		m.trees = (h?.trees ?? []).map((t) => ({ id: rid(), at: toM(t), r: 2 }));
		m.underlay = { file: aerial.url, mpp, at: [0, 0], rot: 0, opacity: 0.75 };
	}
	if (!m.areas.length) {
		const b = bbox(m.plot);
		const back = hz + f.depth + 1;
		if (b.z1 - back > 2) m.areas.push({ id: rid(), kind: 'rasen', poly: [[b.x0 + 0.5, back], [b.x1 - 0.5, back], [b.x1 - 0.5, b.z1 - 0.5], [b.x0 + 0.5, b.z1 - 0.5]] });
	}
	const floors = [];
	if (f.basement) floors.push(rectFloor('Keller', -1, hx, hz, f.width, f.depth, 2.4));
	const names = ['Erdgeschoss', 'Obergeschoss', '2. Obergeschoss', '3. Obergeschoss'];
	for (let i = 0; i < Math.max(1, f.floors); i++) floors.push(rectFloor(names[i] ?? `${i}. Stock`, i, hx, hz, f.width, f.depth, f.floorHeight));
	if (f.attic) floors.push(rectFloor('Dachgeschoss (Kniestock)', Math.max(1, f.floors), hx, hz, f.width, f.depth, 1.4));
	if (f.openings) for (const fl of floors) if (fl.level >= 0 && fl.level < Math.max(1, f.floors)) fl.openings = placeOpenings(fl, fl.level, f.openings);
	m.floors = floors;
	m.roof = { type: f.roofType, pitch: f.roofType === 'flach' ? 0 : f.pitch, ridge: f.ridge, overhang: f.roofType === 'flach' ? 0.1 : 0.5, color: f.roofType === 'flach' ? '#5d5f66' : '#7a3b2e', attached: f.attached ?? '' };
	m.pv = f.pv ? [{ id: rid(), name: 'PV', side: f.pvSide, rows: Math.max(1, f.pvRows), cols: Math.max(1, f.pvCols), portrait: true, offset: [0, 0], powerEntity: '', kwp: Math.round(f.pvRows * f.pvCols * 0.43 * 10) / 10 }] : [];
	m.links = [];
	return m;
}
