// 3D-Ansicht des Hausmodells (three.js) im modernen Diorama-Stil:
// Grundstück als Sockel, Sonne nach sun.sun (mit Schatten), Fenster leuchten abends, aufgeschnittener Grundriss mit Lichtkegeln,
// WLAN-Mesh mit Ausleuchtung, PV mit Energiefluss, Mäh- und Saugroboter live (GPS genau, sonst geschätzt mit Mähbahnen).
// Fire-Tablet: Pixelverhältnis ≤ 1, max. 30 FPS, „sparsam“ ohne Schatten und Wind.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { HaState } from '#lib/types.ts';
import { bgView } from './bgView.ts';
import { suppressMenu } from '#lib/menuGuard.ts';
import type { LineStyle } from './lineStyles.ts';
import {
	along,
	area,
	bbox,
	dist,
	doorGeom,
	floorOpenings,
	floorY,
	gateW,
	gateXs,
	stairSteps,
	objOpeningPos,
	isDoor,
	geoToPlan,
	inside,
	isOnline,
	lanes,
	onOutline,
	stairCorners,
	outlineWalls,
	pathLength,
	roofOverhangs,
	rssiAt,
	rssiColor,
	sortedFloors,
	topFloor,
	AREA_COLOR,
	MEDIUM_COLOR,
	VENDOR_COLOR,
	type Floor,
	type HouseModel,
	type Lamp,
	type ObjKind,
	type RobotKind,
	type InnerDoor,
	type InnerStair,
	type Wall,
	type Opening,
	type P,
	type PvArray,
	type PlotObject,
	type RoofItem,
	type Robot
} from './model';

export type Mode = 'haus' | 'grundriss' | 'netz' | 'energie' | 'skizze' | 'linien';
export type Paper = 'tinte' | 'sepia' | 'blaupause';
/** Papier und Tusche der Architektur-Skizze */
const PAPER: Record<Paper, { bg: number; paper: number; ink: string; inkHex: number }> = {
	tinte: { bg: 0xf3f0e8, paper: 0xfbf9f4, ink: '#26262c', inkHex: 0x26262c },
	sepia: { bg: 0xe9dcc3, paper: 0xf3e8d2, ink: '#4a2f1c', inkHex: 0x4a2f1c },
	blaupause: { bg: 0x1c3d6e, paper: 0x24497f, ink: '#e6efff', inkHex: 0xe6efff }
};
/** Schraffuren für die Skizze (Tusche auf Papier, Kachelgröße in Metern) */
function hatchTex(kind: string, p: Paper): THREE.Texture {
	const P = PAPER[p];
	const paperCss = '#' + P.paper.toString(16).padStart(6, '0');
	const size: Record<string, number> = { baum: 0.8, roof: 1, rasen: 2, beet: 1, weg: 1, terrasse: 1.2, wasser: 1.5, glass: 1.4, pv: 1.1, ground: 3 };
	return canvasTex(
		'hatch-' + kind + '-' + p,
		128,
		(g, s) => {
			g.fillStyle = paperCss;
			g.fillRect(0, 0, s, s);
			g.strokeStyle = P.ink;
			g.fillStyle = P.ink;
			g.lineCap = 'round';
			const line = (x1: number, y1: number, x2: number, y2: number, w = 1.6, a = 0.55) => {
				g.globalAlpha = a;
				g.lineWidth = w;
				g.beginPath();
				g.moveTo(x1, y1);
				g.lineTo(x2, y2);
				g.stroke();
			};
			const dots = (n: number, r: number, a: number) => {
				g.globalAlpha = a;
				for (let i = 0; i < n; i++) {
					g.beginPath();
					g.arc(Math.random() * s, Math.random() * s, r * (0.6 + Math.random() * 0.8), 0, 7);
					g.fill();
				}
			};
			switch (kind) {
				case 'roof':
					for (let y = 8; y < s; y += 16) line(0, y + Math.random() * 1.5, s, y + Math.random() * 1.5, 1.4, 0.5);
					break;
				case 'rasen':
					dots(70, 1.1, 0.35);
					for (let i = 0; i < 14; i++) {
						const x = Math.random() * s;
						const y = Math.random() * s;
						line(x, y, x - 2, y - 6, 1, 0.35);
						line(x + 3, y, x + 4, y - 7, 1, 0.35);
					}
					break;
				case 'baum':
					dots(160, 1.4, 0.5);
					break;
				case 'beet':
					dots(260, 1.3, 0.45);
					break;
				case 'weg':
					for (let i = 0; i <= 4; i++) {
						line(0, (i * s) / 4, s, (i * s) / 4, 1.2, 0.45);
						for (let j = 0; j < 2; j++) line(((j + (i % 2) * 0.5) * s) / 2, (i * s) / 4, ((j + (i % 2) * 0.5) * s) / 2, ((i + 1) * s) / 4, 1.2, 0.45);
					}
					break;
				case 'terrasse':
					for (let y = 0; y < s; y += 18) line(0, y, s, y, 1.3, 0.5);
					break;
				case 'wasser':
					g.globalAlpha = 0.5;
					g.lineWidth = 1.3;
					for (let y = 12; y < s; y += 22) {
						g.beginPath();
						for (let x = 0; x <= s; x += 4) g.lineTo(x, y + Math.sin(x / 9) * 3);
						g.stroke();
					}
					break;
				case 'glass':
					line(s * 0.15, s * 0.85, s * 0.55, s * 0.2, 1.4, 0.45);
					line(s * 0.35, s * 0.9, s * 0.8, s * 0.25, 1.4, 0.45);
					break;
				case 'pv':
					g.globalAlpha = 0.6;
					g.lineWidth = 1.2;
					for (let i = 0; i <= 6; i++) line((i * s) / 6, 0, (i * s) / 6, s, 1.2, 0.55);
					for (let i = 0; i <= 10; i++) line(0, (i * s) / 10, s, (i * s) / 10, 1.2, 0.55);
					break;
				case 'ground':
					dots(26, 0.9, 0.25);
					break;
			}
			g.globalAlpha = 1;
		},
		size[kind] ?? 1
	);
}
/** Kanten leicht über die Ecken hinaus verlängern – typischer Skizzenstrich */
function overshoot(geo: THREE.BufferGeometry, d: number) {
	const p = geo.attributes.position as THREE.BufferAttribute;
	const a = new THREE.Vector3();
	const b = new THREE.Vector3();
	for (let i = 0; i < p.count; i += 2) {
		a.fromBufferAttribute(p, i);
		b.fromBufferAttribute(p, i + 1);
		const len = a.distanceTo(b);
		if (len < 0.3) continue;
		const dir = b.clone().sub(a).multiplyScalar(d / len);
		p.setXYZ(i, a.x - dir.x, a.y - dir.y, a.z - dir.z);
		p.setXYZ(i + 1, b.x + dir.x, b.y + dir.y, b.z + dir.z);
	}
	p.needsUpdate = true;
}
/** Beschriftung in Tusche (ohne Hintergrund) für Maßketten */
function inkText(text: string, color: string): THREE.Sprite {
	const c = document.createElement('canvas');
	const g = c.getContext('2d')!;
	const font = 'italic 500 34px Georgia, "Times New Roman", serif';
	g.font = font;
	c.width = Math.ceil(g.measureText(text).width) + 16;
	c.height = 46;
	g.font = font;
	g.fillStyle = color;
	g.textBaseline = 'middle';
	g.fillText(text, 8, 24);
	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, sizeAttenuation: false }));
	const h = 0.03;
	sp.scale.set((h * c.width) / c.height, h, 1);
	sp.userData.ink = true;
	sp.renderOrder = 12;
	return sp;
}
export interface SceneOpts {
	mode: Mode;
	light?: boolean;
	explode?: number; // Abstand zwischen Etagen (m)
	autoRotate?: boolean;
	interactive?: boolean;
	roof?: boolean;
	heatmap?: boolean;
	fit?: 'haus' | 'grundstueck';
	floor?: string; // nur diese Etage hervorheben ('' = alle)
	quality?: 'hoch' | 'sparsam';
	intro?: boolean;
	/** Vorführung im Editor: dieser Roboter fährt im Zeitraffer */
	demo?: { id: string; start: number } | null;
	/** Fotorealistisch: Himmel, Wiese bis zum Horizont, Umgebungslicht (Standard: bei Qualität „hoch“ in Haus/Energie) */
	sky?: boolean;
	/** Skizze: Papiersorte */
	paper?: Paper;
	/** Linien: Strichfarbe (z. B. weiß auf dunklem Himmel) */
	ink?: string;
	/** Linien: Zeichenstil (siehe lineStyles.ts) */
	lineStyle?: LineStyle;
	/** Linien: Faktor für die Deckkraft der Striche (Dunkelheit) */
	inkGain?: number;
	/** Immer Tageslicht (Editor-Vorschau), statt Sonnenstand aus sun.sun */
	day?: boolean;
	/** Beim Reinzoomen gleiten die Etagen auseinander (Haus/Energie) */
	zoomExplode?: boolean;
	/** eingebaute Etagen-Schildchen (aus, wenn HTML-Etiketten darüber liegen) */
	floorTags?: boolean;
	/** Status-Schilder an Geräten (Mäher, Sauger, Grill); false = keine Schilder, Geräte stattdessen antippen */
	deviceTags?: boolean;
	/** eigener Himmel/Boden-Hintergrund (false = durchsichtig, Haus steht frei auf dem Seitenhintergrund) */
	backdrop?: boolean;
}

interface FloorView {
	f: Floor;
	g: THREE.Group;
	level: number;
	walls: { mesh: THREE.Mesh; y: number; h: number }[];
	hide: THREE.Object3D[];
	surface: THREE.Mesh;
	glowLine: THREE.LineSegments;
	tag: THREE.Sprite;
	mats: THREE.Material[];
	pools: THREE.Mesh[];
	center: THREE.Vector3;
	y: number;
	fade: number;
	/** für Etiketten: Boden-Höhe in der Szene, Geschosshöhe, Umriss-Ecken (Grundriss-Rechteck) */
	base: number;
	h: number;
	corners: P[];
}
/** angetipptes Gerät im 3D-Haus */
export interface DeviceHit {
	kind: RobotKind | ObjKind | 'lampe';
	name: string;
	entity: string;
	entity2: string;
}
/** Bildschirmlage einer Etage (Pixel im Canvas) für HTML-Etiketten */
export interface FloorAnchor {
	id: string;
	name: string;
	level: number;
	elevation: number; // Höhe des Fußbodens in m (±0 = Erdgeschoss)
	m2: number;
	selected: boolean;
	base: [number, number][]; // 4 Ecken auf Fußbodenhöhe
	mid: [number, number][]; // 4 Ecken auf halber Geschosshöhe
	fade: number; // 0..1 (abgeblendet, wenn eine andere Etage gewählt ist)
}
type Get = (id: string) => HaState | undefined;

const MODULE: [number, number] = [1.13, 1.72];
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Höhe der Beschriftungen als Anteil der Bildhöhe (bleibt beim Zoomen gleich groß) */
const LH = 0.034;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** Parameter der Linien-Zeichenstile (Vorbilder: Architektur-, Hand-, Blaupausen- und Konstruktionszeichnung) */
type LineArtStyle = {
	layers: { jit: number; over: number; op: number }[];
	thick: number; // Wiederholungen der kräftigsten Lage (wirkt wie dickerer Strich)
	reach: number; // lange Fluchtlinien an Kanten (m, 0 = keine)
	reachP: number;
	guide: { base: [number, number]; up: number; below: number; double: number; op: number };
	hatch: { wall: number; roof: number; glass: number; op: number } | null;
	shadow: boolean;
};
const LINE_ART: Record<LineStyle, LineArtStyle> = {
	standard: {
		layers: [{ jit: 0.03, over: 0.25, op: 0.55 }, { jit: 0.07, over: 0.5, op: 0.28 }, { jit: 0.12, over: 0.8, op: 0.14 }],
		thick: 1, reach: 0, reachP: 0,
		guide: { base: [2.2, 3.2], up: 0, below: 0, double: 0, op: 0.14 },
		hatch: null, shadow: false
	},
	architektur: {
		layers: [{ jit: 0.02, over: 0.45, op: 0.85 }, { jit: 0.05, over: 0.9, op: 0.35 }, { jit: 0.08, over: 1.4, op: 0.14 }],
		thick: 2, reach: 3, reachP: 0.25,
		guide: { base: [4, 7], up: 1.5, below: 0.4, double: 1.4, op: 0.22 },
		hatch: { wall: 0.3, roof: 0.35, glass: 0.11, op: 0.3 }, shadow: true
	},
	handskizze: {
		layers: [{ jit: 0.015, over: 0.12, op: 0.95 }, { jit: 0.035, over: 0.22, op: 0.45 }],
		thick: 3, reach: 0, reachP: 0,
		guide: { base: [0.8, 1.6], up: 0, below: 0, double: 0, op: 0.12 },
		hatch: { wall: 0.22, roof: 0.16, glass: 0.14, op: 0.42 }, shadow: false
	},
	blaupause: {
		layers: [{ jit: 0.004, over: 0.35, op: 0.85 }, { jit: 0.02, over: 0.55, op: 0.3 }],
		thick: 1, reach: 0, reachP: 0,
		guide: { base: [0.6, 1.2], up: 0.3, below: 0.2, double: 0, op: 0.25 },
		hatch: null, shadow: false
	},
	konstruktion: {
		layers: [{ jit: 0.005, over: 0.6, op: 0.6 }, { jit: 0.03, over: 1.4, op: 0.22 }],
		thick: 1, reach: 6, reachP: 0.3,
		guide: { base: [8, 16], up: 4, below: 0.3, double: 0.8, op: 0.3 },
		hatch: null, shadow: false
	}
};
/** Konvexe Hülle (Monotone Chain) für den Schattenwurf */
function convexHull(pts: P[]): P[] {
	const p = [...pts].sort((u, v) => u[0] - v[0] || u[1] - v[1]);
	const cross = (o: P, a: P, b: P) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
	const lo: P[] = [];
	for (const q of p) {
		while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
		lo.push(q);
	}
	const hi: P[] = [];
	for (const q of p.reverse()) {
		while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop();
		hi.push(q);
	}
	return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}
/** Betriebssystem-Einstellung „Bewegung reduzieren“: kein automatisches Drehen */
const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Texturen (einmal erzeugt, geteilt) ----------
const texCache = new Map<string, THREE.Texture>();
function canvasTex(key: string, size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = 0): THREE.Texture {
	const hit = texCache.get(key);
	if (hit) return hit;
	const c = document.createElement('canvas');
	c.width = c.height = size;
	draw(c.getContext('2d')!, size);
	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	if (repeat) {
		t.wrapS = t.wrapT = THREE.RepeatWrapping;
		t.repeat.set(1 / repeat, 1 / repeat); // ShapeGeometry-UVs sind Meter → eine Kachel = repeat Meter
	}
	t.anisotropy = 4;
	texCache.set(key, t);
	return t;
}
/** Leuchtblase für antippbare Geräte: weicher Schein, heller Ring, Kern */
const bubbleTex = (() => {
	const cache = new Map<string, THREE.Texture>();
	return (col: string) => {
		let t = cache.get(col);
		if (t) return t;
		const c = document.createElement('canvas');
		c.width = c.height = 96;
		const x = c.getContext('2d')!;
		// weicher Schein
		const g = x.createRadialGradient(48, 48, 10, 48, 48, 47);
		g.addColorStop(0, col + 'cc');
		g.addColorStop(0.45, col + '55');
		g.addColorStop(1, col + '00');
		x.fillStyle = g;
		x.fillRect(0, 0, 96, 96);
		// Kern in der Farbe, weißer Ring, dunkler Rand (Kontrast auf hellem Himmel/Rasen)
		x.beginPath();
		x.arc(48, 48, 19, 0, Math.PI * 2);
		x.fillStyle = 'rgba(12,16,30,.55)';
		x.fill();
		x.lineWidth = 4;
		x.strokeStyle = '#ffffff';
		x.beginPath();
		x.arc(48, 48, 15, 0, Math.PI * 2);
		x.stroke();
		x.fillStyle = col;
		x.beginPath();
		x.arc(48, 48, 8.5, 0, Math.PI * 2);
		x.fill();
		t = new THREE.CanvasTexture(c);
		t.colorSpace = THREE.SRGBColorSpace;
		cache.set(col, t);
		return t;
	};
})();
const glow = () =>
	canvasTex('glow', 64, (g, s) => {
		const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
		r.addColorStop(0, 'rgba(255,255,255,1)');
		r.addColorStop(0.25, 'rgba(255,255,255,.55)');
		r.addColorStop(1, 'rgba(255,255,255,0)');
		g.fillStyle = r;
		g.fillRect(0, 0, s, s);
	});
const softShadow = () =>
	canvasTex('shadow', 128, (g, s) => {
		const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
		r.addColorStop(0, 'rgba(0,0,0,.55)');
		r.addColorStop(0.6, 'rgba(0,0,0,.18)');
		r.addColorStop(1, 'rgba(0,0,0,0)');
		g.fillStyle = r;
		g.fillRect(0, 0, s, s);
	});
const lawnTex = () =>
	canvasTex(
		'lawn',
		256,
		(g, s) => {
			// gemähte Streifen + feines Rauschen
			for (let i = 0; i < 4; i++) {
				g.fillStyle = i % 2 ? '#4f9a46' : '#5aa84f';
				g.fillRect(0, (i * s) / 4, s, s / 4);
			}
			for (let i = 0; i < 2600; i++) {
				g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,200' : '0,40,0'},${Math.random() * 0.08})`;
				g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
			}
		},
		4
	);
const pavingTex = () =>
	canvasTex(
		'paving',
		256,
		(g, s) => {
			g.fillStyle = '#a8a49a';
			g.fillRect(0, 0, s, s);
			const n = 8;
			for (let y = 0; y < n; y++)
				for (let x = 0; x < n; x++) {
					const l = 150 + Math.random() * 30;
					g.fillStyle = `rgb(${l},${l - 4},${l - 12})`;
					g.fillRect(x * (s / n) + 2 + (y % 2 ? s / n / 2 : 0), y * (s / n) + 2, s / n - 4, s / n - 4);
				}
		},
		2
	);
const woodTex = () =>
	canvasTex(
		'wood',
		256,
		(g, s) => {
			for (let i = 0; i < 10; i++) {
				const l = 150 + Math.random() * 40;
				g.fillStyle = `rgb(${l},${l * 0.72},${l * 0.48})`;
				g.fillRect(0, (i * s) / 10, s, s / 10 - 2);
				g.fillStyle = 'rgba(60,35,15,.5)';
				g.fillRect(0, ((i + 1) * s) / 10 - 2, s, 2);
			}
		},
		2
	);
const bedTex = () =>
	canvasTex(
		'bed',
		128,
		(g, s) => {
			g.fillStyle = '#5c4330';
			g.fillRect(0, 0, s, s);
			for (let i = 0; i < 900; i++) {
				g.fillStyle = `rgba(${Math.random() > 0.5 ? '30,20,10' : '120,90,60'},.35)`;
				g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
			}
		},
		1.5
	);
const floorTex = () =>
	canvasTex(
		'parkett',
		256,
		(g, s) => {
			g.fillStyle = '#c8ab84';
			g.fillRect(0, 0, s, s);
			for (let y = 0; y < 16; y++)
				for (let x = 0; x < 4; x++) {
					const l = 200 + Math.random() * 25;
					g.fillStyle = `rgb(${l},${l * 0.86},${l * 0.68})`;
					g.fillRect(((x * (s / 4) + (y % 2 ? s / 8 : 0)) % s), (y * s) / 16, s / 4 - 1, s / 16 - 1);
					if (y % 2) g.fillRect(0, (y * s) / 16, s / 8 - 1, s / 16 - 1);
				}
		},
		2.5
	);
const pvTex = () =>
	canvasTex('pv', 128, (g, s) => {
		g.fillStyle = '#c9ced8';
		g.fillRect(0, 0, s, s);
		const cx = 6;
		const cy = 10;
		for (let y = 0; y < cy; y++)
			for (let x = 0; x < cx; x++) {
				const gr = g.createLinearGradient(0, (y * s) / cy, 0, ((y + 1) * s) / cy);
				gr.addColorStop(0, '#203a78');
				gr.addColorStop(1, '#142656');
				g.fillStyle = gr;
				g.fillRect(3 + (x * (s - 6)) / cx, 3 + (y * (s - 6)) / cy, (s - 6) / cx - 1.5, (s - 6) / cy - 1.5);
			}
	});

const plasterTex = () =>
	canvasTex(
		'putz',
		256,
		(g, s) => {
			g.fillStyle = '#f2f2f2';
			g.fillRect(0, 0, s, s);
			for (let i = 0; i < 9000; i++) {
				const l = 205 + Math.random() * 50;
				g.fillStyle = `rgba(${l},${l},${l},.5)`;
				g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 2);
			}
		},
		1.5
	);
const tileTex = () =>
	canvasTex(
		'ziegel',
		256,
		(g, s) => {
			// Biberschwanz-ähnliche Ziegelreihen, grau → Dachfarbe tönt über material.color
			const rows = 8;
			const cols = 6;
			for (let r = 0; r < rows; r++)
				for (let c = 0; c <= cols; c++) {
					const x = (c * s) / cols - (r % 2 ? s / cols / 2 : 0);
					const y = (r * s) / rows;
					const gr = g.createLinearGradient(0, y, 0, y + s / rows);
					const l = 200 + Math.random() * 40;
					gr.addColorStop(0, `rgb(${l * 0.75},${l * 0.75},${l * 0.75})`);
					gr.addColorStop(0.85, `rgb(${l},${l},${l})`);
					gr.addColorStop(1, 'rgb(90,90,90)');
					g.fillStyle = gr;
					g.beginPath();
					g.roundRect(x + 1, y, s / cols - 2, s / rows - 1, [0, 0, 10, 10]);
					g.fill();
				}
		},
		1.2
	);
/** Boden rund ums Grundstück: innen deckend, nach außen weich ausgeblendet (Alpha-Maske) */
const floorFade = () =>
	canvasTex('bodenfade', 256, (g, s) => {
		const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
		r.addColorStop(0, '#fff');
		r.addColorStop(0.45, '#fff');
		r.addColorStop(1, '#000');
		g.fillStyle = r;
		g.fillRect(0, 0, s, s);
	});
const meadowTex = () =>
	canvasTex(
		'wiese',
		256,
		(g, s) => {
			g.fillStyle = '#4c7f3e';
			g.fillRect(0, 0, s, s);
			for (let i = 0; i < 7000; i++) {
				const k = Math.random();
				g.fillStyle = k > 0.6 ? 'rgba(110,150,70,.35)' : k > 0.3 ? 'rgba(40,80,30,.35)' : 'rgba(150,160,90,.2)';
				g.fillRect(Math.random() * s, Math.random() * s, 2, 3);
			}
		},
		6
	);
const smokeTex = () =>
	canvasTex('rauch', 64, (g, s) => {
		const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
		r.addColorStop(0, 'rgba(235,235,235,.55)');
		r.addColorStop(1, 'rgba(235,235,235,0)');
		g.fillStyle = r;
		g.fillRect(0, 0, s, s);
	});
