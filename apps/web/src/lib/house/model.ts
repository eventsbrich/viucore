// Hausmodell: Grundstück, Etagen mit Wänden, Dach, PV, Lampen und Netzwerk (Meter; x = Osten, z = Süden, y = oben)
export type P = [number, number];

export type RoofType = 'flach' | 'sattel' | 'walm' | 'pult';
export type Vendor = 'fritz' | 'unifi' | 'mikrotik' | 'andere';
export type NetKind = 'router' | 'ap' | 'repeater' | 'switch' | 'powerline';
export type Medium = 'lan' | 'wlan' | 'powerline';
export type AreaKind = 'rasen' | 'beet' | 'weg' | 'terrasse' | 'wasser';

export interface Wall {
	id: string;
	a: P;
	b: P;
	t: number; // Dicke
}
export interface Lamp {
	id: string;
	name: string;
	at: P;
	entity: string;
}
export interface NetDevice {
	id: string;
	name: string;
	vendor: Vendor;
	kind: NetKind;
	at: P;
	z?: number; // Höhe über Boden (Standard 1,8 m)
	statusEntity: string; // binary_sensor/sensor/update – „online“
	clientsEntity: string; // Sensor mit Anzahl Clients (UniFi)
	downEntity: string; // Durchsatz (Router)
	upEntity: string;
	tempEntity: string;
	restartEntity: string; // button.*_neu_starten / restart
	match: string; // device_tracker-Attribut=Wert zum Zählen der Clients, z. B. ap_mac=aa:bb… oder interface=wlan2
	power: number; // Sendeleistung relativ (dBm bei 1 m, Standard −38)
}
export type RobotKind = 'maeher' | 'sauger' | 'tracker';
export interface Robot {
	id: string;
	kind: RobotKind;
	name: string;
	entity: string; // lawn_mower.* / vacuum.* / device_tracker.* / person.*
	batteryEntity: string;
	errorEntity: string;
	floor: string; // Sauger: Etage (id); Mäher/Tracker: ''
	dock: P; // Ladestation
	areas: string[]; // Mäher: Flächen-IDs (leer = alle Rasenflächen)
}
/** Live-Karte eines Saugroboters (image.*) auf der Etage ausgerichtet */
export interface MapOverlay {
	entity: string;
	at: P; // linke obere Ecke
	w: number; // Breite in Metern
	rot: number;
	opacity: number;
}
/** Objekte im Garten: Terrassenüberdachung, Grill, Unterflur-Regner, Garage */
export type ObjKind = 'ueberdachung' | 'grill' | 'regner' | 'garage' | 'carport' | 'gartenhaus' | 'treppe';
export interface PlotObject {
	id: string;
	kind: ObjKind;
	name: string;
	at: P; // Überdachung: Ecke an der Hauswand; sonst Mittelpunkt
	rot: number; // Grad
	w: number; // Überdachung: Breite entlang der Wand
	d: number; // Überdachung: Tiefe
	h: number; // Überdachung: Höhe vorne
	r: number; // Regner: Wurfweite (m)
	arc: number; // Regner: Sektor in Grad (360 = Vollkreis)
	entity: string; // Überdachung: Licht · Grill: Temperatur · Regner: Ventil/Schalter
	entity2: string; // Grill: Licht oder Brenner (optional) · Garage: Licht (optional)
	/** Garage: Dachform, Anzahl Tore, Torbreite (m) – Tor auf der Vorderseite (Kante bei Tiefe d) */
	roof?: 'flach' | 'sattel' | 'pult';
	gates?: number;
	gw?: number;
	/** Garage: Tor-Signal umkehren (Kontakt andersherum verdrahtet) */
	invert?: boolean;
	/** Garage/Gartenhütte: zusätzliche Fenster und Türen */
	openings?: ObjOpening[];
	/** Carport: Geräteraum hinten (Tiefe in m, 0 = keiner) und wo seine Tür sitzt */
	storeD?: number;
	storeDoor?: 'vorne' | 'links' | 'rechts';
	/** Carport: Seitenwände */
	walls?: { links?: SideWall; rechts?: SideWall; hinten?: SideWall };
	/** Treppe: Geländer */
	rail?: boolean;
}
export type SideWall = 'offen' | 'wand' | 'lamellen';
export const SIDE_WALL_LABEL: Record<SideWall, string> = { offen: 'offen', wand: 'geschlossen', lamellen: 'Lamellen' };
/** Treppe: Stufenzahl und Steigung (Stufenhöhe ~17,5 cm) */
export function stairSteps(h: number, run: number): { n: number; rise: number; tread: number } {
	const n = Math.max(1, Math.round(h / 0.175));
	return { n, rise: h / n, tread: run / n };
}
export type ObjSide = 'vorne' | 'hinten' | 'links' | 'rechts';
export const OBJ_SIDE_LABEL: Record<ObjSide, string> = { vorne: 'Vorne', hinten: 'Hinten', links: 'Links', rechts: 'Rechts' };
export interface ObjOpening {
	id: string;
	kind: 'fenster' | 'tuer';
	side: ObjSide;
	u: number; // 0..1 von links nach rechts, von außen auf die Wand gesehen
	w: number;
	h: number;
	sill: number;
}
export const newObjOpening = (kind: ObjOpening['kind']): ObjOpening =>
	kind === 'fenster' ? { id: rid(), kind, side: 'links', u: 0.5, w: 0.8, h: 0.6, sill: 1.3 } : { id: rid(), kind, side: 'rechts', u: 0.3, w: 0.9, h: 2.0, sill: 0 };
