// SQLite-Speicher (node:sqlite, keine nativen Abhängigkeiten -> läuft überall im Docker-Image)
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { VIUCORE_DATA } from '$app/env/private';
import { createHash } from 'node:crypto';
import { entschluesseln, istVerschluesselt, verschluesseln } from './tresor.ts';

mkdirSync(VIUCORE_DATA, { recursive: true });
// Übergang: walldeck.db (+ -wal/-shm) → viucore.db
if (!existsSync(join(VIUCORE_DATA, 'viucore.db')) && existsSync(join(VIUCORE_DATA, 'walldeck.db'))) {
	for (const ext of ['', '-wal', '-shm']) if (existsSync(join(VIUCORE_DATA, 'walldeck.db' + ext))) renameSync(join(VIUCORE_DATA, 'walldeck.db' + ext), join(VIUCORE_DATA, 'viucore.db' + ext));
}
export const db = new DatabaseSync(join(VIUCORE_DATA, 'viucore.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

// Versionierte Migrationen: Index im Array = Version
const MIGRATIONS: string[] = [
	`CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
	 CREATE TABLE users (
		id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, pass_hash TEXT NOT NULL,
		role TEXT NOT NULL DEFAULT 'admin', created INTEGER NOT NULL);
	 CREATE TABLE sessions (
		id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		expires INTEGER NOT NULL);
	 CREATE TABLE pages (
		id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
		device TEXT NOT NULL DEFAULT 'tablet', layout TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0,
		updated INTEGER NOT NULL);`,
	// v2: Tablets (gekoppelte Anzeigegeräte)
	`CREATE TABLE devices (
		id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, code TEXT, name TEXT NOT NULL DEFAULT '',
		status TEXT NOT NULL DEFAULT 'pending', config TEXT NOT NULL DEFAULT '{}',
		user_agent TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '',
		created INTEGER NOT NULL, last_seen INTEGER NOT NULL DEFAULT 0);`,
	// v3: Benutzer mit E-Mail und letzter Anmeldung, Passwort-vergessen-Links
	`ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT '';
	 ALTER TABLE users ADD COLUMN last_login INTEGER NOT NULL DEFAULT 0;
	 CREATE TABLE password_resets (
		token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		expires INTEGER NOT NULL);`,
	// v4: Geräte-Wächter – abgeschlossene Läufe (Waschmaschine & Co.) mit Leistungsprofil
	`CREATE TABLE geraet_laeufe (
		id INTEGER PRIMARY KEY AUTOINCREMENT, geraet TEXT NOT NULL, start INTEGER NOT NULL, ende INTEGER NOT NULL,
		dauer INTEGER NOT NULL, kwh REAL NOT NULL, profil TEXT NOT NULL);
	 CREATE INDEX geraet_laeufe_geraet ON geraet_laeufe (geraet, start);`,
	// v5: Zwei-Faktor-Anmeldung (TOTP-Geheimnis, offene Einrichtung, gehashte Wiederherstellungscodes, letzter Zeitschritt)
	`ALTER TABLE users ADD COLUMN totp_secret TEXT NOT NULL DEFAULT '';
	 ALTER TABLE users ADD COLUMN totp_pending TEXT NOT NULL DEFAULT '';
	 ALTER TABLE users ADD COLUMN totp_recovery TEXT NOT NULL DEFAULT '[]';
	 ALTER TABLE users ADD COLUMN totp_step INTEGER NOT NULL DEFAULT 0;`,
	// v6: Sitzungen mit Gerät/Adresse/letzter Nutzung; Änderungsprotokoll (wer hat was geändert)
	`ALTER TABLE sessions ADD COLUMN created INTEGER NOT NULL DEFAULT 0;
	 ALTER TABLE sessions ADD COLUMN last_seen INTEGER NOT NULL DEFAULT 0;
	 ALTER TABLE sessions ADD COLUMN agent TEXT NOT NULL DEFAULT '';
	 ALTER TABLE sessions ADD COLUMN ip TEXT NOT NULL DEFAULT '';
	 UPDATE sessions SET last_seen = CAST(strftime('%s','now') AS INTEGER) * 1000;
	 CREATE TABLE audit (
		id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, user TEXT NOT NULL, rolle TEXT NOT NULL DEFAULT '',
		pfad TEXT NOT NULL, aktion TEXT NOT NULL DEFAULT '', status INTEGER NOT NULL DEFAULT 0, ip TEXT NOT NULL DEFAULT '',
		text TEXT NOT NULL DEFAULT '');
	 CREATE INDEX audit_at ON audit (at);`
];

const current = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
for (let v = current; v < MIGRATIONS.length; v++) {
	db.exec('BEGIN');
	try {
		db.exec(MIGRATIONS[v]);
		db.exec(`PRAGMA user_version = ${v + 1}`);
		db.exec('COMMIT');
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
}

// ---------- Einstellungen (JSON-Werte) ----------
/** Zugangsdaten: werden verschlüsselt gespeichert (M3) und nur in Sicherungen „mit Zugangsdaten“ mitgenommen */
export const isSecretKey = (k: string) => k === 'ha_tokens' || k.startsWith('secret.');

/** Gespeicherter Text einer Einstellung → JSON-Text (Geheimnisse entschlüsselt) */
export function klarWert(key: string, gespeichert: string): string {
	if (!isSecretKey(key)) return gespeichert;
	const v = JSON.parse(gespeichert) as unknown;
	return istVerschluesselt(v) ? entschluesseln(v) : gespeichert;
}
/** JSON-Text → so, wie er gespeichert wird (Geheimnisse verschlüsselt) */
export const speicherWert = (key: string, json: string) => (isSecretKey(key) ? JSON.stringify(verschluesseln(json)) : json);

export function getSetting<T>(key: string, fallback: T): T {
	const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
	if (!row) return fallback;
	try {
		return JSON.parse(klarWert(key, row.value)) as T;
	} catch (e) {
		console.error(`[ViuCore] Einstellung ${key} nicht lesbar (Schlüssel geändert?):`, (e as Error).message);
		return fallback;
	}
}
export function setSetting(key: string, value: unknown) {
	db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
		key,
		speicherWert(key, JSON.stringify(value))
	);
}

// ---------- Einmalige Umstellungen beim Start ----------
/** Sitzungs-IDs nur als Hash speichern – eine Kopie der Datenbank erlaubt dann keine Übernahme von Anmeldungen */
export const sitzungsHash = (id: string) => 'h1.' + createHash('sha256').update(id).digest('base64url');
{
	// Geheimnisse im Klartext (vor 0.80) verschlüsseln
	const alt = (db.prepare("SELECT key, value FROM settings WHERE key = 'ha_tokens' OR key LIKE 'secret.%'").all() as { key: string; value: string }[]).filter(
		(r) => !istVerschluesselt(JSON.parse(r.value))
	);
	const upd = db.prepare('UPDATE settings SET value = ? WHERE key = ?');
	for (const r of alt) upd.run(speicherWert(r.key, r.value), r.key);
	// Zwei-Faktor-Geheimnisse verschlüsseln
	const zf = db.prepare("SELECT id, totp_secret, totp_pending FROM users WHERE (totp_secret != '' AND totp_secret NOT LIKE 'vc1:%') OR (totp_pending != '' AND totp_pending NOT LIKE 'vc1:%')").all() as {
		id: string;
		totp_secret: string;
		totp_pending: string;
	}[];
	const zfUpd = db.prepare('UPDATE users SET totp_secret = ?, totp_pending = ? WHERE id = ?');
	const v = (x: string) => (x && !istVerschluesselt(x) ? verschluesseln(x) : x);
	for (const u of zf) zfUpd.run(v(u.totp_secret), v(u.totp_pending), u.id);
	// Sitzungs-IDs hashen (alle, die noch nicht mit „h1.“ beginnen – auch nach Wiederherstellung alter Sicherungen)
	const ids = (db.prepare("SELECT id FROM sessions WHERE id NOT LIKE 'h1.%'").all() as { id: string }[]).map((r) => r.id);
	const sUpd = db.prepare('UPDATE sessions SET id = ? WHERE id = ?');
	for (const id of ids) sUpd.run(sitzungsHash(id), id);
	if (alt.length || zf.length) console.log(`[ViuCore] ${alt.length} Zugangsdaten und ${zf.length} Zwei-Faktor-Geheimnisse verschlüsselt`);
}
export function deleteSetting(key: string) {
	db.prepare('DELETE FROM settings WHERE key = ?').run(key);
}

// ---------- Seiten ----------
export interface PageRow {
	id: string;
	slug: string;
	title: string;
	device: string;
	layout: string;
	sort: number;
}
export function listPages(): PageRow[] {
	return db.prepare('SELECT id, slug, title, device, layout, sort FROM pages ORDER BY sort, title').all() as unknown as PageRow[];
}
export function getPage(slug: string): PageRow | undefined {
	return db.prepare('SELECT id, slug, title, device, layout, sort FROM pages WHERE slug = ?').get(slug) as unknown as
		| PageRow
		| undefined;
}
export function savePage(p: { slug: string; title: string; device: string; layout: unknown; sort?: number }) {
	db.prepare(
		`INSERT INTO pages (id, slug, title, device, layout, sort, updated) VALUES (?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(slug) DO UPDATE SET title = excluded.title, device = excluded.device, layout = excluded.layout,
		 sort = excluded.sort, updated = excluded.updated`
	).run(crypto.randomUUID(), p.slug, p.title, p.device, JSON.stringify(p.layout), p.sort ?? 0, Date.now());
}
export function deletePage(slug: string) {
	db.prepare('DELETE FROM pages WHERE slug = ?').run(slug);
}
export function setStartPage(slug: string) {
	const pages = listPages().filter((p) => p.slug !== slug);
	const upd = db.prepare('UPDATE pages SET sort = ? WHERE slug = ?');
	upd.run(0, slug);
	pages.forEach((p, i) => upd.run(i + 1, p.slug));
}
/** URL-tauglicher, eindeutiger Kurzname aus einem Titel */
export function uniqueSlug(title: string): string {
	const base =
		title
			.toLowerCase()
			.replace(/ä/g, 'ae')
			.replace(/ö/g, 'oe')
			.replace(/ü/g, 'ue')
			.replace(/ß/g, 'ss')
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '')
			.slice(0, 40) || 'seite';
	let slug = base;
	for (let i = 2; getPage(slug); i++) slug = `${base}-${i}`;
	return slug;
}
