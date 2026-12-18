// Firewall-Darstellungen für das Widget „Firewall & VLANs“: Fluss (Sankey), Ring (Chord), Vertrauensringe,
// Heatmap-Matrix, Mauer mit Paketen. (Regelkarten sind HTML im Widget.) Reine Funktionen → SVG-Text.
import { t as tr } from '#lib/i18n.svelte.ts';
import type { NetModell, NetRule } from '#lib/netzwerk/typen.ts';
import { esc, zahl, zoneFarbe, type Pal } from './szenen.ts';

export interface FwZone {
	id: string;
	n: string;
	c: string;
	isolated?: boolean;
}
export interface FwDaten {
	zones: FwZone[]; // inkl. Internet am Ende
	rules: (NetRule & { i: number })[];
	ac: Record<string, string>;
	w: (r: NetRule) => number; // Gewicht (Treffer, sonst 1)
}
const f = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '0');
const kurz = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

export function fwDaten(m: NetModell, p: Pal, hidden: string[], mitWan = true): FwDaten {
	const zf = zoneFarbe(m);
	const zones: FwZone[] = m.zones.filter((z) => !hidden.includes(z.id)).map((z) => ({ id: z.id, n: z.name, c: p[zf(z.id)], isolated: z.isolated }));
	if (mitWan) zones.push({ id: 'wan', n: tr('Internet'), c: p.mint });
	const ids = new Set(zones.map((z) => z.id));
	const rules = m.rules.map((r, i) => ({ ...r, i })).filter((r) => ids.has(r.from) && ids.has(r.to) && r.from !== r.to);
	const alleNull = rules.every((r) => !r.hits);
	return { zones, rules, ac: { allow: p.mint, limit: p.amb, block: p.red }, w: (r) => (alleNull ? 1 : Math.max(1, r.hits)) };
}
/** Aktion zwischen zwei Zonen (Regel oder UniFi-Standard: intern erlaubt, isolierte Netze gesperrt) */
export function aktion(d: FwDaten, a: string, b: string): { act: 'allow' | 'limit' | 'block'; r?: NetRule & { i: number } } {
	const r = d.rules.find((x) => x.from === a && x.to === b);
	if (r) return { act: r.action, r };
	const za = d.zones.find((z) => z.id === a);
	if (a === 'wan') return { act: 'block' };
	return { act: za?.isolated && b !== 'wan' ? 'block' : 'allow' };
}

