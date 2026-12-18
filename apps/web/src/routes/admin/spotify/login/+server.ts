// Weiter zur Spotify-Anmeldung (Formular-Aktionen dürfen nicht auf fremde Seiten umleiten)
import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { spotifyLoginUrl } from '#lib/server/spotify.ts';

export const GET: RequestHandler = ({ url, locals }) => {
	const fehler = (m: string) => redirect(303, `/admin/spotify?${new URLSearchParams({ fehler: m })}`);
	if (locals.user?.role !== 'admin') fehler('Nur Admins können Spotify verbinden.');
	if (url.protocol !== 'https:' && !['127.0.0.1', '[::1]'].includes(url.hostname)) fehler('Spotify verlangt HTTPS – bitte die Verwaltung über https:// öffnen.');
	let ziel = '';
	try {
		ziel = spotifyLoginUrl(`${url.origin}/admin/spotify/callback`);
	} catch (e) {
		fehler((e as Error).message);
	}
	return new Response(null, { status: 303, headers: { location: ziel, 'cache-control': 'no-store' } });
};
