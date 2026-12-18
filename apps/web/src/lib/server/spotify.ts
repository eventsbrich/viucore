// Spotify-Bibliothek für Widgets.
//  • Über Home Assistant (Integration „Spotify“): eigene Playlists, Lieblingssongs, Alben, Podcasts … per browse_media,
//    Abspielen per select_source + play_media. Braucht keine eigene Anmeldung.
//  • Eigener Spotify-Zugang (Client-ID/Secret der Spotify-App, einmal anmelden): Suche (öffentliche Playlists, Titel,
//    Alben, Hörbücher), gespeicherte Hörbücher mit Kapiteln, Merken (♥), Warteschlange, zuletzt gehört,
//    Abspielen direkt auf einem Spotify-Connect-Gerät.
// Tokens liegen als secret.* in der Datenbank und verlassen den Server nie.
import { randomBytes } from 'node:crypto';
import { getSetting, setSetting, deleteSetting } from './db';
import { ha } from './ha';
import { log } from './log';

type Tokens = { access: string; refresh: string; expires: number; scope?: string };
export interface SpotifyConfig {
	clientId: string;
	konto: string;
	redirect: string;
}
const CFG = 'spotify';
const SECRET = 'secret.spotify_secret';
const TOKENS = 'secret.spotify_tokens';
// Adressen nur für lokale Tests überschreibbar (Schein-Spotify)
const ACCOUNTS = process.env.VIUCORE_SPOTIFY_ACCOUNTS || 'https://accounts.spotify.com';
const API = process.env.VIUCORE_SPOTIFY_API || 'https://api.spotify.com/v1';
const SCOPES = [
	'user-read-private',
	'user-read-playback-state',
	'user-modify-playback-state',
	'user-read-currently-playing',
	'user-library-read',
	'playlist-read-private',
	'playlist-read-collaborative',
	'user-library-modify',
	'user-read-recently-played',
	'user-read-playback-position'
].join(' ');

export const getSpotify = (): SpotifyConfig => ({ clientId: '', konto: '', redirect: '', ...getSetting<Partial<SpotifyConfig>>(CFG, {}) });
export const hasSpotifySecret = () => !!getSetting(SECRET, '');
export const spotifyConnected = () => !!getSetting<Tokens | null>(TOKENS, null)?.refresh;
/** Angemeldet, aber vor 0.109 – Merken, Warteschlange-Verlauf und Hörbuch-Fortschritt brauchen eine neue Anmeldung */
export function spotifyRechteFehlen(): boolean {
	const t = getSetting<Tokens | null>(TOKENS, null);
	if (!t?.refresh) return false;
	const hat = new Set((t.scope ?? '').split(' '));
	return SCOPES.split(' ').some((x) => !hat.has(x));
}

export function saveSpotify(clientId: string, secret?: string) {
	const cur = getSpotify();
	const id = clientId.trim();
	if (id && !/^[0-9a-f]{32}$/i.test(id)) throw new Error('Die Client ID ist 32 Zeichen lang (0–9, a–f) – sie steht in der Spotify-App unter „Settings“.');
	if (secret !== undefined && secret.trim() && !/^[0-9a-f]{32}$/i.test(secret.trim())) throw new Error('Das Client Secret ist 32 Zeichen lang (0–9, a–f).');
	if (id !== cur.clientId) disconnectSpotify();
	setSetting(CFG, { ...getSpotify(), clientId: id });
	if (secret !== undefined) setSetting(SECRET, secret.trim());
}

export function disconnectSpotify() {
	deleteSetting(TOKENS);
	setSetting(CFG, { ...getSpotify(), konto: '' });
}

// ---------- Anmeldung (Authorization Code) ----------
const offen = new Map<string, { redirect: string; until: number }>();

