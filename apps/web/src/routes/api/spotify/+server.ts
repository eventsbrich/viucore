// Spotify-Bibliothek fürs Widget: Playlists/Lieblingssongs (über HA), Suche/Hörbücher/Merken/Warteschlange/zuletzt gehört
// (eigener Spotify-Zugang), Abspielen.
// Tablets nur, wenn der Spotify-Player auf ihren Seiten liegt.
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { mayUse } from '#lib/server/devices.ts';
import { log } from '#lib/server/log.ts';
import {
	haBibliothek,
	spotifyConnected,
	spotifyEinreihen,
	spotifyGemerkt,
	spotifyHoerbuch,
	spotifyHoerbuecher,
	spotifyMerken,
	spotifyPlay,
	spotifyRechteFehlen,
	spotifySuche,
	spotifyWarteschlange,
	spotifyZuletzt
} from '#lib/server/spotify.ts';

// Bereiche der HA-Bibliothek, die das Widget anbietet
const HA_BEREICHE = ['current_user_playlists', 'current_user_saved_tracks', 'current_user_saved_albums', 'current_user_saved_shows', 'current_user_recently_played', 'current_user_top_tracks'];

export const POST: RequestHandler = async ({ request, locals }) => {
	const b = (await request.json().catch(() => ({}))) as { action?: string; entity?: string; bereich?: string; q?: string; uri?: string; uris?: unknown; geraet?: string; kontext?: string; an?: boolean; id?: string };
	const uri = String(b.uri ?? '');
	const geraet = String(b.geraet ?? '').slice(0, 100);
	const wer = locals.device?.name ?? locals.user?.name ?? '?';
	const schreiben = () => {
		if (!locals.user && locals.device?.config.readOnly) error(403, 'Dieses Tablet darf nur anzeigen');
	};
	const mitApi = () => {
		if (!spotifyConnected()) error(409, 'Dafür einmal in der Verwaltung unter „Spotify“ anmelden.');
	};
	const entity = String(b.entity ?? '');
	if (!/^media_player\.[a-z0-9_]+$/.test(entity)) error(400, 'Spotify-Player fehlt');
	if (!mayUse(locals, entity)) error(403, 'Für dieses Tablet nicht freigegeben');
	try {
		switch (b.action) {
			case 'status':
				return json({ api: spotifyConnected(), neuAnmelden: spotifyRechteFehlen() });
			case 'bibliothek': {
				const bereich = String(b.bereich ?? '');
				if (!HA_BEREICHE.includes(bereich)) error(400, 'Unbekannter Bereich');
				return json({ items: await haBibliothek(entity, 'spotify://' + bereich) });
			}
			case 'suche': {
				const q = String(b.q ?? '').trim().slice(0, 100);
				if (!q) error(400, 'Suchbegriff fehlt');
				return json({ gruppen: await spotifySuche(q) });
			}
			case 'hoerbuecher':
				return json({ items: await spotifyHoerbuecher() });
			case 'play': {
				if (!/^(spotify:[a-z]+:[A-Za-z0-9]+|spotify:\/\/current_user_saved_tracks)$/.test(uri)) error(400, 'Ungültiger Eintrag');
				schreiben();
				const kontext = String(b.kontext ?? '');
				if (kontext && !/^spotify:audiobook:[A-Za-z0-9]+$/.test(kontext)) error(400, 'Ungültiger Eintrag');
				await spotifyPlay(entity, uri, geraet, kontext);
				log.info('schalten', `${wer}: Spotify spielt ${uri}${geraet ? ` auf ${geraet}` : ''}`);
				return json({ ok: true });
			}
			case 'gemerkt': {
				mitApi();
				const uris = Array.isArray(b.uris) ? b.uris.map(String).slice(0, 200) : [];
				return json({ gemerkt: uris.length ? await spotifyGemerkt(uris) : {} });
			}
			case 'merken':
				mitApi();
				schreiben();
				await spotifyMerken(uri, b.an !== false);
				log.info('schalten', `${wer}: Spotify ${b.an !== false ? 'merkt' : 'vergisst'} ${uri}`);
				return json({ ok: true });
			case 'einreihen':
				schreiben();
				await spotifyEinreihen(entity, uri, geraet);
				log.info('schalten', `${wer}: Spotify reiht ${uri} ein`);
				return json({ ok: true });
			case 'warteschlange':
				mitApi();
				return json(await spotifyWarteschlange());
			case 'zuletzt':
				return json({ items: spotifyConnected() && !spotifyRechteFehlen() ? await spotifyZuletzt() : await haBibliothek(entity, 'spotify://current_user_recently_played') });
			case 'hoerbuch':
				mitApi();
				return json(await spotifyHoerbuch(String(b.id ?? '')));
			default:
				error(400, 'Unbekannte Aktion');
		}
	} catch (e) {
		if ((e as { status?: number }).status) throw e;
		log.warn('system', `Spotify (${b.action}): ${(e as Error).message}`);
		error(502, (e as Error).message);
	}
};
