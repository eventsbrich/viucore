// Bildbearbeitung ohne Zusatzdienste: Hintergrund wegfluten, Kanten glätten, Ränder finden.
// Die Maske sagt je Bildpunkt, wie viel davon bleibt (0 = weg, 255 = ganz da).
export type Pixel = { width: number; height: number; data: Uint8ClampedArray };
export type Farbe = [number, number, number];
export interface Feld { x: number; y: number; w: number; h: number }

const abstand = (d: Uint8ClampedArray, p: number, f: Farbe) => Math.max(Math.abs(d[p] - f[0]), Math.abs(d[p + 1] - f[1]), Math.abs(d[p + 2] - f[2]));

/** Mittlere Farbe des Bildrands und Anteil der Randpunkte, die dazu passen (1 = einfarbiger Hintergrund) */
export function randFarbe(b: Pixel): { farbe: Farbe; anteil: number; leer: boolean } {
	const { width: w, height: h, data: d } = b;
	const rand: number[] = [];
	for (let x = 0; x < w; x++) rand.push(x, (h - 1) * w + x);
	for (let y = 1; y < h - 1; y++) rand.push(y * w, y * w + w - 1);
	const deckend = rand.filter((i) => d[i * 4 + 3] > 127);
	if (deckend.length < rand.length / 2) return { farbe: [255, 255, 255], anteil: 0, leer: true };
	const mitte = (k: number) => deckend.map((i) => d[i * 4 + k]).sort((a, c) => a - c)[deckend.length >> 1];
	const farbe: Farbe = [mitte(0), mitte(1), mitte(2)];
	return { farbe, anteil: deckend.filter((i) => abstand(d, i * 4, farbe) < 26).length / rand.length, leer: false };
}

/** Zusammenhängende Fläche ähnlicher Farbe ab den Startpunkten */
export function flut(b: Pixel, start: Iterable<number>, farbe: Farbe, toleranz: number, maske: Uint8Array): Uint8Array {
	const { width: w, height: h, data: d } = b;
	const weg = new Uint8Array(w * h);
	const stapel: number[] = [];
	// schon Entferntes und Durchsichtiges gilt als Hintergrund
	const passt = (i: number) => !weg[i] && (maske[i] === 0 || d[i * 4 + 3] < 16 || abstand(d, i * 4, farbe) <= toleranz);
	const rein = (i: number) => {
		if (passt(i)) {
			weg[i] = 1;
			stapel.push(i);
		}
	};
	for (const i of start) rein(i);
	while (stapel.length) {
		const i = stapel.pop()!;
		const x = i % w;
		if (x > 0) rein(i - 1);
		if (x < w - 1) rein(i + 1);
		if (i >= w) rein(i - w);
		if (i < w * (h - 1)) rein(i + w);
	}
	return weg;
}

/** Fläche aus der Maske nehmen, mit weicher Kante (sonst sieht der Rand gezackt aus) */
export function entferne(maske: Uint8Array, weg: Uint8Array, w: number, h: number): Uint8Array {
	const neu = maske.slice();
	const r = 2;
	for (let y = 0; y < h; y++)
		for (let x = 0; x < w; x++) {
			const i = y * w + x;
			if (weg[i]) {
				neu[i] = 0;
				continue;
			}
			// nur Punkte dicht an der Fläche anfassen
			let da = 0;
			let n = 0;
			for (let v = -r; v <= r; v++) {
				const yy = y + v;
				if (yy < 0 || yy >= h) continue;
				for (let u = -r; u <= r; u++) {
					const xx = x + u;
					if (xx < 0 || xx >= w) continue;
					n++;
					if (!weg[yy * w + xx]) da++;
				}
			}
			if (da < n) neu[i] = Math.min(neu[i], Math.round(255 * Math.max(0, Math.min(1, (da / n - 0.35) / 0.5))));
		}
	return neu;
}