export function spotifyLoginUrl(redirect: string): string {
	const c = getSpotify();
	if (!c.clientId || !hasSpotifySecret()) throw new Error('Bitte zuerst Client ID und Client Secret speichern.');
	const state = randomBytes(16).toString('hex');
	for (const [k, v] of offen) if (v.until < Date.now()) offen.delete(k);
	offen.set(state, { redirect, until: Date.now() + 15 * 60_000 });
	const q = new URLSearchParams({ response_type: 'code', client_id: c.clientId, scope: SCOPES, redirect_uri: redirect, state, show_dialog: 'true' });
	return `${ACCOUNTS}/authorize?${q}`;
}

async function tokenRequest(body: Record<string, string>): Promise<Tokens> {
	const c = getSpotify();
	const basic = Buffer.from(`${c.clientId}:${getSetting(SECRET, '')}`).toString('base64');
	const r = await fetch(`${ACCOUNTS}/api/token`, {
		method: 'POST',
		headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams(body),
		signal: AbortSignal.timeout(15_000)
	});
	const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string };
	if (!r.ok || !j.access_token) throw new Error(`Spotify lehnt ab: ${j.error_description ?? j.error ?? r.status}`);
	return { access: j.access_token, refresh: j.refresh_token ?? '', expires: Date.now() + ((j.expires_in ?? 3600) - 60) * 1000, scope: j.scope };
}

/** Rückkehr von Spotify: Code gegen Tokens tauschen */
export async function spotifyFinish(code: string, state: string): Promise<string> {
	const o = offen.get(state);
	offen.delete(state);
	if (!o || o.until < Date.now()) throw new Error('Die Anmeldung ist abgelaufen – bitte neu starten.');
	const t = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: o.redirect });
	setSetting(TOKENS, { access: t.access, refresh: t.refresh, expires: t.expires, scope: t.scope ?? SCOPES } satisfies Tokens);
	const me = (await api<{ display_name?: string; id?: string; product?: string }>('/me')) ?? {};
	setSetting(CFG, { ...getSpotify(), konto: me.display_name || me.id || '', redirect: o.redirect });
	log.info('system', `Spotify verbunden (${me.display_name || me.id})`);
	// „product“ liefert Spotify seit 02/2026 nicht mehr – nur warnen, wenn es ausdrücklich kein Premium ist
	return !me.product || me.product === 'premium' ? '' : 'Hinweis: Zum Abspielen über die Spotify-Schnittstelle braucht das Konto Spotify Premium.';
}

let refreshing: Promise<string> | null = null;
async function accessToken(force = false): Promise<string> {
	const t = getSetting<Tokens | null>(TOKENS, null);
	if (!t?.refresh) throw new Error('Spotify ist in ViuCore nicht angemeldet (Verwaltung → Spotify).');
	if (!force && t.access && t.expires > Date.now()) return t.access;
	refreshing ??= tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh })
		.then((n) => {
			setSetting(TOKENS, { access: n.access, refresh: n.refresh || t.refresh, expires: n.expires, scope: n.scope || t.scope } satisfies Tokens);
			return n.access;
		})
		.finally(() => (refreshing = null));
	return refreshing;
}

