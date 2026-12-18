// Sicherung zusätzlich in die Cloud: Synology (File Station), OneDrive (Microsoft Graph, App-Ordner), Google Drive (nur eigene Dateien).
// Anmeldung bei Microsoft/Google per Gerätecode (Code auf microsoft.com/devicelogin bzw. google.com/device eingeben).
// Zugangsdaten gehen nie unverschlüsselt in die Cloud: ohne Sicherungs-Passwort ohne Zugangsdaten, mit Passwort komplett und AES-256-GCM-verschlüsselt.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { getSetting, setSetting } from './db';
import { log } from './log';
import { createBackup, type BackupFile } from './backup';
import { msBasis, msFehler, msMandant } from './microsoft';

export type Ziel = 'synology' | 'onedrive' | 'google';
export interface CloudConfig {
	keep: number; // so viele Sicherungen je Ziel behalten
	synology: { on: boolean; url: string; user: string; path: string };
	onedrive: { on: boolean; clientId: string; mandant: string };
	google: { on: boolean; clientId: string };
}
const DEFAULT: CloudConfig = { keep: 10, synology: { on: false, url: '', user: '', path: '/home/ViuCore-Sicherungen' }, onedrive: { on: false, clientId: '', mandant: '' }, google: { on: false, clientId: '' } };
export const getCloud = (): CloudConfig => {
	const c = getSetting<Partial<CloudConfig>>('backup_cloud', {});
	return { keep: c.keep ?? DEFAULT.keep, synology: { ...DEFAULT.synology, ...c.synology }, onedrive: { ...DEFAULT.onedrive, ...c.onedrive }, google: { ...DEFAULT.google, ...c.google } };
};
type Status = { at: number; ok: boolean; text: string };
export const cloudStatus = () => getSetting<Partial<Record<Ziel, Status>>>('backup_cloud_state', {});
const setStatus = (z: Ziel, s: Status) => setSetting('backup_cloud_state', { ...cloudStatus(), [z]: s });

export const connected = () => ({
	synology: !!getSetting('secret.backup_synology_pass', ''),
	onedrive: !!getSetting<Tokens | null>('secret.backup_onedrive', null)?.refresh,
	google: !!getSetting<Tokens | null>('secret.backup_google', null)?.refresh,
	password: !!getSetting('secret.backup_pass', '')
});

export function saveCloud(c: Partial<CloudConfig>, s: { synologyPass?: string; googleSecret?: string; backupPass?: string }) {
	const cur = getCloud();
	const syn = { ...cur.synology, ...c.synology };
	syn.url = String(syn.url ?? '').trim().replace(/\/+$/, '');
	if (syn.url && !/^https?:\/\/[^\s]+$/.test(syn.url)) throw new Error('Synology: Adresse mit http:// oder https:// angeben');
	syn.path = '/' + String(syn.path || DEFAULT.synology.path).replace(/^\/+|\/+$/g, '');
	const id = (v: unknown) => String(v ?? '').trim().slice(0, 200);
	setSetting('backup_cloud', {
		keep: Math.max(1, Math.min(100, Math.round(Number(c.keep ?? cur.keep) || 10))),
		synology: { on: !!syn.on, url: syn.url, user: String(syn.user ?? '').slice(0, 64), path: syn.path },
		onedrive: { on: !!c.onedrive?.on, clientId: id(c.onedrive?.clientId ?? cur.onedrive.clientId), mandant: msMandant(c.onedrive?.mandant ?? cur.onedrive.mandant) },
		google: { on: !!c.google?.on, clientId: id(c.google?.clientId ?? cur.google.clientId) }
	} satisfies CloudConfig);
	if (s.synologyPass) setSetting('secret.backup_synology_pass', s.synologyPass);
	if (s.googleSecret) setSetting('secret.backup_google_secret', s.googleSecret.trim());
	if (s.backupPass !== undefined && s.backupPass !== '') {
		if (s.backupPass.length < 8) throw new Error('Das Sicherungs-Passwort braucht mindestens 8 Zeichen.');
		setSetting('secret.backup_pass', s.backupPass);
	}
	synoSid = null;
}
export const clearBackupPassword = () => setSetting('secret.backup_pass', '');

