// Rückkehr von der Spotify-Anmeldung
import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { spotifyFinish } from '#lib/server/spotify.ts';

export const GET: RequestHandler = async ({ url, locals }) => {
	const p = (k: string, v: string) => `/admin/spotify?${new URLSearchParams({ [k]: v })}`;
	if (locals.user?.role !== 'admin') redirect(303, p('fehler', 'Nur Admins können Spotify verbinden.'));
	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state') ?? '';
	if (!code) redirect(303, p('fehler', `Spotify-Anmeldung abgebrochen (${url.searchParams.get('error') ?? 'kein Code'}).`));
	let ziel: string;
	try {
		const hinweis = await spotifyFinish(code, state);
		ziel = p('ok', hinweis || 'Spotify ist verbunden.');
	} catch (e) {
		ziel = p('fehler', (e as Error).message);
	}
	redirect(303, ziel);
};
