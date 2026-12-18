// Zentrale Konten für Cloud-Dienste: eine Anmeldung bei Microsoft (OneDrive) bzw. Google (Drive) für alle Bereiche
// (Sicherung, Fotorahmen). Anmeldung per Gerätecode; Tokens liegen als secret.* in der Datenbank und verlassen den Server nie.
//  • Microsoft: Files.ReadWrite + User.Read – Sicherungsordner frei wählbar, Fotos aus jedem Ordner/Album
//  • Google:    drive.file – Google erlaubt bei Anmeldung per Code nur Zugriff auf Dateien/Ordner, die ViuCore selbst anlegt
//               (Google Fotos läuft getrennt über die Picker-API, siehe fotoapi.ts)
import { getSetting, setSetting } from './db';
import { log } from './log';
import { msBasis, msFehler, msMandant } from './microsoft';

export type Konto = 'microsoft' | 'google';
type Tokens = { access: string; refresh: string; expires: number };
type Pending = { deviceCode: string; until: number; clientId: string; mandant: string };

export interface KontenConfig {
	microsoft: { clientId: string; mandant: string; name: string };
	google: { clientId: string; name: string };
}
const KEY = 'konten';
const TOKEN: Record<Konto, string> = { microsoft: 'secret.konto_microsoft', google: 'secret.konto_google' };
const G_SECRET = 'secret.konto_google_secret';
const SCOPE: Record<Konto, string> = {
	microsoft: 'Files.ReadWrite User.Read offline_access',
	google: 'https://www.googleapis.com/auth/drive.file openid email'
};

/** Bis 0.120.x hatten Sicherung und Fotorahmen je eigene Zugangsdaten – einmalig übernehmen */
function migrieren(): KontenConfig {
	const b = getSetting<{ onedrive?: { clientId?: string; mandant?: string }; google?: { clientId?: string } }>('backup_cloud', {});
	const f = getSetting<{ onedrive?: { clientId?: string; mandant?: string } }>('foto_api', {});
	const od = b.onedrive?.clientId ? b.onedrive : f.onedrive?.clientId ? f.onedrive : {};
	const c: KontenConfig = {
		microsoft: { clientId: od.clientId ?? '', mandant: od.mandant ?? '', name: '' },
		google: { clientId: b.google?.clientId ?? '', name: '' }
	};
	const gs = getSetting('secret.backup_google_secret', '');
	if (gs) setSetting(G_SECRET, gs);
	// Google-Drive-Anmeldung der Sicherung hat dasselbe Recht (drive.file) → weiterverwenden.
	// Microsoft-Anmeldungen hatten engere Rechte (App-Ordner bzw. nur lesen) → einmal neu anmelden.
	const gt = getSetting<Tokens | null>('secret.backup_google', null);
	if (gt?.refresh) {
		setSetting(TOKEN.google, gt);
		c.google.name = 'verbunden';
	}
	setSetting(KEY, c);
	if (c.microsoft.clientId || c.google.clientId) log.info('konten', 'Zugangsdaten aus Sicherung/Fotorahmen übernommen');
	return c;
}

export function getKonten(): KontenConfig {
	const c = getSetting<Partial<KontenConfig> | null>(KEY, null);
	if (!c) return migrieren();
	return { microsoft: { clientId: '', mandant: '', name: '', ...c.microsoft }, google: { clientId: '', name: '', ...c.google } };
}
export const kontoVerbunden = (k: Konto) => !!getSetting<Tokens | null>(TOKEN[k], null)?.refresh;
export const hatGoogleSecret = () => !!getSetting(G_SECRET, '');
export const kontenStatus = () => {
	const c = getKonten();
	return {
		microsoft: { eingerichtet: !!c.microsoft.clientId, verbunden: kontoVerbunden('microsoft'), name: c.microsoft.name },
		google: { eingerichtet: !!c.google.clientId, verbunden: kontoVerbunden('google'), name: c.google.name }
	};
};

