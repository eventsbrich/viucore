// Netzwerkdiagramm: die Layouts als SVG-Text (Baum, Radial, Etagen 3D, Segmente & Firewall, Rack & WLAN).
// Reine Funktionen – das Widget setzt das Ergebnis per innerHTML in eine <g>-Gruppe (schnell, auch auf dem Fire-Tablet).
import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
import type { NetAnsicht, NetClient, NetModell, NetNode } from '#lib/netzwerk/typen.ts';

export const PAL = {
	neon: { line: '#19d3c5', vio: '#8b5cf6', amb: '#ffb547', gst: '#7aa8ff', mint: '#8ff0c4', red: '#ff4d5e', idle: '#56627e', fill: 'url(#nzCore)', cfill: '#0b1222', floor: 'rgba(25,211,197,.05)', fstroke: 'rgba(25,211,197,.38)', wall: 'rgba(25,211,197,.10)', zone: 'rgba(255,255,255,.025)', card: 'rgba(255,255,255,.04)', glow: 1 },
	graphit: { line: '#7fb8b2', vio: '#a49ad6', amb: '#d9b26a', gst: '#8fa9d6', mint: '#9fd8bf', red: '#e5606c', idle: '#4a5160', fill: '#1c2027', cfill: '#16191f', floor: 'rgba(255,255,255,.03)', fstroke: 'rgba(255,255,255,.2)', wall: 'rgba(255,255,255,.06)', zone: 'rgba(255,255,255,.02)', card: 'rgba(255,255,255,.03)', glow: 0 },
	aurora: { line: '#3ee6a8', vio: '#d066ff', amb: '#ffd166', gst: '#5cc8ff', mint: '#a7ffdc', red: '#ff5c7a', idle: '#355656', fill: 'url(#nzCore2)', cfill: '#081517', floor: 'rgba(62,230,168,.05)', fstroke: 'rgba(62,230,168,.36)', wall: 'rgba(62,230,168,.10)', zone: 'rgba(62,230,168,.03)', card: 'rgba(255,255,255,.04)', glow: 1 },
	hell: { line: '#0f9a8f', vio: '#6b4fd8', amb: '#d98a12', gst: '#3d73d9', mint: '#11a36b', red: '#e0364a', idle: '#b5bfcf', fill: '#ffffff', cfill: '#ffffff', floor: 'rgba(255,255,255,.75)', fstroke: 'rgba(28,37,54,.28)', wall: 'rgba(28,37,54,.08)', zone: 'rgba(255,255,255,.6)', card: '#ffffff', glow: 0 },
	papier: { line: '#2f6f6a', vio: '#5b4b9a', amb: '#b7791f', gst: '#3b6ea8', mint: '#2f855a', red: '#c53030', idle: '#c9c2b4', fill: '#fffdf8', cfill: '#fffdf8', floor: 'rgba(255,253,248,.85)', fstroke: 'rgba(60,50,40,.35)', wall: 'rgba(60,50,40,.07)', zone: 'rgba(255,253,248,.7)', card: '#fffdf8', glow: 0 }
};
export type Pal = (typeof PAL)['neon'];
export type Farbe = 'line' | 'vio' | 'amb' | 'gst' | 'mint' | 'red' | 'idle';

export const ICON: Record<string, string> = {
	sat: 'M-8 6l16-12M-4-2l6 6M2-8l8 8M-10 10h6',
	globe: 'M-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M-9 0h18M0-9c4 4 4 14 0 18M0-9c-4 4-4 14 0 18',
	gw: 'M-14-6h28v12h-28zM-9 0h.1M-4 0h.1M3 0h8',
	sw: 'M-11-5h22v10h-22zM-7 0h.1M-3 0h.1M1 0h.1M5 0h.1',
	ap: 'M-8 2a11 11 0 0 1 16 0M-4 6a5 5 0 0 1 8 0M0 10h.1M-12-2a17 17 0 0 1 24 0',
	ha: 'M-9 2l9-8l9 8M-6 0v8h12v-8',
	pi: 'M-7-7h14v14h-14zM-3-3h6v6h-6',
	shield: 'M0-12l10 4v6c0 7-4 11-10 14c-6-3-10-7-10-14v-6zM-4 0l3 3l5-6',
	phone: 'M-3-6h6v12h-6zM-1 4h2',
	laptop: 'M-5-4h10v7h-10zM-7 5h14',
	tablet: 'M-5-6h10v12h-10zM-1 4h2',
	tv: 'M-6-4h12v8h-12zM-3 6h6',
	bulb: 'M-3 2a4 4 0 1 1 6 0v2h-6zM-2 6h4',
	plug: 'M-3-5v3M3-5v3M-5-2h10v2a5 5 0 0 1-10 0z',
	cam: 'M-6-3h8v6h-8zM2-1l4-2v6l-4-2',
	speaker: 'M-4-6h8v12h-8zM-2 2a2 2 0 1 0 4 0a2 2 0 1 0-4 0M0-3h.1',
	robot: 'M-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M-3-1h6',
	printer: 'M-5-1h10v6h-10zM-3-6h6v5M-3 3h6',
	pc: 'M-5-5h10v7h-10zM0 2v3M-3 5h6',
	thermo: 'M-1 2v-7a1 1 0 0 1 2 0v7a2.5 2.5 0 1 1-2 0',
	mower: 'M-6 2h12l-2-5h-6zM-4 4a1.5 1.5 0 1 0 .1 0M4 4a1.5 1.5 0 1 0 .1 0',
	nas: 'M-5-6h10v12h-10zM-5 0h10M-2-3h.1M-2 3h.1',
	bolt: 'M1-6l-5 7h4l-1 5l5-7h-4z'
};
export const TYN: Record<string, string> = { phone: 'Handy', laptop: 'Laptop', tablet: 'Tablet', tv: 'Fernseher', bulb: 'Lampe', plug: 'Steckdose', cam: 'Kamera', speaker: 'Lautsprecher', robot: 'Saugroboter', printer: 'Drucker', pc: 'PC', thermo: 'Sensor', mower: 'Mähroboter', nas: 'NAS' };

export type Sel = { k: 'n'; id: string } | { k: 'c'; id: string } | { k: 'r'; i: number } | { k: 'z'; z: string } | { k: 'p'; d: string; i: number };
export type Pt = [number, number];
export interface Lnk {
	pts: Pt[];
	act: boolean;
	g: number;
	col?: Farbe | null;
}
export interface Szene {
	svg: string;
	links: Lnk[];
	pos: Record<string, Pt>;
	cpos: Record<string, Pt>;
	cl: boolean;
	h: number;
}
export interface Ctx {
	m: NetModell;
	S: NetAnsicht;
	p: Pal;
	sel: Sel;
	zsel: string | null;
	ang: number;
	tt: number;
	floor: string;
}

