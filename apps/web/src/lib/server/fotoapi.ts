// Fotoquellen über die offiziellen Schnittstellen (eigene App-Registrierung, Anmeldung per Gerätecode):
//  • OneDrive: Microsoft Graph, Recht „Files.Read“ – beliebiger Ordner oder Album, privat und geschäftlich (Microsoft 365)
//  • Google Fotos: Picker-API, Recht „photospicker.mediaitems.readonly“ – Google erlaubt seit 2025 keinen Lesezugriff
//    auf ganze Alben mehr; man wählt die Fotos einmal in Google aus (Link/QR), ViuCore lädt sie herunter und speichert sie.
// Tokens liegen als secret.* in der Datenbank und verlassen den Server nie.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { VIUCORE_DATA } from '$app/env/private';
import { getSetting, setSetting } from './db';
import { log } from './log';
import { msBasis, msFehler, msMandant } from './microsoft';

export type Anbieter = 'onedrive' | 'google';
type Tokens = { access: string; refresh: string; expires: number };
type Pending = { deviceCode: string; until: number; clientId: string; mandant: string };

const SCOPE: Record<Anbieter, string> = {
	onedrive: 'Files.Read offline_access User.Read',
	google: 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly'
};
const TOKEN_KEY: Record<Anbieter, string> = { onedrive: 'secret.foto_onedrive', google: 'secret.foto_google' };
const GOOGLE_SECRET = 'secret.foto_google_secret';

export interface ApiConfig {
	onedrive: { clientId: string; mandant: string; ordner: string; album: string; konto: string };
	google: { clientId: string; konto: string };
}
const DEFAULT: ApiConfig = { onedrive: { clientId: '', mandant: '', ordner: '', album: '', konto: '' }, google: { clientId: '', konto: '' } };
export function getApi(): ApiConfig {
	const c = getSetting<Partial<ApiConfig>>('foto_api', {});
	return { onedrive: { ...DEFAULT.onedrive, ...c.onedrive }, google: { ...DEFAULT.google, ...c.google } };
}
export const hasGoogleSecret = () => !!getSetting(GOOGLE_SECRET, '');
export const apiConnected = (a: Anbieter) => !!getSetting<Tokens | null>(TOKEN_KEY[a], null)?.refresh;

export function saveApi(c: { onedrive?: Partial<ApiConfig['onedrive']>; google?: Partial<ApiConfig['google']> }, googleSecret?: string) {
	const cur = getApi();
	const id = (s: unknown) => String(s ?? '').trim().slice(0, 200);
	const o = { ...cur.onedrive, ...c.onedrive };
	const g = { ...cur.google, ...c.google };
	const next: ApiConfig = {
		onedrive: { clientId: id(o.clientId), mandant: msMandant(o.mandant), ordner: String(o.ordner ?? '').trim().replace(/^\/+|\/+$/g, '').slice(0, 300), album: id(o.album), konto: id(o.clientId) === cur.onedrive.clientId && msMandant(o.mandant) === cur.onedrive.mandant ? cur.onedrive.konto : '' },
		google: { clientId: id(g.clientId), konto: id(g.clientId) === cur.google.clientId ? cur.google.konto : '' }
	};
	if (next.onedrive.clientId && !/^[0-9a-f-]{36}$/i.test(next.onedrive.clientId)) throw new Error('OneDrive: die Anwendungs-ID (Client-ID) ist eine GUID, z. B. 1234abcd-…');
	if (next.google.clientId && !/\.apps\.googleusercontent\.com$/.test(next.google.clientId)) throw new Error('Google: die Client-ID endet auf .apps.googleusercontent.com');
	// andere Client-ID → alte Anmeldung passt nicht mehr
	if (next.onedrive.clientId !== cur.onedrive.clientId || next.onedrive.mandant !== cur.onedrive.mandant) disconnectApi('onedrive');
	if (next.google.clientId !== cur.google.clientId) disconnectApi('google');
	setSetting('foto_api', next);
	if (googleSecret !== undefined) setSetting(GOOGLE_SECRET, googleSecret.trim());
	listCache = null;
}

// ---------- Anmeldung per Gerätecode ----------
const pending = new Map<Anbieter, Pending>();

