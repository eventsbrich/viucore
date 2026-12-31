// Verlauf einer Entität für Diagramme: /api/history?entity=sensor.x&hours=24
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { mayUse } from '#lib/server/devices.ts';

const cache = new Map<string, { at: number; data: unknown }>();

export const GET: RequestHandler = async ({ url, locals }) => {
	const entity = url.searchParams.get('entity') ?? '';
	const hours = Math.min(168, Math.max(1, Number(url.searchParams.get('hours') ?? 24)));
	if (!/^[a-z_]+\.[a-z0-9_]+$/.test(entity)) error(400, 'entity fehlt');
	if (!mayUse(locals, entity)) error(403, 'Für dieses Tablet nicht freigegeben');
	const luecken = url.searchParams.get('luecken') === '1'; // Ausfälle als Punkt mit v = null
	const key = `${entity}|${hours}|${luecken}`;
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < 60_000) return json(hit.data);
	try {
		const data = luecken ? await ha.verlaufMitLuecken(entity, hours) : await ha.history(entity, hours);
		cache.set(key, { at: Date.now(), data });
		return json(data);
	} catch (e) {
		error(502, (e as Error).message);
	}
};