/** Hintergrund vom Rand aus entfernen */
export function ohneHintergrund(b: Pixel, maske: Uint8Array, farbe: Farbe, toleranz: number): Uint8Array {
	const { width: w, height: h } = b;
	const start: number[] = [];
	for (let x = 0; x < w; x++) start.push(x, (h - 1) * w + x);
	for (let y = 0; y < h; y++) start.push(y * w, y * w + w - 1);
	return entferne(maske, flut(b, start, farbe, toleranz, maske), w, h);
}

/** Angetippte Fläche entfernen (Zauberstab) */
export function ohneFlaeche(b: Pixel, maske: Uint8Array, x: number, y: number, toleranz: number): { maske: Uint8Array; farbe: Farbe } {
	const i = y * b.width + x;
	const farbe: Farbe = [b.data[i * 4], b.data[i * 4 + 1], b.data[i * 4 + 2]];
	return { maske: entferne(maske, flut(b, [i], farbe, toleranz, maske), b.width, b.height), farbe };
}

/** Pinselstrich von a nach b: radieren (0) oder zurückholen (255), innen voll, beim Radieren außen weich */
export function strich(maske: Uint8Array, w: number, h: number, a: { x: number; y: number }, b: { x: number; y: number }, radius: number, wert: 0 | 255) {
	const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x) - radius));
	const x1 = Math.min(w - 1, Math.ceil(Math.max(a.x, b.x) + radius));
	const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y) - radius));
	const y1 = Math.min(h - 1, Math.ceil(Math.max(a.y, b.y) + radius));
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const l2 = dx * dx + dy * dy;
	for (let y = y0; y <= y1; y++)
		for (let x = x0; x <= x1; x++) {
			const t = l2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0;
			const e = Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
			if (e > radius) continue;
			// Zurückholen mit fester Kante, sonst bleibt am Pinselrand ein Ring stehen
			const k = Math.min(1, wert ? radius - e + 0.5 : (radius - e) / Math.max(1, radius * 0.2));
			const i = y * w + x;
			const z = wert ? 255 * k : 255 * (1 - k);
			maske[i] = wert ? Math.max(maske[i], z) : Math.min(maske[i], z);
		}
}

/** Bild mit Maske; halb durchsichtige Randpunkte verlieren dabei den Farbsaum des alten Hintergrunds */
export function anwenden(b: Pixel, maske: Uint8Array, hintergrund: Farbe | null, ziel: Uint8ClampedArray) {
	const d = b.data;
	for (let i = 0; i < maske.length; i++) {
		const p = i * 4;
		const m = maske[i];
		if (m > 0 && m < 255 && hintergrund) {
			const f = Math.max(0.25, m / 255);
			for (let k = 0; k < 3; k++) ziel[p + k] = (d[p + k] - hintergrund[k] * (1 - f)) / f;
		} else {
			ziel[p] = d[p];
			ziel[p + 1] = d[p + 1];
			ziel[p + 2] = d[p + 2];
		}
		ziel[p + 3] = (d[p + 3] * m) / 255;
	}
}

/** Kleinstes Rechteck um alles Sichtbare, mit etwas Luft; null = nichts sichtbar */
export function inhalt(b: Pixel, maske: Uint8Array, luft = 0.02): Feld | null {
	const { width: w, height: h, data: d } = b;
	let x0 = w, y0 = h, x1 = -1, y1 = -1;
	for (let y = 0; y < h; y++)
		for (let x = 0; x < w; x++) {
			const i = y * w + x;
			if ((d[i * 4 + 3] * maske[i]) / 255 < 24) continue;
			if (x < x0) x0 = x;
			if (x > x1) x1 = x;
			if (y < y0) y0 = y;
			if (y > y1) y1 = y;
		}
	if (x1 < 0) return null;
	const l = Math.round(Math.max(x1 - x0, y1 - y0) * luft);
	x0 = Math.max(0, x0 - l);
	y0 = Math.max(0, y0 - l);
	return { x: x0, y: y0, w: Math.min(w, x1 + 1 + l) - x0, h: Math.min(h, y1 + 1 + l) - y0 };
}
