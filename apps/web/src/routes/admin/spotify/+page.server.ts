import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { disconnectSpotify, getSpotify, hasSpotifySecret, saveSpotify, spotifyConnected, spotifyRechteFehlen } from '#lib/server/spotify.ts';

// Spotify erlaubt als Rückkehradresse nur HTTPS oder 127.0.0.1
const rueckkehr = (url: URL) => `${url.origin}/admin/spotify/callback`;
const erlaubt = (url: URL) => url.protocol === 'https:' || ['127.0.0.1', '[::1]'].includes(url.hostname);

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.user?.role !== 'admin') error(403, 'Nur für Admins');
	return { cfg: getSpotify(), hasSecret: hasSpotifySecret(), connected: spotifyConnected(), rechteFehlen: spotifyRechteFehlen(), redirect: rueckkehr(url), erlaubt: erlaubt(url), meldung: url.searchParams.get('ok') ?? '', fehler: url.searchParams.get('fehler') ?? '' };
};

export const actions: Actions = {
	speichern: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur für Admins' });
		const f = await request.formData();
		const secret = String(f.get('secret') ?? '');
		try {
			saveSpotify(String(f.get('clientId') ?? ''), secret ? secret : undefined);
			return { ok: 'Gespeichert. Jetzt bei Spotify anmelden.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	trennen: async ({ locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur für Admins' });
		disconnectSpotify();
		return { ok: 'Spotify-Anmeldung entfernt.' };
	}
};