// ---------- Hilfen ----------
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const f1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '0');
const lin = (A: Pt, B: Pt, n = 14): Pt[] => Array.from({ length: n + 1 }, (_, i) => [A[0] + ((B[0] - A[0]) * i) / n, A[1] + ((B[1] - A[1]) * i) / n]);
const quad = (A: Pt, C: Pt, B: Pt, n = 22): Pt[] =>
	Array.from({ length: n + 1 }, (_, i) => {
		const t = i / n,
			u = 1 - t;
		return [u * u * A[0] + 2 * u * t * C[0] + t * t * B[0], u * u * A[1] + 2 * u * t * C[1] + t * t * B[1]];
	});
const curve = (A: Pt, B: Pt, mesh?: boolean): Pt[] => {
	if (mesh) return quad(A, [A[0] + 90, B[1] + 40], B);
	const o: Pt[] = [];
	for (let i = 0; i <= 24; i++) {
		const t = i / 24,
			u = 1 - t,
			m = (A[0] + B[0]) / 2;
		o.push([u * u * u * A[0] + 3 * u * t * (u + t) * m + t * t * t * B[0], u * u * u * A[1] + 3 * u * u * t * A[1] + 3 * u * t * t * B[1] + t * t * t * B[1]]);
	}
	return o;
};
export const at = (p: Pt[], t: number): Pt => {
	const f = t * (p.length - 1),
		i = Math.min(p.length - 2, Math.floor(f)),
		r = f - i;
	return [p[i][0] + (p[i + 1][0] - p[i][0]) * r, p[i][1] + (p[i + 1][1] - p[i][1]) * r];
};
export const dp = (p: Pt[]) => 'M' + p.map((q) => f1(q[0]) + ',' + f1(q[1])).join('L');
const ico = (ic: string, x: number, y: number, sc: number, col: string, op = 1, w = 1.7) =>
	`<path transform="translate(${f1(x)},${f1(y)}) scale(${sc})" d="${ICON[ic] ?? ICON.pi}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`;
const kurz = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
export const zahl = (v: number, d = 0) => v.toLocaleString(gebiet(), { maximumFractionDigits: d });

/** Farbe einer Zone: Gäste blau, sonst der Reihe nach */
export function zoneFarbe(m: NetModell): (z: string) => Farbe {
	const cyc: Farbe[] = ['line', 'amb', 'vio', 'mint', 'gst'];
	const map = new Map<string, Farbe>();
	let i = 0;
	for (const z of m.zones) map.set(z.id, z.isolated ? 'gst' : cyc[i++ % cyc.length]);
	return (z) => map.get(z) ?? 'line';
}
export const nodeIcon = (n: NetNode) => (n.kind === 'wan' ? (/starlink|sat/i.test(n.name) ? 'sat' : 'globe') : n.kind === 'dev' ? (/home ?assistant|hass/i.test(n.name) ? 'ha' : 'pi') : n.kind);
const nodeR = (n: NetNode) => ({ wan: 30, gw: 44, sw: 30, ap: 26, dev: 20 })[n.kind];
export function nodeFarbe(c: Ctx, n: NetNode): string {
	const p = c.p;
	if (n.kind === 'wan') return !n.online ? p.red : n.standby ? p.idle : p.mint;
	if (!n.online) return p.red;
	if (n.zone) return p[zoneFarbe(c.m)(n.zone)];
	return n.kind === 'gw' ? p.vio : p.line;
}
export const sichtbar = (S: NetAnsicht, c: NetClient) => !S.hidden.includes(c.zone) && S.clients !== 'keine' && (S.clients !== 'aktiv' || c.active);

function nodeSvg(c: Ctx, n: NetNode, x: number, y: number, sc: number, sub = true) {
	const p = c.p,
		r = nodeR(n) * sc,
		down = !n.online,
		s = c.sel.k === 'n' && c.sel.id === n.id,
		col = nodeFarbe(c, n);
	return `<g class="nz-node${down ? ' nz-down' : ''}" data-n="${esc(n.id)}"><circle class="nz-halo" cx="${f1(x)}" cy="${f1(y)}" r="${f1(r + 6)}" fill="none" stroke="${col}" stroke-opacity="${s ? 0.9 : 0.35}" stroke-width="${s ? 3 : 2}"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${p.fill}" stroke="${col}" stroke-width="1.6"/>${ico(nodeIcon(n), x, y, (r > 40 ? 1.3 : r > 25 ? 1 : 0.8) * Math.max(sc, 0.8), col)}<text class="nz-lbl" x="${f1(x)}" y="${f1(y + r + 20)}" text-anchor="middle">${esc(kurz(n.name, 24))}</text>${sub ? `<text class="nz-lbl2" x="${f1(x)}" y="${f1(y + r + 36)}" text-anchor="middle">${esc(kurz(tr(n.sub), 28))}</text>` : ''}</g>`;
}
function cliSvg(c: Ctx, cl: NetClient, x: number, y: number, r: number, lab: number | 'u' | 0, max = 16) {
	const p = c.p,
		col = p[zoneFarbe(c.m)(cl.zone)],
		s = c.sel.k === 'c' && c.sel.id === cl.id;
	let h = `<g class="nz-node" data-c="${esc(cl.id)}"><circle cx="${f1(x)}" cy="${f1(y)}" r="${r + (s ? 3 : 0)}" fill="${p.cfill}" stroke="${col}" stroke-opacity="${cl.active ? 1 : 0.55}" stroke-width="${s ? 2.8 : 1.6}"/>${ico(cl.type, x, y, r / 11, col, cl.active ? 1 : 0.6, 1.5)}`;
	if (lab && c.S.labels === 'namen') {
		const nm = kurz(cl.name, lab === 'u' ? 12 : max);
		h +=
			lab === 'u'
				? `<text class="nz-cn" x="${f1(x)}" y="${f1(y + r + 14)}" text-anchor="middle">${esc(nm)}</text>`
				: `<text class="nz-cn" x="${f1(x + lab * (r + 5))}" y="${f1(y + 4)}" text-anchor="${lab < 0 ? 'end' : 'start'}">${esc(nm)}</text>`;
	}
	return h + '</g>';
}
const mehr = (x: number, y: number, n: number, anchor = 'start') => (n > 0 ? `<text class="nz-cn" x="${f1(x)}" y="${f1(y)}" text-anchor="${anchor}">+${n}</text>` : '');

