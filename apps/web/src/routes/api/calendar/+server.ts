// Nächste Termine eines Kalenders: /api/calendar?entity=calendar.abfall&days=45
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { mayUse } from '#lib/server/devices.ts';

const cache = new Map<string, { at: number; data: unknown }>();

export const GET: RequestHandler = async ({ url, locals }) => {
	const entity = url.searchParams.get('entity') ?? '';
	const days = Math.min(120, Math.max(1, Number(url.searchParams.get('days') ?? 45)));
	if (!entity.startsWith('calendar.')) error(400, 'entity muss eine calendar.* Entität sein');
	if (!mayUse(locals, entity)) error(403, 'Für dieses Tablet nicht freigegeben');
	const key = `${entity}|${days}`;
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < 10 * 60_000) return json(hit.data);
	try {
		const r = (await ha.callServiceResponse('calendar', 'get_events', { duration: { days } }, { entity_id: entity })) as
			| Record<string, { events: { start: string; end: string; summary: string }[] }>
			| undefined;
		const data = (r?.[entity]?.events ?? []).sort((a, b) => a.start.localeCompare(b.start));
		cache.set(key, { at: Date.now(), data });
		return json(data);
	} catch (e) {
		error(502, (e as Error).message);
	}
};
