// Hausmodell lesen (Tablets, alle Angemeldeten) und speichern (Admin/Bearbeiter)
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getHouse, saveHouse, cleanupImages } from '#lib/server/house.ts';
import { canEdit } from '#lib/roles.ts';
import type { HouseModel } from '#lib/house/model.ts';

export const GET: RequestHandler = async () => json(getHouse());

export const PUT: RequestHandler = async ({ request, locals }) => {
	if (!canEdit(locals.user?.role)) error(403, 'Dafür fehlen die Rechte');
	const m = (await request.json()) as HouseModel;
	if (m?.version !== 1 || !Array.isArray(m.floors) || !Array.isArray(m.plot)) error(400, 'Ungültiges Hausmodell');
	saveHouse(m);
	cleanupImages([]);
	return json({ ok: true, updated: m.updated });
};
