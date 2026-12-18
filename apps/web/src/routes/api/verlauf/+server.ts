// Verlauf für die Detailansicht eines Widgets: /api/verlauf?entity=sensor.x&bereich=24h
// Bis 24 Stunden die Rohwerte (history), länger die Langzeitstatistik von Home Assistant (Stunden- bzw. Tageswerte
// mit Min/Max-Band; bei Zählern die Änderung je Zeitraum). Ohne Statistik: so weit zurück, wie der Recorder speichert.
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { mayUse } from '#lib/server/devices.ts';

export type VerlaufPunkt = { t: number; v: number; lo?: number; hi?: number };
export type Verlauf = { art: 'linie' | 'band' | 'summe'; punkte: VerlaufPunkt[]; quelle: 'verlauf' | 'statistik'; stunden: number; schritt?: number };

const BEREICHE: Record<string, { h: number; stat?: 'hour' | 'day' }> = {
	'1h': { h: 1 },
	'6h': { h: 6 },
	'24h': { h: 24 },
	'7d': { h: 168, stat: 'hour' },
	'30d': { h: 720, stat: 'hour' },
	'1y': { h: 8760, stat: 'day' }
};
const cache = new Map<string, { at: number; data: Verlauf }>();

export const GET: RequestHandler = async ({ url, locals }) => {
	const entity = url.searchParams.get('entity') ?? '';
	const bereich = url.searchParams.get('bereich') ?? '24h';
	const b = BEREICHE[bereich];
	if (!/^[a-z_]+\.[a-z0-9_]+$/.test(entity) || !b) error(400, 'entity oder bereich fehlt');
	if (!mayUse(locals, entity)) error(403, 'Für dieses Tablet nicht freigegeben');
	const key = `${entity}|${bereich}`;
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < (b.stat ? 300_000 : 60_000)) return json(hit.data);
	try {
		let data: Verlauf | null = null;
		if (b.stat) {
			const st = await ha.statistics(entity, b.h, b.stat).catch(() => []);
			if (st.some((p) => p.mean != null))
				data = { art: 'band', quelle: 'statistik', stunden: b.h, schritt: b.stat === 'day' ? 86400_000 : 3600_000, punkte: st.filter((p) => p.mean != null).map((p) => ({ t: p.t, v: p.mean!, lo: p.min ?? undefined, hi: p.max ?? undefined })) };
			else if (st.some((p) => p.change != null)) {
				// Zähler: ab 30 Tagen Tagessummen statt Stundensäulen
				const z = b.h >= 720 && b.stat === 'hour' ? await ha.statistics(entity, b.h, 'day').catch(() => st) : st;
				data = { art: 'summe', quelle: 'statistik', stunden: b.h, schritt: z === st && b.stat === 'hour' ? 3600_000 : 86400_000, punkte: z.filter((p) => p.change != null).map((p) => ({ t: p.t, v: p.change! })) };
			}
		}
		data ??= { art: 'linie', quelle: 'verlauf', stunden: b.h, punkte: await ha.history(entity, b.h, 400) };
		if (cache.size > 300) cache.clear();
		cache.set(key, { at: Date.now(), data });
		return json(data);
	} catch (e) {
		error(502, (e as Error).message);
	}
};