export async function startLogin(a: Anbieter): Promise<{ code: string; url: string }> {
	const clientId = getApi()[a].clientId;
	const mandant = getApi().onedrive.mandant;
	if (!clientId) throw new Error('Bitte zuerst die Client-ID eintragen und speichern.');
	const r =
		a === 'onedrive'
			? await fetch(msBasis(mandant) + '/devicecode', { method: 'POST', body: new URLSearchParams({ client_id: clientId, scope: SCOPE.onedrive }), signal: AbortSignal.timeout(15_000) })
			: await fetch('https://oauth2.googleapis.com/device/code', { method: 'POST', body: new URLSearchParams({ client_id: clientId, scope: SCOPE.google }), signal: AbortSignal.timeout(15_000) });
	const j = (await r.json().catch(() => ({}))) as { user_code?: string; device_code?: string; verification_uri?: string; verification_url?: string; expires_in?: number; error?: string; error_description?: string };
	if (!r.ok || !j.device_code) throw new Error(a === 'onedrive' ? `Microsoft lehnt ab: ${msFehler(j, r.status)}` : `Google lehnt ab: ${String(j.error_description ?? j.error ?? r.status).split(/\s*Trace ID/)[0]}`);
	pending.set(a, { deviceCode: j.device_code, until: Date.now() + (j.expires_in ?? 900) * 1000, clientId, mandant });
	return { code: j.user_code ?? '', url: j.verification_uri ?? j.verification_url ?? '' };
}

/** 'ok' | 'warten' | Fehlertext */
export async function pollLogin(a: Anbieter): Promise<string> {
	const p = pending.get(a);
	if (!p) return 'Keine Anmeldung offen.';
	if (Date.now() > p.until) {
		pending.delete(a);
		return 'Der Code ist abgelaufen – bitte neu starten.';
	}
	const body =
		a === 'onedrive'
			? new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: p.clientId, device_code: p.deviceCode })
			: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: p.clientId, client_secret: getSetting(GOOGLE_SECRET, ''), device_code: p.deviceCode });
	const r = await fetch(a === 'onedrive' ? msBasis(p.mandant) + '/token' : 'https://oauth2.googleapis.com/token', { method: 'POST', body, signal: AbortSignal.timeout(15_000) });
	const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string };
	if (j.access_token && j.refresh_token) {
		setSetting(TOKEN_KEY[a], { access: j.access_token, refresh: j.refresh_token, expires: Date.now() + (j.expires_in ?? 3600) * 1000 - 60_000 } satisfies Tokens);
		pending.delete(a);
		const cfg = getApi();
		cfg[a].konto = await kontoName(a, j.access_token).catch(() => '');
		setSetting('foto_api', cfg);
		log.info('fotorahmen', `${a === 'onedrive' ? 'OneDrive' : 'Google Fotos'} per API verbunden`);
		return 'ok';
	}
	if (j.error === 'authorization_pending' || j.error === 'slow_down') return 'warten';
	pending.delete(a);
	return a === 'onedrive' ? msFehler(j, `Fehler ${r.status}`) : (j.error_description ?? j.error ?? `Fehler ${r.status}`);
}

async function kontoName(a: Anbieter, tok: string): Promise<string> {
	if (a === 'onedrive') {
		const r = await fetch('https://graph.microsoft.com/v1.0/me?$select=displayName', { headers: { authorization: 'Bearer ' + tok } });
		return r.ok ? String(((await r.json()) as { displayName?: string }).displayName ?? '') : '';
	}
	return 'verbunden';
}

export function disconnectApi(a: Anbieter) {
	setSetting(TOKEN_KEY[a], null);
	const cfg = getSetting<Partial<ApiConfig>>('foto_api', {});
	if (cfg[a]) (cfg[a] as { konto: string }).konto = '';
	setSetting('foto_api', cfg);
	listCache = null;
}

async function token(a: Anbieter): Promise<string> {
	const t = getSetting<Tokens | null>(TOKEN_KEY[a], null);
	if (!t?.refresh) throw new Error(`${a === 'onedrive' ? 'OneDrive' : 'Google Fotos'}: nicht verbunden – unter Verwaltung → Fotos anmelden.`);
	if (t.access && Date.now() < t.expires) return t.access;
	const clientId = getApi()[a].clientId;
	const body =
		a === 'onedrive'
			? new URLSearchParams({ grant_type: 'refresh_token', client_id: clientId, refresh_token: t.refresh, scope: SCOPE.onedrive })
			: new URLSearchParams({ grant_type: 'refresh_token', client_id: clientId, client_secret: getSetting(GOOGLE_SECRET, ''), refresh_token: t.refresh });
	const r = await fetch(a === 'onedrive' ? msBasis(getApi().onedrive.mandant) + '/token' : 'https://oauth2.googleapis.com/token', { method: 'POST', body, signal: AbortSignal.timeout(15_000) });
	const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string };
	if (!j.access_token) throw new Error('Anmeldung abgelaufen – bitte neu verbinden (' + (j.error_description ?? r.status) + ')');
	setSetting(TOKEN_KEY[a], { access: j.access_token, refresh: j.refresh_token ?? t.refresh, expires: Date.now() + (j.expires_in ?? 3600) * 1000 - 60_000 } satisfies Tokens);
	return j.access_token;
}

