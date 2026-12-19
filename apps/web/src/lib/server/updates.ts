// ViuCore-Updates: neue Versionen erscheinen als Docker-Image in einer Registry (Standard: ghcr.io, später z. B. ein eigener Server).
// Das Image trägt im Label „viucore.releases“ die letzten Versionen samt Änderungen (base64-JSON) –
// so kommt die Installation ohne weiteres Konto an Version und Changelog. Private Quellen: Benutzer + Token.
// Eingespielt wird über den Update-Helfer (eigener Container mit Docker-Zugriff, siehe compose.yaml):
// ViuCore legt nur einen Auftrag in data/update/request ab, der Helfer lädt, startet neu und fällt bei Fehlern zurück.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { VIUCORE_DATA } from '$app/env/private';
import { deleteSetting, getSetting, setSetting } from './db';
import { viucoreVersion } from './version';
import { createBackup, writeBackupFile } from './backup';
import { log } from './log';

export const DEFAULT_IMAGE = process.env.VIUCORE_UPDATE_IMAGE || 'ghcr.io/eventsbrich/viucore';
const TOKEN_KEY = 'secret.update_token';
const UPDATE_DIR = join(VIUCORE_DATA, 'update');

export interface Release {
	version: string;
	name: string;
	date: string;
	notes: string;
	pre: boolean;
}
export interface UpdateSettings {
	auto: boolean; // regelmäßig nachsehen
	channel: 'stable' | 'beta';
	image: string; // Quelle, z. B. ghcr.io/eventsbrich/viucore
	user: string; // Anmeldung an privater Quelle (Token separat als Geheimnis)
}
interface CheckState {
	checked: number;
	latest: string;
	releases: Release[];
	error: string;
}
export interface HelperStatus {
	state: 'läuft' | 'fertig' | 'fehler' | 'zurück' | '';
	text: string;
	version: string;
	at: number;
}

export function getUpdateSettings(): UpdateSettings {
	const s: UpdateSettings = { auto: true, channel: 'stable', image: '', user: '', ...getSetting<Partial<UpdateSettings>>('updates', {}) };
	// Update-Quelle ist fest das öffentliche Image (abweichend nur per Umgebungsvariable VIUCORE_UPDATE_IMAGE)
	return { ...s, image: DEFAULT_IMAGE, user: '' };
}
export const saveUpdateSettings = (s: UpdateSettings) => setSetting('updates', { ...s, image: s.image === DEFAULT_IMAGE ? '' : s.image });
export const hasToken = () => !!getSetting(TOKEN_KEY, '');
export function setToken(t: string | null) {
	if (t) setSetting(TOKEN_KEY, t);
	else deleteSetting(TOKEN_KEY);
}
export const validImage = (i: string) => /^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?(\/[a-z0-9._-]+)+$/.test(i);
// Das Image ist öffentlich – Anmeldung nur noch, falls per Umgebungsvariable ein Token gesetzt ist (z. B. eigene private Quelle)
function creds() {
	const token = process.env.VIUCORE_UPDATE_TOKEN || '';
	return token ? { user: process.env.VIUCORE_UPDATE_USER || 'viucore', token } : null;
}
const getState = (): CheckState => ({ checked: 0, latest: '', releases: [], error: '', ...getSetting<Partial<CheckState>>('update_state', {}) });

// ---------- Versionen vergleichen (1.2.3, 1.3.0-beta.1) ----------
const VERSION_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/;
export const validVersion = (v: string) => VERSION_RE.test(v);

export function compareVersions(a: string, b: string): number {
	const [ma, pa = ''] = a.split('-', 2);
	const [mb, pb = ''] = b.split('-', 2);
	const na = ma.split('.').map(Number);
	const nb = mb.split('.').map(Number);
	for (let i = 0; i < 3; i++) if ((na[i] || 0) !== (nb[i] || 0)) return (na[i] || 0) - (nb[i] || 0);
	if (pa === pb) return 0;
	if (!pa) return 1; // 1.0.0 > 1.0.0-beta
	if (!pb) return -1;
	return pa.localeCompare(pb, 'en', { numeric: true });
}