/** Lage einer Öffnung an einem Objekt-Rechteck (lokal, ungedreht): Mitte auf der Außenkante, Richtung entlang der Wand, Außennormale */
export function objOpeningPos(o: { w: number; d: number }, op: ObjOpening): { at: P; dir: P; n: P; len: number } {
	const { w, d } = o;
	switch (op.side) {
		case 'vorne':
			return { at: [op.u * w, d], dir: [1, 0], n: [0, 1], len: w };
		case 'hinten':
			return { at: [w - op.u * w, 0], dir: [-1, 0], n: [0, -1], len: w };
		case 'links':
			return { at: [0, op.u * d], dir: [0, 1], n: [-1, 0], len: d };
		default:
			return { at: [w, d - op.u * d], dir: [0, -1], n: [1, 0], len: d };
	}
}
export function newObject(kind: ObjKind, at: P): PlotObject {
	const base = { id: rid(), kind, at, rot: 0, w: 4, d: 3, h: 2.4, r: 5, arc: 360, entity: '', entity2: '' };
	if (kind === 'garage') return { ...base, name: 'Garage', w: 3.5, d: 6.5, h: 2.6, roof: 'flach', gates: 1, gw: 2.5 };
	if (kind === 'carport') return { ...base, name: 'Carport', w: 3.2, d: 5.5, h: 2.3, roof: 'flach' };
	if (kind === 'gartenhaus') return { ...base, name: 'Gartenhütte', w: 3, d: 2.5, h: 2.0, roof: 'sattel' };
	if (kind === 'treppe') return { ...base, name: 'Treppe', w: 1.2, d: 2.4, h: 0.9, rail: true };
	return { ...base, name: kind === 'ueberdachung' ? 'Terrassendach' : kind === 'grill' ? 'Grill' : 'Regner' };
}
export const OBJ_LABEL: Record<ObjKind, string> = { ueberdachung: 'Terrassenüberdachung', grill: 'Grill', regner: 'Unterflur-Regner', garage: 'Garage', carport: 'Carport', gartenhaus: 'Gartenhütte', treppe: 'Außentreppe' };
/** Gebäude-artige Objekte: Rechteck ab hinterer linker Ecke, Vorderseite bei Tiefe d */
export const isBuilding = (k: ObjKind) => k === 'garage' || k === 'carport' || k === 'gartenhaus';
/** Tor-Mitten (x, lokal) einer Garage */
export function gateXs(o: PlotObject): number[] {
	const n = Math.max(1, Math.min(3, o.gates ?? 1));
	const gw = Math.min(o.gw ?? 2.5, o.w / n - 0.3);
	return Array.from({ length: n }, (_, i) => (o.w * (i + 0.5)) / n).map((x) => Math.round(x * 100) / 100).map((x) => (gw > 0 ? x : x));
}
export const gateW = (o: PlotObject) => Math.max(0.8, Math.min(o.gw ?? 2.5, o.w / Math.max(1, o.gates ?? 1) - 0.3));

