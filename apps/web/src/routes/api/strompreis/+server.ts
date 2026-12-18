// Strompreise für das Widget (angemeldete Nutzer und gekoppelte Tablets)
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSlots } from '#lib/server/strompreis.ts';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user && !(locals.device && locals.device.status === 'active')) error(403, 'Nicht angemeldet');
	const { slots, error: err, config } = await getSlots();
	return json({ slots, error: err ?? null, quelle: config.quelle });
};
