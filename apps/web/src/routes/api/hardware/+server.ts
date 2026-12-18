// Hardware-Werte des ViuCore-Rechners für das Widget „Server“ (angemeldete Nutzer und Tablets mit diesem Widget)
// ?n=120 → die letzten n Messungen (5 s), ?tag=1 → zusätzlich 24-h-Verlauf (Minutenmittel)
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deviceWidgets } from '#lib/server/devices.ts';
import { hardware } from '#lib/server/hardware.ts';
import { systemNow } from '#lib/server/systeme.ts';

export const GET: RequestHandler = ({ locals, url }) => {
	if (!locals.user && deviceWidgets(locals.device, 'hardware').length === 0) error(403, 'Für dieses Tablet nicht freigegeben');
	const n = Math.max(0, Math.min(720, Number(url.searchParams.get('n') ?? 0) || 0));
	// ?system=<id>: ein weiteres System (Werte aus Home Assistant), sonst dieser Rechner
	const sys = url.searchParams.get('system');
	const h = sys ? systemNow(sys) : hardware(true);
	if (!h) error(404, 'System nicht gefunden');
	return json(
		{ ...h, hour: n ? h.hour.slice(-n) : [], day: url.searchParams.get('tag') === '1' ? h.day : [] },
		{ headers: { 'cache-control': 'no-store' } }
	);
};
