// Sicherung und Wiederherstellung: Seiten, Tablets, Benutzer, Einstellungen als eine JSON-Datei.
// Geheimnisse (HA-Tokens, SMTP-/GitHub-Zugang, WireGuard-Schlüssel) nur auf Wunsch.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { VIUCORE_DATA } from '$app/env/private';
import { db, isSecretKey, klarWert, speicherWert } from './db';
import { entschluesseln, verschluesseln, verschluesselnWennGesetzt } from './tresor';
import { viucoreVersion } from './version';
import { log } from './log';

export const BACKUP_DIR = join(VIUCORE_DATA, 'backups');
/** Einstellungen mit Zugangsdaten – werden nur mit „mit Zugangsdaten“ gesichert */
export { isSecretKey };

type Row = Record<string, unknown>;
export interface BackupFile {
	viucore: 'sicherung';
	format: 1;
	created: number;
	version: string;
	secrets: boolean;
	settings: { key: string; value: string }[];
	pages: Row[];
	users: Row[];
	devices: Row[];
}

const all = (sql: string) => db.prepare(sql).all() as Row[];

export function createBackup(secrets: boolean): BackupFile {
	return {
		viucore: 'sicherung',
		format: 1,
		created: Date.now(),
		version: viucoreVersion(),
		secrets,
		settings: (all('SELECT key, value FROM settings') as { key: string; value: string }[])
			.filter((s) => secrets || !isSecretKey(s.key))
			.map((s) => ({ key: s.key, value: klarWert(s.key, s.value) })),
		pages: all('SELECT id, slug, title, device, layout, sort, updated FROM pages'),
		// Zwei-Faktor-Geheimnisse nur in Sicherungen mit Zugangsdaten
		users: all(`SELECT id, name, pass_hash, role, created, email, last_login${secrets ? ', totp_secret, totp_recovery, totp_step' : ''} FROM users`).map((u) =>
			secrets ? { ...u, totp_secret: entschluesseln(String(u.totp_secret ?? '')) } : u
		),
		devices: all('SELECT id, token_hash, code, name, status, config, user_agent, ip, created, last_seen FROM devices')
	};
}

export function checkBackup(x: unknown): { ok: true; b: BackupFile } | { ok: false; error: string } {
	const b = x as BackupFile;
	// Übergang: Sicherungen aus der WallDeck-Zeit tragen „walldeck: sicherung“
	if (b && (b as unknown as { walldeck?: string }).walldeck === 'sicherung' && !b.viucore) (b as { viucore: string }).viucore = 'sicherung';
	if (!b || b.viucore !== 'sicherung' || b.format !== 1) return { ok: false, error: 'Das ist keine ViuCore-Sicherung.' };
	if (![b.settings, b.pages, b.users, b.devices].every(Array.isArray)) return { ok: false, error: 'Die Sicherung ist unvollständig.' };
	if (!b.users.some((u) => u.role === 'admin')) return { ok: false, error: 'Die Sicherung enthält keinen Admin – sie würde dich aussperren.' };
	return { ok: true, b };
}

export const summary = (b: BackupFile) => ({
	created: b.created,
	version: b.version,
	secrets: b.secrets,
	pages: b.pages.length,
	users: b.users.length,
	devices: b.devices.filter((d) => d.status === 'active').length
});