// ---------- Verschlüsselung ----------
export interface Encrypted {
	viucore: 'sicherung-verschluesselt';
	format: 1;
	created: number;
	salt: string;
	iv: string;
	tag: string;
	data: string;
}
const keyFor = (pass: string, salt: Buffer) => scryptSync(pass, salt, 32);
export function encrypt(b: BackupFile, pass: string): Encrypted {
	const salt = randomBytes(16);
	const iv = randomBytes(12);
	const c = createCipheriv('aes-256-gcm', keyFor(pass, salt), iv);
	const data = Buffer.concat([c.update(JSON.stringify(b), 'utf8'), c.final()]);
	return { viucore: 'sicherung-verschluesselt', format: 1, created: b.created, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
}
export const isEncrypted = (x: unknown): x is Encrypted => !!x && typeof x === 'object' && (x as Encrypted).viucore === 'sicherung-verschluesselt';
export function decrypt(e: Encrypted, pass: string): unknown {
	try {
		const d = createDecipheriv('aes-256-gcm', keyFor(pass, Buffer.from(e.salt, 'base64')), Buffer.from(e.iv, 'base64'));
		d.setAuthTag(Buffer.from(e.tag, 'base64'));
		return JSON.parse(Buffer.concat([d.update(Buffer.from(e.data, 'base64')), d.final()]).toString('utf8'));
	} catch {
		throw new Error('Passwort falsch oder Datei beschädigt.');
	}
}

/** Inhalt für die Cloud: verschlüsselt mit Zugangsdaten – oder unverschlüsselt ohne */
function cloudContent(): { name: string; body: string } {
	const pass = getSetting('secret.backup_pass', '');
	const d = new Date();
	const p = (n: number) => String(n).padStart(2, '0');
	const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}-${p(d.getMinutes())}`;
	if (pass) return { name: `viucore-${stamp}.viucore`, body: JSON.stringify(encrypt(createBackup(true), pass)) };
	return { name: `viucore-${stamp}.json`, body: JSON.stringify(createBackup(false)) };
}
const OURS = /^viucore-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}\.(json|viucore)$/;

// ---------- OAuth per Gerätecode (Microsoft / Google) ----------
type Tokens = { access: string; refresh: string; expires: number };
type Device = { userCode: string; url: string; deviceCode: string; interval: number; until: number };
const pending = new Map<'onedrive' | 'google', Device>();
const MS_SCOPE = 'Files.ReadWrite.AppFolder offline_access';
const G_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export async function startDeviceLogin(z: 'onedrive' | 'google'): Promise<{ code: string; url: string }> {
	const c = getCloud();
	const clientId = z === 'onedrive' ? c.onedrive.clientId : c.google.clientId;
	if (!clientId) throw new Error('Bitte zuerst die Client-ID eintragen und speichern.');
	const r = z === 'onedrive'
		? await fetch(msBasis(c.onedrive.mandant) + '/devicecode', { method: 'POST', body: new URLSearchParams({ client_id: clientId, scope: MS_SCOPE }) })
		: await fetch('https://oauth2.googleapis.com/device/code', { method: 'POST', body: new URLSearchParams({ client_id: clientId, scope: G_SCOPE }) });
	const j = (await r.json()) as { user_code?: string; device_code?: string; verification_uri?: string; verification_url?: string; interval?: number; expires_in?: number; error_description?: string; error?: string };
	if (!r.ok || !j.device_code) throw new Error(z === 'onedrive' ? `Microsoft lehnt ab: ${msFehler(j, r.status)}` : `Google lehnt ab: ${j.error_description ?? j.error ?? r.status}`);
	const d: Device = { userCode: j.user_code!, url: j.verification_uri ?? j.verification_url ?? '', deviceCode: j.device_code, interval: j.interval ?? 5, until: Date.now() + (j.expires_in ?? 900) * 1000 };
	pending.set(z, d);
	return { code: d.userCode, url: d.url };
}

/** Einmal nachfragen, ob die Anmeldung bestätigt wurde: 'ok' | 'warten' | Fehlertext */
export async function pollDeviceLogin(z: 'onedrive' | 'google'): Promise<'ok' | 'warten' | string> {
	const d = pending.get(z);
	if (!d) return 'Keine Anmeldung offen.';
	if (Date.now() > d.until) {
		pending.delete(z);
		return 'Der Code ist abgelaufen – bitte neu starten.';
	}
	const c = getCloud();
	const body =
		z === 'onedrive'
			? new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: c.onedrive.clientId, device_code: d.deviceCode })
			: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: c.google.clientId, client_secret: getSetting('secret.backup_google_secret', ''), device_code: d.deviceCode });
	const r = await fetch(z === 'onedrive' ? msBasis(c.onedrive.mandant) + '/token' : 'https://oauth2.googleapis.com/token', { method: 'POST', body });
	const j = (await r.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string };
	if (j.access_token && j.refresh_token) {
		setSetting(z === 'onedrive' ? 'secret.backup_onedrive' : 'secret.backup_google', { access: j.access_token, refresh: j.refresh_token, expires: Date.now() + (j.expires_in ?? 3600) * 1000 - 60_000 } satisfies Tokens);
		pending.delete(z);
		log.info('sicherung', `${z === 'onedrive' ? 'OneDrive' : 'Google Drive'} verbunden`);
		return 'ok';
	}
	if (j.error === 'authorization_pending' || j.error === 'slow_down') return 'warten';
	pending.delete(z);
	return z === 'onedrive' ? msFehler(j, `Fehler ${r.status}`) : (j.error_description ?? j.error ?? `Fehler ${r.status}`);
}
export const disconnect = (z: 'onedrive' | 'google') => setSetting(z === 'onedrive' ? 'secret.backup_onedrive' : 'secret.backup_google', null);

async function accessToken(z: 'onedrive' | 'google'): Promise<string> {
	const key = z === 'onedrive' ? 'secret.backup_onedrive' : 'secret.backup_google';
	const t = getSetting<Tokens | null>(key, null);
	if (!t?.refresh) throw new Error('Nicht verbunden – bitte in der Verwaltung anmelden.');
	if (t.access && Date.now() < t.expires) return t.access;
	const c = getCloud();
	const body =
		z === 'onedrive'
			? new URLSearchParams({ grant_type: 'refresh_token', client_id: c.onedrive.clientId, refresh_token: t.refresh, scope: MS_SCOPE })
			: new URLSearchParams({ grant_type: 'refresh_token', client_id: c.google.clientId, client_secret: getSetting('secret.backup_google_secret', ''), refresh_token: t.refresh });
	const r = await fetch(z === 'onedrive' ? msBasis(c.onedrive.mandant) + '/token' : 'https://oauth2.googleapis.com/token', { method: 'POST', body });
	const j = (await r.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string };
	if (!j.access_token) throw new Error('Anmeldung abgelaufen – bitte neu verbinden (' + (j.error_description ?? r.status) + ')');
	setSetting(key, { access: j.access_token, refresh: j.refresh_token ?? t.refresh, expires: Date.now() + (j.expires_in ?? 3600) * 1000 - 60_000 } satisfies Tokens);
	return j.access_token;
}

// ---------- OneDrive (App-Ordner „Apps/ViuCore“) ----------
const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive/special/approot';
async function onedriveUpload(name: string, body: string) {
	const tok = await accessToken('onedrive');
	const buf = Buffer.from(body);
	if (buf.length <= 4 * 1024 * 1024) {
		const r = await fetch(`${GRAPH}:/${encodeURIComponent(name)}:/content`, { method: 'PUT', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/octet-stream' }, body: buf });
		if (!r.ok) throw new Error(`OneDrive: Hochladen fehlgeschlagen (${r.status})`);
		return;
	}
	// große Dateien: Upload-Sitzung in 5-MB-Stücken
	const s = await fetch(`${GRAPH}:/${encodeURIComponent(name)}:/createUploadSession`, { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: '{}' });
	const { uploadUrl } = (await s.json()) as { uploadUrl?: string };
	if (!uploadUrl) throw new Error(`OneDrive: Upload-Sitzung fehlgeschlagen (${s.status})`);
	const CH = 5 * 1024 * 1024;
	for (let i = 0; i < buf.length; i += CH) {
		const part = buf.subarray(i, i + CH);
		const r = await fetch(uploadUrl, { method: 'PUT', headers: { 'content-range': `bytes ${i}-${i + part.length - 1}/${buf.length}` }, body: part });
		if (!r.ok && r.status !== 202) throw new Error(`OneDrive: Hochladen fehlgeschlagen (${r.status})`);
	}
}
async function onedriveCleanup(keep: number) {
	const tok = await accessToken('onedrive');
	const r = await fetch(`${GRAPH}/children?$select=id,name,createdDateTime&$top=500`, { headers: { authorization: 'Bearer ' + tok } });
	const j = (await r.json()) as { value?: { id: string; name: string; createdDateTime: string }[] };
	const ours = (j.value ?? []).filter((f) => OURS.test(f.name)).sort((a, b) => (a.name < b.name ? 1 : -1));
	for (const f of ours.slice(keep)) await fetch(`https://graph.microsoft.com/v1.0/me/drive/items/${f.id}`, { method: 'DELETE', headers: { authorization: 'Bearer ' + tok } });
}