// ---------- OneDrive über Microsoft Graph ----------
const GRAPH = 'https://graph.microsoft.com/v1.0';
async function graph<T>(path: string): Promise<T> {
	const r = await fetch(path.startsWith('http') ? path : GRAPH + path, { headers: { authorization: 'Bearer ' + (await token('onedrive')) }, signal: AbortSignal.timeout(20_000) });
	if (r.status === 404) throw new Error('OneDrive: Ordner oder Album nicht gefunden');
	if (!r.ok) throw new Error(`OneDrive: Zugriff fehlgeschlagen (${r.status})`);
	return (await r.json()) as T;
}
type DriveItem = { id: string; name: string; folder?: { childCount?: number }; image?: unknown; file?: { mimeType?: string }; bundle?: { album?: unknown; childCount?: number } };
const enc = (p: string) => p.split('/').map(encodeURIComponent).join('/');

/** Unterordner eines Pfads und (bei privatem OneDrive) die Alben – für die Auswahl in der Verwaltung */
export async function onedriveBrowse(pfad: string): Promise<{ ordner: { name: string; pfad: string; n: number }[]; alben: { id: string; name: string; n: number }[]; bilder: number }> {
	const p = pfad.replace(/^\/+|\/+$/g, '');
	const base = p ? `/me/drive/root:/${enc(p)}:/children` : '/me/drive/root/children';
	const items: DriveItem[] = [];
	let next: string | null = `${base}?$select=id,name,folder,image,file&$top=200`;
	for (let i = 0; next && i < 10; i++) {
		const j: { value: DriveItem[]; '@odata.nextLink'?: string } = await graph(next);
		items.push(...j.value);
		next = j['@odata.nextLink'] ?? null;
	}
	let alben: { id: string; name: string; n: number }[] = [];
	if (!p) {
		try {
			const j = await graph<{ value: DriveItem[] }>(`/me/drive/bundles?$filter=bundle/album ne null&$select=id,name,bundle&$top=200`);
			alben = j.value.map((b) => ({ id: b.id, name: b.name, n: b.bundle?.childCount ?? 0 }));
		} catch {
			// Alben gibt es nur bei privatem OneDrive
		}
	}
	return {
		ordner: items.filter((x) => x.folder).map((x) => ({ name: x.name, pfad: p ? `${p}/${x.name}` : x.name, n: x.folder?.childCount ?? 0 })).sort((a, b) => a.name.localeCompare(b.name, 'de')),
		alben,
		bilder: items.filter(isImage).length
	};
}
const isImage = (x: DriveItem) => !!x.image || /^image\/(jpeg|png|webp|heic|heif|gif)$/.test(x.file?.mimeType ?? '');

let listCache: { at: number; ids: string[] } | null = null;
export async function onedriveApiIds(force = false): Promise<string[]> {
	if (!force && listCache && Date.now() - listCache.at < 15 * 60_000) return listCache.ids;
	const c = getApi().onedrive;
	const base = c.album ? `/me/drive/items/${encodeURIComponent(c.album)}/children` : c.ordner ? `/me/drive/root:/${enc(c.ordner)}:/children` : '';
	if (!base) throw new Error('OneDrive: bitte einen Ordner oder ein Album auswählen.');
	const ids: string[] = [];
	let next: string | null = `${base}?$select=id,name,image,file&$top=500`;
	for (let i = 0; next && i < 20; i++) {
		const j: { value: DriveItem[]; '@odata.nextLink'?: string } = await graph(next);
		for (const it of j.value) if (isImage(it)) ids.push(it.id);
		next = j['@odata.nextLink'] ?? null;
	}
	listCache = { at: Date.now(), ids };
	return ids;
}
/** Bild in Bildschirmgröße (Graph-Vorschaubild 1920×1200, sonst das Original) */
export async function onedriveApiImage(id: string): Promise<Response | null> {
	const tok = await token('onedrive');
	const h = { authorization: 'Bearer ' + tok };
	const e = encodeURIComponent(id);
	for (const u of [`${GRAPH}/me/drive/items/${e}/thumbnails/0/c1920x1200/content`, `${GRAPH}/me/drive/items/${e}/thumbnails/0/large/content`, `${GRAPH}/me/drive/items/${e}/content`]) {
		const r = await fetch(u, { headers: h, signal: AbortSignal.timeout(60_000) });
		if (r.ok) return r;
	}
	return null;
}

// ---------- Google Fotos über die Picker-API ----------
const PICKER = 'https://photospicker.googleapis.com/v1';
const GDIR = join(VIUCORE_DATA, 'fotos-google');
type Session = { id: string; pickerUri: string; until: number; modus: 'neu' | 'dazu' };
let session: Session | null = null;
export type PickStatus = { state: 'aus' } | { state: 'auswahl'; url: string } | { state: 'laden'; done: number; total: number } | { state: 'fertig'; n: number } | { state: 'fehler'; text: string };
let status: PickStatus = { state: 'aus' };
export const pickStatus = () => status;