export type GaubeStyle = 'flach' | 'schlepp' | 'sattel';
export interface RoofItem {
	id: string;
	kind: 'dachfenster' | 'gaube';
	face: number; // Index der Dachfläche
	u: number; // 0..1 entlang der Traufe
	v: number; // 0..1 den Hang hinauf (Gaube: Unterkante der Front)
	w: number; // Breite (m)
	h: number; // Dachfenster: Länge den Hang hinauf · Gaube: Höhe der Front (m)
	style?: GaubeStyle;
}
export const GAUBE_LABEL: Record<GaubeStyle, string> = { flach: 'Flachdachgaube', schlepp: 'Schleppgaube', sattel: 'Satteldachgaube' };
export const newRoofItem = (kind: RoofItem['kind'], face = 0): RoofItem =>
	kind === 'dachfenster' ? { id: rid(), kind, face, u: 0.5, v: 0.45, w: 0.78, h: 1.18 } : { id: rid(), kind, face, u: 0.5, v: 0.12, w: 2.4, h: 1.4, style: 'flach' };

export type Attached = '' | 'links' | 'rechts' | 'beide';
export const ATTACHED_LABEL: Record<Attached, string> = { '': 'Freistehend (Einfamilienhaus)', links: 'Doppelhaushälfte – links angebaut', rechts: 'Doppelhaushälfte – rechts angebaut', beide: 'Reihenmittelhaus – beidseitig angebaut' };
/** Dachüberstand je Kante im Plan: x0 = links, x1 = rechts, z0 = hinten, z1 = vorne. Angebaute Seiten enden bündig mit der Außenwand. */
export function roofOverhangs(m: HouseModel, outer = 0.36): { x0: number; x1: number; z0: number; z1: number; flushX0: boolean; flushX1: boolean } {
	const o = m.roof.overhang;
	const a = m.roof.attached ?? '';
	const flushX0 = a === 'links' || a === 'beide';
	const flushX1 = a === 'rechts' || a === 'beide';
	return { x0: flushX0 ? outer / 2 : o, x1: flushX1 ? outer / 2 : o, z0: o, z1: o, flushX0, flushX1 };
}

