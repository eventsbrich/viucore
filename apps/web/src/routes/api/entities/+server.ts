// Entitäten für die Auswahl im Editor: /api/entities?domains=light,switch
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';

export const GET: RequestHandler = async ({ url }) => {
	// „Neu laden“ in der Auswahl: Zustände frisch aus Home Assistant holen
	if (url.searchParams.get('neu') === '1')
		try {
			await ha.neuLaden();
		} catch {}
	const domains = (url.searchParams.get('domains') ?? '').split(',').filter(Boolean);
	const list = [...ha.states.values()]
		.filter((s) => !domains.length || domains.includes(s.entity_id.split('.')[0]))
		.map((s) => ({
			id: s.entity_id,
			name: String(s.attributes.friendly_name ?? s.entity_id),
			state: s.state,
			unit: (s.attributes.unit_of_measurement as string | undefined) ?? ''
		}))
		.sort((a, b) => a.name.localeCompare(b.name, 'de'));
	return json(list);
};