async function api<T>(path: string, init: RequestInit = {}, nochmal = true): Promise<T | null> {
	const tok = await accessToken();
	const r = await fetch(API + path, { ...init, headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json', ...init.headers }, signal: AbortSignal.timeout(15_000) });
	if (r.status === 401 && nochmal) {
		await accessToken(true);
		return api<T>(path, init, false);
	}
	if (r.status === 204 || r.status === 202) return null;
	const txt = await r.text();
	const j = txt ? JSON.parse(txt) : null;
	if (!r.ok) {
		const m = String(j?.error?.message ?? r.status);
		if (r.status === 403 && (/scope/i.test(m) || spotifyRechteFehlen())) throw new Error('Spotify: Dafür bitte in der Verwaltung unter „Spotify“ einmal neu anmelden.');
		if (r.status === 403 && /premium/i.test(m)) throw new Error('Spotify: Abspielen geht nur mit Spotify Premium.');
		if (r.status === 404 && /device/i.test(m)) throw new Error('Spotify findet den Lautsprecher nicht – bitte einmal per Sprache Spotify darauf starten.');
		throw new Error(`Spotify: ${m}`);
	}
	return j as T;
}

// ---------- einheitliche Einträge für das Widget ----------
export interface Eintrag {
	uri: string; // spotify:… oder spotify://… (HA)
	title: string;
	sub: string;
	img: string;
	kind: string; // playlist, track, album, audiobook, show, episode, artist
}

type Bild = { url: string; width?: number | null }[] | undefined;
const bild = (b: Bild) => (b?.length ? ([...b].sort((x, y) => (x.width ?? 0) - (y.width ?? 0)).find((i) => (i.width ?? 300) >= 160) ?? b[0]).url : '');

// ---------- Home Assistant ----------
type HaKnoten = { title: string; media_content_id: string; media_content_type: string; thumbnail?: string | null; can_play?: boolean; children?: HaKnoten[] };

export async function haBibliothek(entity: string, id: string): Promise<Eintrag[]> {
	const r = await ha.command<HaKnoten>({ type: 'media_player/browse_media', entity_id: entity, media_content_type: id.replace(/^spotify:\/\//, ''), media_content_id: id });
	return (r?.children ?? [])
		.filter((c) => c.can_play)
		.slice(0, 200)
		.map((c) => ({ uri: c.media_content_id, title: c.title, sub: '', img: c.thumbnail ?? '', kind: c.media_content_type.replace(/^spotify:\/\//, '') }));
}

// ---------- eigene Schnittstelle ----------
type SpItem = { uri: string; name: string; images?: Bild; album?: { images?: Bild }; artists?: { name: string }[]; owner?: { display_name?: string }; authors?: { name: string }[]; publisher?: string; tracks?: { total?: number } };
const eintrag = (kind: string, i: SpItem): Eintrag => ({
	uri: i.uri,
	title: i.name,
	sub: kind === 'playlist' ? (i.owner?.display_name ?? '') : kind === 'audiobook' ? (i.authors?.map((a) => a.name).join(', ') ?? '') : (i.artists?.map((a) => a.name).join(', ') ?? i.publisher ?? ''),
	img: bild(i.images ?? i.album?.images),
	kind
});

export async function spotifySuche(q: string): Promise<Record<string, Eintrag[]>> {
	const typen = ['playlist', 'track', 'album', 'audiobook'];
	const j = await api<Record<string, { items?: (SpItem | null)[] }>>(`/search?${new URLSearchParams({ q, type: typen.join(','), limit: '10', market: 'from_token' })}`);
	const out: Record<string, Eintrag[]> = {};
	for (const t of typen) out[t] = (j?.[t + 's']?.items ?? []).filter((x): x is SpItem => !!x?.uri).map((x) => eintrag(t, x));
	return out;
}

export async function spotifyHoerbuecher(): Promise<Eintrag[]> {
	const j = await api<{ items?: (({ audiobook?: SpItem | null } & SpItem) | null)[] }>('/me/audiobooks?limit=50');
	// Spotify liefert für nicht mehr verfügbare Hörbücher null-Einträge
	return (j?.items ?? []).map((x) => x?.audiobook ?? x).filter((x): x is SpItem => !!x?.uri).map((x) => eintrag('audiobook', x));
}

const norm = (x: unknown) => String(x ?? '').toLowerCase().replace(/[^a-z0-9äöüß]/g, '');

async function geraetId(name: string): Promise<string | undefined> {
	if (!name) return undefined;
	const j = await api<{ devices?: { id: string; name: string }[] }>('/me/player/devices');
	const d = (j?.devices ?? []).find((x) => norm(x.name) === norm(name));
	if (!d) throw new Error(`Spotify sieht „${name}“ gerade nicht – bitte einmal per Sprache Spotify darauf starten.`);
	return d.id;
}

/** Abspielen: mit eigenem Zugang direkt über Spotify, sonst über Home Assistant */
export async function spotifyPlay(entity: string, uri: string, geraet: string, kontext = '') {
	if (spotifyConnected()) {
		const id = await geraetId(geraet);
		const q = id ? `?device_id=${encodeURIComponent(id)}` : '';
		let body: Record<string, unknown>;
		if (uri === 'spotify://current_user_saved_tracks') {
			const j = await api<{ items?: { track?: { uri?: string } }[] }>('/me/tracks?limit=50');
			body = { uris: (j?.items ?? []).map((x) => x.track?.uri).filter(Boolean) };
		} else if (kontext) body = { context_uri: kontext, offset: { uri } };
		else if (/^spotify:(track|episode|chapter):/.test(uri)) body = { uris: [uri] };
		else body = { context_uri: uri };
		await api(`/me/player/play${q}`, { method: 'PUT', body: JSON.stringify(body) });
		return;
	}
	// ohne eigenen Zugang: Home Assistant
	if (/^spotify:audiobook:/.test(uri)) throw new Error('Hörbücher brauchen den eigenen Spotify-Zugang (Verwaltung → Spotify).');
	const st = ha.states.get(entity);
	if (geraet && norm(st?.attributes?.source) !== norm(geraet)) {
		const quelle = ((st?.attributes?.source_list as string[] | undefined) ?? []).find((s) => norm(s) === norm(geraet));
		if (!quelle) throw new Error(`Spotify kennt „${geraet}“ nicht – bitte einmal per Sprache Spotify darauf starten.`);
		await ha.callService('media_player', 'select_source', { source: quelle }, { entity_id: entity });
	}
	if (uri === 'spotify://current_user_saved_tracks') {
		// HA spielt keine ganze Liste – ersten Titel starten, weitere in die Warteschlange
		const songs = await haBibliothek(entity, uri);
		if (!songs.length) throw new Error('Keine Lieblingssongs gefunden.');
		await ha.callService('media_player', 'play_media', { media_content_id: songs[0].uri, media_content_type: 'track' }, { entity_id: entity });
		void (async () => {
			for (const s of songs.slice(1, 25)) await ha.callService('media_player', 'play_media', { media_content_id: s.uri, media_content_type: 'track', enqueue: 'add' }, { entity_id: entity }).catch(() => {});
		})();
		return;
	}
	const typ = uri.split(':')[1] ?? 'playlist';
	await ha.callService('media_player', 'play_media', { media_content_id: uri, media_content_type: typ }, { entity_id: entity });
}

// ---------- Merken (♥), Warteschlange, zuletzt gehört, Hörbuch-Kapitel ----------
const MERKBAR = /^spotify:(track|album|audiobook|episode|show):[A-Za-z0-9]+$/;

/** Welche Einträge sind in „Meine Bibliothek“? (je Anfrage höchstens 40) */
export async function spotifyGemerkt(uris: string[]): Promise<Record<string, boolean>> {
	const liste = [...new Set(uris.filter((u) => MERKBAR.test(u)))].slice(0, 200);
	const out: Record<string, boolean> = {};
	for (let i = 0; i < liste.length; i += 40) {
		const teil = liste.slice(i, i + 40);
		const j = await api<boolean[]>(`/me/library/contains?${new URLSearchParams({ uris: teil.join(',') })}`);
		teil.forEach((u, k) => (out[u] = !!j?.[k]));
	}
	return out;
}

export async function spotifyMerken(uri: string, an: boolean) {
	if (!MERKBAR.test(uri)) throw new Error('Das lässt sich nicht merken.');
	await api(`/me/library?${new URLSearchParams({ uris: uri })}`, { method: an ? 'PUT' : 'DELETE' });
}

type QItem = SpItem & { type?: string; show?: { images?: Bild; name?: string }; audiobook?: { images?: Bild; name?: string } };
const queueEintrag = (i: QItem): Eintrag => ({
	...eintrag(i.type ?? 'track', i),
	img: bild(i.images ?? i.album?.images ?? i.show?.images ?? i.audiobook?.images),
	sub: i.artists?.map((a) => a.name).join(', ') || i.show?.name || i.audiobook?.name || ''
});

/** Was gerade läuft und was als Nächstes kommt */
export async function spotifyWarteschlange(): Promise<{ jetzt: Eintrag | null; danach: Eintrag[] }> {
	const j = await api<{ currently_playing?: QItem | null; queue?: (QItem | null)[] }>('/me/player/queue');
	const danach = (j?.queue ?? []).filter((x): x is QItem => !!x?.uri).map(queueEintrag);
	// Spotify wiederholt die Warteschlange bis 20 Einträge – doppelte am Ende weglassen
	const seen = new Set<string>();
	return { jetzt: j?.currently_playing?.uri ? queueEintrag(j.currently_playing) : null, danach: danach.filter((e) => !seen.has(e.uri) && !!seen.add(e.uri)).slice(0, 15) };
}

/** Als Nächstes spielen: mit eigenem Zugang direkt, sonst über Home Assistant (hinten anstellen) */
export async function spotifyEinreihen(entity: string, uri: string, geraet: string) {
	if (!/^spotify:(track|episode|chapter):[A-Za-z0-9]+$/.test(uri)) throw new Error('Nur einzelne Titel lassen sich einreihen.');
	if (spotifyConnected()) {
		const id = await geraetId(geraet).catch(() => undefined);
		await api(`/me/player/queue?${new URLSearchParams({ uri, ...(id ? { device_id: id } : {}) })}`, { method: 'POST' });
		return;
	}
	await ha.callService('media_player', 'play_media', { media_content_id: uri, media_content_type: 'track', enqueue: 'add' }, { entity_id: entity });
}

/** Zuletzt gehört (ohne Wiederholungen) */
export async function spotifyZuletzt(): Promise<Eintrag[]> {
	const j = await api<{ items?: ({ track?: QItem | null } | null)[] }>('/me/player/recently-played?limit=50');
	const seen = new Set<string>();
	return (j?.items ?? [])
		.map((x) => x?.track)
		.filter((t): t is QItem => !!t?.uri && !seen.has(t.uri) && !!seen.add(t.uri))
		.map((t) => eintrag('track', t));
}

export interface Kapitel {
	uri: string;
	title: string;
	dauer: number; // ms
	pos: number; // ms gehört
	fertig: boolean;
}
/** Hörbuch mit Kapiteln und Hörfortschritt */
export async function spotifyHoerbuch(id: string): Promise<{ buch: Eintrag; kapitel: Kapitel[] }> {
	if (!/^[A-Za-z0-9]+$/.test(id)) throw new Error('Ungültiges Hörbuch');
	type Kap = { uri: string; name: string; duration_ms?: number; resume_point?: { fully_played?: boolean; resume_position_ms?: number } | null };
	type Seite = { items?: (Kap | null)[]; next?: string | null };
	const b = await api<SpItem & { chapters?: Seite }>(`/audiobooks/${id}`);
	if (!b?.uri) throw new Error('Hörbuch nicht gefunden.');
	const roh: Kap[] = (b.chapters?.items ?? []).filter((x): x is Kap => !!x?.uri);
	let next = b.chapters?.next;
	while (next && roh.length < 500) {
		const s = await api<Seite>(`/audiobooks/${id}/chapters?limit=50&offset=${roh.length}`);
		const neu = (s?.items ?? []).filter((x): x is Kap => !!x?.uri);
		if (!neu.length) break;
		roh.push(...neu);
		next = s?.next;
	}
	return {
		buch: eintrag('audiobook', b),
		kapitel: roh.map((k) => ({ uri: k.uri, title: k.name, dauer: k.duration_ms ?? 0, pos: k.resume_point?.resume_position_ms ?? 0, fertig: !!k.resume_point?.fully_played }))
	};
}