// ---------- Baumstruktur ----------
interface Baum {
	gw: NetNode | undefined;
	wans: NetNode[];
	roots: NetNode[];
	kids: Map<string, NetNode[]>;
	depth: Map<string, number>;
	byId: Map<string, NetNode>;
	cbp: Map<string, NetClient[]>;
	maxD: number;
}
export function baum(c: Ctx): Baum {
	const nodes = c.m.nodes;
	const byId = new Map(nodes.map((n) => [n.id, n]));
	const gw = nodes.find((n) => n.kind === 'gw');
	const wans = nodes.filter((n) => n.kind === 'wan');
	const rest = nodes.filter((n) => n.kind !== 'wan' && n !== gw);
	const kids = new Map<string, NetNode[]>();
	const depth = new Map<string, number>();
	const roots: NetNode[] = gw ? [gw] : [];
	const push = (p: string, n: NetNode) => (kids.get(p) ?? kids.set(p, []).get(p)!).push(n);
	// erreichbare Knoten von der Wurzel aus (schützt vor Kreisen und fehlenden Eltern)
	const ok = new Set<string>(gw ? [gw.id] : []);
	let changed = true;
	while (changed) {
		changed = false;
		for (const n of rest)
			if (!ok.has(n.id) && ok.has(n.parent)) {
				ok.add(n.id);
				push(n.parent, n);
				changed = true;
			}
	}
	for (const n of rest)
		if (!ok.has(n.id)) {
			if (gw) push(gw.id, n);
			else roots.push(n);
			ok.add(n.id);
		}
	const walk = (n: NetNode, d: number) => {
		depth.set(n.id, d);
		for (const k of kids.get(n.id) ?? []) walk(k, d + 1);
	};
	roots.forEach((r) => walk(r, 1));
	const cbp = new Map<string, NetClient[]>();
	const fallback = gw?.id ?? roots[0]?.id ?? '';
	for (const cl of c.m.clients) {
		if (!sichtbar(c.S, cl)) continue;
		const p = byId.has(cl.parent) && byId.get(cl.parent)!.kind !== 'wan' ? cl.parent : fallback;
		(cbp.get(p) ?? cbp.set(p, []).get(p)!).push(cl);
	}
	return { gw, wans, roots, kids, depth, byId, cbp, maxD: Math.max(1, ...depth.values()) };
}
function linksVon(c: Ctx, T: Baum, pos: Record<string, Pt>, form: (a: Pt, b: Pt, mesh?: boolean) => Pt[]): (Lnk & { a: string; f: string; down: boolean })[] {
	const out: (Lnk & { a: string; f: string; down: boolean })[] = [];
	for (const w of T.wans) {
		if (!T.gw || !pos[w.id] || !pos[T.gw.id]) continue;
		const aktiv = T.gw.parent === w.id;
		out.push({ pts: form(pos[w.id], pos[T.gw.id]), act: aktiv && w.online, g: w.speed / 1000, a: w.id, f: aktiv ? '' : 'stby', down: !w.online });
	}
	for (const [pid, ks] of T.kids)
		for (const k of ks) {
			if (!pos[pid] || !pos[k.id]) continue;
			out.push({ pts: form(pos[pid], pos[k.id], k.mesh), act: k.online && (T.byId.get(pid)?.online ?? true), g: k.speed / 1000, a: pid, f: k.mesh ? 'mesh' : '', col: k.mesh ? 'amb' : null, down: !k.online });
		}
	return out;
}
function linkSvg(c: Ctx, links: ReturnType<typeof linksVon>, glow: boolean, flat = true) {
	const p = c.p;
	let h = '';
	for (const l of links) {
		const col = l.down ? p.red : l.act ? p.line : p.idle,
			w = l.g >= 2.4 ? 3 : l.g >= 1 ? 2 : 1.6;
		if (flat && glow && l.act) h += `<path d="${dp(l.pts)}" fill="none" stroke="${col}" stroke-opacity=".22" stroke-width="${w + 5}" filter="url(#nzGl)"/>`;
		h += `<path d="${dp(l.pts)}" fill="none" stroke="${col}" stroke-opacity="${l.act ? 0.85 : 0.55}" stroke-width="${flat ? w : l.g >= 2.4 ? 2.6 : 1.6}" ${l.f === 'mesh' || !l.act ? 'stroke-dasharray="6 7"' : ''}/>`;
	}
	return h;
}