// ---------- 1 Fluss (Sankey) ----------
export function fwSankey(d: FwDaten, W = 560, H = 330): string {
	const out = (id: string) => d.rules.filter((r) => r.from === id).reduce((s, r) => s + Math.sqrt(d.w(r)), 0);
	const inn = (id: string) => d.rules.filter((r) => r.to === id).reduce((s, r) => s + Math.sqrt(d.w(r)), 0);
	const src = d.zones.filter((z) => out(z.id) > 0),
		dst = d.zones.filter((z) => inn(z.id) > 0);
	if (!src.length) return '';
	const gap = 12,
		K = (H - 40 - gap * Math.max(src.length, dst.length)) / Math.max(src.reduce((s, z) => s + out(z.id), 0), dst.reduce((s, z) => s + inn(z.id), 0));
	const L = 120,
		Rx = W - 120;
	const so: Record<string, { y: number; o: number }> = {},
		dO: Record<string, { y: number; o: number }> = {};
	let h = '',
		y = 20;
	for (const z of src) {
		const hh = Math.max(6, out(z.id) * K);
		so[z.id] = { y, o: 0 };
		h += `<rect x="${L - 10}" y="${f(y)}" width="10" height="${f(hh)}" rx="3" fill="${z.c}"/><text class="nz-lbl" x="${L - 18}" y="${f(y + hh / 2 + 4)}" text-anchor="end">${esc(kurz(z.n, 14))}</text>`;
		y += hh + gap;
	}
	y = 20;
	for (const z of dst) {
		const hh = Math.max(6, inn(z.id) * K);
		dO[z.id] = { y, o: 0 };
		h += `<rect x="${Rx}" y="${f(y)}" width="10" height="${f(hh)}" rx="3" fill="${z.c}"/><text class="nz-lbl" x="${Rx + 18}" y="${f(y + hh / 2 + 4)}">${esc(kurz(z.n, 14))}</text>`;
		y += hh + gap;
	}
	let b = '';
	for (const r of d.rules) {
		const w = Math.sqrt(d.w(r)) * K,
			a = so[r.from],
			c = dO[r.to];
		if (!a || !c) continue;
		const y1 = a.y + a.o + w / 2,
			y2 = c.y + c.o + w / 2;
		a.o += w;
		c.o += w;
		b += `<path class="nz-node" data-r="${r.i}" d="M${L},${f(y1)}C${W / 2},${f(y1)} ${W / 2},${f(y2)} ${Rx},${f(y2)}" fill="none" stroke="${d.ac[r.action]}" stroke-opacity="${r.action === 'block' ? 0.35 : 0.45}" stroke-width="${f(Math.max(2, w))}" ${r.action === 'block' ? 'stroke-dasharray="4 5"' : ''}/>`;
	}
	return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${b}${h}<text class="nz-lbl2" x="${L - 5}" y="${H - 4}" text-anchor="middle">${esc(tr('von'))}</text><text class="nz-lbl2" x="${Rx + 5}" y="${H - 4}" text-anchor="middle">${esc(tr('nach'))}</text></svg>`;
}

// ---------- 2 Ring (Chord) ----------
export function fwRing(d: FwDaten, W = 560, H = 360): string {
	const cx = W / 2,
		cy = H / 2,
		r = Math.min(W, H) / 2 - 52,
		n = d.zones.length,
		seg = 360 / n,
		gap = 12;
	const P = (a: number, rr: number) => [cx + Math.cos((a * Math.PI) / 180) * rr, cy + Math.sin((a * Math.PI) / 180) * rr];
	const ang: Record<string, [number, number]> = {};
	let h = '';
	d.zones.forEach((z, i) => {
		const a0 = i * seg + gap / 2 - 90,
			a1 = (i + 1) * seg - gap / 2 - 90;
		ang[z.id] = [a0, a1];
		const A = P(a0, r),
			B = P(a1, r),
			A2 = P(a1, r + 14),
			B2 = P(a0, r + 14),
			big = a1 - a0 > 180 ? 1 : 0;
		h += `<path d="M${f(A[0])},${f(A[1])}A${r},${r} 0 ${big} 1 ${f(B[0])},${f(B[1])}L${f(A2[0])},${f(A2[1])}A${r + 14},${r + 14} 0 ${big} 0 ${f(B2[0])},${f(B2[1])}Z" fill="${z.c}" opacity=".9"/>`;
		const m = P((a0 + a1) / 2, r + 32);
		h += `<text class="nz-lbl" x="${f(m[0])}" y="${f(m[1] + 4)}" text-anchor="middle">${esc(kurz(z.n, 14))}</text>`;
	});
	const used: Record<string, number> = {};
	const cnt = (id: string) => d.rules.filter((x) => x.from === id || x.to === id).length || 1;
	const mx = Math.max(...d.rules.map((x) => d.w(x)), 1);
	let ch = '';
	for (const rl of d.rules) {
		const k = (id: string) => (used[id] = (used[id] ?? 0) + 1);
		const pa = ang[rl.from],
			pb = ang[rl.to];
		const ta = pa[0] + ((pa[1] - pa[0]) * (k(rl.from) - 0.5)) / cnt(rl.from),
			tb = pb[0] + ((pb[1] - pb[0]) * (k(rl.to) - 0.5)) / cnt(rl.to);
		const A = P(ta, r - 3),
			B = P(tb, r - 3),
			w = 1.5 + Math.sqrt(d.w(rl) / mx) * 6,
			col = d.ac[rl.action];
		ch += `<g class="nz-node" data-r="${rl.i}"><path d="M${f(A[0])},${f(A[1])}Q${cx},${cy} ${f(B[0])},${f(B[1])}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-opacity=".75" ${rl.action === 'block' ? 'stroke-dasharray="3 5"' : ''}/><circle cx="${f(B[0])}" cy="${f(B[1])}" r="${rl.action === 'block' ? 4.5 : 3.5}" fill="${rl.action === 'block' ? 'transparent' : col}" stroke="${col}" stroke-width="1.6"/></g>`;
	}
	return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${ch}${h}</svg>`;
}

// ---------- 3 Vertrauensringe ----------
export function fwBurg(d: FwDaten, W = 560, H = 400): string {
	// außen Internet, dann isolierte Netze, innen die Netze, zu denen am meisten gesperrt ist
	const score = (id: string) => (id === 'wan' ? -99 : 0) + d.rules.filter((r) => r.to === id && r.action === 'block').length - d.rules.filter((r) => r.from === id && r.action === 'block').length * 0.6 - (d.zones.find((z) => z.id === id)?.isolated ? 5 : 0);
	const ord = d.zones.slice().sort((a, b) => score(a.id) - score(b.id)); // außen → innen
	const cx = W / 2,
		cy = H / 2,
		R0 = Math.min(W, H) / 2 - 10,
		step = R0 / ord.length;
	const band: Record<string, [number, number]> = {};
	let h = '';
	ord.forEach((z, i) => {
		const ro = R0 - i * step;
		band[z.id] = [ro - step, ro];
		h += `<circle class="nz-node" data-z="${esc(z.id)}" cx="${cx}" cy="${cy}" r="${f(ro)}" fill="${z.c}" fill-opacity="${f(0.04 + i * 0.015)}" stroke="${z.c}" stroke-opacity=".55" stroke-dasharray="${i ? '6 5' : ''}"/>`;
		h += `<text class="nz-lbl2" x="${cx}" y="${f(cy - ro + 13)}" text-anchor="middle" style="fill:${z.c}">${esc(kurz(z.n, 16))}</text>`;
	});
	const zc = (id: string) => d.zones.find((z) => z.id === id)?.c ?? '#888';
	let ar = '';
	const n = Math.max(1, d.rules.length);
	d.rules.forEach((r, i) => {
		const col = d.ac[r.action],
			t = ((40 + (i * 280) / Math.max(1, n - 1) + (i >= n / 2 ? 0 : 0)) * Math.PI) / 180;
		const [ia, oa] = band[r.from],
			[ib, ob] = band[r.to];
		const inward = ob <= ia + 0.1,
			r1 = (ia + oa) / 2,
			P = (rr: number) => [cx + Math.cos(t) * rr, cy + Math.sin(t) * rr],
			A = P(r1);
		ar += `<g class="nz-node" data-r="${r.i}"><circle cx="${f(A[0])}" cy="${f(A[1])}" r="4" fill="${zc(r.from)}"/>`;
		if (r.action === 'block') {
			const wall = inward ? ob : ib,
				B = P(inward ? wall + 7 : wall - 7),
				M = P(wall);
			ar += `<line x1="${f(A[0])}" y1="${f(A[1])}" x2="${f(B[0])}" y2="${f(B[1])}" stroke="${col}" stroke-width="2.2" stroke-dasharray="3 4"/><path d="M${f(M[0] - 5)},${f(M[1] - 5)}l10 10M${f(M[0] + 5)},${f(M[1] - 5)}l-10 10" stroke="${col}" stroke-width="2.4" stroke-linecap="round"/>`;
		} else {
			const B = P(inward ? Math.max(4, (ib + ob) / 2) : (ib + ob) / 2);
			ar += `<line x1="${f(A[0])}" y1="${f(A[1])}" x2="${f(B[0])}" y2="${f(B[1])}" stroke="${col}" stroke-width="2.2" marker-end="url(#nzAh${r.action})"/>`;
		}
		ar += '</g>';
	});
	const defs = `<defs>${['allow', 'limit'].map((a) => `<marker id="nzAh${a}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L10,5L0,10z" fill="${d.ac[a]}"/></marker>`).join('')}</defs>`;
	return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${defs}${h}${ar}</svg>`;
}

