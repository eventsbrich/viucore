// Strompreis: Preis-Zeitfenster, günstigste Stunden, Einfärbung – reine Logik (Server, Widget, Uhrwerk)

export interface Slot {
	start: number; // ms
	end: number; // ms
	ct: number; // ct/kWh (Endpreis inkl. Aufschlag/MwSt, wenn eingestellt)
}

export interface PriceConfig {
	quelle: 'aus' | 'awattar-de' | 'awattar-at' | 'entity';
	entity: string;
	aufschlag: number; // ct/kWh auf den Börsenpreis (Netz, Abgaben, Marge)
	mwst: boolean; // 19 % auf (Börsenpreis + Aufschlag)
}
export const DEFAULT_PRICE: PriceConfig = { quelle: 'aus', entity: '', aufschlag: 0, mwst: false };

/**
 * Günstigstes zusammenhängendes Fenster von dur Minuten, das ganz in [from, to) liegt.
 * Startet an Slot-Grenzen; Rückgabe: Start (ms) und Durchschnittspreis – oder null, wenn die Preise das Fenster nicht abdecken.
 */
export function cheapestWindow(slots: Slot[], from: number, to: number, dur: number): { start: number; avg: number } | null {
	const ms = dur * 60_000;
	const s = slots.filter((x) => x.end > from && x.start < to).sort((a, b) => a.start - b.start);
	let best: { start: number; avg: number } | null = null;
	for (const first of s) {
		const start = Math.max(first.start, from);
		const end = start + ms;
		if (end > to) break;
		let sum = 0;
		let covered = 0;
		for (const x of s) {
			const a = Math.max(x.start, start), b = Math.min(x.end, end);
			if (b > a) {
				sum += x.ct * (b - a);
				covered += b - a;
			}
		}
		if (covered < ms - 1000) continue; // Lücke in den Preisdaten
		const avg = sum / ms;
		if (!best || avg < best.avg - 1e-9) best = { start, avg };
	}
	return best;
}

/** Preis jetzt */
export const priceAt = (slots: Slot[], t: number) => slots.find((x) => x.start <= t && t < x.end)?.ct ?? null;

/** Einstufung relativ zu den kommenden Preisen: 0 günstig · 1 mittel · 2 teuer */
export function levelOf(ct: number, slots: Slot[]): 0 | 1 | 2 {
	if (slots.length < 2) return 1;
	const v = slots.map((x) => x.ct);
	const lo = Math.min(...v), hi = Math.max(...v);
	if (hi - lo < 0.5) return 1; // praktisch gleich teuer
	const p = (ct - lo) / (hi - lo);
	return p < 1 / 3 ? 0 : p > 2 / 3 ? 2 : 1;
}

/** Preise aus HA-Attributen lesen (Nordpool raw_today/raw_tomorrow, EPEX Spot data, Tibber-Listen …) – Rohwert in ct/kWh */
export function parseAttributes(attrs: Record<string, unknown>): Slot[] {
	const out: Slot[] = [];
	const time = (o: Record<string, unknown>, keys: string[]) => {
		for (const k of keys) {
			const v = o[k];
			if (typeof v === 'string' || typeof v === 'number') {
				const t = typeof v === 'number' ? (v < 1e12 ? v * 1000 : v) : Date.parse(v);
				if (Number.isFinite(t)) return t;
			}
		}
		return null;
	};
	const value = (o: Record<string, unknown>) => {
		for (const k of ['price_ct_per_kwh', 'price_per_kwh', 'total', 'value', 'price', 'marketprice']) if (typeof o[k] === 'number') return o[k] as number;
		return null;
	};
	for (const v of Object.values(attrs)) {
		if (!Array.isArray(v)) continue;
		for (const o of v as Record<string, unknown>[]) {
			if (!o || typeof o !== 'object') continue;
			const start = time(o, ['start', 'start_time', 'startsAt', 'starts_at', 'start_timestamp', 'from']);
			const p = value(o);
			if (start === null || p === null) continue;
			const end = time(o, ['end', 'end_time', 'endsAt', 'ends_at', 'end_timestamp', 'till', 'to']) ?? start + 3600_000;
			out.push({ start, end, ct: p });
		}
	}
	// € pro kWh (typisch < 2) → ct
	const vals = out.map((x) => x.ct).sort((a, b) => a - b);
	const med = vals[Math.floor(vals.length / 2)] ?? 0;
	const k = Math.abs(med) < 2 ? 100 : 1;
	const seen = new Set<number>();
	return out
		.map((x) => ({ ...x, ct: x.ct * k }))
		.filter((x) => (seen.has(x.start) ? false : (seen.add(x.start), true)))
		.sort((a, b) => a.start - b.start);
}

/** Endpreis aus Börsenpreis (ct/kWh) */
export const finalPrice = (ct: number, c: Pick<PriceConfig, 'aufschlag' | 'mwst'>) => (ct + (c.aufschlag || 0)) * (c.mwst ? 1.19 : 1);