// ---------- Baum & Radial ----------
const CAP = 14;
export function sceneFlat(c: Ctx): Szene {
	const p = c.p,
		glow = !!p.glow && c.S.fx !== 'aus',
		T = baum(c),
		pos: Record<string, Pt> = {},
		cpos: Record<string, Pt> = {},
		side: Record<string, number> = {};
	let h = '';
	const radial = c.S.layout === 'radial';
	const own = (id: string) => T.cbp.get(id) ?? [];
	const hasKids = (id: string) => (T.kids.get(id)?.length ?? 0) > 0;
	const extra: string[] = [];
	if (!radial) {
		// Spalten nach Tiefe, Höhe nach Bedarf (Clients je zwei Spalten)
		const colX = (d: number) => (T.maxD <= 3 ? [70, 250, 450, 640][d] : 250 + ((d - 1) * 390) / (T.maxD - 1));
		const slot = (k: number) => Math.max(84, Math.ceil(Math.min(CAP, k) / 2) * 27 + 10);
		const W = new Map<string, number>();
		const wt = (n: NetNode): number => {
			const ks = T.kids.get(n.id) ?? [];
			const v = ks.length ? ks.reduce((s, k) => s + wt(k), 0) + (own(n.id).length ? slot(own(n.id).length) : 0) : slot(own(n.id).length);
			W.set(n.id, v);
			return v;
		};
		const total = T.roots.reduce((s, r) => s + wt(r), 0) || 1;
		const sc = Math.min(1, 650 / total);
		let y = 30 + (650 - total * sc) / 2;
		const place = (n: NetNode) => {
			const d = T.depth.get(n.id) ?? 1;
			const y0 = y;
			const cl = own(n.id);
			const ks = T.kids.get(n.id) ?? [];
			if (ks.length) {
				for (const k of ks) place(k);
				if (cl.length) {
					// eigene Clients eines Verteilers: als Gruppe in der nächsten Spalte
					const hh = slot(cl.length) * sc;
					const x0 = colX(Math.min(d + 1, 3)) - 30;
					cl.slice(0, CAP).forEach((ci, j) => {
						cpos[ci.id] = [x0 + (j % 2) * 122, y + 18 * sc + Math.floor(j / 2) * 27 * sc];
						side[ci.id] = 1;
					});
					extra.push(mehr(x0 + 244, y + 22 * sc, cl.length - CAP));
					y += hh;
				}
			} else {
				y += (W.get(n.id) ?? 64) * sc;
			}
			pos[n.id] = [colX(d), ks.length ? (y0 + y) / 2 : (y0 + y) / 2];
			if (!ks.length) {
				const q = pos[n.id],
					sh = cl.slice(0, CAP),
					rows = Math.ceil(sh.length / 2);
				sh.forEach((ci, j) => {
					cpos[ci.id] = [q[0] + 80 + (j % 2) * 122, q[1] + (Math.floor(j / 2) - (rows - 1) / 2) * 27 * sc];
					side[ci.id] = 1;
				});
				extra.push(mehr(q[0] + 80, q[1] + ((rows + 1) / 2) * 27 * sc + 4, cl.length - CAP));
			}
		};
		T.roots.forEach(place);
		const gy = T.gw && pos[T.gw.id] ? pos[T.gw.id][1] : 352;
		T.wans.forEach((w, i) => (pos[w.id] = [70, Math.min(640, Math.max(60, gy + (i - (T.wans.length - 1) / 2) * 230))]));
	} else {
		const cx = 470,
			cy = 342,
			pol = (a: number, r: number): Pt => [cx + Math.cos((a * Math.PI) / 180) * r, cy + Math.sin((a * Math.PI) / 180) * r];
		const ringR = (d: number) => (d <= 1 ? 0 : T.maxD <= 2 ? 170 : 140 + ((d - 2) * 82) / (T.maxD - 2));
		const step = 7;
		const wt = (n: NetNode): number => {
			const ks = T.kids.get(n.id) ?? [];
			const k = Math.min(CAP * 2, own(n.id).length);
			return ks.length ? ks.reduce((s, q) => s + wt(q), 0) + (k ? Math.max(12, k * step) : 0) : Math.max(28, k * step);
		};
		const tops = T.roots.length === 1 && T.gw ? (T.kids.get(T.gw.id) ?? []) : T.roots;
		const total = tops.reduce((s, r) => s + wt(r), 0) + (T.roots.length === 1 && T.gw && own(T.gw.id).length ? Math.max(12, Math.min(CAP * 2, own(T.gw.id).length) * step) : 0) || 1;
		const k = Math.min(1.6, 300 / total);
		let a = -150 + (300 - total * k) / 2;
		const place = (n: NetNode, d: number) => {
			const a0 = a;
			const ks = T.kids.get(n.id) ?? [];
			const cl = own(n.id).slice(0, CAP * 2);
			if (ks.length) {
				for (const q of ks) place(q, d + 1);
				if (cl.length) {
					const w = Math.max(12, cl.length * step) * k;
					cl.forEach((ci, j) => {
						const aa = a + ((j + 0.5) / cl.length) * w;
						cpos[ci.id] = pol(aa, ringR(d + 1) + (j % 2 ? 14 : -14));
						side[ci.id] = Math.cos((aa * Math.PI) / 180) < -0.2 ? -1 : 1;
					});
					a += w;
				}
			} else {
				const w = Math.max(28, cl.length * step) * k;
				cl.forEach((ci, j) => {
					const aa = a + ((j + 0.5) / Math.max(1, cl.length)) * w;
					cpos[ci.id] = pol(aa, ringR(d) + 60 + (j % 2) * 28);
					side[ci.id] = Math.cos((aa * Math.PI) / 180) < -0.2 ? -1 : 1;
				});
				a += w;
			}
			pos[n.id] = pol((a0 + a) / 2, ringR(d));
		};
		if (T.roots.length === 1 && T.gw) {
			for (const q of tops) place(q, 2);
			const cl = own(T.gw.id).slice(0, CAP * 2);
			if (cl.length) {
				const w = Math.max(12, cl.length * step) * k;
				cl.forEach((ci, j) => {
					const aa = a + ((j + 0.5) / cl.length) * w;
					cpos[ci.id] = pol(aa, 110 + (j % 2) * 26);
					side[ci.id] = Math.cos((aa * Math.PI) / 180) < -0.2 ? -1 : 1;
				});
			}
			pos[T.gw.id] = [cx, cy];
		} else T.roots.forEach((r) => place(r, 2));
		T.wans.forEach((w, i) => (pos[w.id] = pol(180 + (i - (T.wans.length - 1) / 2) * 30, 280)));
	}
	const links = linksVon(c, T, pos, radial ? (A, B) => lin(A, B) : curve);
	h += linkSvg(c, links, glow);
	for (const [pid, cls] of T.cbp)
		for (const cl of cls) {
			if (!cpos[cl.id] || !pos[pid]) continue;
			h += `<line x1="${f1(pos[pid][0])}" y1="${f1(pos[pid][1])}" x2="${f1(cpos[cl.id][0])}" y2="${f1(cpos[cl.id][1])}" stroke="${p[zoneFarbe(c.m)(cl.zone)]}" stroke-opacity="${cl.active ? 0.28 : 0.12}"/>`;
		}
	for (const cls of T.cbp.values()) for (const cl of cls) if (cpos[cl.id]) h += cliSvg(c, cl, cpos[cl.id][0], cpos[cl.id][1], 11, side[cl.id] ?? 1, radial ? 16 : 14);
	h += extra.join('');
	for (const n of c.m.nodes) if (pos[n.id]) h += nodeSvg(c, n, pos[n.id][0], pos[n.id][1], radial && n.kind !== 'gw' ? 0.85 : 1);
	// Partikel zu Clients: Elternposition merken
	const cp: Record<string, Pt> = {};
	for (const [pid, cls] of T.cbp) for (const cl of cls) if (cpos[cl.id] && pos[pid]) cp[cl.id] = cpos[cl.id];
	return { svg: h, links: links.map(({ pts, act, g, col }) => ({ pts, act, g, col })), pos, cpos: cp, cl: true, h: 704 };
}

