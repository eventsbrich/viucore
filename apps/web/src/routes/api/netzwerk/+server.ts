// Netzwerkdiagramm: Geräte, Clients, Netze und Regeln (nur lesend; ohne UniFi ein Beispielnetz)
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAnsicht, netzwerk } from '#lib/server/unifi.ts';
import { deviceWidgets } from '#lib/server/devices.ts';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user && !(locals.device && locals.device.status === 'active')) error(403, 'Nicht angemeldet');
	// Tablets nur, wenn auf ihren Seiten ein Netzwerkdiagramm liegt
	if (!locals.user && deviceWidgets(locals.device, 'netzwerk').length === 0) error(403, 'Für dieses Tablet nicht freigegeben');
	// sim=1 simuliert im Beispielnetz einen WAN-Ausfall (wirkt nicht bei echter UniFi-Anbindung)
	const m = await netzwerk(url.searchParams.get('sim') === '1');
	return json({ ...m, ansicht: getAnsicht() }, { headers: { 'cache-control': 'no-store' } });
};