// ---------- Google Drive (Ordner „ViuCore Sicherungen“, nur von ViuCore angelegte Dateien) ----------
async function googleFolder(tok: string): Promise<string> {
	const known = getSetting('backup_google_folder', '');
	if (known) {
		const r = await fetch(`https://www.googleapis.com/drive/v3/files/${known}?fields=id,trashed`, { headers: { authorization: 'Bearer ' + tok } });
		if (r.ok && !((await r.json()) as { trashed?: boolean }).trashed) return known;
	}
	const r = await fetch('https://www.googleapis.com/drive/v3/files', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'ViuCore Sicherungen', mimeType: 'application/vnd.google-apps.folder' }) });
	const j = (await r.json()) as { id?: string };
	if (!j.id) throw new Error(`Google Drive: Ordner nicht angelegt (${r.status})`);
	setSetting('backup_google_folder', j.id);
	return j.id;
}
async function googleUpload(name: string, body: string) {
	const tok = await accessToken('google');
	const folder = await googleFolder(tok);
	const boundary = 'viucore' + randomBytes(8).toString('hex');
	const meta = JSON.stringify({ name, parents: [folder] });
	const payload = `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\ncontent-type: application/octet-stream\r\n\r\n${body}\r\n--${boundary}--`;
	const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': `multipart/related; boundary=${boundary}` }, body: payload });
	if (!r.ok) throw new Error(`Google Drive: Hochladen fehlgeschlagen (${r.status})`);
}
async function googleCleanup(keep: number) {
	const tok = await accessToken('google');
	const folder = await googleFolder(tok);
	const q = encodeURIComponent(`'${folder}' in parents and trashed = false`);
	const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=500`, { headers: { authorization: 'Bearer ' + tok } });
	const j = (await r.json()) as { files?: { id: string; name: string }[] };
	const ours = (j.files ?? []).filter((f) => OURS.test(f.name)).sort((a, b) => (a.name < b.name ? 1 : -1));
	for (const f of ours.slice(keep)) await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}`, { method: 'DELETE', headers: { authorization: 'Bearer ' + tok } });
}

