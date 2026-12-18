// Sicherung zusätzlich in die Cloud: Synology (File Station), OneDrive (Microsoft Graph, Ordner wählbar), Google Drive (nur eigene Ordner).
// Die Anmeldung bei Microsoft/Google ist zentral (Verwaltung → Konten, siehe konten.ts).
// Zugangsdaten gehen nie unverschlüsselt in die Cloud: ohne Sicherungs-Passwort ohne Zugangsdaten, mit Passwort komplett und AES-256-GCM-verschlüsselt.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { getSetting, setSetting } from './db';
import { log } from './log';
import { createBackup, type BackupFile } from './backup';
import { kontoToken, kontoVerbunden, odPfad, sauberPfad } from './konten';

export type Ziel = 'synology' | 'onedrive' | 'google';
export interface CloudConfig {
	keep: number; // so viele Sicherungen je Ziel behalten
	synology: { on: boolean; url: string; user: string; path: string };
	onedrive: { on: boolean; ordner: string }; // '' = App-Ordner „Apps/ViuCore“
	google: { on: boolean; ordnerId: string; ordnerName: string }; // '' = Ordner „ViuCore Sicherungen“
}
const DEFAULT: CloudConfig = { keep: 10, synology: { on: false, url: '', user: '', path: '/home/ViuCore-Sicherungen' }, onedrive: { on: false, ordner: '' }, google: { on: false, ordnerId: '', ordnerName: '' } };
export const getCloud = (): CloudConfig => {
	const c = getSetting<Partial<CloudConfig>>('backup_cloud', {});
	return { keep: c.keep ?? DEFAULT.keep, synology: { ...DEFAULT.synology, ...c.synology }, onedrive: { ...DEFAULT.onedrive, ...c.onedrive }, google: { ...DEFAULT.google, ...c.google } };
};
type Status = { at: number; ok: boolean; text: string };
export const cloudStatus = () => getSetting<Partial<Record<Ziel, Status>>>('backup_cloud_state', {});
const setStatus = (z: Ziel, s: Status) => setSetting('backup_cloud_state', { ...cloudStatus(), [z]: s });

export const connected = () => ({
	synology: !!getSetting('secret.backup_synology_pass', ''),
	onedrive: kontoVerbunden('microsoft'),
	google: kontoVerbunden('google'),
	password: !!getSetting('secret.backup_pass', '')
});

export function saveCloud(c: Partial<CloudConfig>, s: { synologyPass?: string; backupPass?: string }) {
	const cur = getCloud();
	const syn = { ...cur.synology, ...c.synology };
	syn.url = String(syn.url ?? '').trim().replace(/\/+$/, '');
	if (syn.url && !/^https?:\/\/[^\s]+$/.test(syn.url)) throw new Error('Synology: Adresse mit http:// oder https:// angeben');
	syn.path = '/' + String(syn.path || DEFAULT.synology.path).replace(/^\/+|\/+$/g, '');
	setSetting('backup_cloud', {
		keep: Math.max(1, Math.min(100, Math.round(Number(c.keep ?? cur.keep) || 10))),
		synology: { on: !!syn.on, url: syn.url, user: String(syn.user ?? '').slice(0, 64), path: syn.path },
		onedrive: { on: !!(c.onedrive?.on ?? cur.onedrive.on), ordner: sauberPfad(c.onedrive?.ordner ?? cur.onedrive.ordner) },
		google: {
			on: !!(c.google?.on ?? cur.google.on),
			ordnerId: /^[\w-]{0,200}$/.test(String(c.google?.ordnerId ?? cur.google.ordnerId)) ? String(c.google?.ordnerId ?? cur.google.ordnerId) : '',
			ordnerName: String(c.google?.ordnerName ?? cur.google.ordnerName).slice(0, 300)
		}
	} satisfies CloudConfig);
	if (s.synologyPass) setSetting('secret.backup_synology_pass', s.synologyPass);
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

const accessToken = (z: 'onedrive' | 'google') => kontoToken(z === 'onedrive' ? 'microsoft' : 'google');

// ---------- OneDrive (gewählter Ordner, sonst App-Ordner „Apps/ViuCore“) ----------
const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';
const odOrdner = () => getCloud().onedrive.ordner;
/** Adresse einer Datei im Zielordner (Graph-Pfadschreibweise, ohne abschließendes „:“) */
const odDatei = (name: string) => (odOrdner() ? `${GRAPH}/root:/${odPfad(odOrdner())}/${encodeURIComponent(name)}` : `${GRAPH}/special/approot:/${encodeURIComponent(name)}`);
async function onedriveUpload(name: string, body: string) {
	const tok = await accessToken('onedrive');
	const buf = Buffer.from(body);
	if (buf.length <= 4 * 1024 * 1024) {
		const r = await fetch(`${odDatei(name)}:/content`, { method: 'PUT', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/octet-stream' }, body: buf });
		if (!r.ok) throw new Error(`OneDrive: Hochladen fehlgeschlagen (${r.status})`);
		return;
	}
	// große Dateien: Upload-Sitzung in 5-MB-Stücken
	const s = await fetch(`${odDatei(name)}:/createUploadSession`, { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: '{}' });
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
	const base = odOrdner() ? `${GRAPH}/root:/${odPfad(odOrdner())}:` : `${GRAPH}/special/approot`;
	const r = await fetch(`${base}/children?$select=id,name,createdDateTime&$top=500`, { headers: { authorization: 'Bearer ' + tok } });
	const j = (await r.json()) as { value?: { id: string; name: string; createdDateTime: string }[] };
	const ours = (j.value ?? []).filter((f) => OURS.test(f.name)).sort((a, b) => (a.name < b.name ? 1 : -1));
	for (const f of ours.slice(keep)) await fetch(`${GRAPH}/items/${f.id}`, { method: 'DELETE', headers: { authorization: 'Bearer ' + tok } });
}

// ---------- Google Drive (gewählter Ordner, sonst „ViuCore Sicherungen“ – nur von ViuCore angelegte Ordner) ----------
async function googleFolder(tok: string): Promise<string> {
	const gewaehlt = getCloud().google.ordnerId;
	if (gewaehlt) return gewaehlt;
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