/** Ersetzt Seiten, Tablets, Benutzer und Einstellungen. Fehlen Zugangsdaten in der Sicherung, bleiben die aktuellen. */
export function restoreBackup(b: BackupFile) {
	db.exec('BEGIN');
	try {
		db.exec('DELETE FROM pages; DELETE FROM devices; DELETE FROM password_resets;');
		if (b.secrets) db.exec('DELETE FROM settings');
		else {
			const keys = (db.prepare('SELECT key FROM settings').all() as { key: string }[]).map((r) => r.key).filter((k) => !isSecretKey(k));
			const del = db.prepare('DELETE FROM settings WHERE key = ?');
			for (const k of keys) del.run(k);
		}
		const setS = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
		for (const s of b.settings) {
			let wert = String(s.value);
			try {
				wert = speicherWert(String(s.key), klarWert(String(s.key), wert));
			} catch {
				continue; // mit fremdem Schlüssel verschlüsselt – überspringen
			}
			setS.run(String(s.key), wert);
		}
		const page = db.prepare('INSERT INTO pages (id, slug, title, device, layout, sort, updated) VALUES (?, ?, ?, ?, ?, ?, ?)');
		for (const p of b.pages) page.run(...(['id', 'slug', 'title', 'device', 'layout', 'sort', 'updated'].map((k) => p[k]) as [string]));
		// Benutzer: ersetzen, Sitzungen bleiben nur für weiter vorhandene Konten (Löschen der Benutzer löscht sie mit)
		const sessions = db.prepare('SELECT id, user_id, expires FROM sessions').all() as { id: string; user_id: string; expires: number }[];
		// Zwei-Faktor: aus der Sicherung, wenn sie Zugangsdaten enthält – sonst den aktuellen Stand je Konto behalten
		const zfJetzt = new Map((db.prepare('SELECT id, totp_secret, totp_recovery, totp_step FROM users').all() as Row[]).map((r) => [String(r.id), r]));
		db.exec('DELETE FROM users');
		const user = db.prepare('INSERT INTO users (id, name, pass_hash, role, created, email, last_login, totp_secret, totp_recovery, totp_step) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
		for (const u of b.users) {
			const zf = b.secrets && u.totp_secret !== undefined ? u : (zfJetzt.get(String(u.id)) ?? {});
			user.run(...(['id', 'name', 'pass_hash', 'role', 'created', 'email', 'last_login'].map((k) => u[k] ?? (k === 'email' ? '' : 0)) as [string]), verschluesselnWennGesetzt(String(zf.totp_secret ?? '')), String(zf.totp_recovery ?? '[]'), Number(zf.totp_step ?? 0));
		}
		const ids = new Set(b.users.map((u) => String(u.id)));
		const ses = db.prepare('INSERT INTO sessions (id, user_id, expires) VALUES (?, ?, ?)');
		for (const s of sessions) if (ids.has(s.user_id)) ses.run(s.id, s.user_id, s.expires);
		const dev = db.prepare(
			'INSERT INTO devices (id, token_hash, code, name, status, config, user_agent, ip, created, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
		);
		for (const d of b.devices)
			dev.run(...(['id', 'token_hash', 'code', 'name', 'status', 'config', 'user_agent', 'ip', 'created', 'last_seen'].map((k) => d[k] ?? null) as [string]));
		db.exec('COMMIT');
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
}

// ---------- Dateien im Sicherungsordner ----------
export type Kind = 'auto' | 'manuell' | 'vorher' | 'hochgeladen';
export const validName = (n: string) => /^(auto|manuell|vorher|hochgeladen)-[0-9T-]+\.json$/.test(n);

function stamp() {
	const d = new Date();
	const p = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

/** Lokale Sicherungsdatei: mit dem Hauptschlüssel dieser Installation verschlüsselt (M11) */
interface LokalVerschluesselt {
	viucore: 'sicherung-lokal';
	format: 1;
	created: number;
	secrets: boolean;
	data: string;
}
const lokal = (b: BackupFile): LokalVerschluesselt => ({ viucore: 'sicherung-lokal', format: 1, created: b.created, secrets: b.secrets, data: verschluesseln(JSON.stringify(b)) });

export function writeBackupFile(kind: Kind, b: BackupFile): string {
	mkdirSync(BACKUP_DIR, { recursive: true });
	const name = `${kind}-${stamp()}.json`;
	writeFileSync(join(BACKUP_DIR, name), JSON.stringify(lokal(b)), { mode: 0o600 });
	return name;
}

/** Ältere, unverschlüsselte Sicherungsdateien einmalig verschlüsseln (Zeitstempel bleibt) */
export function alteSicherungenVerschluesseln(): number {
	let n = 0;
	for (const f of listBackupFiles()) {
		const p = join(BACKUP_DIR, f.name);
		try {
			const x = JSON.parse(readFileSync(p, 'utf8')) as { viucore?: string; walldeck?: string };
			if (x.viucore !== 'sicherung' && x.walldeck !== 'sicherung') continue; // Klartext (auch aus der WallDeck-Zeit)
			const c = checkBackup(x);
			if (!c.ok) continue;
			writeFileSync(p, JSON.stringify(lokal(c.b)), { mode: 0o600 });
			utimesSync(p, f.at / 1000, f.at / 1000);
			n++;
		} catch {
			// unlesbar – lassen
		}
	}
	if (n) log.info('sicherung', `${n} ältere Sicherung(en) verschlüsselt`);
	return n;
}

export function listBackupFiles() {
	if (!existsSync(BACKUP_DIR)) return [];
	return readdirSync(BACKUP_DIR)
		.filter(validName)
		.map((name) => {
			const st = statSync(join(BACKUP_DIR, name));
			return { name, kind: name.split('-')[0] as Kind, size: st.size, at: st.mtimeMs };
		})
		.sort((a, b) => b.at - a.at);
}

export function readBackupFile(name: string): BackupFile | null {
	if (!validName(name)) return null;
	const p = join(BACKUP_DIR, name);
	if (!existsSync(p)) return null;
	try {
		let x = JSON.parse(readFileSync(p, 'utf8')) as unknown;
		if ((x as LokalVerschluesselt)?.viucore === 'sicherung-lokal') x = JSON.parse(entschluesseln((x as LokalVerschluesselt).data));
		const c = checkBackup(x);
		return c.ok ? c.b : null;
	} catch (e) {
		log.warn('sicherung', `${name} nicht lesbar: ${(e as Error).message}`);
		return null;
	}
}

export function deleteBackupFile(name: string) {
	if (validName(name) && existsSync(join(BACKUP_DIR, name))) unlinkSync(join(BACKUP_DIR, name));
}

/** Tägliche automatische Sicherung (mit Zugangsdaten, bleibt auf dem Gerät); behält die letzten 14 */
export function autoBackupIfDue(): boolean {
	const autos = listBackupFiles().filter((f) => f.kind === 'auto');
	if (autos[0] && Date.now() - autos[0].at < 23 * 3600_000) return false;
	log.info('sicherung', 'Automatische Sicherung:', writeBackupFile('auto', createBackup(true)));
	for (const old of listBackupFiles().filter((f) => f.kind === 'auto').slice(14)) deleteBackupFile(old.name);
	for (const old of listBackupFiles().filter((f) => f.kind === 'hochgeladen' && Date.now() - f.at > 86400_000)) deleteBackupFile(old.name);
	return true;
}