// ---------- Synology (File Station) ----------
let synoSid: string | null = null;
async function syno(params: Record<string, string>, form?: FormData): Promise<{ success?: boolean; data?: unknown; error?: { code?: number } }> {
	const c = getCloud().synology;
	if (!c.url || !c.user) throw new Error('Synology ist nicht eingerichtet.');
	if (!synoSid) {
		const r = await fetch(c.url + '/webapi/entry.cgi', { method: 'POST', body: new URLSearchParams({ api: 'SYNO.API.Auth', version: '7', method: 'login', account: c.user, passwd: getSetting('secret.backup_synology_pass', ''), format: 'sid', session: 'FileStation' }), signal: AbortSignal.timeout(15_000) });
		const j = (await r.json().catch(() => ({}))) as { success?: boolean; data?: { sid?: string }; error?: { code?: number } };
		if (!j.success || !j.data?.sid) throw new Error(j.error?.code === 400 ? 'Synology: Benutzer oder Passwort falsch' : j.error?.code === 403 ? 'Synology: Konto braucht 2-Faktor – bitte ein eigenes Konto ohne nutzen' : `Synology: Anmeldung fehlgeschlagen (${j.error?.code ?? r.status})`);
		synoSid = j.data.sid;
	}
	const url = `${c.url}/webapi/entry.cgi?${new URLSearchParams({ ...params, _sid: synoSid })}`;
	const r = await fetch(url, form ? { method: 'POST', body: form, signal: AbortSignal.timeout(120_000) } : { signal: AbortSignal.timeout(30_000) });
	const j = (await r.json().catch(() => ({}))) as { success?: boolean; data?: unknown; error?: { code?: number } };
	if (!j.success && (j.error?.code === 119 || j.error?.code === 106)) {
		synoSid = null;
		return syno(params, form);
	}
	return j;
}
async function synologyUpload(name: string, body: string) {
	const c = getCloud().synology;
	const form = new FormData();
	form.set('path', c.path);
	form.set('create_parents', 'true');
	form.set('overwrite', 'true');
	form.set('file', new Blob([body], { type: 'application/octet-stream' }), name);
	const j = await syno({ api: 'SYNO.FileStation.Upload', version: '2', method: 'upload' }, form);
	if (!j.success) throw new Error(`Synology: Hochladen fehlgeschlagen (${j.error?.code ?? '?'}) – darf das Konto in ${c.path} schreiben?`);
}
async function synologyCleanup(keep: number) {
	const c = getCloud().synology;
	const j = await syno({ api: 'SYNO.FileStation.List', version: '2', method: 'list', folder_path: c.path, limit: '1000' });
	const files = ((j.data as { files?: { name: string; path: string }[] })?.files ?? []).filter((f) => OURS.test(f.name)).sort((a, b) => (a.name < b.name ? 1 : -1));
	const old = files.slice(keep).map((f) => f.path);
	if (old.length) await syno({ api: 'SYNO.FileStation.Delete', version: '2', method: 'delete', path: JSON.stringify(old) });
}

