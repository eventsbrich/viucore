// Lokale Benutzer und Sitzungen (scrypt-Hashes, Sitzungs-Cookie)
import { createHash, scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { db, sitzungsHash } from './db';

// Eigener Name je Installation (Browser trennen Cookies nicht nach Port) – siehe cookienamen.ts
import { cookieName } from './cookienamen';
export const SESSION_COOKIE = cookieName('session');
// Sitzungen verlängern sich bei Nutzung. Admins: 30 Tage ohne Nutzung → abgemeldet; alle anderen 365 Tage (Handys an der Wand)
const SESSION_DAYS = 365;
const ADMIN_DAYS = 30;
const tageFuer = (role: string) => (role === 'admin' ? ADMIN_DAYS : SESSION_DAYS);

export interface User {
	id: string;
	name: string;
	role: string;
	/** Zwei-Faktor-Anmeldung eingerichtet */
	zf?: boolean;
}

export function hashPassword(pw: string): string {
	const salt = randomBytes(16);
	const hash = scryptSync(pw, salt, 64);
	return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
	const [algo, saltHex, hashHex] = stored.split('$');
	if (algo !== 'scrypt' || !saltHex || !hashHex) return false;
	const expected = Buffer.from(hashHex, 'hex');
	const actual = scryptSync(pw, Buffer.from(saltHex, 'hex'), expected.length);
	return timingSafeEqual(actual, expected);
}

export function userCount(): number {
	return (db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
}

export function createUser(name: string, pw: string, role = 'admin'): User {
	const id = crypto.randomUUID();
	db.prepare('INSERT INTO users (id, name, pass_hash, role, created) VALUES (?, ?, ?, ?, ?)').run(
		id,
		name,
		hashPassword(pw),
		role,
		Date.now()
	);
	return { id, name, role };
}

export function checkLogin(name: string, pw: string): User | null {
	const row = db.prepare('SELECT id, name, role, pass_hash FROM users WHERE name = ?').get(name) as
		| (User & { pass_hash: string })
		| undefined;
	if (!row || !verifyPassword(pw, row.pass_hash)) return null;
	return { id: row.id, name: row.name, role: row.role };
}

export function createSession(userId: string, info: { agent?: string; ip?: string } = {}): { id: string; expires: Date } {
	const id = randomBytes(32).toString('base64url');
	const role = (db.prepare('SELECT role FROM users WHERE id = ?').get(userId) as { role: string } | undefined)?.role ?? '';
	const jetzt = Date.now();
	const expires = jetzt + tageFuer(role) * 864e5;
	db.prepare('INSERT INTO sessions (id, user_id, expires, created, last_seen, agent, ip) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
		sitzungsHash(id), // in der Datenbank nur der Hash – der Cookie-Wert selbst wird nirgends gespeichert
		userId,
		expires,
		jetzt,
		jetzt,
		(info.agent ?? '').slice(0, 300),
		(info.ip ?? '').slice(0, 60)
	);
	return { id, expires: new Date(expires) };
}

/** Kurzer, nicht umkehrbarer Bezeichner einer Sitzung (für Listen und „Abmelden“, ohne die Sitzungs-ID preiszugeben) */
export const sitzungsKennung = (id: string) => createHash('sha256').update(id).digest('hex').slice(0, 16);

export interface Sitzung {
	kennung: string;
	created: number;
	lastSeen: number;
	expires: number;
	agent: string;
	ip: string;
	aktuell: boolean;
}

export function listSessions(userId: string, aktuelleId?: string): Sitzung[] {
	const rows = db.prepare('SELECT id, created, last_seen, expires, agent, ip FROM sessions WHERE user_id = ? AND expires > ? ORDER BY last_seen DESC').all(userId, Date.now()) as {
		id: string;
		created: number;
		last_seen: number;
		expires: number;
		agent: string;
		ip: string;
	}[];
	return rows.map((r) => ({ kennung: sitzungsKennung(r.id), created: r.created, lastSeen: r.last_seen, expires: r.expires, agent: r.agent, ip: r.ip, aktuell: !!aktuelleId && r.id === sitzungsHash(aktuelleId) }));
}

/** Eine bestimmte Sitzung beenden (über die Kennung) */
export function endSessionByKennung(userId: string, kennung: string): boolean {
	const ids = (db.prepare('SELECT id FROM sessions WHERE user_id = ?').all(userId) as { id: string }[]).map((r) => r.id);
	const id = ids.find((i) => sitzungsKennung(i) === kennung);
	if (!id) return false;
	db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
	return true;
}

export function userFromSession(cookie: string | undefined): User | null {
	if (!cookie) return null;
	const id = sitzungsHash(cookie);
	const row = db
		.prepare(
			"SELECT u.id, u.name, u.role, u.totp_secret != '' AS zf, s.expires, s.last_seen FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?"
		)
		.get(id) as (Omit<User, 'zf'> & { zf: number; expires: number; last_seen: number }) | undefined;
	if (!row) return null;
	const jetzt = Date.now();
	// Admins: 30 Tage ohne Nutzung → abgemeldet (auch bei älteren Sitzungen mit langer Laufzeit)
	if (row.expires < jetzt || (row.role === 'admin' && row.last_seen && jetzt - row.last_seen > ADMIN_DAYS * 864e5)) {
		db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
		return null;
	}
	// höchstens alle 5 Minuten schreiben: letzte Nutzung merken und Laufzeit verlängern (Admins 30 Tage, sonst 365)
	if (jetzt - row.last_seen > 5 * 60_000) {
		db.prepare('UPDATE sessions SET last_seen = ?, expires = ? WHERE id = ?').run(jetzt, jetzt + tageFuer(row.role) * 864e5, id);
	}
	return { id: row.id, name: row.name, role: row.role, zf: !!row.zf };
}

export function deleteSession(cookie: string) {
	db.prepare('DELETE FROM sessions WHERE id = ?').run(sitzungsHash(cookie));
}

// ---------- Benutzerverwaltung ----------
export interface UserRow {
	id: string;
	name: string;
	role: string;
	email: string;
	created: number;
	lastLogin: number;
	sessions: number;
	/** 1 = Zwei-Faktor aktiv */
	zf: number;
}

export function listUsers(): UserRow[] {
	return (
		db
			.prepare(
				`SELECT u.id, u.name, u.role, u.email, u.created, u.last_login AS lastLogin, u.totp_secret != '' AS zf,
				 (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires > ?) AS sessions
				 FROM users u ORDER BY u.role = 'admin' DESC, u.name COLLATE NOCASE`
			)
			.all(Date.now()) as unknown as UserRow[]
	);
}

export function getUser(id: string): UserRow | null {
	return listUsers().find((u) => u.id === id) ?? null;
}

export function findUserByName(name: string) {
	return db.prepare('SELECT id FROM users WHERE name = ? COLLATE NOCASE').get(name) as { id: string } | undefined;
}

export function findUserByEmail(email: string) {
	return db.prepare("SELECT id, name FROM users WHERE email = ? COLLATE NOCASE AND email != ''").get(email) as
		| { id: string; name: string }
		| undefined;
}

export function adminCount(): number {
	return (db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get() as { n: number }).n;
}

export function updateUser(id: string, patch: { role?: string; email?: string }) {
	if (patch.role !== undefined) db.prepare('UPDATE users SET role = ? WHERE id = ?').run(patch.role, id);
	if (patch.email !== undefined) db.prepare('UPDATE users SET email = ? WHERE id = ?').run(patch.email, id);
}

export function setPassword(id: string, pw: string) {
	db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(hashPassword(pw), id);
}

export function passwordMatches(id: string, pw: string): boolean {
	const row = db.prepare('SELECT pass_hash FROM users WHERE id = ?').get(id) as { pass_hash: string } | undefined;
	return !!row && verifyPassword(pw, row.pass_hash);
}

export function deleteUser(id: string) {
	db.prepare('DELETE FROM users WHERE id = ?').run(id);
}

/** Alle Sitzungen eines Benutzers beenden (optional bis auf die aktuelle) */
export function endSessions(userId: string, except?: string) {
	if (except) db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(userId, sitzungsHash(except));
	else db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export function touchLogin(id: string) {
	db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(Date.now(), id);
}

/** Prüft Benutzernamen und Passwort auf Mindestanforderungen; gibt eine Fehlermeldung oder '' zurück */
export function checkName(name: string): string {
	if (!/^[\p{L}\p{N}._-]{2,32}$/u.test(name)) return 'Benutzername: 2–32 Zeichen, nur Buchstaben, Ziffern, Punkt, Minus, Unterstrich.';
	return '';
}
export function checkPassword(pw: string): string {
	if (pw.length < 8) return 'Das Passwort braucht mindestens 8 Zeichen.';
	return '';
}

// ---------- Passwort vergessen (Link per E-Mail) ----------
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export function createResetToken(userId: string): string {
	const token = randomBytes(32).toString('base64url');
	db.prepare('DELETE FROM password_resets WHERE user_id = ? OR expires < ?').run(userId, Date.now());
	db.prepare('INSERT INTO password_resets (token_hash, user_id, expires) VALUES (?, ?, ?)').run(sha(token), userId, Date.now() + 60 * 60_000);
	return token;
}

/** Gibt die Benutzer-ID zurück, wenn der Link gültig ist (und verbraucht ihn bei consume=true) */
export function useResetToken(token: string, consume: boolean): string | null {
	const row = db.prepare('SELECT user_id, expires FROM password_resets WHERE token_hash = ?').get(sha(token)) as
		| { user_id: string; expires: number }
		| undefined;
	if (!row || row.expires < Date.now()) return null;
	if (consume) db.prepare('DELETE FROM password_resets WHERE token_hash = ?').run(sha(token));
	return row.user_id;
}