export function saveKonten(c: { microsoft?: { clientId?: string; mandant?: string }; google?: { clientId?: string } }, googleSecret?: string) {
	const cur = getKonten();
	const id = (s: unknown) => String(s ?? '').trim().slice(0, 200);
	const next: KontenConfig = {
		microsoft: { clientId: id(c.microsoft?.clientId ?? cur.microsoft.clientId), mandant: msMandant(c.microsoft?.mandant ?? cur.microsoft.mandant), name: cur.microsoft.name },
		google: { clientId: id(c.google?.clientId ?? cur.google.clientId), name: cur.google.name }
	};
	if (next.microsoft.clientId && !/^[0-9a-f-]{36}$/i.test(next.microsoft.clientId)) throw new Error('Microsoft: die Anwendungs-ID (Client-ID) ist eine GUID, z. B. 1234abcd-…');
	if (next.google.clientId && !/\.apps\.googleusercontent\.com$/.test(next.google.clientId)) throw new Error('Google: die Client-ID endet auf .apps.googleusercontent.com');
	setSetting(KEY, next);
	// andere App-Registrierung → alte Anmeldung passt nicht mehr
	if (next.microsoft.clientId !== cur.microsoft.clientId || next.microsoft.mandant !== cur.microsoft.mandant) trennen('microsoft');
	if (next.google.clientId !== cur.google.clientId) trennen('google');
	if (googleSecret) setSetting(G_SECRET, googleSecret.trim());
}

export function trennen(k: Konto) {
	setSetting(TOKEN[k], null);
	const c = getKonten();
	c[k].name = '';
	setSetting(KEY, c);
}

// ---------- Anmeldung per Gerätecode ----------
const pending = new Map<Konto, Pending>();

export async function startLogin(k: Konto): Promise<{ code: string; url: string }> {
	const c = getKonten();
	const clientId = c[k].clientId;
	if (!clientId) throw new Error('Bitte zuerst die Client-ID eintragen und speichern.');
	const mandant = c.microsoft.mandant;
	const r =
		k === 'microsoft'
			? await fetch(msBasis(mandant) + '/devicecode', { method: 'POST', body: new URLSearchParams({ client_id: clientId, scope: SCOPE.microsoft }), signal: AbortSignal.timeout(15_000) })
			: await fetch('https://oauth2.googleapis.com/device/code', { method: 'POST', body: new URLSearchParams({ client_id: clientId, scope: SCOPE.google }), signal: AbortSignal.timeout(15_000) });
	const j = (await r.json().catch(() => ({}))) as { user_code?: string; device_code?: string; verification_uri?: string; verification_url?: string; expires_in?: number; error?: string; error_description?: string };
	if (!r.ok || !j.device_code) throw new Error(k === 'microsoft' ? `Microsoft lehnt ab: ${msFehler(j, r.status)}` : `Google lehnt ab: ${String(j.error_description ?? j.error ?? r.status).split(/\s*Trace ID/)[0]}`);
	pending.set(k, { deviceCode: j.device_code, until: Date.now() + (j.expires_in ?? 900) * 1000, clientId, mandant });
	return { code: j.user_code ?? '', url: j.verification_uri ?? j.verification_url ?? '' };
}