export interface Floor {
	id: string;
	name: string;
	level: number; // −1 Keller, 0 EG, 1 OG …
	height: number; // lichte Höhe + Decke
	slab: number; // Deckenstärke
	outline: P[]; // Außenwände (geschlossen)
	outer: number; // Dicke Außenwand
	walls: Wall[];
	lamps: Lamp[];
	net: NetDevice[];
	map?: MapOverlay | null;
	/** Fenster und Türen in den Außenwänden – fehlt die Liste, verteilt die 3D-Ansicht sie automatisch */
	openings?: Opening[] | null;
	/** Innentüren in Innenwänden */
	doors?: InnerDoor[];
	/** Innentreppen: führen von dieser Etage zur nächsten darüber */
	stairs?: InnerStair[];
}
export interface InnerStair {
	id: string;
	at: P; // Ecke (vor der Drehung: Antritt unten bei z = d, Austritt oben bei z = 0)
	w: number;
	d: number; // Lauflänge
	rot: number; // Grad
	shape: 'gerade' | 'u';
	rail?: boolean;
}
export const newInnerStair = (at: P): InnerStair => ({ id: rid(), at, w: 1.0, d: 3.2, rot: 0, shape: 'gerade', rail: true });
/** Ecken der Treppe im Plan (gedreht um at) */
export function stairCorners(s: InnerStair): P[] {
	const r = (s.rot * Math.PI) / 180;
	const c = Math.cos(r);
	const n = Math.sin(r);
	return ([[0, 0], [s.w, 0], [s.w, s.d], [0, s.d]] as P[]).map(([x, z]) => [s.at[0] + x * c - z * n, s.at[1] + x * n + z * c] as P);
}
/** Etage direkt darüber */
export function floorAbove(m: HouseModel, f: Floor): Floor | undefined {
	return m.floors.filter((x) => x.level > f.level).sort((a, b) => a.level - b.level)[0];
}
export function floorBelow(m: HouseModel, f: Floor): Floor | undefined {
	return m.floors.filter((x) => x.level < f.level).sort((a, b) => b.level - a.level)[0];
}
export interface InnerDoor {
	id: string;
	wall: string; // Innenwand-ID
	k: number; // Mitte entlang der Wand 0..1
	w: number; // Breite (Rohbau-Richtmaß, z. B. 0,885)
	h: number; // Höhe
	hinge: 'links' | 'rechts'; // Band-Seite (von a nach b gesehen)
	side: 1 | -1; // in welche Richtung sie aufgeht
}
export const newInnerDoor = (wall: string, k: number): InnerDoor => ({ id: rid(), wall, k, w: 0.885, h: 2.01, hinge: 'links', side: 1 });
/** Geometrie einer Innentür: Öffnung von p0 bis p1 (p0 = Band), Normale n für die Aufschlagseite */
export function doorGeom(w: Wall, d: InnerDoor): { p0: P; p1: P; n: P; len: number } {
	const len = dist(w.a, w.b) || 1;
	const ux = (w.b[0] - w.a[0]) / len;
	const uz = (w.b[1] - w.a[1]) / len;
	const half = Math.min(d.w, len - 0.1) / 2;
	const c = Math.max(half / len, Math.min(1 - half / len, d.k)) * len;
	const s0 = c - half;
	const s1 = c + half;
	const at = (s: number): P => [w.a[0] + ux * s, w.a[1] + uz * s];
	const [p0, p1] = d.hinge === 'links' ? [at(s0), at(s1)] : [at(s1), at(s0)];
	return { p0, p1, n: [-uz * d.side, ux * d.side], len };
}
export type OpeningKind = 'fenster' | 'bodentief' | 'terrasse' | 'tuer' | 'nebentuer';
export interface Opening {
	id: string;
	kind: OpeningKind;
	at: P; // Mitte auf der Außenwand (wird auf die nächste Wand gezogen)
	w: number; // Breite (m)
	h: number; // Höhe (m)
	sill: number; // Brüstungshöhe über Fußboden (m)
}
export const OPENING_LABEL: Record<OpeningKind, string> = { fenster: 'Fenster', bodentief: 'Bodentiefes Fenster', terrasse: 'Terrassen-/Balkontür', tuer: 'Haustür', nebentuer: 'Nebentür' };
/** Türen (werden als Tür gebaut, nicht als Glasfläche) */
export const isDoor = (k: OpeningKind) => k === 'tuer' || k === 'nebentuer';
export const OPENING_SIZE: Record<OpeningKind, { w: number; h: number; sill: number }> = {
	fenster: { w: 1.2, h: 1.35, sill: 0.95 },
	bodentief: { w: 1.6, h: 2.2, sill: 0.05 },
	terrasse: { w: 2.0, h: 2.2, sill: 0 },
	tuer: { w: 1.1, h: 2.2, sill: 0 },
	nebentuer: { w: 0.9, h: 2.05, sill: 0 }
};
export interface PvArray {
	id: string;
	name: string;
	side: number; // Dachfläche 0..3 (je nach Dachform), bei Flachdach Richtung in Grad
	rows: number;
	cols: number;
	portrait: boolean;
	offset: P; // Versatz auf der Dachfläche (m)
	powerEntity: string;
	kwp: number;
}
export interface Area {
	id: string;
	kind: AreaKind;
	poly: P[];
}
export interface Tree {
	id: string;
	at: P;
	r: number;
}
export interface Underlay {
	file: string; // /api/house/file/…
	mpp: number; // Meter pro Bildpunkt
	at: P; // linke obere Ecke in Metern
	rot: number; // Grad
	opacity: number;
}
export interface NetLink {
	id: string;
	a: string;
	b: string;
	medium: Medium;
}
export interface HouseModel {
	version: 1;
	name: string;
	north: number; // Grad, um den der Plan gegenüber Norden gedreht ist
	plot: P[];
	areas: Area[];
	trees: Tree[];
	underlay: Underlay | null;
	floors: Floor[];
	roof: {
		type: RoofType;
		pitch: number;
		ridge: 'x' | 'z';
		overhang: number;
		color: string;
		/** Doppel-/Reihenhaus: angebaute Seite(n) ohne Dachüberstand (links = Westkante, rechts = Ostkante im Plan) */
		attached?: Attached;
		/** Dachfenster und Gauben */
		items?: RoofItem[];
	};
	pv: PvArray[];
	links: NetLink[];
	robots?: Robot[];
	objects?: PlotObject[];
	/** Lampen auf dem Grundstück (Garten, Weg, Einfahrt) */
	lamps?: Lamp[];
	/** Geo-Anker: Breite/Länge eines Punktes im Plan (für GPS-Positionen) */
	geo?: { lat: number; lon: number; at: P } | null;
	updated: number;
}