// ---------- alle Ziele ----------
const UP: Record<Ziel, (n: string, b: string) => Promise<void>> = { synology: synologyUpload, onedrive: onedriveUpload, google: googleUpload };
const CLEAN: Record<Ziel, (k: number) => Promise<void>> = { synology: synologyCleanup, onedrive: onedriveCleanup, google: googleCleanup };
export const enabledTargets = (): Ziel[] => {
	const c = getCloud();
	return (['synology', 'onedrive', 'google'] as Ziel[]).filter((z) => c[z].on);
};

/** Eine Sicherung in alle eingeschalteten Ziele (oder nur `only`) hochladen und alte aufräumen */
export async function uploadCloud(only?: Ziel): Promise<Partial<Record<Ziel, Status>>> {
	const targets = only ? [only] : enabledTargets();
	if (!targets.length) return {};
	const { name, body } = cloudContent();
	const keep = getCloud().keep;
	const out: Partial<Record<Ziel, Status>> = {};
	for (const z of targets) {
		try {
			await UP[z](name, body);
			await CLEAN[z](keep).catch((e) => log.warn('sicherung', `${z}: Aufräumen fehlgeschlagen – ${(e as Error).message}`));
			out[z] = { at: Date.now(), ok: true, text: name };
			log.info('sicherung', `${z}: ${name} hochgeladen`);
		} catch (e) {
			out[z] = { at: Date.now(), ok: false, text: (e as Error).message };
			log.warn('sicherung', `${z}: ${(e as Error).message}`);
		}
		setStatus(z, out[z]!);
	}
	return out;
}
