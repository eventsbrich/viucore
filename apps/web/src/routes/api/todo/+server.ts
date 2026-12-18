// Einträge einer To-do-/Einkaufsliste: /api/todo?entity=todo.einkauf
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { mayUse } from '#lib/server/devices.ts';

type Item = { uid: string; summary: string; status: 'needs_action' | 'completed'; due?: string; description?: string };

export const GET: RequestHandler = async ({ url, locals }) => {
	const entity = url.searchParams.get('entity') ?? '';
	if (!entity.startsWith('todo.')) error(400, 'entity muss eine todo.* Entität sein');
	if (!mayUse(locals, entity)) error(403, 'Für dieses Tablet nicht freigegeben');
	try {
		const r = (await ha.callServiceResponse('todo', 'get_items', {}, { entity_id: entity })) as Record<string, { items: Item[] }> | undefined;
		return json(r?.[entity]?.items ?? []);
	} catch (e) {
		error(502, (e as Error).message);
	}
};