/** GPS → Plan-Koordinaten (Meter); Norden zeigt im Plan nach oben, gedreht um m.north */
export function geoToPlan(m: HouseModel, lat: number, lon: number): P | null {
	if (!m.geo) return null;
	const dy = (lat - m.geo.lat) * 110540; // nach Norden
	const dx = (lon - m.geo.lon) * 111320 * Math.cos((m.geo.lat * Math.PI) / 180); // nach Osten
	const n = (m.north * Math.PI) / 180;
	return [m.geo.at[0] + dx * Math.cos(n) + dy * Math.sin(n), m.geo.at[1] + dx * Math.sin(n) - dy * Math.cos(n)];
}

/** Mähbahnen (hin und her) über Flächen – für die geschätzte Position ohne GPS */
export function lanes(polys: P[][], spacing = 0.6): P[] {
	const path: P[] = [];
	for (const poly of polys) {
		if (poly.length < 3) continue;
		const b = bbox(poly);
		let dir = 1;
		for (let z = b.z0 + spacing / 2; z < b.z1; z += spacing) {
			// Schnittpunkte der Waagerechten mit dem Polygon
			const xs: number[] = [];
			for (let i = 0; i < poly.length; i++) {
				const [x1, z1] = poly[i];
				const [x2, z2] = poly[(i + 1) % poly.length];
				if ((z1 <= z && z2 > z) || (z2 <= z && z1 > z)) xs.push(x1 + ((z - z1) / (z2 - z1)) * (x2 - x1));
			}
			xs.sort((a, c) => a - c);
			for (let k = 0; k + 1 < xs.length; k += 2) {
				const a: P = [xs[k] + 0.25, z];
				const c: P = [xs[k + 1] - 0.25, z];
				if (c[0] <= a[0]) continue;
				if (dir > 0) path.push(a, c);
				else path.push(c, a);
			}
			dir = -dir;
		}
	}
	return path;
}
export function pathLength(p: P[]): number {
	let s = 0;
	for (let i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]);
	return s;
}
/** Punkt nach Strecke d entlang des Pfads (+ Index des Segments) */
export function along(p: P[], d: number): { at: P; i: number; dir: number } {
	for (let i = 1; i < p.length; i++) {
		const l = dist(p[i - 1], p[i]);
		if (d <= l) {
			const k = l ? d / l : 0;
			return { at: [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k], i, dir: Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]) };
		}
		d -= l;
	}
	const last = p.at(-1) ?? [0, 0];
	return { at: last, i: p.length - 1, dir: 0 };
}
export const newRobot = (kind: RobotKind, dock: P, floor = ''): Robot => ({ id: rid(), kind, name: kind === 'maeher' ? 'Mähroboter' : kind === 'sauger' ? 'Saugroboter' : 'Tracker', entity: '', batteryEntity: '', errorEntity: '', floor, dock, areas: [] });