async function picker<T>(path: string, init: RequestInit = {}): Promise<T> {
	const r = await fetch(PICKER + path, { ...init, headers: { authorization: 'Bearer ' + (await token('google')), 'content-type': 'application/json', ...(init.headers ?? {}) }, signal: AbortSignal.timeout(20_000) });
	if (!r.ok) {
		const t = await r.text().catch(() => '');
		throw new Error(`Google Fotos: ${r.status === 403 ? 'kein Zugriff – ist die „Google Photos Picker API“ im Google-Cloud-Projekt aktiviert?' : 'Fehler ' + r.status} ${t.slice(0, 160)}`);
	}
	return (init.method === 'DELETE' ? {} : await r.json()) as T;
}

/** Auswahl starten: liefert den Link, unter dem man in Google Fotos die Bilder auswählt */
export async function googlePickStart(modus: 'neu' | 'dazu'): Promise<string> {
	if (session) await picker(`/sessions/${session.id}`, { method: 'DELETE' }).catch(() => {});
	const s = await picker<{ id: string; pickerUri: string; expireTime?: string }>('/sessions', { method: 'POST', body: '{}' });
	session = { id: s.id, pickerUri: s.pickerUri, until: s.expireTime ? Date.parse(s.expireTime) : Date.now() + 3600_000, modus };
	status = { state: 'auswahl', url: s.pickerUri };
	return s.pickerUri;
}

/** Einmal nachfragen; ist die Auswahl fertig, werden die Bilder im Hintergrund geladen */
export async function googlePickPoll(): Promise<PickStatus> {
	if (!session || status.state !== 'auswahl') return status;
	if (Date.now() > session.until) {
		session = null;
		return (status = { state: 'fehler', text: 'Die Auswahl ist abgelaufen – bitte neu starten.' });
	}
	const s = await picker<{ mediaItemsSet?: boolean }>(`/sessions/${session.id}`);
	if (!s.mediaItemsSet) return status;
	const sess = session;
	session = null;
	status = { state: 'laden', done: 0, total: 0 };
	download(sess).catch((e) => (status = { state: 'fehler', text: (e as Error).message }));
	return status;
}

async function download(s: Session) {
	type Item = { id: string; type?: string; mediaFile?: { baseUrl: string; mimeType?: string } };
	const items: Item[] = [];
	let pageToken = '';
	for (let i = 0; i < 40; i++) {
		const j = await picker<{ mediaItems?: Item[]; nextPageToken?: string }>(`/mediaItems?sessionId=${encodeURIComponent(s.id)}&pageSize=100${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`);
		items.push(...(j.mediaItems ?? []));
		if (!j.nextPageToken) break;
		pageToken = j.nextPageToken;
	}
	const photos = items.filter((x) => x.mediaFile?.baseUrl && (x.type === 'PHOTO' || /^image\//.test(x.mediaFile.mimeType ?? ''))).slice(0, 1000);
	if (s.modus === 'neu' && existsSync(GDIR)) rmSync(GDIR, { recursive: true, force: true });
	mkdirSync(GDIR, { recursive: true });
	status = { state: 'laden', done: 0, total: photos.length };
	const tok = await token('google');
	let done = 0;
	for (const it of photos) {
		// Basis-URLs gelten nur ca. 60 Minuten – deshalb sofort herunterladen und lokal speichern
		const r = await fetch(it.mediaFile!.baseUrl + '=w1920-h1200', { headers: { authorization: 'Bearer ' + tok }, signal: AbortSignal.timeout(60_000) }).catch(() => null);
		if (r?.ok) writeFileSync(join(GDIR, fileId(it.id) + '.jpg'), Buffer.from(await r.arrayBuffer()));
		status = { state: 'laden', done: ++done, total: photos.length };
	}
	await picker(`/sessions/${s.id}`, { method: 'DELETE' }).catch(() => {});
	status = { state: 'fertig', n: googleApiIds().length };
	log.info('fotorahmen', `Google Fotos: ${photos.length} Bilder übernommen`);
}
const fileId = (id: string) => createHash('sha1').update(id).digest('hex').slice(0, 24);

export function googleApiIds(): string[] {
	if (!existsSync(GDIR)) return [];
	return readdirSync(GDIR).filter((f) => /^[0-9a-f]{24}\.jpg$/.test(f)).map((f) => f.slice(0, 24));
}
export function googleApiImage(id: string): Response | null {
	if (!/^[0-9a-f]{24}$/.test(id)) return null;
	const p = join(GDIR, id + '.jpg');
	if (!existsSync(p)) return null;
	return new Response(readFileSync(p), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } });
}
export function googleApiClear() {
	if (existsSync(GDIR)) rmSync(GDIR, { recursive: true, force: true });
	status = { state: 'aus' };
}
