// Sprachausgabe (Antwort) aus Home Assistant für das Tablet
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ttsAudio } from '#lib/server/sprache.ts';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user && !(locals.device && locals.device.status === 'active')) error(403, 'Nicht angemeldet');
	const r = await ttsAudio(url.searchParams.get('u') ?? '');
	if (!r) error(404, 'Keine Sprachausgabe');
	return r;
};