export const rid = () => Math.random().toString(36).slice(2, 10);

export function rectFloor(name: string, level: number, x: number, z: number, w: number, d: number, height = 2.75): Floor {
	return {
		id: rid(),
		name,
		level,
		height,
		slab: 0.25,
		outer: 0.36,
		outline: [
			[x, z],
			[x + w, z],
			[x + w, z + d],
			[x, z + d]
		],
		walls: [],
		lamps: [],
		net: []
	};
}

export function emptyModel(): HouseModel {
	return {
		version: 1,
		name: 'Mein Haus',
		north: 0,
		plot: [
			[-6, -8],
			[22, -8],
			[22, 22],
			[-6, 22]
		],
		areas: [{ id: rid(), kind: 'rasen', poly: [[-4, 12], [20, 12], [20, 20], [-4, 20]] }],
		trees: [],
		underlay: null,
		floors: [rectFloor('Erdgeschoss', 0, 0, 0, 12, 9)],
		roof: { type: 'sattel', pitch: 38, ridge: 'x', overhang: 0.5, color: '#7a3b2e' },
		pv: [],
		links: [],
		updated: 0
	};
}

export const newNet = (at: P, vendor: Vendor = 'fritz', kind: NetKind = 'ap'): NetDevice => ({
	id: rid(),
	name: kind === 'router' ? 'Router' : 'Access Point',
	vendor,
	kind,
	at,
	statusEntity: '',
	clientsEntity: '',
	downEntity: '',
	upEntity: '',
	tempEntity: '',
	restartEntity: '',
	match: '',
	power: -38
});

// ---------- Geometrie ----------
export const dist = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export function area(poly: P[]): number {
	let s = 0;
	for (let i = 0; i < poly.length; i++) {
		const [x1, z1] = poly[i];
		const [x2, z2] = poly[(i + 1) % poly.length];
		s += x1 * z2 - x2 * z1;
	}
	return Math.abs(s) / 2;
}
export function bbox(pts: P[]) {
	const xs = pts.map((p) => p[0]);
	const zs = pts.map((p) => p[1]);
	const x0 = Math.min(...xs);
	const z0 = Math.min(...zs);
	return { x0, z0, x1: Math.max(...xs), z1: Math.max(...zs), w: Math.max(...xs) - x0, d: Math.max(...zs) - z0 };
}
/** Schneiden sich die Strecken p–q und a–b? */
export function crosses(p: P, q: P, a: P, b: P): boolean {
	const o = (u: P, v: P, w: P) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
	const d1 = o(a, b, p);
	const d2 = o(a, b, q);
	const d3 = o(p, q, a);
	const d4 = o(p, q, b);
	return d1 * d2 < 0 && d3 * d4 < 0;
}
/** Nächste Außenwand zu einem Punkt: Index, Lage 0..1, Abstand */
export function onOutline(f: Floor, p: P): { i: number; k: number; d: number; len: number; at: P } {
	let best = { i: -1, k: 0, d: Infinity, len: 0, at: p as P };
	for (const [i, a] of f.outline.entries()) {
		const b = f.outline[(i + 1) % f.outline.length];
		const len = dist(a, b);
		if (len < 1e-6) continue;
		const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (len * len)));
		const at: P = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
		const d = dist(at, p);
		if (d < best.d) best = { i, k, d, len, at };
	}
	return best;
}
/** Außenwand des EG, die am ehesten nach vorne (+z) zeigt – dort kommt die Haustür hin */
export function frontEdge(f: Floor): number {
	let best = -1;
	let bz = -Infinity;
	for (const [i, a] of f.outline.entries()) {
		const b = f.outline[(i + 1) % f.outline.length];
		if (dist(a, b) < 2.5) continue;
		const mz = (a[1] + b[1]) / 2;
		if (mz > bz) {
			bz = mz;
			best = i;
		}
	}
	return best;
}
export function doorK(len: number): number {
	const n = Math.floor((len - 0.8) / 2.4);
	return n >= 1 && n % 2 ? 0.5 + 0.5 / n : 0.5;
}
/** Automatische Verteilung (wie bisher): je 2,4 m Wand ein Fenster, im EG die Haustür auf der Vorderseite */
export function autoOpenings(f: Floor): Opening[] {
	if (f.level < 0 || f.outline.length < 3) return [];
	const full = f.height - f.slab;
	if (full < 2) return [];
	const out: Opening[] = [];
	const de = f.level === 0 ? frontEdge(f) : -1;
	for (const [i, a] of f.outline.entries()) {
		const b = f.outline[(i + 1) % f.outline.length];
		const len = dist(a, b);
		const at = (k: number): P => [Math.round((a[0] + (b[0] - a[0]) * k) * 100) / 100, Math.round((a[1] + (b[1] - a[1]) * k) * 100) / 100];
		const dk = i === de ? doorK(len) : -9;
		if (i === de) out.push({ id: rid(), kind: 'tuer', at: at(dk), ...OPENING_SIZE.tuer });
		const n = Math.floor((len - 0.8) / 2.4);
		if (n < 1) continue;
		const ww = Math.round(Math.min(1.3, len / n - 0.9) * 100) / 100;
		const wh = Math.round(Math.min(1.4, full - 1.1) * 100) / 100;
		for (let j = 0; j < n; j++) {
			const k = (j + 0.5) / n;
			if (Math.abs(k - dk) * len < (ww + 1.1) / 2 + 0.05) continue;
			out.push({ id: rid(), kind: 'fenster', at: at(k), w: ww, h: wh, sill: 0.95 });
		}
	}
	return out;
}
export const floorOpenings = (f: Floor): Opening[] => f.openings ?? autoOpenings(f);

