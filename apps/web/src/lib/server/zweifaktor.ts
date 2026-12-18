// Zwei-Faktor-Anmeldung (TOTP nach RFC 6238: SHA-1, 6 Ziffern, 30 s) mit Wiederherstellungscodes.
// Funktioniert mit jeder Authenticator-App (Google/Microsoft Authenticator, Aegis, 1Password, Bitwarden …).
import { cookieName } from './cookienamen';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { db, getSetting, setSetting } from './db.ts';
import { entschluesseln, verschluesseln } from './tresor.ts';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const SCHRITT = 30;

export function base32(buf: Buffer): string {
	let bits = 0;
	let wert = 0;
	let out = '';
	for (const b of buf) {
		wert = (wert << 8) | b;
		bits += 8;
		while (bits >= 5) {
			out += B32[(wert >>> (bits - 5)) & 31];
			bits -= 5;
		}
	}
	if (bits > 0) out += B32[(wert << (5 - bits)) & 31];
	return out;
}

export function base32Lesen(s: string): Buffer {
	const bytes: number[] = [];
	let bits = 0;
	let wert = 0;
	for (const c of s.toUpperCase().replace(/[^A-Z2-7]/g, '')) {
		wert = (wert << 5) | B32.indexOf(c);
		bits += 5;
		if (bits >= 8) {
			bytes.push((wert >>> (bits - 8)) & 255);
			bits -= 8;
		}
	}
	return Buffer.from(bytes);
}

/** Code für einen Zeitschritt (RFC 4226 dynamische Kürzung) */
export function totp(geheimnis: string, schritt: number): string {
	const zaehler = Buffer.alloc(8);
	zaehler.writeBigUInt64BE(BigInt(schritt));
	const h = createHmac('sha1', base32Lesen(geheimnis)).update(zaehler).digest();
	const o = h[h.length - 1] & 15;
	const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
	return String(n % 1_000_000).padStart(6, '0');
}