// ---------- Etagen 3D ----------
const CAM = { iso: { ty: 0.35, kz: 30, k: 32 }, steil: { ty: 0.55, kz: 22, k: 27 }, flach: { ty: 0.22, kz: 34, k: 34 } };
export function sceneEtagen(c: Ctx): Szene {
	const p = c.p,
		T = baum(c),
		pos: Record<string, Pt> = {},
		cpos: Record<string, Pt> = {};
	let et = c.m.etagen;
	// ohne Haus-Editor: eine Etage, Geräte im Kreis
	if (!et.length) {
		const devs = c.m.nodes.filter((n) => n.kind !== 'wan');
		const at: Record<string, [number, number]> = {};
		devs.forEach((n, i) => (at[n.id] = n.kind === 'gw' ? [6, 4.5] : [6 + Math.cos((i / Math.max(1, devs.length - 1)) * 6.283) * 4, 4.5 + Math.sin((i / Math.max(1, devs.length - 1)) * 6.283) * 3]));
		et = [{ name: tr('Netzwerk'), level: 0, outline: [[0, 0], [12, 0], [12, 9], [0, 9]], walls: [], rooms: [], at }];
	}
	// Mittelpunkt und Maßstab (drehungsunabhängig)
	const allP: [number, number][] = [];
	for (const e of et) allP.push(...e.outline, ...Object.values(e.at));
	const xs = allP.map((q) => q[0]),
		ys = allP.map((q) => q[1]);
	const mx = (Math.min(...xs) + Math.max(...xs)) / 2,
		my = (Math.min(...ys) + Math.max(...ys)) / 2;
	const R = Math.max(4, ...allP.map((q) => Math.hypot(q[0] - mx, q[1] - my)));
	const cam = CAM[c.S.cam];
	const nf = et.length;
	const hz = (nf - 1) * 3 * c.S.exp;
	const k = Math.min(cam.k, 860 / (2 * R * Math.SQRT2 * 0.866), 600 / (2 * R * Math.SQRT2 * cam.ty + (hz * cam.kz) / cam.k));
	const kz = (cam.kz * k) / cam.k;
	const cy = 352 + (hz * kz) / 2 + 10;
	const co = Math.cos(c.ang),
		si = Math.sin(c.ang);
	const proj = (x: number, y: number, fl: number, dz = 0): Pt => {
		const zf = fl * 3 * c.S.exp + dz,
			dx = x - mx,
			dy = y - my,
			rx = dx * co - dy * si,
			ry = dx * si + dy * co;
		return [450 + (rx - ry) * k * 0.866, cy + (rx + ry) * k * cam.ty - zf * kz];
	};
	const circ = (x: number, y: number, f: number, rr: number) => dp(Array.from({ length: 33 }, (_, i) => proj(x + Math.cos((i / 32) * 6.283) * rr, y + Math.sin((i / 32) * 6.283) * rr, f, 0.02))) + 'Z';
	// Etage je Gerät
	const fOf = new Map<string, number>();
	const p3 = new Map<string, [number, number, number]>();
	et.forEach((e, f) => {
		for (const [id, q] of Object.entries(e.at)) {
			fOf.set(id, f);
			p3.set(id, [q[0], q[1], f]);
		}
	});
	// nicht platzierte Geräte: Etage des Elternteils, kleiner Kreis um den Mittelpunkt
	let miss = 0;
	for (const n of c.m.nodes) {
		if (p3.has(n.id)) continue;
		if (n.kind === 'wan') {
			const f = nf - 1,
				i = T.wans.indexOf(n);
			p3.set(n.id, i === 0 ? [mx + R * 0.5, my - R * 0.3, f + 0.25] : [mx - R * 1.05, my - R * 0.5 + i, 0]);
			fOf.set(n.id, i === 0 ? f : 0);
			continue;
		}
		const pf = fOf.get(n.parent) ?? 0;
		const a = miss++ * 1.3;
		p3.set(n.id, [mx + Math.cos(a) * R * 0.45, my + Math.sin(a) * R * 0.35, pf]);
		fOf.set(n.id, pf);
	}
	for (const n of c.m.nodes) {
		const q = p3.get(n.id)!;
		pos[n.id] = proj(q[0], q[1], q[2]);
	}
	const links = linksVon(c, T, pos, (A, B) => lin(A, B));
	const fop = (f: number) => (c.floor === 'alle' || +c.floor === f ? 1 : 0.13);
	let h = linkSvg(c, links, false, false);
	et.forEach((e, f) => {
		h += `<g opacity="${fop(f)}">`;
		h += `<path d="${dp(e.outline.map((q) => proj(q[0], q[1], f)))}Z" fill="${p.floor}" stroke="${p.fstroke}" stroke-width="1.4"/>`;
		// Außenwände (niedrig), Innenwände, Räume
		const ring = e.outline;
		for (let i = 0; i < ring.length; i++) {
			const a = ring[i],
				b = ring[(i + 1) % ring.length];
			h += `<path d="${dp([proj(a[0], a[1], f), proj(b[0], b[1], f), proj(b[0], b[1], f, 0.55), proj(a[0], a[1], f, 0.55)])}Z" fill="${p.wall}" stroke="${p.fstroke}" stroke-opacity=".5" stroke-width=".8"/>`;
		}
		for (const [a, b] of e.walls) h += `<path d="${dp([proj(a[0], a[1], f), proj(b[0], b[1], f), proj(b[0], b[1], f, 0.45), proj(a[0], a[1], f, 0.45)])}Z" fill="${p.wall}" stroke="${p.fstroke}" stroke-opacity=".4" stroke-width=".7"/>`;
		for (const r of e.rooms) {
			const cs: [number, number][] = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.d], [r.x, r.y + r.d]];
			for (let i = 0; i < 4; i++) {
				const a = cs[i],
					b = cs[(i + 1) % 4];
				h += `<path d="${dp([proj(a[0], a[1], f), proj(b[0], b[1], f), proj(b[0], b[1], f, 0.55), proj(a[0], a[1], f, 0.55)])}Z" fill="${p.wall}" stroke="${p.fstroke}" stroke-opacity=".5" stroke-width=".8"/>`;
			}
			if (c.S.rl) {
				const q = proj(r.x + r.w / 2, r.y + r.d / 2, f);
				h += `<text class="nz-cn" x="${f1(q[0])}" y="${f1(q[1] + 18)}" text-anchor="middle" opacity=".75">${esc(tr(r.name))}</text>`;
			}
		}
		// Beschriftung an der Ecke, die gerade am weitesten links liegt
		const lp = e.outline.map((q) => proj(q[0], q[1], f)).reduce((m, q) => (q[0] < m[0] ? q : m));
		h += `<text class="nz-fl" x="${f1(lp[0] - 10)}" y="${f1(lp[1] + 4)}" text-anchor="end">${esc(tr(e.name))}</text>`;
		if (c.S.cov)
			for (const n of c.m.nodes) {
				if (n.kind !== 'ap' || fOf.get(n.id) !== f) continue;
				const q = p3.get(n.id)!;
				for (const [rr, op] of [[5.5, 0.08], [3.4, 0.09]]) h += `<path d="${circ(q[0], q[1], f, rr)}" fill="${p.line}" fill-opacity="${op}" stroke="${p.line}" stroke-opacity=".28"/>`;
				if (c.S.fx === 'lebendig') {
					const rr = 1 + ((c.tt * 0.5) % 1) * 5;
					h += `<path d="${circ(q[0], q[1], f, rr)}" fill="none" stroke="${p.line}" stroke-opacity="${f1((1 - (rr - 1) / 5) * 0.7)}" stroke-width="1.5"/>`;
				}
			}
		for (const [pid, cls] of T.cbp) {
			if (fOf.get(pid) !== f) continue;
			const pp = p3.get(pid)!;
			cls.slice(0, 24).forEach((cl, j) => {
				const own = e.at[cl.id];
				const a = (j / Math.min(24, cls.length)) * 6.283 + 0.4,
					rr = 1.3 + (j % 3) * 0.6;
				const q = own ? proj(own[0], own[1], f) : proj(pp[0] + Math.cos(a) * rr, pp[1] + Math.sin(a) * rr, f);
				cpos[cl.id] = q;
				h += `<line x1="${f1(pos[pid][0])}" y1="${f1(pos[pid][1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" stroke="${p[zoneFarbe(c.m)(cl.zone)]}" stroke-opacity="${cl.active ? 0.3 : 0.12}"/>` + cliSvg(c, cl, q[0], q[1], 10, c.floor !== 'alle' ? 1 : 0);
			});
		}
		c.m.nodes
			.filter((n) => fOf.get(n.id) === f)
			.sort((a, b) => pos[a.id][1] - pos[b.id][1])
			.forEach((n) => (h += nodeSvg(c, n, pos[n.id][0], pos[n.id][1], n.kind === 'gw' ? 0.62 : 0.55, false)));
		h += '</g>';
	});
	return { svg: h, links: links.map(({ pts, act, g, col }) => ({ pts, act, g, col })), pos, cpos, cl: true, h: 704 };
}

