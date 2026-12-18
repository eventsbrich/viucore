// Gesprächsagenten von Home Assistant (Auswahl im Editor)
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { agents } from '#lib/server/assist.ts';

export const GET: RequestHandler = async () => {
	try {
		return json(await agents());
	} catch {
		return json([]);
	}
};
