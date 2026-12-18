// Android-Widgets der App: aktuelle Zustände der gewünschten Entitäten (nur die, die auf den Seiten des Geräts vorkommen)
//   GET /api/device/widget?ids=light.kueche,sensor.pv_leistung
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { deviceEntities } from '#lib/server/devices.ts';
import { brauchtPin } from '#lib/server/pin.ts';
import { log } from '#lib/server/log.ts';

export const GET: RequestHandler = ({ locals, url, getClientAddress }) => {
	if (locals.device?.status !== 'active') {
		log.warn('widget', `Widget-Abfrage ohne gekoppeltes Gerät (Cookie fehlt?) von ${getClientAddress()}`);
		error(401, 'Nur für gekoppelte Geräte');
	}
	const erlaubt = deviceEntities(locals.device);
	const gefragt = (url.searchParams.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
	const fremd = gefragt.filter((s) => !erlaubt.has(s));
	if (fremd.length) log.warn('widget', `${locals.device.name}: ${fremd.join(', ')} nicht auf den Seiten dieses Geräts – Widget zeigt nichts`);
	const ids = gefragt.filter((s) => erlaubt.has(s)).slice(0, 40);
	const states: Record<string, { s: string; n: string; u: string; dc: string; pin: boolean }> = {};
	for (const st of ha.pick(ids)) {
		const a = st.attributes ?? {};
		states[st.entity_id] = {
			s: st.state,
			n: String(a.friendly_name ?? st.entity_id),
			u: String(a.unit_of_measurement ?? ''),
			dc: String(a.device_class ?? ''),
			pin: brauchtPin([st.entity_id])
		};
	}
	return json({ states, nurAnzeigen: !!locals.device.config.readOnly }, { headers: { 'cache-control': 'no-store' } });
};
