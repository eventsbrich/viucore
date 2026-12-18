// Geräte-Wächter: Zustand aller Geräte (läuft / fertig, Restzeit) für das Widget „Gerätestatus“
// POST nur in der Entwicklung: Leistung simulieren ({ sensor, watt }) – zum Testen ohne echtes Gerät
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deviceWidgets } from '#lib/server/devices.ts';
import { allLive, simulate } from '#lib/server/geraete.ts';

export const GET: RequestHandler = ({ locals }) => {
	if (!locals.user && deviceWidgets(locals.device, 'geraete').length === 0) error(403, 'Für dieses Tablet nicht freigegeben');
	return json(allLive(), { headers: { 'cache-control': 'no-store' } });
};

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!import.meta.env.DEV || !locals.user) error(404);
	const { sensor, watt } = await request.json();
	simulate(String(sensor), watt == null ? null : Number(watt));
	return json({ ok: true });
};