// ---------- Registry (nur Lesen) ----------
const ACCEPT = [
	'application/vnd.oci.image.index.v1+json',
	'application/vnd.docker.distribution.manifest.list.v2+json',
	'application/vnd.oci.image.manifest.v1+json',
	'application/vnd.docker.distribution.manifest.v2+json'
].join(', ');
const ARCH: Record<string, string> = { arm64: 'arm64', x64: 'amd64', arm: 'arm' };
const timeout = () => AbortSignal.timeout(15_000);

// Anmeldung nach Docker-Registry-Standard: erst ohne; bei 401 laut WWW-Authenticate per Bearer-Token oder Basic
async function registryAuth(host: string, repo: string, c: { user: string; token: string } | null): Promise<string> {
	const basic = c ? 'Basic ' + Buffer.from(`${c.user}:${c.token}`).toString('base64') : '';
	const probe = await fetch(`https://${host}/v2/`, { signal: timeout() });
	if (probe.ok) return '';
	const h = probe.headers.get('www-authenticate') ?? '';
	if (/^basic/i.test(h)) {
		if (!basic) throw new Error('Die Update-Quelle verlangt eine Anmeldung – Benutzer und Token unten eintragen.');
		return basic;
	}
	const p = Object.fromEntries([...h.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
	if (!p.realm?.startsWith('https://')) throw new Error(`Unbekannte Anmeldung bei ${host}.`);
	const u = new URL(p.realm);
	if (p.service) u.searchParams.set('service', p.service);
	u.searchParams.set('scope', `repository:${repo}:pull`);
	const tr = await fetch(u, { headers: basic ? { Authorization: basic } : {}, signal: timeout() });
	if (tr.status === 401 || tr.status === 403)
		throw new Error(c ? 'Anmeldung an der Update-Quelle abgelehnt – Benutzer/Token prüfen.' : 'Die Update-Quelle ist privat – Benutzer und Token unten eintragen.');
	if (!tr.ok) throw new Error(`Anmeldung an ${host} fehlgeschlagen (${tr.status}).`);
	const j = (await tr.json()) as { token?: string; access_token?: string };
	return 'Bearer ' + (j.token || j.access_token || '');
}

async function registryLabels(image: string, tag: string): Promise<Record<string, string>> {
	const [host, ...rest] = image.split('/');
	const repo = rest.join('/');
	const auth = await registryAuth(host, repo, creds());
	const get = async (path: string, accept = ACCEPT) => {
		const r = await fetch(`https://${host}/v2/${repo}/${path}`, { headers: { ...(auth ? { Authorization: auth } : {}), Accept: accept }, signal: timeout() });
		if (r.status === 404) throw new Error('Noch keine veröffentlichte Version gefunden.');
		if (r.status === 401 || r.status === 403)
			throw new Error('Kein Zugriff auf das Update-Paket.');
		if (!r.ok) throw new Error(`Registry antwortet mit ${r.status}.`);
		return r.json() as Promise<Record<string, unknown>>;
	};
	let m = await get(`manifests/${tag}`);
	if (Array.isArray(m.manifests)) {
		const list = m.manifests as { digest: string; platform?: { architecture: string; os: string } }[];
		const want = ARCH[process.arch] ?? process.arch;
		const pick = list.find((x) => x.platform?.os === 'linux' && x.platform.architecture === want) ?? list.find((x) => x.platform?.os === 'linux');
		if (!pick) throw new Error('Kein Image für diese Plattform.');
		m = await get(`manifests/${pick.digest}`);
	}
	const cfg = (m.config as { digest: string }).digest;
	const c = (await get(`blobs/${cfg}`, '*/*')) as { config?: { Labels?: Record<string, string> } };
	return c.config?.Labels ?? {};
}

function parseReleases(b64: string | undefined): Release[] {
	if (!b64) return [];
	try {
		const list = JSON.parse(Buffer.from(b64, 'base64').toString('utf8')) as Partial<Release>[];
		return list
			.filter((r) => typeof r.version === 'string' && validVersion(r.version))
			.map((r) => ({ version: r.version!, name: String(r.name ?? ''), date: String(r.date ?? ''), notes: String(r.notes ?? '').slice(0, 20_000), pre: !!r.pre }));
	} catch {
		return [];
	}
}

let running: Promise<void> | null = null;
/** Neueste Version nachsehen (Kanal stabil → Tag „latest“, Vorabversionen → „beta“) */
export function checkForUpdate(): Promise<void> {
	return (running ??= (async () => {
		const st = getState();
		const s = getUpdateSettings();
		try {
			const labels = await registryLabels(s.image, s.channel === 'beta' ? 'beta' : 'latest');
			const latest = labels['org.opencontainers.image.version'] ?? '';
			if (!validVersion(latest)) throw new Error('Das veröffentlichte Image hat keine gültige Versionsnummer.');
			setSetting('update_state', { checked: Date.now(), latest, releases: parseReleases(labels['viucore.releases']), error: '' });
			log.info('update', `Geprüft: neueste Version ${latest} (installiert ${viucoreVersion()})`);
		} catch (e) {
			const err = e as Error;
			const msg = err.name === 'TimeoutError' || /fetch failed/.test(err.message) ? 'Update-Quelle nicht erreichbar.' : err.message;
			setSetting('update_state', { ...st, checked: Date.now(), error: msg || 'Prüfung fehlgeschlagen.' });
			log.warn('update', 'Prüfung fehlgeschlagen:', msg);
		}
	})().finally(() => (running = null)));
}

/** Für den Hintergrundjob: alle 6 Stunden (wenn eingeschaltet) */
export function checkIfDue() {
	if (!getUpdateSettings().auto) return;
	if (Date.now() - getState().checked < 6 * 3600_000) return;
	return checkForUpdate();
}

/** Nach dem Ändern der Quelle: alte Ergebnisse verwerfen */
export const resetCheck = () => setSetting('update_state', {});

// ---------- Helfer ----------
export function helperStatus(): { present: boolean; status: HelperStatus | null; pending: boolean } {
	let alive = 0;
	let s: HelperStatus | null = null;
	try {
		alive = Number(readFileSync(join(UPDATE_DIR, 'helper.alive'), 'utf8').trim()) * 1000;
	} catch {}
	try {
		s = JSON.parse(readFileSync(join(UPDATE_DIR, 'status.json'), 'utf8')) as HelperStatus;
	} catch {}
	return {
		present: Date.now() - alive < 30_000,
		status: s ? { ...s, at: (s.at || 0) * 1000 } : null,
		pending: existsSync(join(UPDATE_DIR, 'request'))
	};
}

/** Was steht an? (für Übersicht und Update-Seite) */
export function updateInfo() {
	const current = viucoreVersion();
	const st = getState();
	const settings = getUpdateSettings();
	const available = !!st.latest && validVersion(current) && compareVersions(st.latest, current) > 0;
	const newer = st.releases
		.filter((r) => compareVersions(r.version, current) > 0 && compareVersions(r.version, st.latest) <= 0)
		.filter((r) => settings.channel === 'beta' || !r.pre)
		.sort((a, b) => compareVersions(b.version, a.version));
	const shown = available ? newer : st.releases.filter((r) => r.version === current);
	return { current, latest: st.latest, available, releases: shown, checked: st.checked, error: st.error, settings, defaultImage: DEFAULT_IMAGE, hasToken: hasToken() };
}

/** Auftrag an den Helfer – vorher eine Sicherung (mit Zugangsdaten) für den Fall der Fälle */
export function requestUpdate(version: string): string {
	if (!validVersion(version)) throw new Error('Ungültige Version.');
	const h = helperStatus();
	if (!h.present) throw new Error('Der Update-Helfer läuft nicht – siehe Hinweis unten.');
	if (h.pending || h.status?.state === 'läuft') throw new Error('Es läuft bereits ein Update.');
	const backup = writeBackupFile('vorher', createBackup(true));
	mkdirSync(UPDATE_DIR, { recursive: true });
	const { image } = getUpdateSettings();
	const c = creds();
	// Zugangsdaten nur für diesen einen Download – der Helfer löscht die Datei danach
	if (c) writeFileSync(join(UPDATE_DIR, 'auth'), [image.split('/')[0], c.user, c.token, ''].join('\n'), { mode: 0o600 });
	writeFileSync(join(UPDATE_DIR, 'request'), `${version} ${image}\n`);
	log.info('update', `Update auf ${version} angefordert (Sicherung ${backup})`);
	return backup;
}
