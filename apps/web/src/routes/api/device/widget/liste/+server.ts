// Android-Widgets der App: Auswahlliste – alle Entitäten auf den Seiten dieses Geräts, sortiert nach Art
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { deviceEntities } from '#lib/server/devices.ts';

const SCHALTBAR = new Set(['light', 'switch', 'fan', 'input_boolean', 'cover', 'lock', 'scene', 'script', 'button', 'input_button', 'automation', 'climate', 'media_player', 'vacuum', 'lawn_mower']);

export const GET: RequestHandler = ({ locals }) => {
	if (locals.device?.status !== 'active') error(401, 'Nur für gekoppelte Geräte');
	const liste = ha
		.pick([...deviceEntities(locals.device)])
		.map((st) => {
			const domain = st.entity_id.split('.')[0];
			return { id: st.entity_id, name: String(st.attributes?.friendly_name ?? st.entity_id), domain, schaltbar: SCHALTBAR.has(domain), s: st.state, u: String(st.attributes?.unit_of_measurement ?? '') };
		})
		.filter((e) => !e.id.startsWith('update.') && !e.id.startsWith('event.'))
		.sort((a, b) => Number(b.schaltbar) - Number(a.schaltbar) || a.name.localeCompare(b.name, 'de'));
	return json(liste, { headers: { 'cache-control': 'no-store' } });
};
