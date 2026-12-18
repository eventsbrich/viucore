// Ein Immich-Bild über den Server holen (der API-Schlüssel bleibt im Server)
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { immichImage } from '#lib/server/fotorahmen.ts';

export const GET: RequestHandler = async ({ params, locals }) => {
	if (!locals.user && !(locals.device && locals.device.status === 'active')) error(403, 'Nicht angemeldet');
	try {
		const r = await immichImage(params.id);
		if (!r) error(404, 'Bild nicht im Album');
		return r;
	} catch (e) {
		if ((e as { status?: number }).status) throw e;
		error(502, (e as Error).message);
	}
};
