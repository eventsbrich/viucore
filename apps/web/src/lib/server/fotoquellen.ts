// Weitere Fotoquellen für den Fotorahmen: Synology Photos (Konto auf dem NAS), Google Fotos (geteilter Album-Link),
// OneDrive (geteilter Ordner-Link). Bilder laufen immer über ViuCore – Zugangsdaten bleiben im Server.
import { getSetting, setSetting } from './db';
import { log } from './log';
import { googleApiIds, googleApiImage, onedriveApiIds, onedriveApiImage } from './fotoapi';

export type Quelle = 'synology' | 'google' | 'onedrive';
export interface QuellenConfig {
	synology: { url: string; user: string; album: string; space: 'personal' | 'shared' };
	google: { link: string; modus: 'link' | 'api' };
	onedrive: { link: string; modus: 'link' | 'api' };
}
const DEFAULT: QuellenConfig = { synology: { url: '', user: '', album: '', space: 'personal' }, google: { link: '', modus: 'link' }, onedrive: { link: '', modus: 'link' } };
export const getQuellen = (): QuellenConfig => {
	const c = getSetting<Partial<QuellenConfig>>('foto_quellen', {});
	return { synology: { ...DEFAULT.synology, ...c.synology }, google: { ...DEFAULT.google, ...c.google }, onedrive: { ...DEFAULT.onedrive, ...c.onedrive } };
};
export const hasSynologyPass = () => !!getSetting('secret.synology_pass', '');