/** Holzverschalung: senkrechte Bretter */
const boardTex = () =>
	canvasTex(
		'holz',
		128,
		(g, s) => {
			g.fillStyle = '#c9a57a';
			g.fillRect(0, 0, s, s);
			for (let x = 0; x < s; x += 16) {
				g.fillStyle = `rgba(60,35,15,${0.08 + Math.random() * 0.1})`;
				g.fillRect(x + 2, 0, 12, s);
				g.fillStyle = 'rgba(40,22,8,.5)';
				g.fillRect(x, 0, 2, s);
			}
			for (let i = 0; i < 40; i++) {
				g.fillStyle = 'rgba(90,55,25,.12)';
				g.fillRect(Math.random() * s, Math.random() * s, 1, 8 + Math.random() * 20);
			}
		},
		1
	);
/** Event-Entität (z. B. Torsensor, der nur Ereignisse meldet): letzter Ereignistyp → offen (1) / zu (0); Unbekanntes lässt den Stand */
function eventOpen(st: { attributes: Record<string, unknown> } | undefined, keep: number, invert = false): number {
	const t = String(st?.attributes.event_type ?? '').toLowerCase();
	// btn_down = Kontakt geschlossen = Tor zu (Endlagen-Reedkontakt); „umkehren“ dreht das
	if (/clos|zu|shut|down|runter|geschlossen/.test(t)) return invert ? 1 : 0;
	if (/open|auf|up|hoch|offen/.test(t)) return invert ? 0 : 1;
	return Math.max(0, keep);
}
/** Sektionaltor: helle Paneele mit Querfugen */
const gateTex = () =>
	canvasTex('tor', 128, (g, s) => {
		g.fillStyle = '#e8eaee';
		g.fillRect(0, 0, s, s);
		for (let i = 1; i < 5; i++) {
			const y = (s * i) / 5;
			g.fillStyle = 'rgba(0,0,0,.28)';
			g.fillRect(0, y - 2, s, 3);
			g.fillStyle = 'rgba(255,255,255,.6)';
			g.fillRect(0, y + 1, s, 1);
		}
		g.fillStyle = 'rgba(0,0,0,.05)';
		for (let i = 0; i < s; i += 4) g.fillRect(i, 0, 1, s);
	});
/** BoxGeometry-UVs in Meter umrechnen, damit Texturen nicht gestreckt werden */
function boxUV(mesh: THREE.Mesh, len: number, h: number, t: number) {
	const uv = mesh.geometry.attributes.uv as THREE.BufferAttribute;
	const dims: [number, number][] = [[t, h], [t, h], [len, t], [len, t], [len, h], [len, h]];
	for (let f = 0; f < 6; f++)
		for (let i = 0; i < 4; i++) {
			const k = f * 4 + i;
			uv.setXY(k, uv.getX(k) * dims[f][0], uv.getY(k) * dims[f][1]);
		}
	uv.needsUpdate = true;
}