export function outlineWalls(f: Floor): Wall[] {
	return f.outline.map((a, i) => ({ id: `o${i}`, a, b: f.outline[(i + 1) % f.outline.length], t: f.outer }));
}
export const sortedFloors = (m: HouseModel) => [...m.floors].sort((a, b) => a.level - b.level);
/** Höhe der Oberkante Rohfußboden einer Etage (EG = 0, Keller negativ) */
export function floorY(m: HouseModel, f: Floor): number {
	const fl = sortedFloors(m);
	let y = 0;
	if (f.level >= 0) {
		for (const g of fl) if (g.level >= 0 && g.level < f.level) y += g.height;
	} else {
		for (const g of fl) if (g.level < 0 && g.level >= f.level) y -= g.height;
	}
	return y;
}
export function topFloor(m: HouseModel): Floor | undefined {
	return sortedFloors(m).at(-1);
}

// ---------- WLAN-Ausleuchtung ----------
// Einfaches Ausbreitungsmodell: Freiraumdämpfung + Wände (innen 5 dB, außen 12 dB) + Decken (15 dB je Etage)
export const WALL_DB = 5;
export const OUTER_DB = 12;
export const SLAB_DB = 15;
export function rssiAt(m: HouseModel, floor: Floor, p: P): { rssi: number; ap: string } {
	let best = -120;
	let bestId = '';
	const fy = floorY(m, floor);
	for (const f of m.floors) {
		const dy = Math.abs(floorY(m, f) - fy) + 0.0001;
		const slabs = Math.abs(f.level - floor.level);
		for (const d of f.net) {
			if (d.kind === 'switch') continue;
			const r = Math.max(0.5, Math.hypot(d.at[0] - p[0], d.at[1] - p[1], slabs ? dy : 0));
			let loss = 20 * Math.log10(r) + slabs * SLAB_DB;
			// Wände auf der Etage des Punktes (vereinfachend)
			for (const w of floor.walls) if (crosses(d.at, p, w.a, w.b)) loss += WALL_DB * Math.max(1, w.t / 0.12);
			for (const w of outlineWalls(floor)) if (crosses(d.at, p, w.a, w.b)) loss += OUTER_DB;
			const rssi = (d.power || -38) - loss;
			if (rssi > best) {
				best = rssi;
				bestId = d.id;
			}
		}
	}
	return { rssi: best, ap: bestId };
}
export function rssiColor(r: number): string {
	if (r >= -60) return '#5BE3A0';
	if (r >= -67) return '#B8E86B';
	if (r >= -75) return '#FFC46B';
	if (r >= -82) return '#FF8A5B';
	return '#FF4D6A';
}

