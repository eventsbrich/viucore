// Strompreis holen: aWATTar (Börsenpreis DE/AT, ohne Konto) oder eine HA-Entität mit Preisliste. 20 Minuten zwischengespeichert.
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import { log } from './log';
import { DEFAULT_PRICE, finalPrice, parseAttributes, type PriceConfig, type Slot } from '#lib/strompreis.ts';

export const getPriceConfig = (): PriceConfig => ({ ...DEFAULT_PRICE, ...getSetting<Partial<PriceConfig>>('strompreis', {}) });
export function savePriceConfig(c: Partial<PriceConfig>) {
	const q = ['aus', 'awattar-de', 'awattar-at', 'entity'].includes(String(c.quelle)) ? (c.quelle as PriceConfig['quelle']) : 'aus';
	setSetting('strompreis', {
		quelle: q,
		entity: /^[a-z_]+\.[a-z0-9_]+$/.test(String(c.entity ?? '')) ? String(c.entity) : '',
		aufschlag: Math.max(-50, Math.min(100, Number(c.aufschlag) || 0)),
		mwst: !!c.mwst
	} satisfies PriceConfig);
	cache = null;
}

let cache: { at: number; key: string; slots: Slot[]; error?: string } | null = null;

async function fetchRaw(c: PriceConfig): Promise<Slot[]> {
	if (c.quelle === 'entity') {
		const s = ha.states.get(c.entity);
		if (!s) throw new Error('Preis-Entität nicht gefunden');
		return parseAttributes(s.attributes as Record<string, unknown>);
	}
	const host = c.quelle === 'awattar-at' ? 'api.awattar.at' : 'api.awattar.de';
	const now = new Date();
	const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
	const r = await fetch(`https://${host}/v1/marketdata?start=${start}&end=${start + 2 * 86_400_000}`, { signal: AbortSignal.timeout(15_000) });
	if (!r.ok) throw new Error(`aWATTar antwortet nicht (${r.status})`);
	const j = (await r.json()) as { data?: { start_timestamp: number; end_timestamp: number; marketprice: number }[] };
	return (j.data ?? []).map((d) => ({ start: d.start_timestamp, end: d.end_timestamp, ct: d.marketprice / 10 }));
}

/** Endpreise ab gestern Abend bis morgen (leer, wenn ausgeschaltet oder Fehler) */
export async function getSlots(): Promise<{ slots: Slot[]; error?: string; config: PriceConfig }> {
	const c = getPriceConfig();
	if (c.quelle === 'aus') return { slots: [], config: c };
	const key = JSON.stringify(c);
	const fresh = c.quelle === 'entity' ? 60_000 : 20 * 60_000;
	if (cache && cache.key === key && Date.now() - cache.at < fresh) return { slots: cache.slots, error: cache.error, config: c };
	try {
		const raw = await fetchRaw(c);
		const slots = raw.filter((x) => x.end > Date.now() - 6 * 3600_000).map((x) => ({ ...x, ct: Math.round(finalPrice(x.ct, c) * 100) / 100 }));
		cache = { at: Date.now(), key, slots };
	} catch (e) {
		const msg = (e as Error).message;
		if (cache?.error !== msg) log.warn('strompreis', msg);
		cache = { at: Date.now(), key, slots: cache?.key === key ? cache.slots : [], error: msg };
	}
	return { slots: cache.slots, error: cache.error, config: c };
}
