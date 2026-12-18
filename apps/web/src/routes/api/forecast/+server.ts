// Tagesvorhersage einer Wetter-Entität (15 Minuten zwischengespeichert)
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { mayUse } from '#lib/server/devices.ts';

const cache = new Map<string, { at: number; data: unknown }>();

export const GET: RequestHandler = async ({ url, locals }) => {
	const entity = url.searchParams.get('entity') ?? '';
	if (!entity.startsWith('weather.')) error(400, 'entity muss eine weather.* Entität sein');
	if (!mayUse(locals, entity)) error(403, 'Für dieses Tablet nicht freigegeben');
	const hit = cache.get(entity);
	if (hit && Date.now() - hit.at < 15 * 60_000) return json(hit.data);
	try {
		const r = (await ha.callServiceResponse('weather', 'get_forecasts', { type: 'daily' }, { entity_id: entity })) as
			| Record<string, { forecast: unknown[] }>
			| undefined;
		const data = r?.[entity]?.forecast ?? [];
		cache.set(entity, { at: Date.now(), data });
		return json(data);
	} catch (e) {
		error(502, (e as Error).message);
	}
};