const jetztSchritt = () => Math.floor(Date.now() / 1000 / SCHRITT);
const gleich = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Prüft einen Code (±1 Zeitschritt Toleranz). Gibt den Schritt zurück, wenn gültig und neuer als `zuletzt` (kein Wiederverwenden). */
export function pruefeTotp(geheimnis: string, code: string, zuletzt = 0): number | null {
	const c = code.replace(/\s/g, '');
	if (!/^\d{6}$/.test(c)) return null;
	const s = jetztSchritt();
	for (const d of [0, -1, 1]) if (s + d > zuletzt && gleich(totp(geheimnis, s + d), c)) return s + d;
	return null;
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const normCode = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// ---------- Benutzer ----------

interface Zeile {
	totp_secret: string;
	totp_pending: string;
	totp_recovery: string;
	totp_step: number;
	name: string;
}
/** Zeile mit entschlüsselten Geheimnissen (in der Datenbank verschlüsselt, M3) */
function zeile(id: string): Zeile | undefined {
	const z = db.prepare('SELECT name, totp_secret, totp_pending, totp_recovery, totp_step FROM users WHERE id = ?').get(id) as Zeile | undefined;
	return z && { ...z, totp_secret: entschluesseln(z.totp_secret), totp_pending: entschluesseln(z.totp_pending) };
}

export function zfStatus(userId: string): { aktiv: boolean; restcodes: number } {
	const z = zeile(userId);
	return { aktiv: !!z?.totp_secret, restcodes: z?.totp_secret ? (JSON.parse(z.totp_recovery || '[]') as string[]).length : 0 };
}

/** Link für die Authenticator-App (als QR-Code) */
export function zfUri(name: string, geheimnis: string, aussteller: string): string {
	const label = encodeURIComponent(`${aussteller}:${name}`);
	return `otpauth://totp/${label}?secret=${geheimnis}&issuer=${encodeURIComponent(aussteller)}&algorithm=SHA1&digits=6&period=${SCHRITT}`;
}

/** Einrichtung beginnen: neues Geheimnis (noch nicht aktiv, bis ein Code es bestätigt) */
export function zfStarten(userId: string): string {
	if (!zeile(userId)) throw new Error('Benutzer nicht gefunden');
	const geheimnis = base32(randomBytes(20));
	db.prepare('UPDATE users SET totp_pending = ? WHERE id = ?').run(verschluesseln(geheimnis), userId);
	return geheimnis;
}

export const zfOffen = (userId: string) => zeile(userId)?.totp_pending ?? '';

function neueCodes(): { klar: string[]; hashes: string[] } {
	const zeichen = 'abcdefghjkmnpqrstuvwxyz23456789';
	const klar = Array.from({ length: 10 }, () => {
		const s = Array.from({ length: 10 }, () => zeichen[randomInt(zeichen.length)]).join('');
		return `${s.slice(0, 5)}-${s.slice(5)}`;
	});
	return { klar, hashes: klar.map((c) => sha(normCode(c))) };
}

/** Einrichtung abschließen: Code aus der App bestätigt das Geheimnis. Gibt die Wiederherstellungscodes zurück (nur jetzt sichtbar). */
export function zfBestaetigen(userId: string, code: string): string[] | null {
	const z = zeile(userId);
	if (!z?.totp_pending) return null;
	const s = pruefeTotp(z.totp_pending, code);
	if (s == null) return null;
	const { klar, hashes } = neueCodes();
	db.prepare("UPDATE users SET totp_secret = totp_pending, totp_pending = '', totp_recovery = ?, totp_step = ? WHERE id = ?").run(JSON.stringify(hashes), s, userId);
	return klar;
}

export function zfNeueCodes(userId: string): string[] {
	const { klar, hashes } = neueCodes();
	db.prepare('UPDATE users SET totp_recovery = ? WHERE id = ?').run(JSON.stringify(hashes), userId);
	return klar;
}

export function zfAus(userId: string) {
	db.prepare("UPDATE users SET totp_secret = '', totp_pending = '', totp_recovery = '[]', totp_step = 0 WHERE id = ?").run(userId);
}

/** Bei der Anmeldung: Code aus der App oder ein Wiederherstellungscode (wird dabei verbraucht) */
export function zfPruefe(userId: string, eingabe: string): 'app' | 'code' | null {
	const z = zeile(userId);
	if (!z?.totp_secret) return null;
	const s = pruefeTotp(z.totp_secret, eingabe, z.totp_step);
	if (s != null) {
		db.prepare('UPDATE users SET totp_step = ? WHERE id = ?').run(s, userId);
		return 'app';
	}
	const n = normCode(eingabe);
	if (n.length !== 10) return null;
	const liste = JSON.parse(z.totp_recovery || '[]') as string[];
	const h = sha(n);
	const i = liste.findIndex((x) => gleich(x, h));
	if (i < 0) return null;
	liste.splice(i, 1);
	db.prepare('UPDATE users SET totp_recovery = ? WHERE id = ?').run(JSON.stringify(liste), userId);
	return 'code';
}

// ---------- Pflicht für Admins ----------

export const zfPflicht = () => getSetting<boolean>('zwei_faktor_pflicht_admin', false);
export const setzeZfPflicht = (an: boolean) => setSetting('zwei_faktor_pflicht_admin', an);

// ---------- Zwischenschritt der Anmeldung (Passwort ok, Code fehlt noch) ----------

export const ZF_COOKIE = cookieName('2fa');
const tickets = new Map<string, { userId: string; bis: number; versuche: number }>();

export function zfTicket(userId: string): string {
	const id = randomBytes(24).toString('base64url');
	const jetzt = Date.now();
	for (const [k, v] of tickets) if (v.bis < jetzt) tickets.delete(k);
	tickets.set(id, { userId, bis: jetzt + 5 * 60_000, versuche: 0 });
	return id;
}

export function zfTicketLesen(id: string | undefined) {
	const t = id ? tickets.get(id) : undefined;
	if (!t || t.bis < Date.now()) return null;
	return t;
}

/** Fehlversuch am Ticket zählen; nach 5 Versuchen verfällt es (Passwort muss neu eingegeben werden) */
export function zfTicketFehler(id: string): boolean {
	const t = tickets.get(id);
	if (!t) return false;
	t.versuche++;
	if (t.versuche >= 5) tickets.delete(id);
	return tickets.has(id);
}

export const zfTicketEnde = (id: string) => tickets.delete(id);