function label(text: string, dot = '', bg = 'rgba(14,14,30,.8)'): THREE.Sprite {
	const c = document.createElement('canvas');
	const g = c.getContext('2d')!;
	const fs = 34;
	const font = `600 ${fs}px Inter, system-ui, sans-serif`;
	g.font = font;
	const pad = dot ? 52 : 26;
	const w = Math.ceil(g.measureText(text).width) + pad + 22;
	c.width = w;
	c.height = fs + 26;
	g.font = font;
	g.fillStyle = bg;
	g.beginPath();
	g.roundRect(0, 0, w, c.height, c.height / 2);
	g.fill();
	g.strokeStyle = 'rgba(255,255,255,.18)';
	g.lineWidth = 2;
	g.stroke();
	if (dot) {
		g.fillStyle = dot;
		g.beginPath();
		g.arc(30, c.height / 2, 9, 0, 7);
		g.fill();
	}
	g.fillStyle = '#fff';
	g.textBaseline = 'middle';
	g.fillText(text, pad, c.height / 2 + 1);
	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false }));
	const h = LH;
	s.scale.set((h * w) / c.height, h, 1);
	s.renderOrder = 10;
	(s as unknown as { __text: string }).__text = text + dot;
	return s;
}
function shapeOf(poly: P[], holes: P[][] = []): THREE.Shape {
	// Shape liegt in XY; nach Drehung um −90° um X wird y → −z, daher z negieren
	const s = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
	for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
	return s;
}
function flat(poly: P[], y: number, mat: THREE.Material, holes: P[][] = []): THREE.Mesh {
	const m = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf(poly, holes)), mat);
	m.rotation.x = -Math.PI / 2;
	m.position.y = y;
	return m;
}
function slab(poly: P[], y: number, t: number, mat: THREE.Material | THREE.Material[], holes: P[][] = []): THREE.Mesh {
	const g = new THREE.ExtrudeGeometry(shapeOf(poly, holes), { depth: t, bevelEnabled: false });
	const m = new THREE.Mesh(g, mat);
	m.rotation.x = -Math.PI / 2;
	m.position.y = y - t;
	return m;
}
function wallMesh(a: P, b: P, t: number, y: number, h: number, mat: THREE.Material): THREE.Mesh {
	const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const m = new THREE.Mesh(new THREE.BoxGeometry(len + t * 0.98, h, t), mat);
	m.position.set((a[0] + b[0]) / 2, y + h / 2, (a[1] + b[1]) / 2);
	m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
	return m;
}
/** Quader genau von p nach q (ohne Verlängerung) */
function boxAlong(p: P, q: P, t: number, y: number, h: number, mat: THREE.Material): THREE.Mesh {
	const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
	const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.01, len), h, t), mat);
	m.position.set((p[0] + q[0]) / 2, y + h / 2, (p[1] + q[1]) / 2);
	m.rotation.y = -Math.atan2(q[1] - p[1], q[0] - p[0]);
	return m;
}
function polyMesh(faces: THREE.Vector3[][], mat: THREE.Material): THREE.Mesh {
	const pos: number[] = [];
	for (const f of faces) for (let i = 1; i < f.length - 1; i++) for (const p of [f[0], f[i], f[i + 1]]) pos.push(p.x, p.y, p.z);
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.computeVertexNormals();
	return new THREE.Mesh(g, mat);
}
/** Band entlang eines Pfads (z. B. gemähte Bahnen), Zeichnen über drawRange */
function ribbon(path: P[], width: number, y: number, mat: THREE.Material): THREE.Mesh {
	const pos: number[] = [];
	for (let i = 1; i < path.length; i++) {
		const [x1, z1] = path[i - 1];
		const [x2, z2] = path[i];
		const l = Math.hypot(x2 - x1, z2 - z1) || 1;
		const nx = (-(z2 - z1) / l) * (width / 2);
		const nz = ((x2 - x1) / l) * (width / 2);
		const a = [x1 + nx, y, z1 + nz];
		const b = [x1 - nx, y, z1 - nz];
		const c = [x2 + nx, y, z2 + nz];
		const d = [x2 - nx, y, z2 - nz];
		pos.push(...a, ...b, ...c, ...b, ...d, ...c);
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.computeVertexNormals();
	const m = new THREE.Mesh(g, mat);
	m.geometry.setDrawRange(0, 0);
	return m;
}

function roofMesh(faces: RoofFace[], mat: THREE.Material): THREE.Mesh {
	const pos: number[] = [];
	const uvs: number[] = [];
	for (const f of faces) {
		const e = new THREE.Vector3().subVectors(f.eave[1], f.eave[0]).normalize();
		for (let i = 1; i < f.pts.length - 1; i++)
			for (const p of [f.pts[0], f.pts[i], f.pts[i + 1]]) {
				pos.push(p.x, p.y, p.z);
				const d = new THREE.Vector3().subVectors(p, f.eave[0]);
				uvs.push(d.dot(e), d.dot(f.up));
			}
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
	g.computeVertexNormals();
	return new THREE.Mesh(g, mat);
}

interface RoofFace {
	pts: THREE.Vector3[];
	eave: [THREE.Vector3, THREE.Vector3];
	up: THREE.Vector3; // Richtung den Hang hinauf (in der Ebene)
	len: number; // Länge der Fläche den Hang hinauf
}

/** Dachflächen über dem Umriss der obersten Etage */
export function roofFaces(m: HouseModel, yBase: number): RoofFace[] {
	const top = topFloor(m);
	if (!top) return [];
	const b = bbox(top.outline);
	const ov = roofOverhangs(m, top.outer);
	const alongX = m.roof.ridge === 'x';
	const [U0, U1, V0, V1] = alongX ? [b.x0 - ov.x0, b.x1 + ov.x1, b.z0 - ov.z0, b.z1 + ov.z1] : [b.z0 - ov.z0, b.z1 + ov.z1, b.x0 - ov.x0, b.x1 + ov.x1];
	// angebaute Giebelseite: dort kein Walm (bei First quer zur Trennwand)
	const flushU0 = alongX && ov.flushX0;
	const flushU1 = alongX && ov.flushX1;
	const P3 = (u: number, v: number, h: number) => (alongX ? v3(u, yBase + h, v) : v3(v, yBase + h, u));
	const tan = Math.tan((m.roof.pitch * Math.PI) / 180);
	const span = V1 - V0;
	const mid = (V0 + V1) / 2;
	const face = (pts: THREE.Vector3[], e1: THREE.Vector3, e2: THREE.Vector3, top: THREE.Vector3): RoofFace => {
		const eave = new THREE.Vector3().subVectors(e2, e1).normalize();
		const toTop = new THREE.Vector3().subVectors(top, e1);
		const up = toTop.clone().sub(eave.clone().multiplyScalar(toTop.dot(eave)));
		const len = up.length();
		return { pts, eave: [e1, e2], up: up.normalize(), len };
	};
	switch (m.roof.type) {
		case 'sattel': {
			const H = (span / 2) * tan;
			return [
				face([P3(U1, V1, 0), P3(U0, V1, 0), P3(U0, mid, H), P3(U1, mid, H)], P3(U1, V1, 0), P3(U0, V1, 0), P3(U0, mid, H)),
				face([P3(U0, V0, 0), P3(U1, V0, 0), P3(U1, mid, H), P3(U0, mid, H)], P3(U0, V0, 0), P3(U1, V0, 0), P3(U1, mid, H))
			];
		}
		case 'walm': {
			const H = (span / 2) * tan;
			const half = Math.min(span / 2, (U1 - U0) / (flushU0 || flushU1 ? 1 : 2));
			const r0 = flushU0 ? U0 : U0 + half;
			const r1 = flushU1 ? U1 : U1 - half;
			const faces = [
				face([P3(U1, V1, 0), P3(U0, V1, 0), P3(r0, mid, H), P3(r1, mid, H)], P3(U1, V1, 0), P3(U0, V1, 0), P3(r0, mid, H)),
				face([P3(U0, V0, 0), P3(U1, V0, 0), P3(r1, mid, H), P3(r0, mid, H)], P3(U0, V0, 0), P3(U1, V0, 0), P3(r1, mid, H))
			];
			if (!flushU1) faces.push(face([P3(U1, V0, 0), P3(U1, V1, 0), P3(r1, mid, H)], P3(U1, V0, 0), P3(U1, V1, 0), P3(r1, mid, H)));
			if (!flushU0) faces.push(face([P3(U0, V1, 0), P3(U0, V0, 0), P3(r0, mid, H)], P3(U0, V1, 0), P3(U0, V0, 0), P3(r0, mid, H)));
			return faces;
		}
		case 'pult': {
			const H = span * tan;
			return [face([P3(U1, V1, 0), P3(U0, V1, 0), P3(U0, V0, H), P3(U1, V0, H)], P3(U1, V1, 0), P3(U0, V1, 0), P3(U0, V0, H))];
		}
		default:
			return [face([P3(U0, V0, 0.25), P3(U1, V0, 0.25), P3(U1, V1, 0.25), P3(U0, V1, 0.25)], P3(U0, V1, 0.25), P3(U1, V1, 0.25), P3(U1, V0, 0.25))];
	}
}
/** Himmelsrichtung einer Dachfläche (für Beschriftungen im Editor) */
export function faceCompass(f: RoofFace, north = 0): string {
	const n = new THREE.Vector3().crossVectors(f.up, new THREE.Vector3().subVectors(f.eave[1], f.eave[0])).normalize();
	if (Math.abs(n.y) > 0.97) return 'flach';
	const deg = ((Math.atan2(n.x, -n.z) * 180) / Math.PI + north + 360) % 360;
	return ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
}

const MOWER_ERR: Record<string, string> = {
	trapped: 'festgefahren',
	lifted: 'angehoben',
	wire_missing: 'Draht fehlt',
	outside_wire: 'außerhalb',
	rain_delay: 'Regenpause',
	upside_down: 'umgekippt',
	battery_low: 'Akku leer',
	blade_motor_blocked: 'Messer blockiert',
	wheel_motor_blocked: 'Rad blockiert',
	timeout_finding_home: 'findet Station nicht',
	locked: 'gesperrt'
};
const ROBOT_STATE: Record<string, string> = {
	mowing: 'mäht',
	cleaning: 'saugt',
	docked: 'in der Station',
	returning: 'fährt heim',
	paused: 'Pause',
	idle: 'bereit',
	error: 'Fehler',
	unavailable: 'nicht erreichbar',
	unknown: 'unbekannt',
	home: 'zuhause',
	not_home: 'unterwegs'
};

interface RobotView {
	r: Robot;
	group: THREE.Group;
	led: THREE.Sprite;
	tag: THREE.Sprite | null;
	trail: THREE.Mesh | null;
	path: P[];
	len: number;
	y: number;
	pos: P;
	heading: number;
	hidden: boolean;
	speed: number;
	gpsTrail: P[];
}

export class HouseScene {
	renderer: THREE.WebGLRenderer;
	scene = new THREE.Scene();
	camera = new THREE.PerspectiveCamera(36, 1, 0.1, 600);
	controls: OrbitControls | null = null;
	private root = new THREE.Group();
	private hemi = new THREE.HemisphereLight(0xdfe8ff, 0x3a3a48, 1.4);
	private sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
	private model: HouseModel | null = null;
	private lamps: { sprite: THREE.Sprite; pool: THREE.Mesh | null; core: THREE.Mesh; entity: string; floor: string; outdoor?: boolean }[] = [];
	private windows = new Map<string, THREE.MeshStandardMaterial>(); // je Etage
	private nodes = new Map<string, { mesh: THREE.Mesh; halo: THREE.Sprite; tag: THREE.Sprite | null; pos: THREE.Vector3; name: string; statusEntity: string; clientsEntity: string; online: boolean | null }>();
	private pvMods: { mats: THREE.MeshStandardMaterial[]; arr: PvArray; tag: THREE.Sprite | null; pos: THREE.Vector3; frac: number }[] = [];
	private dots: { mesh: THREE.Mesh; a: THREE.Vector3; b: THREE.Vector3; k: number }[] = [];
	private flow: { mesh: THREE.Mesh; a: THREE.Vector3; b: THREE.Vector3; k: number; arr: number }[] = [];
	private trees: THREE.Object3D[] = [];
	private sprinklers: { o: PlotObject; head: THREE.Mesh; spray: THREE.Points; wet: THREE.Mesh; on: boolean; since: number; y: number }[] = [];
	private grills: { o: PlotObject; smoke: THREE.Sprite[]; glow: THREE.Sprite; tag: THREE.Sprite | null; top: THREE.Vector3; hot: boolean }[] = [];
	private canopies: { o: PlotObject; leds: THREE.Sprite[]; pool: THREE.Mesh }[] = [];
	private garages: { o: PlotObject; gates: { mesh: THREE.Mesh; h: number }[]; cur: number; goal: number; evt: string | null; lamp: THREE.Mesh; inside: THREE.MeshStandardMaterial }[] = [];
	private skyMesh: Sky | null = null;
	private envSky: Sky | null = null;
	private envScene = new THREE.Scene();
	private pmrem: THREE.PMREMGenerator | null = null;
	private envTarget: THREE.WebGLRenderTarget | null = null;
	private envKey = '';
	private roomEnv: THREE.Texture | null = null;
	private water: THREE.MeshStandardMaterial[] = [];
	private robots: RobotView[] = [];
	private floorViews: FloorView[] = [];
	private pipes: THREE.Object3D[] = [];
	private lineLayers: THREE.LineSegments[] = [];
	private roofGroup = new THREE.Group();
	private roofTarget: THREE.Object3D = this.root;
	private roofMats: THREE.Material[] = [];
	private explodeT = 0;
	/** antippbare Geräte (Objekt → Gerät) */
	private devices: { obj: THREE.Object3D; hit: DeviceHit }[] = [];
	onDevice: ((d: DeviceHit) => void) | null = null;
	private selFloor: string | null = null;
	private fitDist = 30;
	private fitPos = v3(0, 0, 0);
	private fitTarget = v3(0, 0, 0);
	private flight: { t0: number; p0: THREE.Vector3; p1: THREE.Vector3; t0v: THREE.Vector3; t1v: THREE.Vector3 } | null = null;
	private down: { x: number; y: number } | null = null;
	/** Rückmeldung an die Oberfläche, wenn eine Etage angetippt wurde */
	onFloor: ((id: string | null) => void) | null = null;
	/** Bildschirmlage der Etagen (für Etiketten) – wird nach jedem Bild gemeldet, wenn sich etwas geändert hat */
	onAnchors: ((a: FloorAnchor[]) => void) | null = null;
	private lastAnchors = '';
	private maps: { mesh: THREE.Mesh; entity: string; last: string; loaded: number }[] = [];
	private raf = 0;
	private last = 0;
	private dirty = true;
	private idleUntil = 0;
	private intro: { t0: number; from: THREE.Vector3; to: THREE.Vector3 } | null = null;
	private night = false;
	private get: Get = () => undefined;
	private clients: Record<string, { clients: number }> = {};
	private target = v3(0, 0, 0);
	private fitted = false;
	private mapCheck = -1e9;

	constructor(
		private canvas: HTMLCanvasElement,
		public opts: SceneOpts
	) {
		this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
		this.renderer.setPixelRatio(Math.min(1, window.devicePixelRatio || 1));
		this.renderer.outputColorSpace = THREE.SRGBColorSpace;
		this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
		this.renderer.toneMappingExposure = 1.05;
		this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
		this.scene.add(this.root, this.hemi, this.sun, this.sun.target);
		this.sun.shadow.mapSize.set(1024, 1024);
		this.sun.shadow.bias = -0.0006;
		this.sun.shadow.normalBias = 0.03;
		if (opts.interactive !== false) {
			this.controls = new OrbitControls(this.camera, canvas);
			this.controls.enableDamping = true;
			this.controls.maxPolarAngle = Math.PI * 0.49;
			this.controls.addEventListener('change', () => (this.dirty = true));
			this.controls.addEventListener('start', () => {
				this.idleUntil = performance.now() + 20_000;
				this.intro = null;
			});
		}
		canvas.addEventListener('pointerdown', (e) => {
			this.down = { x: e.clientX, y: e.clientY };
			// Gerät unter dem Finger: das Seitenmenü soll sich dafür nicht öffnen
			if (this.onDevice && this.deviceAt(e)) suppressMenu();
		});
		canvas.addEventListener('pointerup', (e) => {
			const d = this.down;
			this.down = null;
			// Finger wackeln mehr als die Maus
			if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > (e.pointerType === 'touch' ? 16 : 6)) return;
			if (this.onDevice && this.pickDevice(e)) return;
			if (!this.floorViews.length) return;
			this.pick(e);
		});
		this.loop = this.loop.bind(this);
		this.raf = requestAnimationFrame(this.loop);
	}

	private get hq() {
		return this.opts.quality !== 'sparsam';
	}

	setOpts(o: Partial<SceneOpts>) {
		const modeChanged = o.mode && o.mode !== this.opts.mode;
		this.opts = { ...this.opts, ...o };
		if (this.model) this.build(this.model, !!modeChanged);
	}

	resize(w: number, h: number) {
		if (!w || !h) return;
		this.renderer.setSize(w, h, false);
		this.camera.aspect = w / h;
		this.camera.updateProjectionMatrix();
		this.pinBase();
		this.dirty = true;
	}

	setModel(m: HouseModel, refit = true) {
		this.model = m;
		this.build(m, refit);
	}

	setStates(get: Get, clients: Record<string, { clients: number }> = {}) {
		this.get = get;
		this.clients = clients;
		this.applyStates();
	}

	private disposeGroup(g: THREE.Object3D) {
		const shared = new Set(texCache.values());
		g.traverse((o) => {
			const m = o as THREE.Mesh;
			m.geometry?.dispose?.();
			const mat = m.material as THREE.Material | THREE.Material[] | undefined;
			for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
				const map = (x as THREE.MeshBasicMaterial).map;
				if (map && !shared.has(map)) map.dispose();
				x.dispose();
			}
		});
	}

	private build(m: HouseModel, refit: boolean) {
		this.disposeGroup(this.root);
		this.root.clear();
		this.lamps = [];
		this.devices = [];
		this.windows.clear();
		this.nodes.clear();
		this.pvMods = [];
		this.dots = [];
		this.flow = [];
		this.trees = [];
		this.water = [];
		this.robots = [];
		this.maps = [];
		this.sprinklers = [];
		this.grills = [];
		this.canopies = [];
		this.garages = [];
		this.floorViews = [];
		this.pipes = [];
		for (const l of this.lineLayers) {
			l.geometry.dispose();
			(l.material as THREE.Material).dispose();
			l.removeFromParent();
		}
		this.lineLayers = [];
		this.roofMats = [];
		this.roofGroup = new THREE.Group();
		const o = this.opts;
		const mode = o.mode;
		const netz = mode === 'netz';
		const plan = mode === 'grundriss';
		const light = !!o.light;
		const explode = o.explode ?? (netz ? 1.6 : plan ? 0.9 : 0);
		// Bleistift-Hintergrund der Seite: ohne Keller (nur was über der Erde steht); im Widget und auf der Haus-Seite mit Keller
		const fl = sortedFloors(m).filter((x) => mode !== 'linien' || x.level >= 0 || o.interactive === true);
		const lowest = fl.length ? Math.min(0, floorY(m, fl[0]) + Math.min(0, fl[0].level) * explode) : 0;
		const lift = (f: Floor) => floorY(m, f) + f.level * explode;
		// Haus/Energie: Etagen beweglich (auseinanderziehen beim Reinzoomen/Antippen)
		const sketch = mode === 'skizze';
		const dyn = mode === 'haus' || mode === 'energie' || sketch || mode === 'linien';
		if (mode === 'linien') this.renderer.setClearColor(0x000000, 0);
		const lineart = mode === 'linien';
		this.renderer.toneMapping = sketch || lineart ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
		this.scene.background = null;
		this.root.add(this.roofGroup);
		this.roofTarget = dyn ? this.roofGroup : this.root;
		this.renderer.shadowMap.enabled = this.hq && !netz;
		const shadows = this.renderer.shadowMap.enabled;
		const photo = o.sky ?? (this.hq && (mode === 'haus' || mode === 'energie'));
		this.setupSky(photo);

		// ---------- Sockel (Grundstück als Diorama) ----------
		if (m.plot.length >= 3) {
			const depth = Math.max(0.8, -lowest + 0.6);
			const sideMat = new THREE.MeshStandardMaterial({ color: netz ? (light ? 0xc9cfdd : 0x1a1f33) : 0x5a4431, roughness: 1, transparent: netz || lowest < 0, opacity: netz ? 0.5 : lowest < 0 ? 0.55 : 1 });
			const topMat = new THREE.MeshStandardMaterial({ color: netz ? (light ? 0xe3e7f0 : 0x20263d) : 0x3f6b3c, roughness: 1, transparent: netz || lowest < 0, opacity: netz ? 0.6 : lowest < 0 ? 0.8 : 1, depthWrite: !(lowest < 0) });
			const free = o.backdrop === false;
			if (photo) {
				topMat.map = meadowTex();
				topMat.color.set(0xffffff);
				// Rasen nur auf dem Grundstück – drumherum ein ruhiger, neutraler Boden, der zum Himmel hin ausläuft
				const pb0 = bbox(m.plot);
				const rad = Math.max(pb0.w, pb0.d) * 1.6 + 18;
				const floorMat = new THREE.MeshStandardMaterial({ color: light ? 0xdcdfe3 : 0xc9cdd3, roughness: 1, transparent: true, alphaMap: floorFade(), depthWrite: false });
				const floor = new THREE.Mesh(new THREE.CircleGeometry(rad, 64), floorMat);
				floor.rotation.x = -Math.PI / 2;
				floor.position.set(pb0.x0 + pb0.w / 2, -0.06, pb0.z0 + pb0.d / 2);
				floor.receiveShadow = shadows;
				floor.renderOrder = -1;
				if (!free) this.root.add(floor);
			}
			const base = slab(m.plot, -0.03, photo && !free ? 0.05 : depth, [topMat, sideMat]);
			base.userData.sk = 'ground';
			base.receiveShadow = shadows;
			this.root.add(base);
			// weicher Schatten unter dem Sockel
			const b = bbox(m.plot);
			const sh = new THREE.Mesh(new THREE.PlaneGeometry(b.w * 1.5, b.d * 1.5), new THREE.MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false, opacity: photo ? 0 : light ? 0.35 : 0.6 }));
			sh.rotation.x = -Math.PI / 2;
			sh.position.set(b.x0 + b.w / 2, -depth - 0.05, b.z0 + b.d / 2);
			this.root.add(sh);
		}
		if (m.underlay && !netz && !plan && !photo && mode !== 'skizze' && mode !== 'linien') this.addUnderlay(m);
		for (const a of m.areas) {
			if (a.poly.length < 3) continue;
			let mat: THREE.MeshStandardMaterial;
			if (netz) mat = new THREE.MeshStandardMaterial({ color: AREA_COLOR[a.kind], transparent: true, opacity: 0.25 });
			else if (a.kind === 'rasen') mat = new THREE.MeshStandardMaterial({ map: lawnTex(), roughness: 1 });
			else if (a.kind === 'weg') mat = new THREE.MeshStandardMaterial({ map: pavingTex(), roughness: 0.95 });
			else if (a.kind === 'terrasse') mat = new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.8 });
			else if (a.kind === 'beet') mat = new THREE.MeshStandardMaterial({ map: bedTex(), roughness: 1 });
			else {
				mat = new THREE.MeshStandardMaterial({ color: 0x2f7fb8, roughness: 0.15, metalness: 0.2, emissive: 0x1d5f8f, emissiveIntensity: 0.3, transparent: true, opacity: 0.9 });
				this.water.push(mat);
			}
			const y = a.kind === 'wasser' ? -0.06 : a.kind === 'terrasse' ? 0.08 : a.kind === 'weg' ? 0.012 : 0.006;
			const mesh = a.kind === 'terrasse' ? slab(a.poly, y, 0.09, mat) : flat(a.poly, y, mat);
			mesh.userData.sk = a.kind;
			mesh.receiveShadow = shadows;
			this.root.add(mesh);
			// Pflanzen im Beet
			if (a.kind === 'beet' && !netz) {
				const b = bbox(a.poly);
				const n = Math.min(60, Math.round((b.w * b.d) / 1.2));
				const geo = new THREE.IcosahedronGeometry(0.22, 0);
				const pm = new THREE.MeshStandardMaterial({ color: 0x4e8f3a, flatShading: true });
				const flowers = [0xff7fa8, 0xffd36e, 0xc9a7ff, 0xffffff];
				for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
					const p: P = [b.x0 + Math.random() * b.w, b.z0 + Math.random() * b.d];
					if (!inside(p, a.poly)) continue;
					i++;
					const s = 0.6 + Math.random() * 0.8;
					const bush = new THREE.Mesh(geo, i % 4 === 0 ? new THREE.MeshStandardMaterial({ color: flowers[i % flowers.length], flatShading: true }) : pm);
					bush.position.set(p[0], 0.12 * s, p[1]);
					bush.scale.setScalar(s);
					bush.castShadow = shadows;
					this.root.add(bush);
				}
			}
		}
		if (!netz)
			for (const t of m.trees) {
				const g = new THREE.Group();
				const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, 1.8, 7), new THREE.MeshStandardMaterial({ color: 0x5b4030, roughness: 1 }));
				trunk.position.y = 0.9;
				g.add(trunk);
				const leaf = new THREE.MeshStandardMaterial({ color: 0x3f8a3a, flatShading: true, roughness: 0.9 });
				const leaf2 = new THREE.MeshStandardMaterial({ color: 0x5aa547, flatShading: true, roughness: 0.9 });
				for (const [dx, dy, dz, s, mat] of [[0, 2.1, 0, 1, leaf], [0.35, 2.7, 0.2, 0.7, leaf2], [-0.3, 2.5, -0.25, 0.75, leaf2]] as const) {
					const c = new THREE.Mesh(new THREE.IcosahedronGeometry(t.r * 0.62 * s, 1), mat);
					c.userData.sk = 'baum';
					c.position.set(dx * t.r, dy + t.r * 0.3, dz * t.r);
					c.castShadow = shadows;
					g.add(c);
				}
				trunk.castShadow = shadows;
				g.position.set(t.at[0], 0, t.at[1]);
				(g as unknown as { __phase: number }).__phase = Math.random() * 6;
				this.root.add(g);
				this.trees.push(g);
				const sh = new THREE.Mesh(new THREE.PlaneGeometry(t.r * 2.4, t.r * 2.4), new THREE.MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false, opacity: 0.5 }));
				sh.rotation.x = -Math.PI / 2;
				sh.position.set(t.at[0], 0.02, t.at[1]);
				if (!shadows) this.root.add(sh);
			}

		// ---------- Etagen ----------
		const edgeColor = netz ? (light ? 0x3b6fd8 : 0x7ee8f0) : plan ? 0x2b2b36 : light ? 0x8a8478 : 0xd9d2c4;
		const wallMat = new THREE.MeshStandardMaterial({ color: netz ? (light ? 0xb9c6e6 : 0x6fa8c8) : 0xf1ede6, roughness: 0.92, transparent: netz, opacity: netz ? 0.16 : 1, depthWrite: !netz });
		if (!netz && !plan) {
			wallMat.map = plasterTex();
			wallMat.bumpMap = plasterTex();
			wallMat.bumpScale = 1.2;
			wallMat.color.set(0xf6f2ea);
		}
		const plinthMat = new THREE.MeshStandardMaterial({ color: 0x5a5a60, roughness: 0.85, map: plasterTex() });
		const innerMat = new THREE.MeshStandardMaterial({ color: netz ? (light ? 0xb9c6e6 : 0x6fa8c8) : 0xf7f5f1, roughness: 0.92, transparent: netz, opacity: netz ? 0.12 : 1, depthWrite: !netz });
		const capMat = new THREE.MeshStandardMaterial({ color: 0x24242e, roughness: 0.7 });
		const slabMat = new THREE.MeshStandardMaterial({ color: netz ? (light ? 0xc9d2ea : 0x27304d) : 0xcfc9bd, roughness: 0.9, transparent: netz, opacity: netz ? 0.75 : 1 });
		const floorMat = plan ? new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.75 }) : null;
		const edges = new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: netz ? 0.9 : 0.35 });
		for (const f of fl) {
			if (f.outline.length < 3) continue;
			const dim = !!o.floor && o.floor !== f.id;
			const y = lift(f);
			const g = new THREE.Group();
			// je Etage eigene Materialien, damit sie einzeln ein- und ausgeblendet werden kann
			const wm = dyn ? wallMat.clone() : wallMat;
			const im = dyn ? innerMat.clone() : innerMat;
			const sm = dyn ? slabMat.clone() : slabMat;
			if (dyn) for (const mm of [wm, im, sm]) mm.transparent = true; // Deckkraft wird animiert
			const hide: THREE.Object3D[] = [];
			const wallList: { mesh: THREE.Mesh; y: number; h: number }[] = [];
			// Treppenloch in der Decke: Innentreppen der Etage darunter
			const below = fl.filter((x) => x.level < f.level).sort((a, b) => b.level - a.level)[0];
			const holes = (below?.stairs ?? []).map((st) => stairCorners(st));
			const s = slab(f.outline, y, f.slab, sm, holes);
			s.receiveShadow = shadows;
			s.castShadow = shadows;
			g.add(s);
			if (floorMat) {
				const fm = flat(f.outline, y + 0.005, floorMat, holes);
				fm.receiveShadow = shadows;
				g.add(fm);
			}
			const full = f.height - f.slab;
			const h = plan ? Math.min(full, 1.15) : full;
			// Innentreppen nach oben (nur wenn es eine Etage darüber gibt)
			if (!netz && fl.some((x) => x.level > f.level)) for (const st of f.stairs ?? []) this.addInnerStair(st, y, f.height, g, shadows);
			// Fenster/Türen je Außenwand (eigene oder automatisch verteilt)
			const ops = new Map<number, { o: Opening; k: number }[]>();
			for (const o of floorOpenings(f)) {
				const near = onOutline(f, o.at);
				if (near.i < 0) continue;
				ops.set(near.i, [...(ops.get(near.i) ?? []), { o, k: near.k }]);
			}
			for (const [wi, w] of outlineWalls(f).entries()) {
				const mesh = wallMesh(w.a, w.b, w.t, y, h, wm);
				mesh.castShadow = mesh.receiveShadow = shadows;
				if (!netz && !plan) boxUV(mesh, dist(w.a, w.b) + w.t, h, w.t);
				g.add(mesh);
				wallList.push({ mesh, y, h });
				const n0 = g.children.length;
				if (!netz && !plan && f.level === 0) {
					const pl = wallMesh(w.a, w.b, w.t + 0.04, y - 0.25, 0.55, plinthMat);
					boxUV(pl, dist(w.a, w.b) + w.t, 0.55, w.t);
					pl.receiveShadow = shadows;
					g.add(pl);
				}
				if (plan) {
					const cap = wallMesh(w.a, w.b, w.t + 0.005, y + h, 0.025, capMat);
					g.add(cap);
				} else if (netz) {
					const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edges);
					e.position.copy(mesh.position);
					e.rotation.copy(mesh.rotation);
					g.add(e);
				}
				if (!netz && !plan) {
					for (const x of ops.get(wi) ?? []) if (isDoor(x.o.kind)) this.addDoor(f, w.a, w.b, w.t, y, g, shadows, x.k, x.o.w, x.o.h, x.o.kind === 'tuer');
					this.addWindows(f, w.a, w.b, w.t, y, full, g, (ops.get(wi) ?? []).filter((x) => !isDoor(x.o.kind)));
				}
				// Fenster, Tür, Sockel ausblenden, wenn die Wände aufgeschnitten werden
				hide.push(...g.children.slice(n0));
			}
			for (const w of f.walls) {
				const doors = (f.doors ?? []).filter((d) => d.wall === w.id);
				// Wand in Stücke neben den Türöffnungen teilen (Enden wie bisher etwas verlängert, damit Ecken dicht sind)
				const len = dist(w.a, w.b);
				const ux = len ? (w.b[0] - w.a[0]) / len : 0;
				const uz = len ? (w.b[1] - w.a[1]) / len : 0;
				const at = (s: number): P => [w.a[0] + ux * s, w.a[1] + uz * s];
				const gaps = doors
					.map((d) => {
						const half = Math.min(d.w, len - 0.1) / 2;
						const c = Math.max(half, Math.min(len - half, d.k * len));
						return { s0: c - half, s1: c + half, d };
					})
					.sort((x, y2) => x.s0 - y2.s0);
				let s = -w.t * 0.49;
				const pieces: [number, number][] = [];
				for (const gp of gaps) {
					if (gp.s0 > s + 0.01) pieces.push([s, gp.s0]);
					s = Math.max(s, gp.s1);
				}
				if (len + w.t * 0.49 > s + 0.01) pieces.push([s, len + w.t * 0.49]);
				for (const [s0, s1] of pieces) {
					const mesh = boxAlong(at(s0), at(s1), w.t, y, h, im);
					mesh.castShadow = mesh.receiveShadow = shadows;
					g.add(mesh);
					wallList.push({ mesh, y, h });
					if (netz) {
						const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edges);
						e.position.copy(mesh.position);
						e.rotation.copy(mesh.rotation);
						g.add(e);
					}
				}
				for (const gp of gaps) {
					const dh = Math.min(gp.d.h, full - 0.05);
					// Sturz über der Tür (beim Aufschneiden ausblenden)
					if (!plan && h - dh > 0.03) {
						const lt = boxAlong(at(gp.s0), at(gp.s1), w.t, y + dh, h - dh, im);
						lt.castShadow = lt.receiveShadow = shadows;
						g.add(lt);
						hide.push(lt);
					}
					if (!netz) this.addInnerDoor(w, gp.d, y, dh, g, plan, hide, shadows);
				}
				if (plan) g.add(wallMesh(w.a, w.b, w.t + 0.005, y + h, 0.025, capMat));
			}
			if ((plan || netz) && fl.length > 1) {
				const b = bbox(f.outline);
				const tag = label(f.name);
				tag.position.set(b.x0 - 0.6, y + 0.4, b.z1 + 0.6);
				tag.scale.multiplyScalar(0.8);
				g.add(tag);
			}
			if (netz && o.heatmap !== false && m.floors.some((x) => x.net.length)) g.add(this.heatmap(m, f, y + 0.02));
			if (f.map?.entity && !netz) this.addMap(f, y + 0.015, g);
			// Lampen
			for (const l of f.lamps) {
				const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xffc46b, blending: THREE.AdditiveBlending, depthTest: false, transparent: true }));
				sp.position.set(l.at[0], y + full - 0.35, l.at[1]);
				sp.scale.setScalar(2.4);
				sp.renderOrder = 5;
				const core = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff1c9 }));
				core.position.copy(sp.position);
				if (plan) core.position.y = y + h + 0.6;
				if (plan) sp.position.y = core.position.y;
				let pool: THREE.Mesh | null = null;
				if (plan || netz || dyn) {
					pool = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), new THREE.MeshBasicMaterial({ map: glow(), color: 0xffc46b, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
					pool.rotation.x = -Math.PI / 2;
					pool.position.set(l.at[0], y + 0.03, l.at[1]);
					g.add(pool);
				}
				g.add(sp, core);
				this.lamps.push({ sprite: sp, pool, core, entity: l.entity, floor: f.id });
				if (l.entity) this.devices.push({ obj: core, hit: { kind: 'lampe', name: '', entity: l.entity, entity2: '' } });
			}
			// Netzwerkgeräte (nur in der Netzwerk-Ansicht)
			for (const d of netz ? f.net : []) {
				const pos = v3(d.at[0], y + (d.z ?? 1.8), d.at[1]);
				const col = new THREE.Color(VENDOR_COLOR[d.vendor]);
				const geo = d.kind === 'router' ? new THREE.BoxGeometry(0.42, 0.14, 0.3) : d.kind === 'switch' ? new THREE.BoxGeometry(0.44, 0.08, 0.22) : new THREE.OctahedronGeometry(0.2);
				const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, roughness: 0.4 }));
				mesh.position.copy(pos);
				const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: col, blending: THREE.AdditiveBlending, depthTest: false, transparent: true, opacity: 0.8 }));
				halo.position.copy(pos);
				halo.scale.setScalar(1.6);
				halo.renderOrder = 6;
				g.add(mesh, halo);
				const tag = label(d.name, VENDOR_COLOR[d.vendor]);
				tag.position.copy(pos).add(v3(0, 0.6, 0));
				g.add(tag);
				this.nodes.set(d.id, { mesh, halo, tag, pos, name: d.name, statusEntity: d.statusEntity, clientsEntity: d.clientsEntity, online: null });
			}
			if (dyn) {
				const surf = flat(f.outline, y + 0.04, new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.75, transparent: true, opacity: 0, depthWrite: false }), holes);
				surf.renderOrder = 3;
				surf.receiveShadow = shadows;
				g.add(surf);
				const gl = new THREE.LineSegments(new THREE.EdgesGeometry(s.geometry), new THREE.LineBasicMaterial({ color: 0x7ee8f0, transparent: true, opacity: 0 }));
				gl.position.copy(s.position);
				gl.rotation.copy(s.rotation);
				gl.scale.set(1.004, 1.004, 1);
				g.add(gl);
				const b = bbox(f.outline);
				const tag = label(`${f.name}`, '#7EE8F0');
				tag.position.set(b.x1 + 0.8, y + 0.6, b.z1 + 0.8);
				(tag.material as THREE.SpriteMaterial).opacity = 0;
				g.add(tag);
				this.floorViews.push({
					f,
					g,
					level: f.level,
					walls: wallList,
					hide,
					surface: surf,
					glowLine: gl,
					tag,
					mats: [wm, im, sm],
					pools: this.lamps.filter((l) => l.floor === f.id && l.pool).map((l) => l.pool!),
					center: v3(b.x0 + b.w / 2, y + 1.2, b.z0 + b.d / 2),
					y: 0,
					fade: 1,
					base: y,
					h: f.height,
					corners: [[b.x0, b.z1], [b.x1, b.z1], [b.x1, b.z0], [b.x0, b.z0]]
				});
			}
			if (dim)
				g.traverse((x) => {
					const o3 = x as THREE.Mesh;
					const mm = o3.material as THREE.Material | undefined;
					if (!mm || Array.isArray(mm)) return;
					const c = mm.clone();
					c.transparent = true;
					c.opacity = mm.opacity * 0.3;
					o3.material = c;
				});
			this.root.add(g);
		}
		// Verbindungen (Mesh)
		for (const l of m.links) {
			const a = this.nodes.get(l.a);
			const b = this.nodes.get(l.b);
			if (!a || !b) continue;
			const col = new THREE.Color(MEDIUM_COLOR[l.medium]);
			const geo = new THREE.BufferGeometry().setFromPoints([a.pos, b.pos]);
			const mat = l.medium === 'wlan' ? new THREE.LineDashedMaterial({ color: col, dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.9 }) : new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.9 });
			const line = new THREE.Line(geo, mat);
			line.computeLineDistances();
			line.renderOrder = 4;
			this.root.add(line);
			for (let k = 0; k < 3; k++) {
				const dot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: col }));
				this.root.add(dot);
				this.dots.push({ mesh: dot, a: a.pos, b: b.pos, k: k / 3 });
			}
		}
		// Dach + PV
		const top = topFloor(m);
		if (top && top.outline.length >= 3) {
			const yb = lift(top) + top.height + explode * 0.6;
			const faces = roofFaces(m, yb);
			if (o.roof !== false && !netz && !plan) {
				const rm = new THREE.MeshStandardMaterial({ color: new THREE.Color(m.roof.color), roughness: 0.7, side: THREE.DoubleSide, transparent: !!o.floor, opacity: o.floor ? 0.25 : 1 });
				if (m.roof.type !== 'flach') {
					rm.map = tileTex();
					rm.bumpMap = tileTex();
					rm.bumpScale = 2.5;
				}
				const roof = m.roof.type === 'flach' ? polyMesh(faces.map((f) => f.pts), rm) : roofMesh(faces, rm);
				if (m.roof.type !== 'flach') roof.userData.sk = 'roof';
				if (m.roof.type !== 'flach') this.addGutters(faces, shadows);
				roof.castShadow = roof.receiveShadow = shadows;
				this.roofTarget.add(roof);
				const re = new THREE.LineSegments(new THREE.EdgesGeometry(roof.geometry, 15), new THREE.LineBasicMaterial({ color: new THREE.Color(m.roof.color).multiplyScalar(0.55) }));
				this.roofTarget.add(re);
				if (m.roof.type === 'sattel' || m.roof.type === 'pult') {
					const gab = polyMesh(this.gables(faces, yb), new THREE.MeshStandardMaterial({ color: 0xf3f0ea, side: THREE.DoubleSide, roughness: 0.9 }));
					gab.castShadow = shadows;
					this.roofTarget.add(gab);
				}
				for (const it of m.roof.items ?? []) if (faces[it.face]) this.addRoofItem(top, it, faces[it.face], shadows, m.roof.color);
				for (const arr of m.pv) this.addPv(m, arr, faces);
			} else if (netz) {
				const lines = new THREE.LineSegments(new THREE.EdgesGeometry(polyMesh(faces.map((f) => f.pts), new THREE.MeshBasicMaterial()).geometry, 20), new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: 0.25 }));
				this.root.add(lines);
			}
			// Energiefluss PV → Haus
			if (mode === 'energie')
				for (const [i, p] of this.pvMods.entries()) {
					const b = bbox(top.outline);
					const to = v3(b.x0 + b.w / 2, lift(fl.find((f) => f.level === 0) ?? top) + 1.2, b.z0 + b.d / 2);
					for (let k = 0; k < 6; k++) {
						const dot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd36e, transparent: true }));
						dot.visible = false;
						this.root.add(dot);
						this.flow.push({ mesh: dot, a: p.pos, b: to, k: k / 6, arr: i });
					}
				}
		}
		if (dyn)
			this.roofGroup.traverse((x) => {
				const mm = (x as THREE.Mesh).material as THREE.Material | undefined;
				if (mm && !Array.isArray(mm) && !this.roofMats.includes(mm)) {
					mm.userData.baseOpacity = mm.opacity;
					mm.transparent = true;
					mm.needsUpdate = true;
					this.roofMats.push(mm);
				}
			});
		// Gartenobjekte
		if (!netz) for (const ob of m.objects ?? []) this.addObject(ob, shadows);
		// Lampen auf dem Grundstück: Pollerleuchte mit Lichtkegel am Boden
		if (!netz) for (const l of m.lamps ?? []) this.addGardenLamp(l, shadows);
		// Roboter & Tracker
		// Sauger sind drinnen – nur im Grundriss/Netz sichtbar
		for (const r of m.robots ?? []) if (!sketch && !lineart && (r.kind !== 'sauger' || plan || netz)) this.addRobot(m, r, lift);

		// Sonne: Schattenbereich auf das Grundstück legen
		const pb = bbox(m.plot.length ? m.plot : fl.flatMap((f) => f.outline));
		const sc = this.sun.shadow.camera;
		const half = Math.max(pb.w, pb.d) * 0.75 + 4;
		sc.left = -half;
		sc.right = half;
		sc.top = half;
		sc.bottom = -half;
		sc.near = 1;
		sc.far = 200;
		sc.updateProjectionMatrix();
		this.target.set(pb.x0 + pb.w / 2, 0, pb.z0 + pb.d / 2);
		if (sketch) this.sketchify(m, fl, lift);
		if (lineart) this.lineArt(m, fl, lift);
		this.addBubbles();
		if (refit || !this.fitted) this.fit(o.intro !== false && !this.fitted);
		this.applyStates();
		this.dirty = true;
	}

	/** Fenster in Außenwänden (leuchten abends, wenn auf der Etage Licht an ist) */
	/** Innentreppe: offene Holzstufen auf Wangen, gerade oder U-förmig mit Podest */
	private addInnerStair(st: InnerStair, y: number, H: number, g: THREE.Group, shadows: boolean) {
		const grp = new THREE.Group();
		grp.position.set(st.at[0], y, st.at[1]);
		grp.rotation.y = (-st.rot * Math.PI) / 180;
		const wood = new THREE.MeshStandardMaterial({ color: 0xb08a5e, roughness: 0.7 });
		const steel = new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.6, roughness: 0.4 });
		const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, yy: number, z: number) => {
			const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
			m.position.set(x, yy, z);
			m.castShadow = m.receiveShadow = shadows;
			grp.add(m);
			return m;
		};
		const n = Math.max(2, Math.round(H / 0.18));
		const rise = H / n;
		/** ein Lauf: Stufen von (x0, zStart) Richtung dz, Breite fw, k Stufen ab Stufe i0 */
		const flight = (x0: number, fw: number, zStart: number, dir: 1 | -1, k: number, i0: number, run: number, rail: boolean) => {
			for (let i = 0; i < k; i++) {
				const top = (i0 + i + 1) * rise;
				const zc = zStart + dir * (i + 0.5) * run;
				box(fw, 0.05, run + 0.03, wood, x0 + fw / 2, top - 0.025, zc).userData.sk = 'treppe';
			}
			// Wangen
			const y0 = i0 * rise;
			const y1 = (i0 + k) * rise;
			const len = Math.hypot(k * run, y1 - y0);
			const ang = Math.atan2(y1 - y0, k * run);
			for (const x of [x0 + 0.02, x0 + fw - 0.02]) {
				const s = box(0.04, 0.25, len, wood, x, (y0 + y1) / 2 - 0.05, zStart + (dir * k * run) / 2);
				s.rotation.x = dir * ang;
			}
			if (rail) {
				const x = x0 + fw - 0.03;
				const r = box(0.04, 0.04, len, steel, x, (y0 + y1) / 2 + 0.9, zStart + (dir * k * run) / 2);
				r.rotation.x = dir * ang;
				for (const t of [0.08, 0.5, 0.92]) box(0.03, 0.9, 0.03, steel, x, y0 + (y1 - y0) * t + 0.45, zStart + dir * k * run * t);
			}
		};
		if (st.shape === 'u') {
			// zwei Läufe nebeneinander, Podest hinten über die ganze Breite
			const fw = (st.w - 0.06) / 2;
			const pd = Math.min(st.d * 0.4, Math.max(0.9, fw));
			const k1 = Math.floor((n - 1) / 2);
			const k2 = n - 1 - k1 - 1; // eine Steigung geht aufs Podest
			const run1 = (st.d - pd) / Math.max(1, k1);
			flight(0, fw, st.d, -1, k1, 0, run1, false);
			const ph = (k1 + 1) * rise;
			box(st.w, 0.08, pd, wood, st.w / 2, ph - 0.04, pd / 2).userData.sk = 'treppe';
			const run2 = (st.d - pd) / Math.max(1, k2 + 1);
			flight(st.w - fw, fw, pd, 1, k2, k1 + 1, run2, st.rail !== false);
		} else {
			const k = n - 1; // letzte Steigung führt auf die Decke oben
			flight(0, st.w, st.d, -1, k, 0, st.d / k, st.rail !== false);
		}
		g.add(grp);
	}

	/** Fenster-Material je Etage (leuchtet abends) */
	private winMat(fid: string): THREE.MeshStandardMaterial {
		let mat = this.windows.get(fid);
		if (!mat) {
			mat = new THREE.MeshStandardMaterial({ color: 0x24344c, roughness: 0.12, metalness: 0.5, emissive: 0xffb45a, emissiveIntensity: 0 });
			this.windows.set(fid, mat);
		}
		return mat;
	}

	/** Dachfenster (flach in der Dachfläche) oder Gaube (senkrechte Front, Dach flach/Schlepp/Sattel) */
	private addRoofItem(top: Floor, it: RoofItem, f: RoofFace, shadows: boolean, roofColor: string) {
		const [e1, e2] = f.eave;
		const eLen = e1.distanceTo(e2);
		if (eLen < 0.5 || f.len < 0.5) return;
		const eDir = new THREE.Vector3().subVectors(e2, e1).normalize();
		// „links“ = links von außen auf die Dachfläche geschaut
		const look = new THREE.Vector3(f.up.x, 0, f.up.z);
		const right = new THREE.Vector3().crossVectors(look, new THREE.Vector3(0, 1, 0));
		const u0 = Math.max(0, Math.min(1, it.u));
		const u = look.lengthSq() > 1e-6 && eDir.dot(right) < 0 ? 1 - u0 : u0;
		const v = Math.max(0, Math.min(1, it.v));
		const p = e1.clone().add(eDir.clone().multiplyScalar(u * eLen)).add(f.up.clone().multiplyScalar(v * f.len));
		const glass = this.winMat(top.id);
		const frame = new THREE.MeshStandardMaterial({ color: 0x3a3a44, roughness: 0.5 });
		const g = new THREE.Group();
		g.position.copy(p);
		if (it.kind === 'dachfenster') {
			// Basis: x = Traufe, y = Flächennormale (nach außen), z = x × y
			let n = new THREE.Vector3().crossVectors(f.up, eDir).normalize();
			if (n.y < 0) n = n.negate();
			const z = new THREE.Vector3().crossVectors(eDir, n).normalize();
			g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(eDir, n, z));
			const fr = new THREE.Mesh(new THREE.BoxGeometry(it.w + 0.1, 0.09, it.h + 0.1), frame);
			fr.position.y = 0.05;
			fr.castShadow = shadows;
			const gl = new THREE.Mesh(new THREE.BoxGeometry(it.w - 0.06, 0.02, it.h - 0.06), glass);
			gl.position.y = 0.1;
			gl.userData.sk = 'glass';
			g.add(fr, gl);
		} else {
			// Basis: z = waagerecht nach außen, y = oben, x = y × z
			const hOut = new THREE.Vector3(-f.up.x, 0, -f.up.z);
			if (hOut.lengthSq() < 1e-6) return; // Flachdach: keine Gaube
			hOut.normalize();
			const Y = new THREE.Vector3(0, 1, 0);
			const X = new THREE.Vector3().crossVectors(Y, hOut).normalize();
			g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, hOut));
			const tan = Math.max(0.15, f.up.y / Math.max(0.05, Math.hypot(f.up.x, f.up.z)));
			const gw = it.w;
			const gh = it.h;
			const dd = gh / tan + 0.25; // so tief, bis die Gaube im Dach verschwindet
			const wallMat = new THREE.MeshStandardMaterial({ color: 0xf3f0ea, roughness: 0.9 });
			const roofMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(roofColor), roughness: 0.7 });
			const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, zz: number) => {
				const m = new THREE.Mesh(geo, mat);
				m.position.set(x, y, zz);
				m.castShadow = m.receiveShadow = shadows;
				g.add(m);
				return m;
			};
			add(new THREE.BoxGeometry(gw, gh, dd), wallMat, 0, gh / 2, -dd / 2);
			// Fenster in der Front
			const ww = Math.max(0.4, gw - 0.5);
			const wh = Math.max(0.4, gh - 0.45);
			add(new THREE.BoxGeometry(ww + 0.1, wh + 0.1, 0.03), frame, 0, gh / 2 + 0.05, 0.01);
			const gl = add(new THREE.PlaneGeometry(ww, wh), glass, 0, gh / 2 + 0.05, 0.03);
			gl.userData.sk = 'glass';
			if (ww > 1.4) add(new THREE.BoxGeometry(0.05, wh, 0.04), frame, 0, gh / 2 + 0.05, 0.04);
			const style = it.style ?? 'flach';
			if (style === 'sattel') {
				const pitch = (40 * Math.PI) / 180;
				const rise = (gw / 2) * Math.tan(pitch);
				const half = Math.hypot(gw / 2, rise) + 0.18;
				for (const sgn of [-1, 1]) {
					const r = add(new THREE.BoxGeometry(half, 0.08, dd + 0.25), roofMat, (sgn * gw) / 4, gh + rise / 2 + 0.04, -dd / 2 + 0.12);
					r.rotation.z = -sgn * Math.atan2(rise, gw / 2);
				}
				const tri = new THREE.Shape([new THREE.Vector2(-gw / 2, 0), new THREE.Vector2(gw / 2, 0), new THREE.Vector2(0, rise)]);
				const gm = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.06, bevelEnabled: false }), wallMat);
				gm.position.set(0, gh, -0.06);
				g.add(gm);
			} else {
				const slope = style === 'schlepp' ? Math.atan(0.27) : Math.atan(0.03);
				const len = dd + 0.25;
				const r = add(new THREE.BoxGeometry(gw + 0.3, 0.12, len), style === 'schlepp' ? roofMat : frame, 0, gh + 0.06 + (len / 2 - 0.12) * Math.tan(slope), -len / 2 + 0.12);
				r.rotation.x = slope; // hinten höher, vorne tief
			}
		}
		this.roofTarget.add(g);
	}

	/** Innentür: Türblatt (75° offen) mit Zarge; im Grundriss flaches Blatt + Aufschlagbogen */
	private addInnerDoor(w: Wall, d: InnerDoor, y: number, dh: number, g: THREE.Group, plan: boolean, hide: THREE.Object3D[], shadows: boolean) {
		const { p0, p1, n } = doorGeom(w, d);
		const dw = dist(p0, p1);
		if (dw < 0.3) return;
		const ux = (p1[0] - p0[0]) / dw;
		const uz = (p1[1] - p0[1]) / dw;
		const open = (75 * Math.PI) / 180;
		// Blattrichtung: von der Öffnung um 75° zur Aufschlagseite gedreht
		const bx = ux * Math.cos(open) + n[0] * Math.sin(open);
		const bz = uz * Math.cos(open) + n[1] * Math.sin(open);
		const leafLen = dw - 0.04;
		const leafH = plan ? 0.9 : dh - 0.01;
		const wood = new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.55 });
		const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafLen, leafH, 0.04), wood);
		leaf.position.set(p0[0] + (bx * leafLen) / 2 + n[0] * 0.02, y + leafH / 2, p0[1] + (bz * leafLen) / 2 + n[1] * 0.02);
		leaf.rotation.y = -Math.atan2(bz, bx);
		leaf.castShadow = shadows;
		leaf.userData.sk = 'tuer';
		g.add(leaf);
		if (!plan) {
			hide.push(leaf);
			// Klinke
			const kl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.9, roughness: 0.25 }));
			kl.position.set(p0[0] + bx * (leafLen - 0.08) + n[0] * 0.06, y + 1.05, p0[1] + bz * (leafLen - 0.08) + n[1] * 0.06);
			kl.rotation.y = leaf.rotation.y;
			g.add(kl);
			hide.push(kl);
		} else {
			// Aufschlagbogen auf dem Boden
			const pts: THREE.Vector3[] = [];
			for (let i = 0; i <= 16; i++) {
				const a = (open * i) / 16;
				const dx = ux * Math.cos(a) + n[0] * Math.sin(a);
				const dz = uz * Math.cos(a) + n[1] * Math.sin(a);
				pts.push(v3(p0[0] + dx * leafLen, y + 0.03, p0[1] + dz * leafLen));
			}
			g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x8a8578 })));
		}
	}

	private addWindows(f: Floor, a: P, b: P, t: number, y: number, h: number, g: THREE.Group, list: { o: Opening; k: number }[]) {
		const len = dist(a, b);
		if (!list.length || len < 0.3) return;
		let mat = this.windows.get(f.id);
		if (!mat) {
			mat = new THREE.MeshStandardMaterial({ color: 0x24344c, roughness: 0.12, metalness: 0.5, emissive: 0xffb45a, emissiveIntensity: 0 });
			this.windows.set(f.id, mat);
		}
		const frame = new THREE.MeshStandardMaterial({ color: 0x3a3a44, roughness: 0.5 });
		// nach außen zeigende Normale
		const dx = (b[0] - a[0]) / len;
		const dz = (b[1] - a[1]) / len;
		let nx = -dz;
		let nz = dx;
		const mid: P = [(a[0] + b[0]) / 2 + nx * 0.5, (a[1] + b[1]) / 2 + nz * 0.5];
		if (inside(mid, f.outline)) {
			nx = -nx;
			nz = -nz;
		}
		const sill = new THREE.MeshStandardMaterial({ color: 0x9a978f, roughness: 0.6 });
		for (const { o, k } of list) {
			const ww = Math.max(0.3, Math.min(o.w, len - 0.1));
			const base = Math.max(0, Math.min(o.sill, h - 0.4));
			const wh = Math.max(0.3, Math.min(o.h, h - base - 0.1));
			const cx = a[0] + (b[0] - a[0]) * k + nx * (t / 2 + 0.012);
			const cz = a[1] + (b[1] - a[1]) * k + nz * (t / 2 + 0.012);
			const fr = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.12, wh + 0.12, 0.03), frame);
			const gl = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), mat);
			gl.userData.sk = 'glass';
			const ang = Math.atan2(nx, nz);
			fr.position.set(cx, y + base + wh / 2, cz);
			fr.rotation.y = ang;
			gl.position.set(cx + nx * 0.02, y + base + wh / 2, cz + nz * 0.02);
			gl.rotation.y = ang;
			g.add(fr, gl);
			// Fensterbank nur bei Brüstung; breite Glasflächen bekommen einen Mittelpfosten
			if (base > 0.2) {
				const sl = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.2, 0.05, 0.12), sill);
				sl.position.set(cx + nx * 0.05, y + base - 0.03, cz + nz * 0.05);
				sl.rotation.y = ang;
				g.add(sl);
			}
			if (o.kind === 'terrasse') {
				const hd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.04), new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.9, roughness: 0.25 }));
				hd.position.set(cx + nx * 0.05, y + base + 1.05, cz + nz * 0.05);
				hd.rotation.y = ang;
				hd.translateX(ww > 1.45 ? 0.12 : ww / 2 - 0.12);
				const th = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.1, 0.04, 0.25), sill);
				th.position.set(cx + nx * 0.1, y + 0.02, cz + nz * 0.1);
				th.rotation.y = ang;
				g.add(hd, th);
			}
			if (ww > 1.45) {
				const mp = new THREE.Mesh(new THREE.BoxGeometry(0.06, wh, 0.04), frame);
				mp.position.set(cx + nx * 0.03, y + base + wh / 2, cz + nz * 0.03);
				mp.rotation.y = ang;
				g.add(mp);
			}
		}
	}

	/** Freigestellte, grobe Bleistift-Kantenzeichnung (für den Seitenhintergrund): nur Linien, verdeckte Kanten unsichtbar */
	private lineArt(m: HouseModel, fl: Floor[], lift: (f: Floor) => number) {
		this.scene.background = null;
		this.scene.environment = null;
		this.renderer.shadowMap.enabled = false;
		const S = LINE_ART[this.opts.lineStyle ?? 'standard'] ?? LINE_ART.standard;
		const gain = this.opts.inkGain ?? 1;
		const color = new THREE.Color(this.opts.ink || '#ffffff');
		// Flächen schreiben nur Tiefe → verdecken dahinterliegende Linien, bleiben selbst unsichtbar
		const occluder = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
		this.root.updateMatrixWorld(true);
		const meshes: THREE.Mesh[] = [];
		this.root.traverse((o) => {
			if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
			if ((o as THREE.Sprite).isSprite || (o as THREE.Points).isPoints || (o as THREE.LineSegments).isLineSegments) o.visible = false;
		});
		// Strichlagen je Stil (kräftig → zart), jede mit eigenem Zittern und Überstand; dazu Schraffur und Hilfslinien
		const strokes = S.layers.map((l) => ({ ...l, pts: [] as number[] }));
		type Bucket = { obj: THREE.Object3D | null; strokes: number[][]; hatch: number[]; plot: number[]; under: number[] };
		const buckets = new Map<THREE.Object3D | null, Bucket>();
		const bucket = (obj: THREE.Object3D | null) => {
			let b = buckets.get(obj);
			if (!b) buckets.set(obj, (b = { obj, strokes: S.layers.map(() => []), hatch: [], plot: [], under: [] }));
			return b;
		};
		const groups = new Set<THREE.Object3D>([...this.floorViews.map((v) => v.g), this.roofGroup]);
		const ownerOf = (o: THREE.Object3D) => {
			for (let p: THREE.Object3D | null = o; p; p = p.parent) if (groups.has(p)) return p;
			return null;
		};
		let hatchPts: number[] = [];
		const guidePts: number[] = [];
		let plotPts: number[] = []; // Grundstück, Rasen, Wege, Beete, Wasser: nur Umriss
		let underPts: number[] = []; // Kanten unter der Erde (Keller): zarter
		const use = (b: Bucket) => {
			b.strokes.forEach((arr, i) => (strokes[i].pts = arr));
			hatchPts = b.hatch;
			plotPts = b.plot;
			underPts = b.under;
		};
		const a = new THREE.Vector3();
		const b = new THREE.Vector3();
		const c = new THREE.Vector3();
		const rnd = (k: number) => (Math.random() - 0.5) * 2 * k;
		const up = new THREE.Vector3(0, 1, 0);
		const sunDir = new THREE.Vector3(0.55, 0.7, 0.45).normalize(); // fest: Schattenseiten bleiben beim Drehen gleich
		let hatchBudget = 26000;
		// Parallele Schraffurlinien in einem Dreieck (globales Raster → Linien laufen über Dreiecksgrenzen weiter)
		const hatchTri = (A: THREE.Vector3, B: THREE.Vector3, C: THREE.Vector3, n: THREE.Vector3, d: THREE.Vector3, s: number) => {
			const p = new THREE.Vector3().crossVectors(n, d).normalize();
			const pa = A.dot(p);
			const pb = B.dot(p);
			const pc = C.dot(p);
			const lo = Math.min(pa, pb, pc);
			const hi = Math.max(pa, pb, pc);
			const off = n.clone().multiplyScalar(0.02);
			const edges: [THREE.Vector3, THREE.Vector3, number, number][] = [
				[A, B, pa, pb],
				[B, C, pb, pc],
				[C, A, pc, pa]
			];
			for (let t = Math.ceil(lo / s) * s; t < hi && hatchBudget > 0; t += s) {
				const hit: THREE.Vector3[] = [];
				for (const [X, Y, px, py] of edges) if ((px - t) * (py - t) < 0) hit.push(X.clone().lerp(Y, (t - px) / (py - px)));
				if (hit.length !== 2) continue;
				const [h1, h2] = hit;
				if (h1.distanceTo(h2) < 0.08) continue;
				// Strich setzt etwas zu spät an / hört zu früh auf – wirkt von Hand
				const q1 = h1.clone().lerp(h2, Math.random() * 0.12).add(off);
				const q2 = h1.clone().lerp(h2, 1 - Math.random() * 0.12).add(off);
				hatchPts.push(q1.x, q1.y, q1.z, q2.x, q2.y, q2.z);
				hatchBudget--;
			}
		};
		const glows = new Set([glow(), softShadow()]);
		for (const mesh of meshes) {
			use(bucket(ownerOf(mesh)));
			const mat = mesh.material as THREE.Material | THREE.Material[];
			const one = Array.isArray(mat) ? mat[0] : mat;
			const bm = one as THREE.MeshBasicMaterial;
			if ((bm.map && glows.has(bm.map)) || one.blending === THREE.AdditiveBlending || !mesh.visible) {
				mesh.visible = false;
				continue;
			}
			const kind = mesh.userData.sk as string | undefined;
			if (['ground', 'rasen', 'weg', 'beet', 'wasser'].includes(kind ?? '')) {
				// Flächen verdecken nichts (Keller bleibt sichtbar), aber ihr Umriss wird gezeichnet
				mesh.visible = false;
				const top = new THREE.Box3().setFromObject(mesh).max.y;
				const eg = new THREE.EdgesGeometry(mesh.geometry, 30);
				const p = eg.attributes.position as THREE.BufferAttribute;
				for (let i = 0; i < p.count; i += 2) {
					a.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
					b.fromBufferAttribute(p, i + 1).applyMatrix4(mesh.matrixWorld);
					if (a.distanceTo(b) < 0.15) continue;
					// Gartenflächen nur oben (keine doppelte Kante unten), das Grundstück als ganzer Block
					if (kind !== 'ground' && Math.min(a.y, b.y) < top - 0.02) continue;
					const j = S.layers[0]?.jit ?? 0;
					plotPts.push(a.x + rnd(j), a.y, a.z + rnd(j), b.x + rnd(j), b.y, b.z + rnd(j));
				}
				eg.dispose();
				continue;
			}
			if (one.depthWrite === false && kind !== 'glass') {
				mesh.visible = false;
				continue;
			}
			mesh.material = occluder;
			mesh.castShadow = mesh.receiveShadow = false;
			// Kleinkram (Knöpfe, Räder) weglassen – es soll grob bleiben
			mesh.geometry.computeBoundingSphere();
			const r = (mesh.geometry.boundingSphere?.radius ?? 1) * Math.max(mesh.scale.x, mesh.scale.y, mesh.scale.z);
			if (r < 0.12) continue;
			const eg = new THREE.EdgesGeometry(mesh.geometry, kind === 'baum' ? 22 : 30);
			const p = eg.attributes.position as THREE.BufferAttribute;
			for (let i = 0; i < p.count; i += 2) {
				a.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
				b.fromBufferAttribute(p, i + 1).applyMatrix4(mesh.matrixWorld);
				const len = a.distanceTo(b);
				if (len < 0.15) continue;
				const dir = b.clone().sub(a).divideScalar(len);
				if (a.y < -0.05 && b.y < -0.05) {
					underPts.push(a.x, a.y, a.z, b.x, b.y, b.z);
					continue;
				}
				for (const [si, st] of strokes.entries()) {
					if (si > 0 && len < 0.8) continue; // kurze Kanten nur einmal
					const ov = st.over * Math.min(1, len / 2.5);
					for (let rep = 0; rep < (si === 0 ? S.thick : 1); rep++) {
						const o1 = ov * (0.4 + Math.random() * 0.8);
						const o2 = ov * (0.4 + Math.random() * 0.8);
						st.pts.push(a.x - dir.x * o1 + rnd(st.jit), a.y - dir.y * o1 + rnd(st.jit), a.z - dir.z * o1 + rnd(st.jit), b.x + dir.x * o2 + rnd(st.jit), b.y + dir.y * o2 + rnd(st.jit), b.z + dir.z * o2 + rnd(st.jit));
					}
				}
				// Konstruktion/Architektur: lange Fluchtlinien an manchen großen Kanten
				if (S.reach && len > 2.5 && !['baum', 'pv', 'glass', 'treppe'].includes(kind ?? '') && Math.random() < S.reachP) {
					const e1 = S.reach * (0.3 + Math.random());
					const e2 = S.reach * (0.3 + Math.random());
					guidePts.push(a.x - dir.x * e1, a.y - dir.y * e1, a.z - dir.z * e1, b.x + dir.x * e2, b.y + dir.y * e2, b.z + dir.z * e2);
				}
			}
			eg.dispose();
			// Schraffur auf Flächen
			if (!S.hatch || kind === 'baum' || kind === 'treppe') continue;
			const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
			const idx = mesh.geometry.index;
			const tris = idx ? idx.count / 3 : pos.count / 3;
			for (let t = 0; t < tris && hatchBudget > 0; t++) {
				a.fromBufferAttribute(pos, idx ? idx.getX(t * 3) : t * 3).applyMatrix4(mesh.matrixWorld);
				b.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + 1) : t * 3 + 1).applyMatrix4(mesh.matrixWorld);
				c.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + 2) : t * 3 + 2).applyMatrix4(mesh.matrixWorld);
				const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
				if (n.length() / 2 < 0.25) continue;
				n.normalize();
				if (kind === 'glass') {
					if (S.hatch.glass) hatchTri(a, b, c, n, new THREE.Vector3().crossVectors(n, up).normalize().add(up).normalize(), S.hatch.glass);
				} else if (kind === 'roof' || kind === 'pv') {
					if (n.y < 0.15 || !S.hatch.roof) continue;
					// entlang der Dachneigung, die sonnenabgewandte Seite dichter
					const dn = up.clone().sub(n.clone().multiplyScalar(n.dot(up))).normalize();
					hatchTri(a, b, c, n, dn, S.hatch.roof * (n.dot(sunDir) < 0.75 ? 0.6 : 1));
				} else if (Math.abs(n.y) < 0.3 && S.hatch.wall && n.dot(sunDir) < 0.05) {
					// Schattenseite der Wände: schräge Schraffur
					const t1 = new THREE.Vector3().crossVectors(up, n).normalize();
					hatchTri(a, b, c, n, t1.multiplyScalar(0.8).add(up.clone().multiplyScalar(0.6)).normalize(), S.hatch.wall);
				}
			}
		}
		// Hilfslinien an den Hausecken + Boden (fest in der Welt)
		use(bucket(null));
		const eg0 = fl.find((x) => x.level === 0) ?? fl[0];
		if (eg0) {
			const top = fl.at(-1)!;
			const hTop = lift(top) + top.height + Math.tan((m.roof.pitch * Math.PI) / 180) * (bbox(top.outline).d / 2) + 1.2;
			const g = S.guide;
			for (const [i, p0] of eg0.outline.entries()) {
				const q = eg0.outline[(i + 1) % eg0.outline.length];
				const d = new THREE.Vector3(q[0] - p0[0], 0, q[1] - p0[1]).normalize();
				const e1 = g.base[0] + Math.random() * (g.base[1] - g.base[0]);
				const e2 = g.base[0] + Math.random() * (g.base[1] - g.base[0]);
				guidePts.push(p0[0] - d.x * e1, 0, p0[1] - d.z * e1, q[0] + d.x * e2, 0, q[1] + d.z * e2);
				guidePts.push(p0[0], -g.below, p0[1], p0[0] + rnd(0.05), hTop + g.up, p0[1] + rnd(0.05));
				// zweite, leicht versetzte Bodenlinie (Gehweg/Sockel), wie in Architekturskizzen
				if (g.double) {
					const nx = -d.z * g.double;
					const nz = d.x * g.double;
					guidePts.push(p0[0] - d.x * e1 * 0.7 - nx, 0, p0[1] - d.z * e1 * 0.7 - nz, q[0] + d.x * e2 * 0.7 - nx, 0, q[1] + d.z * e2 * 0.7 - nz);
				}
			}
			// Schattenwurf am Boden: lockere Schraffur zwischen Grundriss und verschobenem Grundriss
			if (S.shadow) {
				const sx = (-sunDir.x / sunDir.y) * 4;
				const sz = (-sunDir.z / sunDir.y) * 4;
				const hull = convexHull([...eg0.outline, ...eg0.outline.map(([x, z]) => [x + sx, z + sz] as P)]);
				const nrm = new THREE.Vector3(-0.35, 0, -1).normalize();
				const pr = hull.map(([x, z]) => x * nrm.x + z * nrm.z);
				const lo = Math.min(...pr);
				const hi = Math.max(...pr);
				for (let t = lo + 0.12; t < hi; t += 0.24) {
					const hit: P[] = [];
					for (let k = 0; k < hull.length; k++) {
						const [x1, z1] = hull[k];
						const [x2, z2] = hull[(k + 1) % hull.length];
						const p1 = pr[k];
						const p2 = pr[(k + 1) % hull.length];
						if ((p1 - t) * (p2 - t) < 0) {
							const u = (t - p1) / (p2 - p1);
							hit.push([x1 + (x2 - x1) * u, z1 + (z2 - z1) * u]);
						}
					}
					if (hit.length === 2 && Math.random() > 0.15) hatchPts.push(hit[0][0] + rnd(0.2), 0.01, hit[0][1] + rnd(0.2), hit[1][0] + rnd(0.2), 0.01, hit[1][1] + rnd(0.2));
				}
			}
		}
		const main = S.layers[0]?.op ?? 0.8;
		const tmp = new THREE.Vector3();
		for (const bk of buckets.values()) {
			const inv = bk.obj ? new THREE.Matrix4().copy(bk.obj.matrixWorld).invert() : null;
			const layers = [...bk.strokes.map((pts, i) => ({ pts, op: S.layers[i].op })), { pts: bk.hatch, op: S.hatch?.op ?? 0 }, { pts: bk.plot, op: main * 0.7 }, { pts: bk.under, op: main * 0.4 }];
			if (!bk.obj) layers.push({ pts: guidePts, op: S.guide.op });
			for (const ly of layers) {
				if (!ly.pts.length || ly.op <= 0) continue;
				// Weltkoordinaten → lokal zur Etage/zum Dach
				if (inv)
					for (let i = 0; i < ly.pts.length; i += 3) {
						tmp.set(ly.pts[i], ly.pts[i + 1], ly.pts[i + 2]).applyMatrix4(inv);
						ly.pts[i] = tmp.x;
						ly.pts[i + 1] = tmp.y;
						ly.pts[i + 2] = tmp.z;
					}
				const geo = new THREE.BufferGeometry();
				geo.setAttribute('position', new THREE.Float32BufferAttribute(ly.pts, 3));
				const ls = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: Math.min(1, ly.op * gain), depthWrite: false }));
				ls.renderOrder = 3;
				ls.userData.lineArt = true;
				(bk.obj ?? this.scene).add(ls);
				this.lineLayers.push(ls);
			}
		}
	}

	/** Szene in eine Architektur-Skizze verwandeln: Papierflächen, Tuschekanten mit Überstand, Schraffuren, Hilfslinien, Maßketten */
	private sketchify(m: HouseModel, fl: Floor[], lift: (f: Floor) => number) {
		const pk = this.opts.paper ?? 'tinte';
		const P = PAPER[pk];
		this.scene.background = new THREE.Color(P.bg);
		this.scene.environment = null;
		const ink = new THREE.LineBasicMaterial({ color: P.inkHex, transparent: true, opacity: 0.88 });
		const soft = new THREE.LineBasicMaterial({ color: P.inkHex, transparent: true, opacity: 0.22 });
		const guide = new THREE.LineBasicMaterial({ color: P.inkHex, transparent: true, opacity: 0.3 });
		const paper = new THREE.MeshLambertMaterial({ color: P.paper, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
		const mapped = new Map<THREE.Material, THREE.Material>();
		const hatched = new Map<string, THREE.Material>();
		const meshes: THREE.Mesh[] = [];
		this.root.traverse((o) => {
			if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
			if ((o as THREE.Sprite).isSprite && !o.userData.ink) o.visible = false;
		});
		const glows = new Set([glow(), softShadow()]);
		for (const mesh of meshes) {
			const old = mesh.material as THREE.Material | THREE.Material[];
			const one = Array.isArray(old) ? old[0] : old;
			const bm = one as THREE.MeshBasicMaterial;
			// Licht- und Schattenflecken gehören nicht in die Zeichnung
			if ((bm.map && glows.has(bm.map)) || one.blending === THREE.AdditiveBlending) {
				mesh.visible = false;
				continue;
			}
			const kind = mesh.userData.sk as string | undefined;
			let nm: THREE.Material | undefined;
			if (kind) {
				nm = hatched.get(kind);
				if (!nm) {
					nm = new THREE.MeshLambertMaterial({ map: hatchTex(kind, pk), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, side: kind === 'roof' ? THREE.DoubleSide : THREE.FrontSide });
					hatched.set(kind, nm);
				}
				if (one.transparent) {
					nm = nm.clone();
					nm.transparent = true;
				}
			} else {
				nm = mapped.get(one);
				if (!nm) {
					nm = paper.clone();
					nm.side = one.side;
					if (one.transparent) {
						nm.transparent = true;
						nm.opacity = one.opacity;
					}
					mapped.set(one, nm);
				}
			}
			mesh.material = nm;
			mesh.receiveShadow = true;
			// Tuschekanten (mit Überstand) + zweiter, leicht versetzter Strich
			const eg = new THREE.EdgesGeometry(mesh.geometry, kind === 'baum' ? 18 : 28);
			overshoot(eg, 0.14);
			const l1 = new THREE.LineSegments(eg, ink);
			l1.renderOrder = 3; // nach den (teils transparenten) Flächen zeichnen
			mesh.add(l1);
			if (this.hq && !kind) {
				const l2 = new THREE.LineSegments(eg, soft);
				l2.position.set(0.018, 0.012, -0.014);
				l2.renderOrder = 3;
				mesh.add(l2);
			}
		}
		// Etagen- und Dach-Ausblendung auf die neuen Materialien umbiegen
		for (const fv of this.floorViews) fv.mats = fv.mats.map((x) => mapped.get(x) ?? x).map((x) => ((x.transparent = true), x));
		this.roofMats = [];
		// Dachlinien eigenes Material, damit sie mit dem Dach verschwinden, die übrigen Linien aber bleiben
		const roofInk = ink.clone();
		roofInk.userData.baseOpacity = 0.88;
		this.roofMats.push(roofInk);
		this.roofGroup.traverse((x) => {
			if ((x as THREE.LineSegments).isLineSegments) {
				(x as THREE.LineSegments).material = roofInk;
				return;
			}
			const mm = (x as THREE.Mesh).material as THREE.Material | undefined;
			if (mm && !Array.isArray(mm) && !this.roofMats.includes(mm)) {
				mm.userData.baseOpacity = 1;
				mm.transparent = true;
				this.roofMats.push(mm);
			}
		});
		// Hilfslinien: Grundlinien über die Ecken hinaus, senkrechte Linien an den Ecken
		const eg0 = fl.find((f) => f.level === 0) ?? fl[0];
		if (!eg0) return;
		const pts: number[] = [];
		const seg = (a: THREE.Vector3, b: THREE.Vector3) => pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
		const top = fl.at(-1)!;
		const hTop = lift(top) + top.height + Math.tan((m.roof.pitch * Math.PI) / 180) * (bbox(top.outline).d / 2) + 1.5;
		for (const [i, p] of eg0.outline.entries()) {
			const q = eg0.outline[(i + 1) % eg0.outline.length];
			const d = new THREE.Vector3(q[0] - p[0], 0, q[1] - p[1]).normalize().multiplyScalar(2.6);
			seg(v3(p[0], 0.02, p[1]).sub(d), v3(q[0], 0.02, q[1]).add(d));
			seg(v3(p[0], -0.4, p[1]), v3(p[0], hTop, p[1]));
		}
		// Maßketten: Hausbreite/-tiefe und Grundstück
		const dims: { a: THREE.Vector3; b: THREE.Vector3; off: THREE.Vector3; text: string }[] = [];
		const fmt = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
		const hb = bbox(eg0.outline);
		dims.push({ a: v3(hb.x0, 0.02, hb.z1), b: v3(hb.x1, 0.02, hb.z1), off: v3(0, 0, 2.2), text: fmt(hb.w) });
		dims.push({ a: v3(hb.x1, 0.02, hb.z0), b: v3(hb.x1, 0.02, hb.z1), off: v3(2.2, 0, 0), text: fmt(hb.d) });
		if (m.plot.length >= 3) {
			const pb = bbox(m.plot);
			dims.push({ a: v3(pb.x0, 0.02, pb.z1), b: v3(pb.x1, 0.02, pb.z1), off: v3(0, 0, 1.6), text: fmt(pb.w) });
			dims.push({ a: v3(pb.x1, 0.02, pb.z0), b: v3(pb.x1, 0.02, pb.z1), off: v3(1.6, 0, 0), text: fmt(pb.d) });
		}
		for (const dm of dims) {
			const a = dm.a.clone().add(dm.off);
			const b = dm.b.clone().add(dm.off);
			seg(dm.a.clone().add(dm.off.clone().multiplyScalar(0.15)), a.clone().add(dm.off.clone().normalize().multiplyScalar(0.4)));
			seg(dm.b.clone().add(dm.off.clone().multiplyScalar(0.15)), b.clone().add(dm.off.clone().normalize().multiplyScalar(0.4)));
			const dir = b.clone().sub(a).normalize();
			seg(a.clone().sub(dir.clone().multiplyScalar(0.5)), b.clone().add(dir.clone().multiplyScalar(0.5)));
			// Schrägstriche an den Maßenden
			const tick = dir.clone().add(dm.off.clone().normalize()).normalize().multiplyScalar(0.28);
			for (const e of [a, b]) seg(e.clone().sub(tick), e.clone().add(tick));
			const t = inkText(dm.text, P.ink);
			t.position.copy(a.clone().add(b).multiplyScalar(0.5)).add(dm.off.clone().normalize().multiplyScalar(0.55)).add(v3(0, 0.05, 0));
			this.root.add(t);
		}
		// Nordpfeil
		if (m.plot.length >= 3) {
			const pb = bbox(m.plot);
			const c = v3(pb.x0 + 2.5, 0.03, pb.z1 - 2.5);
			const n = (m.north * Math.PI) / 180;
			const up = v3(Math.sin(n), 0, -Math.cos(n));
			for (let k = 0; k < 24; k++) {
				const a1 = (k / 24) * Math.PI * 2;
				const a2 = ((k + 1) / 24) * Math.PI * 2;
				seg(v3(c.x + Math.cos(a1), 0.03, c.z + Math.sin(a1)), v3(c.x + Math.cos(a2), 0.03, c.z + Math.sin(a2)));
			}
			const tip = c.clone().add(up.clone().multiplyScalar(1.4));
			const side = v3(-up.z, 0, up.x).multiplyScalar(0.35);
			seg(c.clone().sub(up.clone().multiplyScalar(0.8)), tip);
			seg(tip, c.clone().add(side));
			seg(tip, c.clone().sub(side));
			const nt = inkText('N', P.ink);
			nt.position.copy(tip.clone().add(up.clone().multiplyScalar(0.6)));
			this.root.add(nt);
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
		this.root.add(new THREE.LineSegments(g, guide));
	}

	/** Himmel (Sky-Shader) + Umgebungslicht; ohne Himmel ein dezentes Studio-Licht für Spiegelungen */
	private setupSky(on: boolean) {
		if (!this.pmrem) this.pmrem = new THREE.PMREMGenerator(this.renderer);
		if (on) {
			if (!this.skyMesh) {
				this.skyMesh = new Sky();
				this.skyMesh.scale.setScalar(1500);
				this.envSky = new Sky();
				this.envSky.scale.setScalar(1500);
				this.envScene.add(this.envSky);
			}
			if (!this.skyMesh.parent) this.scene.add(this.skyMesh);
			const free = this.opts.backdrop === false;
			this.skyMesh.visible = !free;
			this.scene.fog = free ? null : new THREE.Fog(0xc9d6e6, 120, 520);
			this.camera.far = 2000;
		} else {
			this.skyMesh?.removeFromParent();
			this.scene.fog = null;
			this.camera.far = 600;
			if (!this.roomEnv) this.roomEnv = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
			this.scene.environment = this.roomEnv;
			this.scene.environmentIntensity = 0.35;
			this.renderer.toneMappingExposure = 1.05;
		}
		this.camera.updateProjectionMatrix();
	}
	/** Sky-Uniforms und Umgebungslicht nach Sonnenstand (Umgebung nur neu, wenn die Sonne sich merklich bewegt hat) */
	private updateSky(dir: THREE.Vector3, el: number) {
		if (!this.skyMesh?.parent || !this.envSky) return;
		for (const sky of [this.skyMesh, this.envSky]) {
			const u = sky.material.uniforms;
			u.sunPosition.value.copy(dir);
			u.turbidity.value = 4 + (1 - Math.min(1, Math.max(0, el / 30))) * 6;
			u.rayleigh.value = el < 10 ? 2.6 : 1.4;
			u.mieCoefficient.value = 0.005;
			u.mieDirectionalG.value = 0.8;
		}
		const key = `${Math.round(el)}|${Math.round(Math.atan2(dir.x, dir.z) * 30)}`;
		if (key !== this.envKey) {
			this.envKey = key;
			this.envTarget?.dispose();
			this.envTarget = this.pmrem!.fromScene(this.envScene);
			this.scene.environment = this.envTarget.texture;
			this.scene.environmentIntensity = el < -2 ? 0.4 : 0.55;
		}
		const fog = this.scene.fog as THREE.Fog | null;
		if (fog) fog.color.setHSL(0.62, 0.35, el < -2 ? 0.14 : 0.55 + Math.min(0.25, el / 120));
		this.renderer.toneMappingExposure = el < -2 ? 0.95 : 0.55;
	}

	private outward(f: Floor, a: P, b: P): [number, number] {
		const len = dist(a, b) || 1;
		let nx = -(b[1] - a[1]) / len;
		let nz = (b[0] - a[0]) / len;
		if (inside([(a[0] + b[0]) / 2 + nx * 0.5, (a[1] + b[1]) / 2 + nz * 0.5], f.outline)) {
			nx = -nx;
			nz = -nz;
		}
		return [nx, nz];
	}
	private addDoor(f: Floor, a: P, b: P, t: number, y: number, g: THREE.Group, shadows: boolean, k: number, dw = 1.1, dh = 2.2, main = true) {
		const [nx, nz] = this.outward(f, a, b);
		const sx = dw / 1.1;
		const sy = dh / 2.2;
		const cx = a[0] + (b[0] - a[0]) * k;
		const cz = a[1] + (b[1] - a[1]) * k;
		const ang = Math.atan2(nx, nz);
		const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, off: number, yy: number) => {
			const m = new THREE.Mesh(geo, mat);
			m.position.set(cx + nx * (t / 2 + off), y + yy, cz + nz * (t / 2 + off));
			m.rotation.y = ang;
			m.castShadow = shadows;
			g.add(m);
			return m;
		};
		const anth = new THREE.MeshStandardMaterial({ color: 0x2e3136, roughness: 0.45, metalness: 0.3 });
		mk(new THREE.BoxGeometry(dw, dh, 0.06), anth, 0.02, dh / 2);
		mk(new THREE.PlaneGeometry(0.16 * sx, 1.7 * sy), new THREE.MeshStandardMaterial({ color: 0x9fb3c8, roughness: 0.05, metalness: 0.6 }), 0.055, 1.15 * sy).translateX(0.32 * sx);
		mk(new THREE.BoxGeometry(0.03, 0.4, 0.03), new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.9, roughness: 0.25 }), 0.08, 1.05 * sy).translateX(-0.4 * sx);
		if (main) {
			// Haustür: Vordach und Stufe
			mk(new THREE.BoxGeometry(dw + 0.5, 0.06, 1.0), anth, 0.5, dh + 0.35);
			mk(new THREE.BoxGeometry(dw + 0.4, 0.16, 0.9), new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.9 }), 0.45, -0.02);
		}
	}

	/** Traufbretter, Dachrinnen und Fallrohre */
	private addGutters(faces: RoofFace[], shadows: boolean) {
		const metal = new THREE.MeshStandardMaterial({ color: 0x8a8d93, metalness: 0.85, roughness: 0.35 });
		const board = new THREE.MeshStandardMaterial({ color: 0xece8e0, roughness: 0.8 });
		for (const f of faces) {
			const [a, b] = f.eave;
			const len = a.distanceTo(b);
			const dir = new THREE.Vector3().subVectors(b, a).normalize();
			const outH = f.up.clone().setY(0).normalize().negate(); // waagerecht nach außen
			const mid = a.clone().add(b).multiplyScalar(0.5);
			const ang = Math.atan2(-dir.z, dir.x);
			const fb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.2, 0.03), board);
			fb.position.copy(mid).add(outH.clone().multiplyScalar(0.02)).add(v3(0, -0.08, 0));
			fb.rotation.y = ang;
			const gu = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, len, 10, 1, false, 0, Math.PI), metal);
			gu.rotation.z = Math.PI / 2;
			const holder = new THREE.Group();
			holder.add(gu);
			holder.position.copy(mid).add(outH.clone().multiplyScalar(0.1)).add(v3(0, -0.12, 0));
			holder.rotation.y = ang;
			gu.rotation.x = Math.PI;
			this.roofTarget.add(fb, holder);
			// Fallrohre an beiden Enden bis zum Boden (nur an Traufen, die tief genug liegen)
			if (len > 4)
				for (const e of [a, b]) {
					// an der Trennwand zum Nachbarn kein Fallrohr
					if (this.model) {
						const top = topFloor(this.model);
						const ov = roofOverhangs(this.model, top?.outer);
						const bb = top ? bbox(top.outline) : null;
						if (bb && ((ov.flushX0 && Math.abs(e.x - (bb.x0 - ov.x0)) < 0.05) || (ov.flushX1 && Math.abs(e.x - (bb.x1 + ov.x1)) < 0.05))) continue;
					}
					const p = e.clone().add(dir.clone().multiplyScalar(e === a ? 0.35 : -0.35)).add(outH.clone().multiplyScalar(0.1));
					const hgt = p.y - 0.12;
					if (hgt < 1) continue;
					const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, hgt, 8), metal);
					pipe.position.set(p.x, hgt / 2, p.z);
					pipe.castShadow = shadows;
					// Fallrohre bleiben am Haus und verschwinden, wenn das Dach abhebt
					this.root.add(pipe);
					this.pipes.push(pipe);
				}
		}
	}

	/** Garagentor: sichtbarer Teil schrumpft nach oben (Sektionaltor läuft unter die Decke) */
	private setGate(gr: { gates: { mesh: THREE.Mesh; h: number }[] }, f: number) {
		for (const x of gr.gates) {
			const vis = Math.max(0.02, 1 - f);
			x.mesh.scale.y = vis;
			x.mesh.position.y = x.h - (x.h * vis) / 2;
			x.mesh.visible = f < 0.985;
		}
		this.dirty = true;
	}

	/** Terrassenüberdachung, Grill, Unterflur-Regner, Garage */
	/** über jedes antippbare Gerät eine kleine Leuchtblase (nur wenn Geräte angetippt werden, nicht im Editor) */
	private addBubbles() {
		if (this.opts.deviceTags !== false) return;
		this.root.updateMatrixWorld(true);
		for (const d of this.devices) {
			const lamp = d.hit.kind === 'lampe';
			const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex(lamp ? '#FFD36E' : '#7EEFC8'), transparent: true, depthWrite: false, depthTest: false, opacity: 1, sizeAttenuation: false }));
			sp.userData.ink = true;
			sp.userData.bubble = true;
			sp.renderOrder = 6;
			// knapp über der Oberkante des Geräts (lokal, damit sie mitfährt)
			const box = new THREE.Box3().setFromObject(d.obj, true);
			const top = box.isEmpty() ? new THREE.Vector3() : new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y + 0.35, (box.min.z + box.max.z) / 2);
			const local = d.obj.worldToLocal(top.clone());
			// Lampen-Kern ist eine kleine Kugel: Blase direkt darüber
			sp.position.copy(lamp && !(d.obj as THREE.Group).isGroup ? new THREE.Vector3(0, 0.3, 0) : local);
			// feste Bildschirmgröße (≈ 30–38 px), egal wie weit gezoomt ist
			const ws = d.obj.getWorldScale(new THREE.Vector3()).x || 1;
			const k = (lamp ? 0.042 : 0.052) / ws;
			sp.scale.set(k, k, k);
			d.obj.add(sp);
		}
	}
	private addGardenLamp(l: Lamp, shadows: boolean) {
		const g = new THREE.Group();
		g.position.set(l.at[0], 0, l.at[1]);
		const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.75, 10), new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.6, metalness: 0.4 }));
		post.position.y = 0.375;
		post.castShadow = shadows;
		const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.06, 12), post.material);
		cap.position.y = 0.86;
		const core = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.1, 12), new THREE.MeshBasicMaterial({ color: 0x55524c }));
		core.position.y = 0.78;
		const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xffc46b, blending: THREE.AdditiveBlending, depthTest: false, transparent: true, opacity: 0 }));
		sp.position.y = 0.8;
		sp.renderOrder = 5;
		const pool = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: glow(), color: 0xffc46b, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
		pool.rotation.x = -Math.PI / 2;
		pool.position.y = 0.04;
		g.add(post, cap, core, sp, pool);
		this.root.add(g);
		this.lamps.push({ sprite: sp, pool, core, entity: l.entity, floor: '', outdoor: true });
		if (l.entity) this.devices.push({ obj: g, hit: { kind: 'lampe', name: l.name, entity: l.entity, entity2: '' } });
	}
	private addObject(ob: PlotObject, shadows: boolean) {
		const g = new THREE.Group();
		g.position.set(ob.at[0], 0, ob.at[1]);
		g.rotation.y = (-ob.rot * Math.PI) / 180;
		const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
			const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
			m.position.set(x, y, z);
			m.castShadow = m.receiveShadow = shadows;
			g.add(m);
			return m;
		};
		/** Dach für Garage/Carport/Gartenhütte: flach, Pult (hinten hoch) oder Sattel (First von vorne nach hinten) */
		const roofOf = (kind: 'flach' | 'pult' | 'sattel', w: number, d: number, h: number, t: number, roofMat: THREE.Material, gableMat: THREE.Material | null) => {
			if (kind === 'flach') {
				box(w + 0.1, 0.18, d + 0.1, roofMat, w / 2, h + 0.09, d / 2);
			} else if (kind === 'pult') {
				const rise = Math.min(0.9, d * 0.12);
				const r = box(w + 0.3, 0.14, Math.hypot(d, rise) + 0.3, roofMat, w / 2, h + rise / 2 + 0.07, d / 2);
				r.rotation.x = Math.atan2(rise, d);
				if (gableMat)
					for (const x of [0, w]) {
						const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(d, 0), new THREE.Vector2(0, rise)]);
						const m = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: t, bevelEnabled: false }), gableMat);
						m.rotation.y = -Math.PI / 2;
						m.position.set(x + (x ? 0 : t), h, 0);
						m.castShadow = shadows;
						g.add(m);
					}
			} else {
				const rise = Math.min(1.6, w * 0.32);
				const half = Math.hypot(w / 2, rise) + 0.25;
				const ang = Math.atan2(rise, w / 2);
				for (const sgn of [-1, 1]) {
					const r = box(half, 0.12, d + 0.4, roofMat, w / 2 + (sgn * (w / 2)) / 2, h + rise / 2 + 0.06, d / 2);
					r.rotation.z = -sgn * ang;
				}
				if (gableMat)
					for (const z of [0, d - t]) {
						const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(w, 0), new THREE.Vector2(w / 2, rise)]);
						const m = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: t, bevelEnabled: false }), gableMat);
						m.position.set(0, h, z);
						m.castShadow = shadows;
						g.add(m);
					}
			}
		};
		/** Licht unter Carport/vor der Hütte (über canopies geschaltet) */
		const lightPool = (w: number, d: number, x: number, z: number) => {
			const pool = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: glow(), color: 0xffc98a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
			pool.rotation.x = -Math.PI / 2;
			pool.position.set(x, 0.11, z);
			g.add(pool);
			this.canopies.push({ o: ob, leds: [], pool });
		};
		/** Zusätzliche Fenster/Türen an Garage und Gartenhütte (auf der Außenseite der Wand) */
		const extraOpenings = (wallH: number, doorMat: THREE.Material) => {
			const frame = new THREE.MeshStandardMaterial({ color: 0x3a3a44, roughness: 0.5 });
			const glass = new THREE.MeshStandardMaterial({ color: 0x24344c, roughness: 0.12, metalness: 0.5 });
			for (const op of ob.openings ?? []) {
				const p = objOpeningPos(ob, op);
				const ow = Math.max(0.3, Math.min(op.w, p.len - 0.2));
				const sill = op.kind === 'tuer' ? 0 : Math.max(0.1, Math.min(op.sill, wallH - 0.5));
				const oh = Math.max(0.3, Math.min(op.h, wallH - sill - 0.1));
				const gg = new THREE.Group();
				gg.position.set(p.at[0] + p.n[0] * 0.012, 0, p.at[1] + p.n[1] * 0.012);
				gg.rotation.y = Math.atan2(p.n[0], p.n[1]);
				const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, z: number) => {
					const m = new THREE.Mesh(geo, mat);
					m.position.set(0, y, z);
					m.castShadow = shadows;
					gg.add(m);
					return m;
				};
				if (op.kind === 'tuer') {
					mk(new THREE.BoxGeometry(ow + 0.08, oh + 0.04, 0.03), frame, (oh + 0.04) / 2, 0);
					mk(new THREE.BoxGeometry(ow - 0.04, oh - 0.04, 0.03), doorMat, oh / 2, 0.015);
					mk(new THREE.BoxGeometry(0.12, 0.025, 0.03), new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.9, roughness: 0.25 }), 1.0, 0.045).translateX(ow / 2 - 0.14);
				} else {
					mk(new THREE.BoxGeometry(ow + 0.08, oh + 0.08, 0.03), frame, sill + oh / 2, 0);
					const gl = mk(new THREE.PlaneGeometry(ow, oh), glass, sill + oh / 2, 0.02);
					gl.userData.sk = 'glass';
					mk(new THREE.BoxGeometry(ow + 0.12, 0.04, 0.08), new THREE.MeshStandardMaterial({ color: 0x9a978f, roughness: 0.6 }), sill - 0.03, 0.03);
				}
				g.add(gg);
			}
		};
		if (ob.kind === 'carport') {
			const { w, d, h } = ob;
			const wood = ob.roof === 'sattel';
			const post = new THREE.MeshStandardMaterial({ color: wood ? 0x8a6a4a : 0x3a3d42, roughness: wood ? 0.8 : 0.45, metalness: wood ? 0 : 0.5 });
			const nx = w > 5.5 ? 3 : 2;
			const nz = d > 6 ? 3 : 2;
			for (let i = 0; i < nx; i++)
				for (let j = 0; j < nz; j++) {
					if (i > 0 && i < nx - 1 && j > 0 && j < nz - 1) continue;
					const x = 0.08 + ((w - 0.16) * i) / (nx - 1);
					const z = 0.08 + ((d - 0.16) * j) / (nz - 1);
					if (nx === 3 && i === 1 && j === nz - 1) continue; // Einfahrt frei
					box(0.12, h, 0.12, post, x, h / 2, z);
				}
			// Pfetten/Blende rundum
			box(w, 0.2, 0.1, post, w / 2, h - 0.1, 0.05);
			box(w, 0.2, 0.1, post, w / 2, h - 0.1, d - 0.05);
			box(0.1, 0.2, d, post, 0.05, h - 0.1, d / 2);
			box(0.1, 0.2, d, post, w - 0.05, h - 0.1, d / 2);
			roofOf(ob.roof ?? 'flach', w, d, h, 0.1, new THREE.MeshStandardMaterial({ color: wood ? 0x6a4f3a : 0x4a4d54, roughness: 0.7 }), null);
			// Seitenwände (geschlossen oder Lamellen) unter der Blende
			const panel = new THREE.MeshStandardMaterial({ color: wood ? 0xb08a5e : 0x5b5f66, roughness: 0.75, metalness: wood ? 0 : 0.4, map: wood ? boardTex() : null });
			const ph = h - 0.22;
			const sideWall = (kind: string | undefined, x0: number, z0: number, x1: number, z1: number) => {
				if (!kind || kind === 'offen') return;
				const len = Math.hypot(x1 - x0, z1 - z0);
				const along = new THREE.Group();
				along.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
				along.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
				if (kind === 'wand') {
					const m = new THREE.Mesh(new THREE.BoxGeometry(len, ph, 0.06), panel);
					m.position.y = ph / 2;
					m.castShadow = m.receiveShadow = shadows;
					along.add(m);
				} else {
					for (let y = 0.15; y < ph - 0.05; y += 0.14) {
						const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.025), panel);
						m.position.y = y;
						m.castShadow = shadows;
						along.add(m);
					}
				}
				g.add(along);
			};
			const sd = Math.max(0, Math.min(d - 1, ob.storeD ?? 0));
			sideWall(ob.walls?.links, 0.08, 0.08, 0.08, d - 0.08);
			sideWall(ob.walls?.rechts, w - 0.08, 0.08, w - 0.08, d - 0.08);
			sideWall(ob.walls?.hinten, 0.08, 0.08, w - 0.08, 0.08);
			// Geräteraum hinten: geschlossener Kasten mit Tür
			if (sd > 0.3) {
				if (ob.walls?.links !== 'wand') sideWall('wand', 0.08, 0.08, 0.08, sd);
				if (ob.walls?.rechts !== 'wand') sideWall('wand', w - 0.08, 0.08, w - 0.08, sd);
				if (ob.walls?.hinten !== 'wand') sideWall('wand', 0.08, 0.08, w - 0.08, 0.08);
				sideWall('wand', 0.08, sd, w - 0.08, sd);
				const dk = new THREE.MeshStandardMaterial({ color: wood ? 0x6a4f3a : 0x3a3d42, roughness: 0.6 });
				const side = ob.storeDoor ?? 'vorne';
				const dw = 0.9;
				const dh = Math.min(2.0, ph - 0.05);
				const door = new THREE.Group();
				if (side === 'vorne') door.position.set(w / 2, 0, sd + 0.04);
				else if (side === 'links') {
					door.position.set(0.05, 0, sd / 2);
					door.rotation.y = -Math.PI / 2;
				} else {
					door.position.set(w - 0.05, 0, sd / 2);
					door.rotation.y = Math.PI / 2;
				}
				const leaf = new THREE.Mesh(new THREE.BoxGeometry(Math.min(dw, (side === 'vorne' ? w : sd) - 0.2), dh, 0.04), dk);
				leaf.position.y = dh / 2;
				leaf.castShadow = shadows;
				const hd = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.03), new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.9, roughness: 0.25 }));
				hd.position.set(0.3, 1.0, 0.04);
				door.add(leaf, hd);
				g.add(door);
			}
			// Stellfläche
			const pad = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, d - 0.1), new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: 0.95 }));
			pad.rotation.x = -Math.PI / 2;
			pad.position.set(w / 2, 0.015, d / 2);
			pad.receiveShadow = shadows;
			pad.userData.sk = 'weg';
			g.add(pad);
			lightPool(w, d, w / 2, d / 2);
		} else if (ob.kind === 'treppe') {
			// Lauf von vorne (z = d, unten) nach hinten (z = 0, oben)
			const { w, d, h } = ob;
			const st = stairSteps(h, d);
			const stone = new THREE.MeshStandardMaterial({ color: 0xb9b5ac, roughness: 0.9 });
			const edge = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.85 });
			for (let i = 0; i < st.n; i++) {
				const top = (i + 1) * st.rise;
				const z1 = d - i * st.tread;
				const blk = box(w, top, st.tread, stone, w / 2, top / 2, z1 - st.tread / 2);
				blk.userData.sk = 'treppe';
				box(w + 0.02, 0.03, 0.04, edge, w / 2, top - 0.015, z1 - 0.02); // Stufenkante
			}
			if (ob.rail) {
				const metal = new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.6, roughness: 0.4 });
				const ang = Math.atan2(h, d);
				const railLen = Math.hypot(h, d);
				for (const x of [0.04, w - 0.04]) {
					for (const k of [0.05, 0.5, 0.95]) {
						const z = d - k * d;
						const base = Math.min(h, Math.ceil(k * st.n) * st.rise);
						box(0.04, 0.9, 0.04, metal, x, base + 0.45, z);
					}
					const r = box(0.05, 0.05, railLen, metal, x, h / 2 + 0.9, d / 2);
					r.rotation.x = ang;
				}
			}
		} else if (ob.kind === 'gartenhaus') {
			const { w, d, h } = ob;
			const t = 0.08;
			const boards = new THREE.MeshStandardMaterial({ color: 0xb08a5e, roughness: 0.85, map: boardTex() });
			const dark = new THREE.MeshStandardMaterial({ color: 0x3a2e24, roughness: 0.8 });
			const wall = (bw: number, bd: number, x: number, z: number) => {
				const m = box(bw, h, bd, boards, x, h / 2, z);
				boxUV(m, Math.max(bw, bd), h, Math.min(bw, bd));
				return m;
			};
			wall(w, t, w / 2, t / 2);
			wall(t, d, t / 2, d / 2);
			wall(t, d, w - t / 2, d / 2);
			wall(w, t, w / 2, d - t / 2);
			// Tür vorne (Doppeltür bei breiten Hütten) + Fenster daneben
			const dw = w >= 3.2 ? 1.4 : 0.9;
			const dx = w >= 3.2 ? w / 2 : Math.max(dw / 2 + 0.25, w * 0.32);
			box(dw, Math.min(1.9, h - 0.08), 0.03, dark, dx, Math.min(1.9, h - 0.08) / 2, d + 0.005);
			box(dw - 0.12, Math.min(1.78, h - 0.2), 0.03, boards, dx, Math.min(1.78, h - 0.2) / 2 + 0.06, d + 0.02);
			if (dw > 1) box(0.03, Math.min(1.78, h - 0.2), 0.04, dark, dx, Math.min(1.78, h - 0.2) / 2 + 0.06, d + 0.03);
			const glassMat = new THREE.MeshStandardMaterial({ color: 0x24344c, roughness: 0.12, metalness: 0.5 });
			if (w - (dx + dw / 2) > 1) {
				const wx = (dx + dw / 2 + w) / 2;
				box(0.75, 0.6, 0.03, dark, wx, 1.3, d + 0.01);
				box(0.63, 0.48, 0.03, glassMat, wx, 1.3, d + 0.025);
			}
			roofOf(ob.roof ?? 'sattel', w, d, h, t, new THREE.MeshStandardMaterial({ color: 0x3f4247, roughness: 0.9 }), boards);
			extraOpenings(h, boards);
			// Sockel/Fundament
			box(w + 0.1, 0.1, d + 0.1, new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.9 }), w / 2, 0.02, d / 2);
			lightPool(2.4, 2.4, dx, d + 0.9);
		} else if (ob.kind === 'ueberdachung') {
			const alu = new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.6, roughness: 0.4 });
			const { w, d, h } = ob;
			const back = h + Math.max(0.2, d * 0.08);
			for (const x of [0.06, w - 0.06]) box(0.11, h, 0.11, alu, x, h / 2, d - 0.06);
			if (w > 5) box(0.11, h, 0.11, alu, w / 2, h / 2, d - 0.06);
			box(w, 0.16, 0.1, alu, w / 2, h + 0.03, d - 0.06);
			box(w, 0.12, 0.08, alu, w / 2, back, 0.04);
			const n = Math.max(2, Math.round(w / 0.85) + 1);
			const slope = Math.atan2(back - h, d);
			const rl = Math.hypot(d, back - h);
			for (let i = 0; i < n; i++) {
				const r = box(0.06, 0.1, rl, alu, 0.03 + ((w - 0.06) * i) / (n - 1), (h + back) / 2 + 0.06, d / 2);
				r.rotation.x = slope;
			}
			const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, rl), new THREE.MeshStandardMaterial({ color: 0xdcecff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }));
			glass.rotation.x = -Math.PI / 2 + slope;
			glass.position.set(w / 2, (h + back) / 2 + 0.12, d / 2);
			g.add(glass);
			const leds: THREE.Sprite[] = [];
			for (let i = 0; i < n - 1; i++) {
				const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xffd9a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
				sp.position.set(0.03 + ((w - 0.06) * (i + 0.5)) / (n - 1), h - 0.02, d - 0.1);
				sp.scale.setScalar(0.9);
				g.add(sp);
				leds.push(sp);
			}
			const pool = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: glow(), color: 0xffc98a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
			pool.rotation.x = -Math.PI / 2;
			pool.position.set(w / 2, 0.11, d / 2);
			g.add(pool);
			this.canopies.push({ o: ob, leds, pool });
		} else if (ob.kind === 'garage') {
			const { w, d, h } = ob;
			const t = 0.2;
			const plaster = new THREE.MeshStandardMaterial({ color: 0xefeae0, roughness: 0.9, map: plasterTex() });
			const dark = new THREE.MeshStandardMaterial({ color: 0x2a2b30, roughness: 0.8 });
			const wall = (bw: number, bd: number, x: number, z: number, hh = h) => {
				const m = box(bw, hh, bd, plaster, x, hh / 2, z);
				boxUV(m, Math.max(bw, bd), hh, Math.min(bw, bd));
				m.userData.sk = 'wand';
				return m;
			};
			wall(w, t, w / 2, t / 2); // Rückwand
			wall(t, d, t / 2, d / 2); // Seiten
			wall(t, d, w - t / 2, d / 2);
			// Vorderseite: Pfeiler zwischen den Toren + Sturz
			const gw = gateW(ob);
			const gh = Math.min(2.125, h - 0.3);
			const xs = gateXs(ob);
			let x0 = 0;
			for (const cx of xs) {
				const a = cx - gw / 2;
				if (a - x0 > 0.01) wall(a - x0, t, (x0 + a) / 2, d - t / 2);
				x0 = cx + gw / 2;
			}
			if (w - x0 > 0.01) wall(w - x0, t, (x0 + w) / 2, d - t / 2);
			wall(w, t, w / 2, d - t / 2, h).scale.set(1, (h - gh) / h, 1);
			const lintel = g.children.at(-1) as THREE.Mesh;
			lintel.position.y = gh + (h - gh) / 2;
			// Boden + dunkles Inneres (sieht man bei offenem Tor)
			const inside = new THREE.MeshStandardMaterial({ color: 0x3a3b40, roughness: 0.9, emissive: 0xffe2b0, emissiveIntensity: 0 });
			box(w - 2 * t, 0.04, d - 2 * t, inside, w / 2, 0.02, d / 2);
			box(w - 2 * t, h - 0.05, 0.02, dark, w / 2, h / 2, t + 0.02);
			// Dach
			roofOf(ob.roof ?? 'flach', w, d, h, t, new THREE.MeshStandardMaterial({ color: 0x5a5d64, roughness: 0.75 }), plaster);
			if ((ob.roof ?? 'flach') === 'flach') box(w + 0.14, 0.12, 0.08, plaster, w / 2, h + 0.24, d + 0.03); // Attika vorne
			// Sektionaltore: Paneele mit Querfugen (Textur), fahren nach oben
			const gateMat = new THREE.MeshStandardMaterial({ color: 0x6a707a, roughness: 0.5, metalness: 0.35, map: gateTex() });
			const gates: { mesh: THREE.Mesh; h: number }[] = [];
			for (const cx of xs) {
				const m = box(gw, gh, 0.05, gateMat, cx, gh / 2, d - t / 2);
				m.userData.sk = 'tor';
				gates.push({ mesh: m, h: gh });
			}
			// Außenlampe über dem Tor
			const lamp = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: glow(), color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
			lamp.rotation.x = -Math.PI / 2;
			lamp.position.set(w / 2, 0.1, d + 1.2);
			g.add(lamp);
			box(0.25, 0.12, 0.1, dark, w / 2, gh + 0.25, d + 0.04);
			extraOpenings(h, new THREE.MeshStandardMaterial({ color: 0x6a707a, roughness: 0.5, metalness: 0.35 }));
			this.garages.push({ o: ob, gates, cur: -1, goal: 0, evt: null, lamp, inside });
		} else if (ob.kind === 'grill') {
			const black = new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.6, metalness: 0.3 });
			const steel = new THREE.MeshStandardMaterial({ color: 0xd4d7dc, roughness: 0.28, metalness: 0.95 });
			box(1.0, 0.75, 0.6, black, 0, 0.45, 0); // Unterschrank
			box(1.0, 0.04, 0.58, steel, 0, 0.84, 0.01).scale.z = 1;
			box(0.42, 0.03, 0.5, steel, 0.72, 0.9, 0); // Seitenablagen
			box(0.42, 0.03, 0.5, steel, -0.72, 0.9, 0);
			box(1.02, 0.22, 0.56, black, 0, 0.99, 0); // Brennkammer
			const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.0, 20, 1, false, 0, Math.PI), steel);
			lid.rotation.z = Math.PI / 2;
			lid.rotation.y = 0;
			lid.position.set(0, 1.1, 0);
			lid.castShadow = shadows;
			g.add(lid);
			box(0.7, 0.03, 0.03, steel, 0, 1.27, 0.33); // Griff
			for (let i = 0; i < 4; i++) {
				const k = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 10), steel);
				k.rotation.x = Math.PI / 2;
				k.position.set(-0.3 + i * 0.2, 0.96, 0.3);
				g.add(k);
			}
			for (const x of [-0.42, 0.42]) {
				const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 14), black);
				wh.rotation.x = Math.PI / 2;
				wh.position.set(x, 0.07, 0.3);
				g.add(wh);
			}
			const glowS = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xff7a2a, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
			glowS.position.set(0, 1.05, 0.32);
			glowS.scale.setScalar(1.4);
			g.add(glowS);
			const smoke: THREE.Sprite[] = [];
			for (let i = 0; i < 12; i++) {
				const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), transparent: true, opacity: 0, depthWrite: false }));
				sp.position.set(0, 1.3, 0);
				(sp as unknown as { __k: number }).__k = i / 12;
				g.add(sp);
				smoke.push(sp);
			}
			const top = v3(ob.at[0], 1.9, ob.at[1]);
			this.grills.push({ o: ob, smoke, glow: glowS, tag: null, top, hot: false });
		} else if (ob.kind === 'regner') {
			const head = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.6 }));
			head.position.y = -0.04;
			g.add(head);
			const cap = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), new THREE.MeshStandardMaterial({ color: 0x3a3a3a }));
			cap.rotation.x = -Math.PI / 2;
			cap.position.y = 0.02;
			g.add(cap);
			// nasser Bereich (Sektor), Winkel im Plan: 0° = +x, im Uhrzeigersinn
			const arc = Math.min(360, Math.max(10, ob.arc));
			// Sektor: Planwinkel a (im Uhrzeigersinn ab +x) entspricht theta = −a der CircleGeometry
			const wet = new THREE.Mesh(
				new THREE.CircleGeometry(ob.r, 40, (-arc * Math.PI) / 180, (arc * Math.PI) / 180),
				new THREE.MeshBasicMaterial({ color: 0x163d22, transparent: true, opacity: 0, depthWrite: false })
			);
			wet.rotation.x = -Math.PI / 2;
			wet.position.y = 0.016;
			g.add(wet);
			const n = 140;
			const geo = new THREE.BufferGeometry();
			geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
			const spray = new THREE.Points(geo, new THREE.PointsMaterial({ map: glow(), color: 0xe4f3ff, size: 0.22, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
			spray.visible = false;
			g.add(spray);
			this.sprinklers.push({ o: ob, head, spray, wet, on: false, since: 0, y: 0 });
		}
		if (ob.entity || ob.entity2) this.devices.push({ obj: g, hit: { kind: ob.kind, name: ob.name, entity: ob.entity, entity2: ob.entity2 } });
		this.root.add(g);
	}

	private gables(faces: RoofFace[], yb: number): THREE.Vector3[][] {
		const pts = faces.flatMap((f) => f.pts);
		const byEnd = new Map<string, THREE.Vector3[]>();
		const alongX = this.model!.roof.ridge === 'x';
		for (const p of pts) {
			const k = (alongX ? p.x : p.z).toFixed(2);
			const list = byEnd.get(k) ?? [];
			if (!list.some((q) => q.distanceTo(p) < 0.01)) list.push(p);
			byEnd.set(k, list);
		}
		const out: THREE.Vector3[][] = [];
		for (const list of byEnd.values()) {
			if (list.length < 2) continue;
			const s = [...list].sort((a, b) => (alongX ? a.z - b.z : a.x - b.x));
			const lo = s.filter((p) => p.y <= yb + 0.01);
			const hi = s.filter((p) => p.y > yb + 0.01);
			if (lo.length >= 2 && hi.length) out.push([lo[0], ...hi, lo[lo.length - 1]]);
			else if (lo.length === 1 && hi.length) out.push([lo[0], v3(hi[0].x, yb, hi[0].z), hi[0]]);
		}
		return out;
	}

	private addPv(m: HouseModel, arr: PvArray, faces: RoofFace[]) {
		const mats: THREE.MeshStandardMaterial[] = [];
		const [mw, ml] = arr.portrait ? MODULE : [MODULE[1], MODULE[0]];
		const gap = 0.02;
		const g = new THREE.Group();
		let center = v3(0, 0, 0);
		const mkMat = () => {
			const mat = new THREE.MeshStandardMaterial({ map: pvTex(), color: 0xffffff, emissive: 0x3b7bff, emissiveIntensity: 0, roughness: 0.25, metalness: 0.35 });
			mats.push(mat);
			return mat;
		};
		if (m.roof.type === 'flach') {
			const f = faces[0];
			const c = f.pts.reduce((s, p) => s.add(p), v3(0, 0, 0)).multiplyScalar(1 / f.pts.length);
			const rowW = arr.cols * (mw + gap);
			for (let r = 0; r < arr.rows; r++)
				for (let c2 = 0; c2 < arr.cols; c2++) {
					const mod = new THREE.Mesh(new THREE.BoxGeometry(mw, 0.04, ml * Math.cos(0.26)), mkMat());
					mod.position.set(-rowW / 2 + c2 * (mw + gap) + mw / 2 + arr.offset[0], 0.2, r * (ml + 0.6) - (arr.rows * (ml + 0.6)) / 2 + arr.offset[1]);
					mod.rotation.x = -0.26;
					mod.castShadow = this.renderer.shadowMap.enabled;
					g.add(mod);
				}
			g.position.copy(c).add(v3(0, 0.02, 0));
			g.rotation.y = (-(arr.side || 0) * Math.PI) / 180;
			center = c.clone().add(v3(0, 0.8, 0));
		} else {
			const f = faces[Math.min(arr.side, faces.length - 1)];
			if (!f) return;
			const eaveDir = new THREE.Vector3().subVectors(f.eave[1], f.eave[0]);
			const eaveLen = eaveDir.length();
			eaveDir.normalize();
			let n = new THREE.Vector3().crossVectors(f.up, eaveDir).normalize();
			let x = eaveDir.clone();
			if (n.y < 0) {
				n = n.negate();
				x = x.negate();
			}
			const basis = new THREE.Matrix4().makeBasis(x, n, f.up);
			const totalW = arr.cols * (mw + gap);
			const totalL = arr.rows * (ml + gap);
			const mid = f.eave[0].clone().add(eaveDir.clone().multiplyScalar(eaveLen / 2));
			const start = Math.max(0.3, Math.min(f.len - totalL - 0.2, 0.5)) + arr.offset[1];
			for (let r = 0; r < arr.rows; r++)
				for (let c2 = 0; c2 < arr.cols; c2++) {
					const mod = new THREE.Mesh(new THREE.BoxGeometry(mw, 0.035, ml), mkMat());
					mod.userData.sk = 'pv';
					const al = -totalW / 2 + c2 * (mw + gap) + mw / 2 + arr.offset[0];
					const upd = start + r * (ml + gap) + ml / 2;
					mod.position.copy(mid).add(eaveDir.clone().multiplyScalar(al)).add(f.up.clone().multiplyScalar(upd)).add(n.clone().multiplyScalar(0.07));
					mod.quaternion.setFromRotationMatrix(basis);
					g.add(mod);
				}
			center = mid.clone().add(f.up.clone().multiplyScalar(start + totalL / 2)).add(n.clone().multiplyScalar(0.9));
		}
		this.roofTarget.add(g);
		let tag: THREE.Sprite | null = null;
		if (this.opts.mode === 'energie') {
			tag = label('PV', '#FFD36E');
			tag.position.copy(center);
			this.roofTarget.add(tag);
		}
		this.pvMods.push({ mats, arr, tag, pos: center, frac: 0 });
	}

	private addUnderlay(m: HouseModel) {
		const u = m.underlay!;
		const img = new Image();
		img.onload = () => {
			if (this.model !== m) return;
			const tex = new THREE.Texture(img);
			tex.colorSpace = THREE.SRGBColorSpace;
			tex.needsUpdate = true;
			const w = img.naturalWidth * u.mpp;
			const h = img.naturalHeight * u.mpp;
			const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: u.opacity * 0.5, depthWrite: false }));
			mesh.rotation.x = -Math.PI / 2;
			const pivot = new THREE.Group();
			pivot.position.set(u.at[0], 0.003, u.at[1]);
			pivot.rotation.y = (-u.rot * Math.PI) / 180;
			mesh.position.set(w / 2, 0, h / 2);
			pivot.add(mesh);
			this.root.add(pivot);
			this.dirty = true;
		};
		img.src = u.file;
	}

	/** Live-Karte des Saugroboters (image.*) auf dem Boden der Etage */
	private addMap(f: Floor, y: number, g: THREE.Group) {
		const mp = f.map!;
		const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: mp.opacity, depthWrite: false });
		const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
		mesh.rotation.x = -Math.PI / 2;
		const pivot = new THREE.Group();
		pivot.position.set(mp.at[0], y, mp.at[1]);
		pivot.rotation.y = (-mp.rot * Math.PI) / 180;
		pivot.add(mesh);
		mesh.visible = false;
		g.add(pivot);
		this.maps.push({ mesh, entity: mp.entity, last: '', loaded: 0 });
		(mesh as unknown as { __w: number }).__w = mp.w;
	}
	private refreshMaps(now: number) {
		for (const mp of this.maps) {
			const st = this.get(mp.entity);
			const pic = String(st?.attributes.entity_picture ?? '');
			const stamp = st?.last_updated ?? '';
			if (!pic || (stamp === mp.last && now - mp.loaded < 300_000)) continue;
			mp.last = stamp;
			mp.loaded = now;
			const img = new Image();
			img.onload = () => {
				const tex = new THREE.Texture(img);
				tex.colorSpace = THREE.SRGBColorSpace;
				tex.needsUpdate = true;
				const mat = mp.mesh.material as THREE.MeshBasicMaterial;
				mat.map?.dispose();
				mat.map = tex;
				mat.needsUpdate = true;
				const w = (mp.mesh as unknown as { __w: number }).__w;
				const h = (w * img.naturalHeight) / img.naturalWidth;
				mp.mesh.scale.set(w, h, 1);
				mp.mesh.position.set(w / 2, 0, h / 2);
				mp.mesh.visible = true;
				this.dirty = true;
			};
			img.src = '/api/ha-image?p=' + encodeURIComponent(pic.replace(/^https?:\/\/[^/]+/, '')) + '&t=' + encodeURIComponent(stamp);
		}
	}

	private addRobot(m: HouseModel, r: Robot, lift: (f: Floor) => number) {
		const g = new THREE.Group();
		const shadows = this.renderer.shadowMap.enabled;
		let y = 0;
		let path: P[] = [];
		const fl = m.floors.find((f) => f.id === r.floor);
		if (r.kind === 'maeher') {
			const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.46), new THREE.MeshStandardMaterial({ color: 0xf39200, roughness: 0.45 }));
			body.position.y = 0.17;
			const top = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.34), new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.5 }));
			top.position.set(-0.05, 0.31, 0);
			g.add(body, top);
			for (const [x, z, rr] of [[0.2, 0.25, 0.11], [0.2, -0.25, 0.11], [-0.2, 0.25, 0.08], [-0.2, -0.25, 0.08]]) {
				const w = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0x1a1a1f }));
				w.rotation.x = Math.PI / 2;
				w.position.set(x, rr, z);
				g.add(w);
			}
			const areas = m.areas.filter((a) => (r.areas.length ? r.areas.includes(a.id) : a.kind === 'rasen')).map((a) => a.poly);
			path = lanes(areas, 0.55);
			// Station
			const dock = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.7), new THREE.MeshStandardMaterial({ color: 0x33333b }));
			dock.position.set(r.dock[0], 0.03, r.dock[1]);
			const arch = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0x45454f }));
			arch.position.set(r.dock[0] - 0.25, 0.04, r.dock[1]);
			arch.rotation.y = Math.PI / 2;
			this.root.add(dock, arch);
		} else if (r.kind === 'sauger') {
			y = fl ? lift(fl) + 0.01 : 0;
			const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 24), new THREE.MeshStandardMaterial({ color: 0xeeeef2, roughness: 0.3 }));
			body.position.y = 0.05;
			const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), new THREE.MeshStandardMaterial({ color: 0x2a2a30 }));
			tower.position.set(0.06, 0.11, 0);
			g.add(body, tower);
			if (fl && !fl.map?.entity) path = lanes([fl.outline], 0.5);
			const dock = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.35, 0.16), new THREE.MeshStandardMaterial({ color: 0xdedee4 }));
			dock.position.set(r.dock[0], y + 0.18, r.dock[1]);
			this.root.add(dock);
		} else {
			const pin = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 16), new THREE.MeshStandardMaterial({ color: 0x7ee8f0, emissive: 0x2aa8b8, emissiveIntensity: 0.5 }));
			pin.rotation.x = Math.PI;
			pin.position.y = 0.5;
			const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), pin.material);
			ball.position.y = 0.85;
			g.add(pin, ball);
		}
		g.traverse((x) => ((x as THREE.Mesh).castShadow = shadows));
		const led = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0x5be3a0, blending: THREE.AdditiveBlending, depthTest: false, transparent: true }));
		led.position.y = r.kind === 'tracker' ? 0.9 : 0.45;
		led.scale.setScalar(r.kind === 'tracker' ? 1.4 : 0.9);
		g.add(led);
		// etwas größer als in echt, damit man sie auf dem Tablet erkennt
		g.scale.setScalar(r.kind === 'maeher' ? 1.8 : r.kind === 'sauger' ? 1.6 : 1);
		g.position.set(r.dock[0], y, r.dock[1]);
		this.root.add(g);
		let trail: THREE.Mesh | null = null;
		if (path.length > 1 && this.opts.mode !== 'netz') {
			trail = ribbon(path, r.kind === 'maeher' ? 0.5 : 0.42, y + (r.kind === 'maeher' ? 0.014 : 0.02), new THREE.MeshBasicMaterial({ color: r.kind === 'maeher' ? 0xd8ffa8 : 0x9ad8ff, transparent: true, opacity: r.kind === 'maeher' ? 0.55 : 0.35, depthWrite: false }));
			this.root.add(trail);
		}
		if (r.entity) this.devices.push({ obj: g, hit: { kind: r.kind, name: r.name, entity: r.entity, entity2: '' } });
		this.robots.push({ r, group: g, led, tag: null, trail, path, len: pathLength(path), y, pos: [...r.dock] as P, heading: 0, hidden: false, speed: r.kind === 'maeher' ? 0.33 : 0.25, gpsTrail: [] });
	}

	private heatmap(m: HouseModel, f: Floor, y: number): THREE.Mesh {
		const b = bbox(f.outline);
		const res = 0.3;
		const cw = Math.max(2, Math.ceil(b.w / res));
		const ch = Math.max(2, Math.ceil(b.d / res));
		const c = document.createElement('canvas');
		c.width = cw;
		c.height = ch;
		const g = c.getContext('2d')!;
		for (let i = 0; i < cw; i++)
			for (let j = 0; j < ch; j++) {
				const p: P = [b.x0 + (i + 0.5) * res, b.z0 + (j + 0.5) * res];
				if (!inside(p, f.outline)) continue;
				g.fillStyle = rssiColor(rssiAt(m, f, p).rssi);
				g.fillRect(i, j, 1, 1);
			}
		const tex = new THREE.CanvasTexture(c);
		tex.colorSpace = THREE.SRGBColorSpace;
		const mesh = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.55, depthWrite: false }));
		mesh.rotation.x = -Math.PI / 2;
		mesh.position.set(b.x0 + b.w / 2, y, b.z0 + b.d / 2);
		return mesh;
	}

	/** Sonne nach sun.sun (Azimut/Höhe), Nacht dunkler mit leuchtenden Fenstern */
	private applySun() {
		const m = this.model;
		const st = this.get('sun.sun');
		const day = this.opts.day === true;
		const el = day ? 38 : Number(st?.attributes.elevation ?? 35);
		const az = day ? 205 : Number(st?.attributes.azimuth ?? 160);
		const n = ((m?.north ?? 0) * Math.PI) / 180;
		const a = (az * Math.PI) / 180;
		// Himmelsrichtung im Plan: Norden = (sin n, −cos n), Osten = (cos n, sin n)
		const hx = Math.sin(n) * Math.cos(a) + Math.cos(n) * Math.sin(a);
		const hz = -Math.cos(n) * Math.cos(a) + Math.sin(n) * Math.sin(a);
		const moon = el < -2;
		const e = ((moon ? 42 : Math.max(4, el)) * Math.PI) / 180;
		const d = 60;
		// nachts kommt das (Mond-)Licht von vorne-seitlich, damit die Hausfront erkennbar bleibt
		const mx = moon ? Math.sin(0.6) : hx;
		const mz = moon ? Math.cos(0.6) : hz;
		this.sun.position.set(this.target.x + mx * Math.cos(e) * d, Math.sin(e) * d, this.target.z + mz * Math.cos(e) * d);
		this.sun.target.position.copy(this.target);
		this.sun.target.updateMatrixWorld();
		this.night = el < -2;
		this.updateSky(new THREE.Vector3(hx * Math.cos((el * Math.PI) / 180), Math.sin((el * Math.PI) / 180), hz * Math.cos((el * Math.PI) / 180)).normalize(), el);
		const low = Math.max(0, Math.min(1, el / 25));
		if (this.night) {
			this.sun.intensity = 1.0;
			this.sun.color.set(0xb4c8ff);
			this.hemi.intensity = 1.5;
			this.hemi.color.set(0x8a9ad0);
			this.hemi.groundColor.set(0x2c2c3e);
		} else {
			this.sun.intensity = 1.2 + low * 1.4;
			this.sun.color.setHSL(0.09, 0.85 - low * 0.55, 0.62 + low * 0.2);
			this.hemi.intensity = 0.9 + low * 0.7;
			this.hemi.color.set(0xdfe8ff);
			this.hemi.groundColor.set(0x3a3a48);
		}
		if (this.opts.mode === 'netz') {
			this.sun.intensity = 1.6;
			this.hemi.intensity = 1.6;
		}
		if (this.opts.mode === 'skizze') {
			// Zeichnungslicht: von links oben, weiche Schatten, keine Nacht
			this.night = false;
			this.sun.position.set(this.target.x - 30, 45, this.target.z + 22);
			this.sun.intensity = 1.5;
			this.sun.color.set(0xffffff);
			this.hemi.intensity = 2.1;
			this.hemi.color.set(0xffffff);
			this.hemi.groundColor.set(0xb9b4aa);
		}
	}

	private applyStates() {
		const get = this.get;
		this.applySun();
		const litFloors = new Set<string>();
		for (const l of this.lamps) {
			const st = l.entity ? get(l.entity) : undefined;
			const on = st?.state === 'on';
			if (on) litFloors.add(l.floor);
			const rgb = st?.attributes.rgb_color as number[] | undefined;
			const col = rgb ? new THREE.Color(`rgb(${rgb[0]},${rgb[1]},${rgb[2]})`) : new THREE.Color(0xffc46b);
			const bri = Number(st?.attributes.brightness ?? 255) / 255;
			const sm = l.sprite.material as THREE.SpriteMaterial;
			sm.color = col;
			sm.opacity = on ? 0.35 + bri * 0.65 : 0;
			l.sprite.scale.setScalar(on ? (1.6 + bri * 2.2) * (l.outdoor ? 0.6 : 1) : 0.1);
			(l.core.material as THREE.MeshBasicMaterial).color = on ? col.clone().lerp(new THREE.Color(0xffffff), 0.5) : new THREE.Color(0x55524c);
			if (l.pool) {
				const pm = l.pool.material as THREE.MeshBasicMaterial;
				pm.color = col;
				pm.userData.base = on ? 0.35 + bri * 0.5 : 0;
				pm.opacity = this.floorViews.length && !l.outdoor ? pm.userData.base * this.explodeT : pm.userData.base;
			}
		}
		const now = performance.now();
		for (const sp of this.sprinklers) {
			const st = sp.o.entity ? get(sp.o.entity)?.state : undefined;
			const on = st === 'on' || st === 'open' || st === 'opening';
			if (on && !sp.on) sp.since = Date.parse(get(sp.o.entity)?.last_changed ?? '') || Date.now();
			sp.on = on;
			sp.spray.visible = on;
		}
		for (const gr of this.garages) {
			const st = gr.o.entity ? get(gr.o.entity) : undefined;
			const pos = Number(st?.attributes.current_position);
			if (gr.o.entity.startsWith('event.')) {
				// nur bei neuem Ereignis reagieren (state = Zeitstempel)
				const stamp = st?.state ?? '';
				if (stamp !== gr.evt) {
					const first = gr.evt === null;
					gr.evt = stamp;
					const t = String(st?.attributes.event_type ?? '').toLowerCase();
					if (/push|press/.test(t)) { if (!first) gr.goal = 1 - Math.max(0, gr.goal); }
					else gr.goal = eventOpen(st, gr.goal, !!gr.o.invert);
				}
			} else {
				const g = Number.isFinite(pos) ? pos / 100 : ['open', 'opening', 'on'].includes(st?.state ?? '') ? 1 : 0;
				gr.goal = gr.o.invert ? 1 - g : g;
			}
			if (gr.cur < 0) this.setGate(gr, (gr.cur = gr.goal));
			const lit = gr.o.entity2 ? get(gr.o.entity2)?.state === 'on' : false;
			(gr.lamp.material as THREE.MeshBasicMaterial).opacity = lit ? (this.night ? 0.7 : 0.25) : 0;
			gr.inside.emissiveIntensity = lit ? 0.35 : 0;
		}
		for (const c of this.canopies) {
			const st = c.o.entity ? get(c.o.entity) : undefined;
			const on = st?.state === 'on';
			const bri = Number(st?.attributes.brightness ?? 255) / 255;
			for (const l of c.leds) (l.material as THREE.SpriteMaterial).opacity = on ? 0.5 + bri * 0.5 : 0;
			(c.pool.material as THREE.MeshBasicMaterial).opacity = on ? 0.18 + bri * 0.3 : 0;
		}
		for (const gr of this.grills) {
			const st = gr.o.entity ? get(gr.o.entity) : undefined;
			const temp = Number(st?.state);
			const unit = String(st?.attributes.unit_of_measurement ?? '°C');
			const lit = gr.o.entity2 ? ['on', 'open'].includes(get(gr.o.entity2)?.state ?? '') : false;
			gr.hot = (Number.isFinite(temp) && temp > 60) || lit;
			(gr.glow.material as THREE.SpriteMaterial).opacity = gr.hot ? 0.6 : 0;
			if (this.opts.mode === 'skizze' || this.opts.mode === 'linien' || this.opts.deviceTags === false) continue;
			const text = Number.isFinite(temp) ? `${gr.o.name} · ${Math.round(temp)} ${unit}` : gr.o.name;
			if (!gr.tag) {
				gr.tag = label(text, gr.hot ? '#FF7A2A' : '#7EE8F0');
				gr.tag.position.copy(gr.top);
				this.root.add(gr.tag);
			} else gr.tag = this.relabel(gr.tag, text, gr.hot ? '#FF7A2A' : '#7EE8F0');
		}
		void now;
		for (const [fid, mat] of this.windows) mat.emissiveIntensity = this.night ? (litFloors.has(fid) ? 1.1 : 0.08) : litFloors.has(fid) ? 0.15 : 0;
		for (const [id, n] of this.nodes) {
			n.online = n.statusEntity ? isOnline(get(n.statusEntity)?.state, n.statusEntity) : null;
			const off = n.online === false;
			(n.halo.material as THREE.SpriteMaterial).color = new THREE.Color(off ? 0xff4d6a : (n.mesh.material as THREE.MeshStandardMaterial).color);
			if (n.tag) {
				const cl = n.clientsEntity ? Number(get(n.clientsEntity)?.state) : this.clients[id]?.clients;
				const text = `${n.name}${off ? ' · offline' : Number.isFinite(cl) && cl != null ? ` · ${cl} Geräte` : ''}`;
				n.tag = this.relabel(n.tag, text, off ? '#FF4D6A' : '#5BE3A0');
			}
		}
		for (const p of this.pvMods) {
			const w = p.arr.powerEntity ? Number(get(p.arr.powerEntity)?.state) : NaN;
			const unit = String(get(p.arr.powerEntity)?.attributes.unit_of_measurement ?? 'W');
			const watts = Number.isFinite(w) ? (unit === 'kW' ? w * 1000 : w) : 0;
			p.frac = p.arr.kwp > 0 ? Math.min(1, watts / (p.arr.kwp * 1000)) : watts > 0 ? 0.5 : 0;
			for (const m of p.mats) m.emissiveIntensity = p.frac * 0.55;
			if (p.tag) p.tag = this.relabel(p.tag, Number.isFinite(w) ? (watts >= 1000 ? (watts / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' kW' : Math.round(watts) + ' W') : 'PV', '#FFD36E');
		}
		this.dirty = true;
	}

	/** Beschriftung nur neu zeichnen, wenn sich der Text geändert hat */
	private relabel(old: THREE.Sprite, text: string, dot: string): THREE.Sprite {
		if ((old as unknown as { __text: string }).__text === text + dot) return old;
		const t = label(text, dot);
		t.position.copy(old.position);
		t.scale.multiplyScalar(old.scale.y / LH);
		old.parent?.add(t);
		old.parent?.remove(old);
		(old.material as THREE.SpriteMaterial).map?.dispose();
		old.material.dispose();
		return t;
	}

	/** Roboter pro Bild: GPS genau, sonst aus Zustand + Zeit geschätzt */
	private stepRobots(now: number, dt: number) {
		const m = this.model;
		if (!m) return;
		for (const v of this.robots) {
			const st = v.r.entity ? this.get(v.r.entity) : undefined;
			const demo = this.opts.demo?.id === v.r.id ? this.opts.demo : null;
			const s = demo ? (v.r.kind === 'sauger' ? 'cleaning' : 'mowing') : (st?.state ?? 'unavailable');
			const err = v.r.errorEntity ? this.get(v.r.errorEntity)?.state : '';
			const errText = !demo && err && err !== 'no_error' && err !== 'unknown' && err !== 'unavailable' ? MOWER_ERR[err] ?? err : '';
			const bat = v.r.batteryEntity ? Number(this.get(v.r.batteryEntity)?.state) : Number(st?.attributes.battery_level);
			const lat = Number(st?.attributes.latitude);
			const lon = Number(st?.attributes.longitude);
			const gps = Number.isFinite(lat) && Number.isFinite(lon) ? geoToPlan(m, lat, lon) : null;
			let pos: P = v.pos;
			let exact = false;
			const working = s === 'mowing' || s === 'cleaning';
			if (gps) {
				exact = true;
				pos = gps;
				if (working && (!v.gpsTrail.length || dist(v.gpsTrail.at(-1)!, gps) > 0.3)) v.gpsTrail.push(gps);
			} else if (v.r.kind === 'tracker') {
				pos = v.r.dock;
			} else if (working && v.len > 0) {
				const since = demo ? demo.start : Date.parse(st?.last_changed ?? '') || Date.now();
				const d = ((Date.now() - since) / 1000) * v.speed * (demo ? 12 : 1);
				const k = d % v.len;
				const a = along(v.path, k);
				pos = a.at;
				v.heading = a.dir;
				if (v.trail) v.trail.geometry.setDrawRange(0, Math.min(v.path.length - 1, a.i) * 6);
			} else if (s === 'returning') {
				const dd = dist(v.pos, v.r.dock);
				if (dd > 0.05) {
					const k = Math.min(1, (v.speed * 1.5 * dt) / 1000 / dd);
					pos = [v.pos[0] + (v.r.dock[0] - v.pos[0]) * k, v.pos[1] + (v.r.dock[1] - v.pos[1]) * k];
					v.heading = Math.atan2(v.r.dock[1] - v.pos[1], v.r.dock[0] - v.pos[0]);
				}
			} else if (s === 'paused' || s === 'error' || errText) {
				pos = v.pos;
			} else {
				pos = v.r.dock;
			}
			v.pos = pos;
			// Wenn die Etage eine Live-Karte hat, zeigt die Karte den Sauger genau – Schätzung ausblenden
			const fl = m.floors.find((f) => f.id === v.r.floor);
			v.hidden = v.r.kind === 'sauger' && !!fl?.map?.entity && working;
			v.group.visible = !v.hidden;
			v.group.position.set(pos[0], v.y, pos[1]);
			v.group.rotation.y = -v.heading;
			const bad = s === 'error' || !!errText;
			const col = bad ? 0xff4d6a : working ? 0x5be3a0 : s === 'unavailable' ? 0x777788 : 0x7ee8f0;
			const lm = v.led.material as THREE.SpriteMaterial;
			lm.color.set(col);
			lm.opacity = bad ? 0.5 + Math.sin(now / 200) * 0.5 : working ? 0.75 + Math.sin(now / 500) * 0.25 : 0.7;
			if (v.r.kind === 'maeher' && working) v.group.position.y = v.y + Math.abs(Math.sin(now / 90)) * 0.012;
			// Beschriftung (aus, wenn Geräte stattdessen angetippt werden)
			if (this.opts.deviceTags === false) continue;
			const name = v.r.name || nameOf(st);
			let text = `${name} · ${errText || ROBOT_STATE[s] || s}`;
			if (Number.isFinite(bat)) text += ` · ${Math.round(bat)} %`;
			if (working && !exact && v.r.kind !== 'tracker') text += v.hidden ? ' (siehe Karte)' : ' (geschätzt)';
			const dot = bad ? '#FF4D6A' : working ? '#5BE3A0' : '#7EE8F0';
			if (!v.tag) {
				v.tag = label(text, dot);
				this.root.add(v.tag);
			} else v.tag = this.relabel(v.tag, text, dot);
			v.tag.position.set(pos[0], v.y + (v.r.kind === 'tracker' ? 1.6 : 1.0), pos[1]);
		}
	}

	/** Wasserstrahlen der Regner, nasser Rasen, Grillrauch */
	private stepGarden(t: number) {
		for (const sp of this.sprinklers) {
			const wm = sp.wet.material as THREE.MeshBasicMaterial;
			const target = sp.on ? Math.min(0.26, ((Date.now() - sp.since) / 90_000) * 0.26 + 0.06) : Math.max(0, wm.opacity - 0.0008);
			wm.opacity = sp.on ? target : target;
			sp.head.position.y = sp.on ? Math.min(0.08, sp.head.position.y + 0.01) : Math.max(-0.04, sp.head.position.y - 0.01);
			if (!sp.on) continue;
			const arc = Math.min(360, Math.max(10, sp.o.arc));
			// Strahl schwenkt (Vollkreis dreht, Sektor pendelt)
			const ph = t / 1000;
			const a = arc >= 359 ? (ph * 40) % 360 : (Math.sin(ph * 0.6) * 0.5 + 0.5) * arc;
			const pos = sp.spray.geometry.attributes.position as THREE.BufferAttribute;
			const n = pos.count;
			for (let i = 0; i < n; i++) {
				const k = (ph * 0.9 + i / n) % 1;
				const ang = ((a - k * 6) * Math.PI) / 180;
				const r = sp.o.r * k;
				const jitter = Math.sin(i * 12.9) * 0.08 * k;
				pos.setXYZ(i, Math.cos(ang) * r + jitter, 0.1 + 4 * 0.16 * sp.o.r * k * (1 - k) * 0.5, Math.sin(ang) * r + jitter);
			}
			pos.needsUpdate = true;
		}
		for (const gr of this.grills)
			for (const s of gr.smoke) {
				const k0 = (s as unknown as { __k: number }).__k;
				const k = (t / 4200 + k0) % 1;
				const m = s.material as THREE.SpriteMaterial;
				m.opacity = gr.hot ? Math.sin(k * Math.PI) * 0.45 : 0;
				s.position.set(Math.sin(k * 6 + k0 * 9) * 0.15 + k * 0.4, 1.35 + k * 2.2, Math.cos(k * 5 + k0 * 7) * 0.1);
				s.scale.setScalar(0.3 + k * 1.3);
			}
	}

	/** Etage auswählen (null = ganzes Haus); Kamera fliegt hin */
	selectFloor(id: string | null) {
		if (!this.floorViews.length) return;
		const fv = this.floorViews.find((x) => x.f.id === id) ?? null;
		this.selFloor = fv ? fv.f.id : null;
		const from = this.camera.position.clone();
		const fromT = (this.controls?.target ?? this.target).clone();
		if (fv) {
			// Ziel: Etagenmitte nach dem Auseinanderziehen
			const off = this.floorOffset(fv, 1);
			const t1 = fv.center.clone().add(v3(0, off, 0));
			const dir = from.clone().sub(fromT).normalize();
			dir.y = Math.max(0.55, dir.y);
			dir.normalize();
			const b = bbox(fv.f.outline);
			const dist2 = Math.max(b.w, b.d) * 2.1 + 6;
			this.flight = { t0: performance.now(), p0: from, p1: t1.clone().add(dir.multiplyScalar(dist2)), t0v: fromT, t1v: t1 };
		} else this.flight = { t0: performance.now(), p0: from, p1: this.fitPos.clone(), t0v: fromT, t1v: this.fitTarget.clone() };
		this.idleUntil = performance.now() + 30_000;
		this.onFloor?.(this.selFloor);
	}
	/** Gerät unter dem Finger? (nur sichtbare) */
	private pickDevice(e: PointerEvent): boolean {
		const d = this.deviceAt(e);
		if (!d) return false;
		this.idleUntil = performance.now() + 30_000;
		this.onDevice?.(d);
		return true;
	}
	private deviceAt(e: PointerEvent): DeviceHit | null {
		if (!this.devices.length) return null;
		const r = this.canvas.getBoundingClientRect();
		const ray = new THREE.Raycaster();
		ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
		const shown = (o: THREE.Object3D | null) => {
			for (; o; o = o.parent) if (!o.visible) return false;
			return true;
		};
		for (const h of ray.intersectObjects(this.devices.map((d) => d.obj), true)) {
			if (!shown(h.object)) continue;
			let o: THREE.Object3D | null = h.object;
			while (o && !this.devices.some((d) => d.obj === o)) o = o.parent;
			const d = this.devices.find((x) => x.obj === o);
			if (d) return d.hit;
		}
		return null;
	}
	private pick(e: PointerEvent) {
		const r = this.canvas.getBoundingClientRect();
		const ray = new THREE.Raycaster();
		ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
		const hits = ray.intersectObjects(this.floorViews.map((v) => v.g), true);
		for (const h of hits) {
			let o: THREE.Object3D | null = h.object;
			while (o && !this.floorViews.some((v) => v.g === o)) o = o.parent;
			const fv = this.floorViews.find((v) => v.g === o);
			if (fv && !fv.g.visible) continue;
			if (fv && (fv.fade > 0.5 || this.selFloor === null)) return this.selectFloor(this.selFloor === fv.f.id ? null : fv.f.id);
		}
		if (this.selFloor) this.selectFloor(null);
	}
	/** Verschiebung einer Etage nach oben/unten beim Auseinanderziehen */
	private floorOffset(fv: FloorView, e: number): number {
		const gap = 3.2 * e;
		const sel = this.floorViews.find((v) => v.f.id === this.selFloor);
		let off = fv.level * gap;
		if (sel && fv.level > sel.level) off += gap * 0.9; // über der Auswahl mehr Platz
		if (sel && fv.f.id === sel.f.id) off += 0.4 * e; // ausgewählte Etage schwebt leicht
		return off;
	}
	/** Etagen animieren; true = es bewegt sich noch etwas */
	private stepFloors(): boolean {
		if (!this.floorViews.length) return false;
		const tgt = this.controls?.target ?? this.target;
		const d = this.camera.position.distanceTo(tgt);
		const zoomT = this.opts.zoomExplode === false ? 0 : Math.max(0, Math.min(1, (this.fitDist * 0.92 - d) / (this.fitDist * 0.37)));
		const goal = this.selFloor ? 1 : zoomT;
		const before = this.explodeT;
		this.explodeT += (goal - this.explodeT) * 0.12;
		if (Math.abs(goal - this.explodeT) < 0.002) this.explodeT = goal;
		const e = this.explodeT * this.explodeT * (3 - 2 * this.explodeT); // weich
		let moving = Math.abs(before - this.explodeT) > 0.0005;
		const topLevel = Math.max(...this.floorViews.map((v) => v.level));
		const selLevel = this.floorViews.find((v) => v.f.id === this.selFloor)?.level;
		for (const fv of this.floorViews) {
			const off = this.floorOffset(fv, e);
			fv.y += (off - fv.y) * 0.18;
			if (Math.abs(off - fv.y) > 0.002) moving = true;
			fv.g.position.y = fv.y;
			// Wände aufschneiden (Puppenhaus) – nicht in der Zeichen-Ansicht
			const cut = this.opts.mode !== 'linien';
			for (const w of cut ? fv.walls : []) {
				const k = 1 + (Math.min(1, 1.15 / w.h) - 1) * e;
				w.mesh.scale.y = k;
				w.mesh.position.y = w.y + (w.h * k) / 2;
			}
			if (cut) for (const x of fv.hide) x.visible = e < 0.3;
			// gewählte Etage: darüberliegende ganz ausblenden (Blick von oben hinein), darunterliegende nur abblenden
			const fadeGoal = selLevel === undefined || this.selFloor === fv.f.id ? 1 : fv.level > selLevel ? 0 : 0.16;
			fv.fade += (fadeGoal - fv.fade) * 0.15;
			if (Math.abs(fadeGoal - fv.fade) > 0.003) moving = true;
			else fv.fade = fadeGoal;
			fv.g.visible = fv.fade > 0.02;
			for (const m of fv.mats) {
				m.opacity = fv.fade;
				m.depthWrite = fv.fade > 0.6;
			}
			(fv.surface.material as THREE.MeshStandardMaterial).opacity = e * fv.fade;
			(fv.glowLine.material as THREE.LineBasicMaterial).opacity = this.selFloor === fv.f.id ? 0.6 + Math.sin(performance.now() / 400) * 0.3 : 0;
			(fv.tag.material as THREE.SpriteMaterial).opacity = this.opts.floorTags === false ? 0 : e * (this.selFloor && this.selFloor !== fv.f.id ? 0.45 : 1);
			for (const p of fv.pools) {
				const pm = p.material as THREE.MeshBasicMaterial;
				pm.opacity = (pm.userData.base ?? 0) * e * fv.fade;
			}
		}
		// Dach hebt ab und verschwindet
		const top = this.floorViews.find((v) => v.level === topLevel);
		this.roofGroup.position.y = (top?.y ?? 0) + e * 4.5;
		for (const m of this.roofMats) {
			m.opacity = (m.userData.baseOpacity ?? 1) * (1 - e);
			m.depthWrite = e < 0.5;
		}
		this.roofGroup.visible = e < 0.98;
		for (const p of this.pipes) p.visible = e < 0.05;
		if (this.selFloor) moving = true; // pulsierende Kante
		return moving;
	}

	fit(animate = false) {
		const m = this.model;
		if (!m) return;
		const pts: P[] = this.opts.fit === 'grundstueck' && m.plot.length ? m.plot : m.floors.flatMap((f) => f.outline);
		if (!pts.length) return;
		const b = bbox(pts);
		const fl = sortedFloors(m).filter((x) => this.opts.mode !== 'linien' || x.level >= 0);
		const hTop = fl.length ? floorY(m, fl.at(-1)!) + fl.at(-1)!.height + 3 : 3;
		const hBot = fl.length ? Math.min(0, floorY(m, fl[0])) : 0;
		const c = v3(b.x0 + b.w / 2, (hTop + hBot) / 2 - 1, b.z0 + b.d / 2);
		const r = Math.max(b.w, b.d, hTop - hBot) * 0.9 + 2.5;
		// Bleistift-Zeichnung im Widget näher heran (der Hintergrund braucht den Rand für den Horizont)
		const d = (r / Math.tan(((this.camera.fov / 2) * Math.PI) / 180) / Math.min(1, this.camera.aspect * 0.9)) * (this.opts.mode === 'linien' && this.opts.interactive ? 0.68 : 1);
		// Foto-Ansicht flacher, damit Himmel und Horizont zu sehen sind
		const photo = !!this.skyMesh?.parent;
		const eye = this.opts.mode === 'linien';
		const to = eye ? v3(c.x + d * 0.7, c.y + d * 0.16, c.z + d * 0.86) : photo ? v3(c.x + d * 0.72, c.y + d * 0.3, c.z + d * 0.78) : v3(c.x + d * 0.6, c.y + d * 0.58, c.z + d * 0.62);
		if (animate) {
			const from = v3(c.x - d * 0.9, c.y + d * 1.5, c.z + d * 1.3);
			this.camera.position.copy(from);
			this.intro = { t0: performance.now(), from, to };
		} else this.camera.position.copy(to);
		this.camera.lookAt(c);
		if (this.controls) {
			this.controls.target.copy(c);
			this.controls.update();
		}
		this.target.copy(c);
		this.fitDist = to.distanceTo(c);
		this.fitPos.copy(to);
		this.fitTarget.copy(c);
		this.fitted = true;
		this.pinBase();
		if (this.opts.mode === 'linien') bgView.emit(0);
		this.dirty = true;
	}

	/** Linien-Hintergrund: Bild so verschieben, dass der Hausfuß (vorderste Ecke) knapp über der Unterkante steht */
	private pinBase() {
		if (this.opts.mode !== 'linien' || !this.model) return;
		this.camera.clearViewOffset();
		if (this.opts.interactive) return;
		this.camera.updateMatrixWorld();
		const eg = this.model.floors.find((f) => f.level === 0) ?? this.model.floors[0];
		if (!eg?.outline.length) return;
		// tiefster Punkt der Grundlinie im Bild
		let low = Infinity;
		for (const [x, z] of eg.outline) low = Math.min(low, v3(x, 0, z).project(this.camera).y);
		const size = this.renderer.getSize(new THREE.Vector2());
		if (!size.y || !Number.isFinite(low)) return;
		const want = -0.93;
		const dy = ((low - want) / 2) * size.y; // Pixel, um die der Inhalt nach unten muss
		this.camera.setViewOffset(size.x, size.y, 0, -dy, size.x, size.y);
		this.dirty = true;
	}

	private loop(t: number) {
		this.raf = requestAnimationFrame(this.loop);
		const animated =
			this.dots.length > 0 ||
			this.flow.length > 0 ||
			this.robots.length > 0 ||
			this.sprinklers.some((s) => s.on) ||
			this.grills.some((g) => g.hot) ||
			this.garages.some((g) => Math.abs(g.cur - g.goal) > 0.002) ||
			!!this.intro ||
			!!this.flight ||
			this.floorViews.length > 0 ||
			(this.opts.autoRotate && !calm() && t > this.idleUntil) ||
			(this.hq && (this.trees.length > 0 || this.water.length > 0)) ||
			[...this.nodes.values()].some((n) => n.online === false);
		if (!animated && !this.dirty && !this.controls) return;
		const dt = t - this.last;
		if (dt < 33) return; // max. 30 FPS
		this.last = t;
		if (this.flight) {
			const k = Math.min(1, (t - this.flight.t0) / 1100);
			const q = easeOut(k);
			this.camera.position.lerpVectors(this.flight.p0, this.flight.p1, q);
			const tg = new THREE.Vector3().lerpVectors(this.flight.t0v, this.flight.t1v, q);
			this.controls?.target.copy(tg);
			this.target.copy(tg);
			this.camera.lookAt(tg);
			if (k >= 1) this.flight = null;
		} else if (this.intro) {
			const k = Math.min(1, (t - this.intro.t0) / 1600);
			this.camera.position.lerpVectors(this.intro.from, this.intro.to, easeOut(k));
			this.camera.lookAt(this.target);
			if (k >= 1) this.intro = null;
		} else if (this.opts.autoRotate && !calm() && t > this.idleUntil) {
			const p = this.camera.position.clone().sub(this.target);
			p.applyAxisAngle(v3(0, 1, 0), 0.0022);
			this.camera.position.copy(this.target).add(p);
			this.camera.lookAt(this.target);
			if (this.opts.mode === 'linien') {
				// Hausfuß bleibt auf dem Horizont, Bleistift-Horizont im Himmel dreht mit
				this.pinBase();
				const f = this.fitPos.clone().sub(this.fitTarget);
				bgView.emit(Math.atan2(p.x, p.z) - Math.atan2(f.x, f.z));
			}
		}
		for (const d of this.dots) d.mesh.position.lerpVectors(d.a, d.b, (t / 2200 + d.k) % 1);
		for (const gr of this.garages)
			if (Math.abs(gr.cur - gr.goal) > 0.002) {
				// Tor fährt in ~6 s ganz auf oder zu
				gr.cur += Math.sign(gr.goal - gr.cur) * Math.min(Math.abs(gr.goal - gr.cur), dt / 6000);
				this.setGate(gr, gr.cur);
			}
		for (const f of this.flow) {
			const p = this.pvMods[f.arr];
			f.mesh.visible = !!p && p.frac > 0.02;
			const k = (t / (2600 - (p?.frac ?? 0) * 1400) + f.k) % 1;
			f.mesh.position.lerpVectors(f.a, f.b, k);
			f.mesh.position.y += this.roofGroup.position.y * (1 - k);
			(f.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(k * Math.PI);
		}
		for (const n of this.nodes.values()) if (n.online === false) n.halo.scale.setScalar(1.1 + Math.sin(t / 220) * 0.5);
		if (this.hq) {
			for (const tr of this.trees) {
				const ph = (tr as unknown as { __phase: number }).__phase;
				tr.rotation.z = Math.sin(t / 1400 + ph) * 0.025;
				tr.rotation.x = Math.cos(t / 1700 + ph) * 0.02;
			}
			for (const w of this.water) w.emissiveIntensity = 0.25 + Math.sin(t / 700) * 0.12;
		}
		if (this.robots.length) this.stepRobots(t, dt);
		if (this.stepFloors()) this.dirty = true;
		this.stepGarden(t);
		if (this.maps.length && t - this.mapCheck > 15000) {
			this.mapCheck = t;
			this.refreshMaps(t);
		}
		this.controls?.update();
		this.renderer.render(this.scene, this.camera);
		this.dirty = false;
		if (this.onAnchors) this.emitAnchors();
	}

	private emitAnchors() {
		const el = this.renderer.domElement;
		const W = el.clientWidth;
		const H = el.clientHeight;
		if (!W || !H || !this.model) return;
		const p = new THREE.Vector3();
		const proj = (x: number, y: number, z: number): [number, number] => {
			p.set(x, y, z).applyMatrix4(this.root.matrixWorld).project(this.camera);
			return [Math.round(((p.x + 1) / 2) * W * 10) / 10, Math.round(((1 - p.y) / 2) * H * 10) / 10];
		};
		const out: FloorAnchor[] = this.floorViews.map((fv) => {
			const y0 = fv.base + fv.y;
			return {
				id: fv.f.id,
				name: fv.f.name,
				level: fv.level,
				elevation: Math.round(floorY(this.model!, fv.f) * 100) / 100,
				m2: Math.round(area(fv.f.outline) * 10) / 10,
				selected: this.selFloor === fv.f.id,
				base: fv.corners.map(([x, z]) => proj(x, y0, z)),
				mid: fv.corners.map(([x, z]) => proj(x, y0 + fv.h / 2, z)),
				fade: Math.round(fv.fade * 100) / 100
			};
		});
		const key = JSON.stringify(out);
		if (key === this.lastAnchors) return;
		this.lastAnchors = key;
		this.onAnchors?.(out);
	}

	dispose() {
		cancelAnimationFrame(this.raf);
		this.controls?.dispose();
		this.disposeGroup(this.root);
		this.renderer.dispose();
	}
}

const nameOf = (st: HaState | undefined) => String(st?.attributes.friendly_name ?? 'Roboter');