const URL_OK = /^https?:\/\/[^\s]+$/;
export function saveQuellen(c: Partial<QuellenConfig>, synologyPass?: string) {
	const cur = getQuellen();
	const s = { ...cur.synology, ...c.synology };
	s.url = String(s.url ?? '').trim().replace(/\/+$/, '');
	if (s.url && !URL_OK.test(s.url)) throw new Error('Synology: Adresse mit http:// oder https:// angeben, z. B. https://nas:5001');
	s.user = String(s.user ?? '').trim().slice(0, 64);
	s.album = String(s.album ?? '').slice(0, 32);
	s.space = s.space === 'shared' ? 'shared' : 'personal';
	const g = { link: String(c.google?.link ?? cur.google.link).trim(), modus: (c.google?.modus ?? cur.google.modus) === 'api' ? ('api' as const) : ('link' as const) };
	if (g.link && !/^https:\/\/(photos\.app\.goo\.gl|photos\.google\.com)\//.test(g.link)) throw new Error('Google Fotos: bitte den Link eines geteilten Albums angeben (photos.app.goo.gl/… oder photos.google.com/share/…)');
	const o = { link: String(c.onedrive?.link ?? cur.onedrive.link).trim(), modus: (c.onedrive?.modus ?? cur.onedrive.modus) === 'api' ? ('api' as const) : ('link' as const) };
	if (o.link && !/^https:\/\/(1drv\.ms|onedrive\.live\.com)\//.test(o.link)) throw new Error('OneDrive: bitte einen Freigabe-Link angeben (1drv.ms/… oder onedrive.live.com/…)');
	setSetting('foto_quellen', { synology: s, google: g, onedrive: o } satisfies QuellenConfig);
	if (synologyPass !== undefined) setSetting('secret.synology_pass', synologyPass);
	cache.clear();
	syno = null;
}

// ---------- gemeinsamer Zwischenspeicher ----------
const cache = new Map<Quelle, { at: number; ids: string[]; urls: Map<string, string> }>();
const FRESH = 5 * 60_000; // neue Fotos spätestens nach 5 Minuten

// ---------- Synology Photos ----------
let syno: { sid: string; at: number } | null = null;
async function synoCall(params: Record<string, string>, retry = true): Promise<Response> {
	const c = getQuellen().synology;
	if (!c.url || !c.user) throw new Error('Synology ist nicht eingerichtet.');
	if (!syno || Date.now() - syno.at > 6 * 3600_000) {
		const body = new URLSearchParams({ api: 'SYNO.API.Auth', version: '7', method: 'login', account: c.user, passwd: getSetting('secret.synology_pass', ''), format: 'sid' });
		const r = await fetch(c.url + '/webapi/entry.cgi', { method: 'POST', body, signal: AbortSignal.timeout(15_000) });
		const j = (await r.json().catch(() => ({}))) as { success?: boolean; data?: { sid?: string }; error?: { code?: number } };
		if (!j.success || !j.data?.sid) throw new Error(j.error?.code === 400 || j.error?.code === 401 ? 'Synology: Benutzer oder Passwort falsch' : j.error?.code === 403 ? 'Synology: Konto braucht eine Bestätigung (2-Faktor) – bitte ein eigenes Konto ohne 2-Faktor nutzen' : `Synology: Anmeldung fehlgeschlagen (${j.error?.code ?? r.status})`);
		syno = { sid: j.data.sid, at: Date.now() };
	}
	const r = await fetch(c.url + '/webapi/entry.cgi', { method: 'POST', body: new URLSearchParams({ ...params, _sid: syno.sid }), signal: AbortSignal.timeout(30_000) });
	// abgelaufene Sitzung → einmal neu anmelden
	if (retry && (r.headers.get('content-type') ?? '').includes('json')) {
		const j = (await r.clone().json().catch(() => null)) as { success?: boolean; error?: { code?: number } } | null;
		if (j && !j.success && (j.error?.code === 119 || j.error?.code === 106)) {
			syno = null;
			return synoCall(params, false);
		}
	}
	return r;
}
const synoApi = (kind: 'Album' | 'Item' | 'Thumbnail') => {
	const team = getQuellen().synology.space === 'shared';
	return kind === 'Thumbnail' ? (team ? 'SYNO.FotoTeam.Thumbnail' : 'SYNO.Foto.Thumbnail') : (team ? 'SYNO.FotoTeam.Browse.' : 'SYNO.Foto.Browse.') + kind;
};
export async function synologyAlbums(): Promise<{ id: string; name: string; count: number }[]> {
	const r = await synoCall({ api: synoApi('Album'), version: '1', method: 'list', offset: '0', limit: '500' });
	const j = (await r.json()) as { success?: boolean; data?: { list?: { id: number; name: string; item_count: number }[] }; error?: { code?: number } };
	if (!j.success) throw new Error(`Synology: Alben nicht lesbar (${j.error?.code ?? '?'})`);
	return (j.data?.list ?? []).map((a) => ({ id: String(a.id), name: a.name, count: a.item_count }));
}
async function synologyList(): Promise<{ ids: string[]; urls: Map<string, string> }> {
	const c = getQuellen().synology;
	if (!c.album) return { ids: [], urls: new Map() };
	const ids: string[] = [];
	const urls = new Map<string, string>();
	for (let offset = 0; offset < 5000; offset += 500) {
		const r = await synoCall({ api: synoApi('Item'), version: '1', method: 'list', album_id: c.album, offset: String(offset), limit: '500', additional: '["thumbnail"]' });
		const j = (await r.json()) as { success?: boolean; data?: { list?: { id: number; type: string; additional?: { thumbnail?: { cache_key?: string } } }[] }; error?: { code?: number } };
		if (!j.success) throw new Error(`Synology: Album nicht lesbar (${j.error?.code ?? '?'})`);
		const list = j.data?.list ?? [];
		for (const it of list) {
			if (it.type !== 'photo') continue;
			const id = String(it.id);
			ids.push(id);
			urls.set(id, it.additional?.thumbnail?.cache_key ?? '');
		}
		if (list.length < 500) break;
	}
	return { ids, urls };
}
async function synologyImage(id: string, key: string): Promise<Response> {
	// je nach DSM-Version Version 2 oder 1 der Schnittstelle
	for (const version of ['2', '1']) {
		const r = await synoCall({ api: synoApi('Thumbnail'), version, method: 'get', id, cache_key: key, type: 'unit', size: 'xl' });
		if (r.ok && !(r.headers.get('content-type') ?? '').includes('json')) return r;
	}
	throw new Error('Synology: Bild nicht lesbar');
}

// ---------- Google Fotos (geteiltes Album) ----------
async function googleList(): Promise<{ ids: string[]; urls: Map<string, string> }> {
	const link = getQuellen().google.link;
	if (!link) return { ids: [], urls: new Map() };
	const r = await fetch(link, { headers: { 'accept-language': 'de-DE,de;q=0.9', 'user-agent': 'Mozilla/5.0 ViuCore' }, redirect: 'follow', signal: AbortSignal.timeout(20_000) });
	if (!r.ok) throw new Error(`Google Fotos: Album nicht erreichbar (${r.status})`);
	const html = await r.text();
	// Bildadressen stehen im Seitenquelltext (lh3.googleusercontent.com/pw/…); Profil-/Vorschaubilder sind kürzer
	const found = [...new Set([...html.matchAll(/https:\/\/lh3\.googleusercontent\.com\/pw\/[A-Za-z0-9_-]{60,}/g)].map((m) => m[0]))];
	if (!found.length) throw new Error('Google Fotos: keine Bilder gefunden – ist das Album über einen Link geteilt?');
	const urls = new Map<string, string>();
	const ids = found.map((u, i) => {
		const id = 'g' + i;
		urls.set(id, u + '=w1920-h1200');
		return id;
	});
	return { ids, urls };
}

// ---------- OneDrive (geteilter Ordner, privates OneDrive) ----------
const shareId = (link: string) => 'u!' + Buffer.from(link).toString('base64').replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
async function onedriveList(): Promise<{ ids: string[]; urls: Map<string, string> }> {
	const link = getQuellen().onedrive.link;
	if (!link) return { ids: [], urls: new Map() };
	let next: string | null = `https://api.onedrive.com/v1.0/shares/${shareId(link)}/root/children?$top=500`;
	const ids: string[] = [];
	const urls = new Map<string, string>();
	for (let n = 0; next && n < 10; n++) {
		const r: Response = await fetch(next, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
		if (r.status === 401 || r.status === 403) throw new Error('OneDrive: Microsoft lässt den Ordner ohne Anmeldung nicht lesen – Link auf „Jeder mit dem Link“ stellen; geht es dann noch nicht, OneDrive per Cloud Sync auf die Synology spiegeln');
		if (r.status === 404) throw new Error('OneDrive: Ordner nicht gefunden – ist der Link richtig und auf „Jeder mit dem Link“ freigegeben?');
		if (!r.ok) throw new Error(`OneDrive: Ordner nicht lesbar (${r.status})`);
		const j = (await r.json()) as { value?: { id: string; image?: unknown; file?: { mimeType?: string }; '@content.downloadUrl'?: string }[]; '@odata.nextLink'?: string };
		for (const it of j.value ?? []) {
			const isImg = !!it.image || /^image\//.test(it.file?.mimeType ?? '');
			if (!isImg || !it['@content.downloadUrl']) continue;
			ids.push(it.id);
			urls.set(it.id, it['@content.downloadUrl']);
		}
		next = j['@odata.nextLink'] ?? null;
	}
	if (!ids.length) throw new Error('OneDrive: keine Bilder im Ordner gefunden');
	return { ids, urls };
}

// ---------- öffentlich ----------
const LIST = { synology: synologyList, google: googleList, onedrive: onedriveList };

/** Bild-IDs einer Quelle (zwischengespeichert; bei Fehlern der letzte gute Stand) */
export async function quelleIds(q: Quelle, force = false): Promise<string[]> {
	// über die offizielle Schnittstelle (Verwaltung → Fotos → „per Anmeldung“)
	const m = getQuellen();
	if (q === 'google' && m.google.modus === 'api') return googleApiIds();
	if (q === 'onedrive' && m.onedrive.modus === 'api') {
		try {
			return await onedriveApiIds(force);
		} catch (e) {
			log.warn('fotorahmen', (e as Error).message);
			if (force) throw e;
			return [];
		}
	}
	const hit = cache.get(q);
	if (!force && hit && Date.now() - hit.at < FRESH) return hit.ids;
	try {
		const r = await LIST[q]();
		cache.set(q, { at: Date.now(), ...r });
		return r.ids;
	} catch (e) {
		log.warn('fotorahmen', (e as Error).message);
		if (force) throw e;
		return hit?.ids ?? [];
	}
}

/** Ein Bild der Quelle über ViuCore ausliefern */
export async function quelleImage(q: Quelle, id: string, klein = false): Promise<Response | null> {
	if (!/^[A-Za-z0-9!_.-]{1,80}$/.test(id)) return null;
	const m = getQuellen();
	if (q === 'google' && m.google.modus === 'api') return googleApiImage(id);
	if (q === 'onedrive' && m.onedrive.modus === 'api') {
		const r = await onedriveApiImage(id, klein);
		return r ? new Response(r.body, { headers: { 'Content-Type': r.headers.get('content-type') ?? 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } }) : null;
	}
	let hit = cache.get(q);
	if (!hit?.urls.has(id)) {
		await quelleIds(q, false);
		hit = cache.get(q);
	}
	if (!hit?.urls.has(id)) return null;
	const ref = hit.urls.get(id)!;
	let r: Response;
	if (q === 'synology') r = await synologyImage(id, ref);
	else {
		r = await fetch(ref, { signal: AbortSignal.timeout(60_000) });
		// OneDrive-Download-Links laufen nach ca. 1 Stunde ab → Liste neu holen
		if (!r.ok && q === 'onedrive') {
			await quelleIds(q, true).catch(() => {});
			const fresh = cache.get(q)?.urls.get(id);
			if (fresh) r = await fetch(fresh, { signal: AbortSignal.timeout(60_000) });
		}
	}
	if (!r.ok) return null;
	return new Response(r.body, { headers: { 'Content-Type': r.headers.get('content-type') ?? 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } });
}
