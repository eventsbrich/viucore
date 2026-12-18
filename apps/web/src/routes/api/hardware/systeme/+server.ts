// Übersicht aller überwachten Systeme (eigener Rechner + weitere aus Home Assistant) – Widget-Übersicht und Auswahl im Editor
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deviceWidgets } from '#lib/server/devices.ts';
import { hardware } from '#lib/server/hardware.ts';
import { systemUebersicht } from '#lib/server/systeme.ts';

export const GET: RequestHandler = ({ locals }) => {
	if (!locals.user && deviceWidgets(locals.device, 'hardware').length === 0) error(403, 'Für dieses Tablet nicht freigegeben');
	const h = hardware(false);
	const l = h.last;
	const eigen = { id: '', name: 'ViuCore-Rechner', typ: 'viucore', ok: h.ok, cpu: l?.cpu ?? null, ram: l?.mem ?? null, disk: h.space && h.space.total ? (h.space.used / h.space.total) * 100 : null, temp: l?.temp ?? null, rx: l?.rx ?? 0, tx: l?.tx ?? 0, netPct: null, uptime: h.uptime };
	return json([eigen, ...systemUebersicht()], { headers: { 'cache-control': 'no-store' } });
};
