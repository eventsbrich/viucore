// Echo: Durchsage oder Musik („Spiele … von Spotify“) – Tablets nur für Echos auf ihren Seiten.
// Kein freier Alexa-Befehl: der Satz wird hier aus Suchbegriff und Quelle gebaut.
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { announce, play } from '#lib/server/alexa.ts';
import { mayUse } from '#lib/server/devices.ts';
import { log } from '#lib/server/log.ts';

export const POST: RequestHandler = async ({ request, locals }) => {
	const b = (await request.json().catch(() => ({}))) as { entity?: string; message?: string; mode?: string; query?: string; source?: string; lang?: string };
	const entity = String(b.entity ?? '');
	const mode = b.mode === 'play' ? 'play' : 'announce';
	const message = String(b.message ?? '').trim().slice(0, 200);
	const query = String(b.query ?? '').trim().slice(0, 100);
	if (!/^media_player\.[a-z0-9_]+$/.test(entity)) error(400, 'Echo fehlt');
	if (mode === 'announce' && !message) error(400, 'Text fehlt');
	if (mode === 'play' && !query) error(400, 'Was soll gespielt werden?');
	if (!locals.user && locals.device?.config.readOnly) error(403, 'Dieses Tablet darf nur anzeigen');
	if (!mayUse(locals, entity)) error(403, 'Für dieses Tablet nicht freigegeben');
	try {
		if (mode === 'play') {
			await play(entity, query, String(b.source ?? 'Spotify'), b.lang === 'en' ? 'en' : 'de');
			log.info('schalten', `${locals.device?.name ?? locals.user?.name ?? '?'}: Alexa spielt „${query}“ (${b.source ?? 'Spotify'}) auf ${entity}`);
		} else await announce(entity, message);
		return json({ ok: true });
	} catch (e) {
		const m = (e as Error).message;
		error(502, /not found|unknown|not_found/i.test(m) ? 'Alexa ist in Home Assistant nicht eingerichtet (Integration „Alexa Devices“).' : m);
	}
};