// ---------- 5 Heatmap-Matrix ----------
export function fwHeat(d: FwDaten, W = 560): string {
	const ks = d.zones,
		n = ks.length,
		x0 = 110,
		y0 = 44,
		cw = (W - x0 - 6) / n,
		chh = 40,
		H = y0 + n * chh + 6;
	const mx = Math.max(1, ...d.rules.map((r) => d.w(r)));
	let h = '';
	ks.forEach((z, i) => {
		h += `<text class="nz-lbl" x="${f(x0 + i * cw + cw / 2)}" y="${y0 - 14}" text-anchor="middle" style="fill:${z.c}">${esc(kurz(z.n, Math.max(5, Math.floor(cw / 8))))}</text><text class="nz-lbl" x="${x0 - 10}" y="${f(y0 + i * chh + chh / 2 + 4)}" text-anchor="end" style="fill:${z.c}">${esc(kurz(z.n, 12))}</text>`;
	});
	ks.forEach((a, i) =>
		ks.forEach((b, j) => {
			const x = x0 + j * cw,
				y = y0 + i * chh;
			if (a.id === b.id) {
				h += `<rect x="${f(x + 3)}" y="${y + 3}" width="${f(cw - 6)}" height="${chh - 6}" rx="8" fill="currentColor" fill-opacity=".04"/>`;
				return;
			}
			const { act, r } = aktion(d, a.id, b.id),
				col = d.ac[act],
				int = r ? 0.15 + Math.sqrt(d.w(r) / mx) * 0.6 : 0.08;
			h += `<g class="nz-node"${r ? ` data-r="${r.i}"` : ''}><rect x="${f(x + 3)}" y="${y + 3}" width="${f(cw - 6)}" height="${chh - 6}" rx="8" fill="${col}" fill-opacity="${f(int)}" stroke="${col}" stroke-opacity=".5"/><text class="nz-lbl nz-mono" x="${f(x + cw / 2)}" y="${y + chh / 2 + 4}" text-anchor="middle" style="fill:${col}">${act === 'allow' ? '✓' : act === 'limit' ? '◐' : '✕'}${r?.hits && cw > 70 ? ' ' + zahl(r.hits) : ''}</text></g>`;
		})
	);
	h += `<text class="nz-lbl2" x="${x0 - 10}" y="${y0 - 14}" text-anchor="end">${esc(tr('von ↓ nach →'))}</text>`;
	return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${h}</svg>`;
}

// ---------- 6 Mauer mit Paketen ----------
export function fwMauer(d: FwDaten, p: Pal, animiert: boolean, W = 560, max = 10): string {
	const rows = d.rules
		.slice()
		.sort((a, b) => d.w(b) - d.w(a))
		.slice(0, max);
	const H = Math.max(160, 40 + rows.length * 32),
		wx = W / 2,
		zc = (id: string) => d.zones.find((z) => z.id === id);
	let h = `<rect x="${wx - 9}" y="14" width="18" height="${H - 32}" rx="5" fill="${p.vio}" fill-opacity=".25" stroke="${p.vio}"/>`;
	for (let y = 20; y < H - 20; y += 16) h += `<line x1="${wx - 9}" y1="${y}" x2="${wx + 9}" y2="${y}" stroke="${p.vio}" stroke-opacity=".4"/>`;
	const gy = (i: number) => (rows.length === 1 ? H / 2 : 30 + (i * (H - 56)) / (rows.length - 1));
	rows.forEach((r, i) => {
		const y = gy(i),
			col = d.ac[r.action],
			a = zc(r.from)!,
			b = zc(r.to)!,
			x1 = 118,
			x2 = W - 118;
		h += `<g class="nz-node" data-r="${r.i}"><rect x="0" y="${f(y - 14)}" width="${W}" height="28" fill="transparent"/><text class="nz-lbl" x="8" y="${f(y + 4)}" style="fill:${a.c}">${esc(kurz(a.n, 13))}</text><text class="nz-lbl" x="${W - 8}" y="${f(y + 4)}" text-anchor="end" style="fill:${b.c}">${esc(kurz(b.n, 13))}</text>`;
		h += `<line x1="${x1}" y1="${f(y)}" x2="${r.action === 'block' ? wx - 12 : x2}" y2="${f(y)}" stroke="${col}" stroke-opacity=".3" ${r.action === 'block' ? 'stroke-dasharray="3 5"' : ''}/>`;
		if (r.action !== 'block') h += `<rect x="${wx - 9}" y="${f(y - 6)}" width="18" height="12" fill="${p.cfill}" stroke="${col}"/>`;
		else h += `<path d="M${wx - 18},${f(y - 5)}l10 10M${wx - 8},${f(y - 5)}l-10 10" stroke="${col}" stroke-width="2"/>`;
		const n = r.action === 'block' ? 1 : Math.min(4, 1 + Math.round(Math.log10(d.w(r) + 1)));
		for (let k = 0; k < n; k++) {
			const dur = (r.action === 'block' ? 2.4 : 3.2) + k * 0.3,
				beg = -((k * dur) / n).toFixed(2);
			if (!animiert) {
				if (k === 0) h += `<circle r="3" cx="${r.action === 'block' ? wx - 30 : W / 2 + 60}" cy="${f(y)}" fill="${col}"/>`;
				continue;
			}
			if (r.action === 'block')
				h += `<circle r="3.5" cy="${f(y)}" fill="${col}"><animate attributeName="cx" values="${x1};${wx - 14};${wx - 40}" keyTimes="0;.8;1" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;1;0" keyTimes="0;.8;1" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/></circle>`;
			else h += `<circle r="3" cy="${f(y)}" fill="${col}"><animate attributeName="cx" values="${x1};${x2}" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/></circle>`;
		}
		h += '</g>';
	});
	h += `<text class="nz-lbl2" x="${wx}" y="${H - 2}" text-anchor="middle">${esc(tr('Firewall'))}</text>`;
	return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${h}</svg>`;
}