/** Alle Entitäten des Modells (für Live-Werte der 3D-Widgets) */
export function houseEntities(m: HouseModel | null): string[] {
	if (!m) return [];
	const ids = new Set<string>();
	for (const f of m.floors) {
		for (const l of f.lamps) if (l.entity) ids.add(l.entity);
		for (const d of f.net) for (const k of ['statusEntity', 'clientsEntity', 'downEntity', 'upEntity', 'tempEntity', 'restartEntity'] as const) if (d[k]) ids.add(d[k]);
	}
	for (const p of m.pv) if (p.powerEntity) ids.add(p.powerEntity);
	for (const r of m.robots ?? []) for (const k of ['entity', 'batteryEntity', 'errorEntity'] as const) if (r[k]) ids.add(r[k]);
	for (const f of m.floors) if (f.map?.entity) ids.add(f.map.entity);
	for (const o of m.objects ?? []) for (const k of ['entity', 'entity2'] as const) if (o[k]) ids.add(o[k]);
	for (const l of m.lamps ?? []) if (l.entity) ids.add(l.entity);
	ids.add('sun.sun');
	return [...ids];
}

/** Liegt ein Gerät/Online-Status vor? */
export function isOnline(state: string | undefined, id = ''): boolean | null {
	if (state == null) return null;
	// update.*/button.*: nur „nicht verfügbar“ heißt offline
	if (/^(update|button|image)\./.test(id)) return state !== 'unavailable';
	if (['unavailable', 'unknown', ''].includes(state)) return null;
	if (['off', 'offline', 'disconnected', 'not_home', 'false'].includes(state.toLowerCase())) return false;
	return true;
}

export const VENDORS: { value: Vendor; label: string }[] = [
	{ value: 'fritz', label: 'FRITZ!' },
	{ value: 'unifi', label: 'Ubiquiti UniFi' },
	{ value: 'mikrotik', label: 'MikroTik' },
	{ value: 'andere', label: 'Andere' }
];
export const KINDS: { value: NetKind; label: string }[] = [
	{ value: 'router', label: 'Router' },
	{ value: 'ap', label: 'Access Point' },
	{ value: 'repeater', label: 'Repeater' },
	{ value: 'powerline', label: 'Powerline' },
	{ value: 'switch', label: 'Switch' }
];
export const VENDOR_COLOR: Record<Vendor, string> = { fritz: '#FF5A5A', unifi: '#4DA3FF', mikrotik: '#B5C2D9', andere: '#C9A7FF' };
export const MEDIUM_COLOR: Record<Medium, string> = { lan: '#7EE8F0', wlan: '#C9A7FF', powerline: '#FFB878' };
export const AREA_COLOR: Record<AreaKind, string> = { rasen: '#4f9a4a', beet: '#7a5a3a', weg: '#9a968c', terrasse: '#b59a7a', wasser: '#3f8fc0' };
export const AREA_LABEL: Record<AreaKind, string> = { rasen: 'Rasen', beet: 'Beet', weg: 'Weg', terrasse: 'Terrasse', wasser: 'Teich/Pool' };

/** Punkt im Polygon (Strahlverfahren) */
export function inside(p: P, poly: P[]): boolean {
	let c = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const [xi, zi] = poly[i];
		const [xj, zj] = poly[j];
		if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) c = !c;
	}
	return c;
}