/** Einmal nachfragen: 'ok' | 'warten' | Fehlertext */
export async function pollLogin(k: Konto): Promise<string> {
	const p = pending.get(k);
	if (!p) return 'Keine Anmeldung offen.';
	if (Date.now() > p.until) {
		pending.delete(k);
		return 'Der Code ist abgelaufen – bitte neu starten.';
	}
	const body =
		k === 'microsoft'
			? new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: p.clientId, device_code: p.deviceCode })
			: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: p.clientId, client_secret: getSetting(G_SECRET, ''), device_code: p.deviceCode });
	const r = await fetch(k === 'microsoft' ? msBasis(p.mandant) + '/token' : 'https://oauth2.googleapis.com/token', { method: 'POST', body, signal: AbortSignal.timeout(15_000) });
	const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; id_token?: string; error?: string; error_description?: string };
	if (j.access_token && j.refresh_token) {
		setSetting(TOKEN[k], { access: j.access_token, refresh: j.refresh_token, expires: Date.now() + (j.expires_in ?? 3600) * 1000 - 60_000 } satisfies Tokens);
		pending.delete(k);
		const c = getKonten();
		c[k].name = (await kontoName(k, j.access_token, j.id_token).catch(() => '')) || 'verbunden';
		setSetting(KEY, c);
		log.info('konten', `${k === 'microsoft' ? 'Microsoft' : 'Google'}-Konto verbunden`);
		return 'ok';
	}
	if (j.error === 'authorization_pending' || j.error === 'slow_down') return 'warten';
	pending.delete(k);
	return k === 'microsoft' ? msFehler(j, `Fehler ${r.status}`) : (j.error_description ?? j.error ?? `Fehler ${r.status}`);
}

async function kontoName(k: Konto, tok: string, idToken?: string): Promise<string> {
	if (k === 'microsoft') {
		const r = await fetch('https://graph.microsoft.com/v1.0/me?$select=displayName,userPrincipalName', { headers: { authorization: 'Bearer ' + tok }, signal: AbortSignal.timeout(10_000) });
		if (!r.ok) return '';
		const j = (await r.json()) as { displayName?: string; userPrincipalName?: string };
		return [j.displayName, j.userPrincipalName].filter(Boolean).join(' · ');
	}
	// E-Mail steht im ID-Token (vom Token-Endpunkt direkt erhalten, daher ohne Signaturprüfung lesbar)
	try {
		const p = JSON.parse(Buffer.from(String(idToken ?? '').split('.')[1] ?? '', 'base64url').toString('utf8')) as { email?: string };
		return p.email ?? '';
	} catch {
		return '';
	}
}

/** Gültiges Zugriffstoken – wird bei Bedarf erneuert */
export async function kontoToken(k: Konto): Promise<string> {
	const t = getSetting<Tokens | null>(TOKEN[k], null);
	if (!t?.refresh) throw new Error(`${k === 'microsoft' ? 'Microsoft' : 'Google'}-Konto nicht verbunden – unter Verwaltung → Konten anmelden.`);
	if (t.access && Date.now() < t.expires) return t.access;
	const c = getKonten();
	const body =
		k === 'microsoft'
			? new URLSearchParams({ grant_type: 'refresh_token', client_id: c.microsoft.clientId, refresh_token: t.refresh, scope: SCOPE.microsoft })
			: new URLSearchParams({ grant_type: 'refresh_token', client_id: c.google.clientId, client_secret: getSetting(G_SECRET, ''), refresh_token: t.refresh });
	const r = await fetch(k === 'microsoft' ? msBasis(c.microsoft.mandant) + '/token' : 'https://oauth2.googleapis.com/token', { method: 'POST', body, signal: AbortSignal.timeout(15_000) });
	const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string };
	if (!j.access_token) throw new Error('Anmeldung abgelaufen – bitte unter Verwaltung → Konten neu verbinden (' + (j.error_description ?? r.status) + ')');
	setSetting(TOKEN[k], { access: j.access_token, refresh: j.refresh_token ?? t.refresh, expires: Date.now() + (j.expires_in ?? 3600) * 1000 - 60_000 } satisfies Tokens);
	return j.access_token;
}