// ---------- Segmente & Firewall ----------
type Box = { x: number; y: number; w: number; h: number };
export function zonenBoxen(n: number): { fw: Pt; boxes: Box[]; wan: Box } {
	const wan = { x: 16, y: 262, w: 142, h: 180 };
	const rows = Math.max(1, Math.ceil(n / 2));
	if (rows <= 2) {
		const ys = rows === 1 ? [226] : [12, 440];
		const boxes: Box[] = [];
		for (let i = 0; i < n; i++) boxes.push({ x: i % 2 ? 590 : 180, y: ys[Math.floor(i / 2)], w: i % 2 ? 334 : 320, h: 252 });
		if (n === 1) boxes[0] = { x: 180, y: 226, w: 320, h: 252 };
		return { fw: [545, 352], boxes, wan };
	}
	const gap = 14,
		hh = (680 - (rows - 1) * gap) / rows;
	const boxes: Box[] = [];
	for (let i = 0; i < n; i++) boxes.push({ x: i % 2 ? 610 : 180, y: 12 + Math.floor(i / 2) * (hh + gap), w: i % 2 ? 314 : 300, h: hh });
	return { fw: [545, 352], boxes, wan };
}
export function sceneSeg(c: Ctx): Szene {
	const p = c.p,
		glow = !!p.glow && c.S.fx !== 'aus',
		links: Lnk[] = [],
		cpos: Record<string, Pt> = {},
		zf = zoneFarbe(c.m);
	const zs = c.m.zones.filter((z) => !c.S.hidden.includes(z.id));
	const { fw: FW, boxes, wan } = zonenBoxen(zs.length);
	const Z: Record<string, Box> = { wan };
	zs.forEach((z, i) => (Z[z.id] = boxes[i]));
	const anchor = (b: Box): Pt => {
		const cx = b.x + b.w / 2,
			cy = b.y + b.h / 2,
			dx = FW[0] - cx,
			dy = FW[1] - cy,
			t = Math.min(Math.abs(b.w / 2 / (dx || 1e-6)), Math.abs(b.h / 2 / (dy || 1e-6)));
		return [cx + dx * t, cy + dy * t];
	};
	const rcol = (a: string) => (a === 'allow' ? p.mint : a === 'limit' ? p.amb : p.red);
	const pair: Record<string, number> = {};
	// Client gewählt: nur die Flüsse seines Netzes zeigen, die erlaubt oder eingeschränkt sind (keine blockierten, keine fremden)
	const cs = c.sel,
		cz = cs.k === 'c' ? c.m.clients.find((q) => q.id === cs.id)?.zone : undefined;
	let h = '',
		rh = '';
	c.m.rules.forEach((r, i) => {
		const { from: a, to: b, action: act } = r;
		if (cz && ((a !== cz && b !== cz) || act === 'block')) return;
		if (c.S.rules === 'aus' || (c.S.rules === 'block' && act !== 'block') || (b === 'wan' && !c.S.wanr)) return;
		if (!Z[a] || !Z[b] || a === 'wan') return;
		const A = anchor(Z[a]),
			B = anchor(Z[b]),
			key = [a, b].sort().join();
		pair[key] = (pair[key] || 0) + 1;
		const off = (pair[key] === 1 ? -1 : 1) * 18 * Math.ceil(pair[key] / 2),
			dx = B[0] - A[0],
			dy = B[1] - A[1],
			ln = Math.hypot(dx, dy) || 1;
		const C: Pt = [FW[0] + (-dy / ln) * off, FW[1] + (dx / ln) * off];
		let pts = quad(A, C, B);
		const fade = c.zsel && c.zsel !== a && c.zsel !== b,
			hl = c.sel.k === 'r' && c.sel.i === i,
			col = rcol(act);
		if (act === 'block') pts = pts.slice(0, Math.ceil(pts.length * 0.42));
		rh += `<g class="nz-node" data-r="${i}" opacity="${fade ? 0.1 : 1}"><path d="${dp(pts)}" fill="none" stroke="transparent" stroke-width="16"/>`;
		if (glow && act !== 'block') rh += `<path d="${dp(pts)}" fill="none" stroke="${col}" stroke-opacity=".2" stroke-width="7" filter="url(#nzGl)"/>`;
		rh += `<path d="${dp(pts)}" fill="none" stroke="${col}" stroke-width="${hl ? 3.4 : b === 'wan' ? 1.4 : 2}" ${act === 'block' ? 'stroke-dasharray="5 6"' : ''} stroke-opacity="${b === 'wan' ? 0.6 : 0.9}"/>`;
		const e = pts[pts.length - 1],
			e2 = pts[pts.length - 2],
			an = Math.atan2(e[1] - e2[1], e[0] - e2[0]);
		if (act === 'block')
			rh += `<circle cx="${f1(e[0])}" cy="${f1(e[1])}" r="8" fill="${p.cfill}" stroke="${col}" stroke-width="1.8"/><path d="M${f1(e[0] - 3.5)},${f1(e[1] - 3.5)}l7 7M${f1(e[0] + 3.5)},${f1(e[1] - 3.5)}l-7 7" stroke="${col}" stroke-width="1.8" stroke-linecap="round"/>`;
		else rh += `<path d="M${f1(e[0])},${f1(e[1])}l${f1(Math.cos(an + 2.6) * 10)},${f1(Math.sin(an + 2.6) * 10)}M${f1(e[0])},${f1(e[1])}l${f1(Math.cos(an - 2.6) * 10)},${f1(Math.sin(an - 2.6) * 10)}" stroke="${col}" stroke-width="2" stroke-linecap="round" fill="none"/>`;
		rh += '</g>';
		if (act !== 'block' && !fade) links.push({ pts, act: true, g: b === 'wan' ? 1 : 2.4, col: act === 'allow' ? 'mint' : 'amb' });
	});
	for (const [k, z] of Object.entries(Z)) {
		const zone = c.m.zones.find((q) => q.id === k);
		const col = k === 'wan' ? p.mint : p[zf(k)],
			fade = c.zsel && c.zsel !== k;
		h += `<g class="nz-node" data-z="${esc(k)}" opacity="${fade ? 0.35 : 1}"><rect x="${z.x}" y="${f1(z.y)}" width="${z.w}" height="${f1(z.h)}" rx="18" fill="${p.zone}" stroke="${col}" stroke-opacity="${c.zsel === k ? 0.95 : 0.55}" stroke-width="${c.zsel === k ? 2.4 : 1.4}" stroke-dasharray="${k === 'wan' ? '' : '8 6'}"/>`;
		h += `<text class="nz-zt" x="${z.x + 16}" y="${f1(z.y + 28)}">${esc(kurz(k === 'wan' ? tr('Internet') : (zone?.name ?? k), 18))}</text>`;
		if (zone) h += `<text class="nz-lbl2 nz-mono" x="${z.x + z.w - 14}" y="${f1(z.y + 28)}" text-anchor="end">VLAN ${zone.vlan}${zone.subnet ? ' · ' + esc(zone.subnet.replace(/\.0\/24$/, '.x')) : ''}</text>`;
		if (zone?.isolated) h += `<text class="nz-lbl2" x="${z.x + 16}" y="${f1(z.y + 46)}" style="fill:${col}">${esc(tr('isoliert – nur Internet'))}</text>`;
		h += '</g>';
	}
	h += rh;
	const wans = c.m.nodes.filter((n) => n.kind === 'wan').slice(0, 2);
	wans.forEach((w, i) => (h += nodeSvg(c, w, wan.x + 71, wan.y + (wans.length === 1 ? 97 : 62 + i * 70), 0.62, false)));
	const items: Record<string, { n?: NetNode; c?: NetClient }[]> = {};
	for (const z of zs) items[z.id] = [];
	for (const n of c.m.nodes) if (n.kind === 'dev' && n.zone && items[n.zone]) items[n.zone].push({ n });
	for (const cl of c.m.clients) if (sichtbar(c.S, cl) && items[cl.zone]) items[cl.zone].push({ c: cl });
	for (const z of zs) {
		const b = Z[z.id],
			cols = Math.max(3, Math.floor((b.w - 20) / 64)),
			cw = (b.w - 20) / cols,
			fade = c.zsel && c.zsel !== z.id;
		const top = z.isolated ? 84 : 74;
		const rows = Math.max(1, Math.floor((b.h - top + 30) / 58));
		const list = items[z.id];
		const cap = cols * rows;
		h += `<g opacity="${fade ? 0.35 : 1}">`;
		list.slice(0, list.length > cap ? cap - 1 : cap).forEach((it, j) => {
			const cx = b.x + 10 + cw * ((j % cols) + 0.5),
				cy = b.y + top + Math.floor(j / cols) * 58;
			if (it.n) h += nodeSvg(c, it.n, cx, cy - 4, 0.7, false).replace(/<text class="nz-lbl"([^>]*)>([^<]*)<\/text>/, (_m, a, t) => `<text class="nz-cn"${a}>${esc(kurz(t, 12))}</text>`);
			else if (it.c) {
				cpos[it.c.id] = [cx, cy];
				h += cliSvg(c, it.c, cx, cy, 13, 'u');
			}
		});
		if (list.length > cap) h += `<text class="nz-lbl2" x="${f1(b.x + 10 + cw * (((cap - 1) % cols) + 0.5))}" y="${f1(b.y + top + Math.floor((cap - 1) / cols) * 58 + 5)}" text-anchor="middle">+${list.length - cap + 1}</text>`;
		h += '</g>';
	}
	const gwN = c.m.nodes.find((n) => n.kind === 'gw');
	const fwc = p.vio;
	h += `<g class="nz-node" data-n="${esc(gwN?.id ?? '')}"><circle cx="${FW[0]}" cy="${FW[1]}" r="52" fill="none" stroke="${fwc}" stroke-opacity=".25" stroke-width="10"/><circle cx="${FW[0]}" cy="${FW[1]}" r="40" fill="${p.fill}" stroke="${fwc}" stroke-width="2"/>${ico('shield', FW[0], FW[1], 1.7, fwc)}<text class="nz-lbl" x="${FW[0]}" y="${FW[1] + 70}" text-anchor="middle">${esc(tr('Firewall'))}</text><text class="nz-lbl2" x="${FW[0]}" y="${FW[1] + 86}" text-anchor="middle">${esc(kurz(gwN?.name ?? '', 22))}</text></g>`;
	if (!c.m.rules.length) h += `<text class="nz-lbl2" x="${FW[0]}" y="${FW[1] + 104}" text-anchor="middle">${esc(tr('Regeln nicht lesbar'))}</text>`;
	return { svg: h, links, pos: {}, cpos, cl: false, h: 704 };
}

