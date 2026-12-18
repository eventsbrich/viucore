// Entwurf des Assistenten (Formular + Bilder), damit nichts verloren geht
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSetting, setSetting } from '#lib/server/db.ts';

export const GET: RequestHandler = async () => json(getSetting('house_draft', null));
export const PUT: RequestHandler = async ({ request }) => {
	setSetting('house_draft', { ...(await request.json()), at: Date.now() });
	return json({ ok: true });
};