// ---------- Ordner durchsuchen / anlegen ----------
// Microsoft: Ordner-ID = Pfad ab Stamm („Dokumente/ViuCore“, '' = Stamm). Google: Ordner-ID = Drive-ID ('root' = Stamm).
export type Ordner = { id: string; name: string };
const GRAPH = 'https://graph.microsoft.com/v1.0';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
export const odPfad = (p: string) => p.split('/').filter(Boolean).map(encodeURIComponent).join('/');
export const sauberPfad = (p: unknown) => String(p ?? '').split('/').map((s) => s.trim()).filter(Boolean).join('/').slice(0, 300);

export async function ordnerListe(k: Konto, parent: string): Promise<Ordner[]> {
	const tok = await kontoToken(k);
	const h = { authorization: 'Bearer ' + tok };
	const out: Ordner[] = [];
	if (k === 'microsoft') {
		const p = sauberPfad(parent);
		let next: string | null = `${GRAPH}/me/drive/${p ? `root:/${odPfad(p)}:` : 'root'}/children?$select=id,name,folder&$top=200`;
		for (let i = 0; next && i < 10; i++) {
			const r: Response = await fetch(next, { headers: h, signal: AbortSignal.timeout(20_000) });
			if (r.status === 404) throw new Error('OneDrive: Ordner nicht gefunden');
			if (!r.ok) throw new Error(`OneDrive: Zugriff fehlgeschlagen (${r.status})`);
			const j = (await r.json()) as { value: { name: string; folder?: unknown }[]; '@odata.nextLink'?: string };
			for (const x of j.value) if (x.folder) out.push({ id: p ? `${p}/${x.name}` : x.name, name: x.name });
			next = j['@odata.nextLink'] ?? null;
		}
	} else {
		const par = /^[\w-]{1,200}$/.test(parent) ? parent : 'root';
		let pageToken = '';
		for (let i = 0; i < 10; i++) {
			const q = encodeURIComponent(`'${par}' in parents and mimeType = '${FOLDER}' and trashed = false`);
			const r = await fetch(`${DRIVE}?q=${q}&fields=nextPageToken,files(id,name)&pageSize=200${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`, { headers: h, signal: AbortSignal.timeout(20_000) });
			if (!r.ok) throw new Error(`Google Drive: Zugriff fehlgeschlagen (${r.status})`);
			const j = (await r.json()) as { files?: { id: string; name: string }[]; nextPageToken?: string };
			out.push(...(j.files ?? []));
			if (!j.nextPageToken) break;
			pageToken = j.nextPageToken;
		}
	}
	return out.sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

export async function ordnerAnlegen(k: Konto, parent: string, name: string): Promise<Ordner> {
	const n = String(name ?? '').trim().replace(/[\\/:*?"<>|]/g, '').slice(0, 100);
	if (!n) throw new Error('Bitte einen Ordnernamen angeben.');
	const tok = await kontoToken(k);
	const h = { authorization: 'Bearer ' + tok, 'content-type': 'application/json' };
	if (k === 'microsoft') {
		const p = sauberPfad(parent);
		const r = await fetch(`${GRAPH}/me/drive/${p ? `root:/${odPfad(p)}:` : 'root'}/children`, { method: 'POST', headers: h, body: JSON.stringify({ name: n, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }), signal: AbortSignal.timeout(20_000) });
		if (r.status === 409) throw new Error(`„${n}“ gibt es dort schon.`);
		if (!r.ok) throw new Error(`OneDrive: Ordner nicht angelegt (${r.status})`);
		return { id: p ? `${p}/${n}` : n, name: n };
	}
	const par = /^[\w-]{1,200}$/.test(parent) ? parent : 'root';
	const r = await fetch(DRIVE + '?fields=id,name', { method: 'POST', headers: h, body: JSON.stringify({ name: n, mimeType: FOLDER, parents: [par] }), signal: AbortSignal.timeout(20_000) });
	const j = (await r.json().catch(() => ({}))) as { id?: string; name?: string };
	if (!r.ok || !j.id) throw new Error(`Google Drive: Ordner nicht angelegt (${r.status})`);
	return { id: j.id, name: j.name ?? n };
}
