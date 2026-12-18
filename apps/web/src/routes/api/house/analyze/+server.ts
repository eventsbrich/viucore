// Fotos + Formular → Vorschlag der KI (über Home Assistant „AI Task“)
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { analyze, type Survey } from '#lib/server/house.ts';
import { setSetting } from '#lib/server/db.ts';
import { log } from '#lib/server/log.ts';

export const POST: RequestHandler = async ({ request }) => {
	const { survey, entity } = (await request.json()) as { survey: Survey; entity: string };
	if (!entity?.startsWith('ai_task.')) error(400, 'Bitte einen KI-Anbieter wählen');
	if (!survey?.aerials?.length && !survey?.housePhotos?.length) error(400, 'Bitte mindestens ein Bild hochladen');
	setSetting('house_draft', { survey, at: Date.now() });
	try {
		const proposal = await analyze(survey, entity);
		log.info('haus', `KI-Vorschlag erstellt (${entity})`);
		return json(proposal);
	} catch (e) {
		log.warn('haus', `KI-Auswertung fehlgeschlagen: ${(e as Error).message}`);
		error(502, (e as Error).message);
	}
};