// ---------- Rack & WLAN ----------
export function sceneRack(c: Ctx, tt: number): Szene {
	const p = c.p;
	let h = '';
	const sp = (s: number) => (s >= 2500 ? p.vio : s >= 1000 ? p.line : s > 0 ? p.amb : p.idle);
	const lbl = (s: number) => (s >= 10000 ? '10G' : s >= 5000 ? '5G' : s >= 2500 ? '2.5G' : s >= 1000 ? '1G' : s >= 100 ? '100M' : s > 0 ? '10M' : '');
	const devs = c.m.nodes.filter((n) => (n.kind === 'gw' || n.kind === 'sw') && n.ports?.length);
	let y = 20;
	for (const n of devs) {
		const ports = n.ports!;
		const per = Math.min(ports.length, 16),
			rows = Math.ceil(ports.length / per),
			pw = Math.min(76, 620 / per),
			hh = 112 + (rows - 1) * 92;
		h += `<g class="nz-node" data-n="${esc(n.id)}"><rect x="20" y="${y}" width="890" height="${hh}" rx="16" fill="${p.card}" stroke="${p.fstroke}"/>${ico(nodeIcon(n), 58, y + 48, 1.1, nodeFarbe(c, n))}<text class="nz-lbl" x="88" y="${y + 44}">${esc(kurz(n.name, 22))}</text><text class="nz-lbl2" x="88" y="${y + 62}">${esc(kurz(n.sub, 26))}</text></g>`;
		ports.forEach((pt, i) => {
			const x = 290 + (i % per) * pw,
				yy = y + Math.floor(i / per) * 92,
				wan = c.m.nodes.find((w) => w.kind === 'wan' && w.name === pt.peer),
				down = !!wan && !wan.online,
				stby = !!wan?.standby,
				col = down ? p.red : sp(pt.speed),
				s = c.sel.k === 'p' && c.sel.d === n.id && c.sel.i === i,
				bw = pw - 24;
			h += `<g class="nz-node" data-p="${esc(n.id)}:${i}"><text class="nz-lbl2 nz-mono" x="${f1(x + bw / 2)}" y="${yy + 22}" text-anchor="middle">${esc(kurz(pt.name, 7))}</text><rect x="${f1(x)}" y="${yy + 30}" width="${f1(bw)}" height="40" rx="7" fill="${pt.speed ? col : 'none'}" fill-opacity="${pt.speed ? 0.16 : 0}" stroke="${col}" stroke-width="${s ? 2.6 : 1.4}" stroke-opacity="${pt.speed || down ? 1 : 0.5}"/>`;
			if (pt.speed || down) h += `<text class="nz-mono" x="${f1(x + bw / 2)}" y="${yy + 55}" text-anchor="middle" font-size="12" fill="${col}">${down ? esc(tr('aus')) : lbl(pt.speed)}</text>`;
			if (pt.speed) h += `<circle class="${c.S.fx === 'aus' || stby ? '' : 'nz-led'}" style="animation-delay:-${((i * 0.37) % 1).toFixed(2)}s" cx="${f1(x + bw - 7)}" cy="${yy + 36}" r="3" fill="${stby ? p.idle : p.mint}"/>`;
			if (pt.poe) h += ico('bolt', x + 9, yy + 40, 0.7, p.amb, 1, 1.4);
			h += `<text class="nz-cn" x="${f1(x + bw / 2)}" y="${yy + 88}" text-anchor="middle">${esc(pt.peer ? kurz(pt.peer, Math.max(6, Math.floor(pw / 7))) : tr('frei'))}</text></g>`;
		});
		y += hh + 18;
	}
	if (!devs.length) {
		h += `<text class="nz-lbl2" x="22" y="${y + 20}">${esc(tr('Keine Port-Daten verfügbar'))}</text>`;
		y += 40;
	}
	const aps = c.m.nodes.filter((n) => n.kind === 'ap');
	y += 10;
	h += `<text class="nz-fl" x="22" y="${y}">${esc(tr('WLAN – Kanäle und Auslastung'))}</text>`;
	y += 16;
	const per = Math.min(3, Math.max(1, aps.length)),
		cw = (900 - (per - 1) * 10) / per;
	aps.forEach((n, i) => {
		const x = 20 + (i % per) * (cw + 10),
			yy = y + Math.floor(i / per) * 206,
			cl = c.m.clients.filter((q) => q.parent === n.id).length,
			radios = n.radios ?? [];
		h += `<g class="nz-node" data-n="${esc(n.id)}"><rect x="${f1(x)}" y="${yy}" width="${f1(cw)}" height="196" rx="16" fill="${p.card}" stroke="${p.fstroke}"/>${ico('ap', x + 30, yy + 34, 0.9, n.online ? p.line : p.red)}<text class="nz-lbl" x="${f1(x + 56)}" y="${yy + 32}">${esc(kurz(n.name, 24))}</text><text class="nz-lbl2" x="${f1(x + 56)}" y="${yy + 50}">${esc(kurz(n.sub, 18))} · ${cl} ${esc(tr('Clients'))}</text>`;
		radios.slice(0, 3).forEach((r, j) => {
			const ry = yy + 80 + j * 44,
				u = Math.max(2, Math.min(95, r.util + (c.S.fx === 'aus' ? 0 : Math.round(Math.sin(tt / 1700 + i + j) * 3)))),
				col = u > 60 ? p.red : u > 35 ? p.amb : p.line,
				bw = cw - 36;
			h += `<text class="nz-lbl2" x="${f1(x + 18)}" y="${ry}">${esc(r.band)} · ${esc(tr('Kanal'))} ${esc(r.channel)}</text><rect x="${f1(x + 18)}" y="${ry + 10}" width="${f1(bw)}" height="10" rx="5" fill="${p.idle}" fill-opacity=".35"/><rect x="${f1(x + 18)}" y="${ry + 10}" width="${f1((bw * u) / 100)}" height="10" rx="5" fill="${col}"/><text class="nz-lbl2 nz-mono" x="${f1(x + 18 + bw)}" y="${ry}" text-anchor="end">${u} %</text>`;
		});
		const rt = radios.map((r) => r.retries).filter((v): v is number => v != null);
		if (rt.length) h += `<text class="nz-lbl2" x="${f1(x + 18)}" y="${yy + 182}">${esc(tr('Wiederholungen'))} ${Math.max(...rt)} %</text>`;
		h += '</g>';
	});
	const hEnd = y + Math.ceil(aps.length / per) * 206 + 10;
	return { svg: h, links: [], pos: {}, cpos: {}, cl: false, h: Math.max(704, hEnd) };
}
