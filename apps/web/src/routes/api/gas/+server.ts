// Füllstandsverlauf einer Gasflasche mit Verbrauch und Reichweite: /api/gas?entity=sensor.x&tage=30
// Rohwerte, so weit der Recorder von Home Assistant reicht (meist 10 Tage), davor die Langzeitstatistik.
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { mayUse } from '#lib/server/devices.ts';
import { gasAuswerten, type GasAuswertung, type GasPunkt } from '#lib/gasverlauf.ts';

export type GasVerlauf = GasAuswertung & { punkte: GasPunkt[]; tage: number };
const cache = new Map<string, { at: number; stand: string; data: GasVerlauf }>();

export const GET: RequestHandler = async ({ url, locals }) => {
	const entity = url.searchParams.get('entity') ?? '';
	const tage = Number(url.searchParams.get('tage') ?? 30);
	if (!/^[a-z_]+\.[a-z0-9_]+$/.test(entity) || ![1, 7, 30, 90, 365].includes(tage)) error(400, 'entity oder tage fehlt');
	if (!mayUse(locals, entity)) error(403, 'Für dieses Tablet nicht freigegeben');
	const key = `${entity}|${tage}`;
	const stand = ha.pick([entity])[0]?.state ?? '';
	const hit = cache.get(key);
	if (hit && hit.stand === stand && Date.now() - hit.at < 120_000) return json(hit.data);
	try {
		const roh = (await ha.rohverlauf(entity, tage * 24)).filter((p): p is GasPunkt => p.v != null);
		const stat = tage > 7 ? await ha.statistics(entity, tage * 24, tage > 90 ? 'day' : 'hour').catch(() => []) : [];
		const ab = roh[0]?.t ?? Infinity;
		const alle = [...stat.filter((p) => p.mean != null && p.t < ab).map((p) => ({ t: p.t, v: Math.round(p.mean!) })), ...roh];
		// nur Änderungen behalten
		const punkte = alle.filter((p, i) => !i || p.v !== alle[i - 1].v);
		const jetzt = Date.now();
		const data = { tage, punkte, ...gasAuswerten(punkte, jetzt, new Date().setHours(0, 0, 0, 0)) };
		if (cache.size > 100) cache.clear();
		cache.set(key, { at: jetzt, stand, data });
		return json(data);
	} catch (e) {
		error(502, (e as Error).message);
	}
};
