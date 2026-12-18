// Tresor (M3/M11): Verschlüsselung von Geheimnissen in der Datenbank und von lokalen Sicherungen.
// Hauptschlüssel (256 Bit): Umgebungsvariable VIUCORE_SCHLUESSEL (64 Hex-Zeichen oder Base64) – sonst Datei
// <data>/geheim.key, die beim ersten Start entsteht. Schützt gegen Abfluss einzelner Dateien (Datenbank-Kopie,
// Sicherungsdateien). Wer den ganzen Datenordner samt geheim.key hat, kann entschlüsseln – für echte Trennung den
// Schlüssel per VIUCORE_SCHLUESSEL außerhalb des Datenordners halten.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { VIUCORE_DATA } from '$app/env/private';

const PRAEFIX = 'vc1:';
let schluesselCache: Buffer | null = null;

export const SCHLUESSEL_DATEI = join(VIUCORE_DATA, 'geheim.key');

function schluessel(): Buffer {
	if (schluesselCache) return schluesselCache;
	const env = process.env.VIUCORE_SCHLUESSEL?.trim();
	if (env) {
		const k = /^[0-9a-f]{64}$/i.test(env) ? Buffer.from(env, 'hex') : Buffer.from(env, 'base64');
		if (k.length !== 32) throw new Error('VIUCORE_SCHLUESSEL muss 32 Byte lang sein (64 Hex-Zeichen)');
		return (schluesselCache = k);
	}
	if (!existsSync(SCHLUESSEL_DATEI)) {
		mkdirSync(VIUCORE_DATA, { recursive: true });
		writeFileSync(SCHLUESSEL_DATEI, randomBytes(32).toString('hex') + '\n', { mode: 0o600, flag: 'wx' });
	}
	try {
		chmodSync(SCHLUESSEL_DATEI, 0o600);
	} catch {
		// Windows (lokale Entwicklung)
	}
	const k = Buffer.from(readFileSync(SCHLUESSEL_DATEI, 'utf8').trim(), 'hex');
	if (k.length !== 32) throw new Error(`${SCHLUESSEL_DATEI} ist beschädigt`);
	return (schluesselCache = k);
}

export const schluesselQuelle = () => (process.env.VIUCORE_SCHLUESSEL?.trim() ? 'umgebung' : 'datei');

/** Kurzer Fingerabdruck des Schlüssels (zum Vergleichen, verrät den Schlüssel nicht) */
export const schluesselKennung = () => createHash('sha256').update(schluessel()).update('viucore-kennung').digest('hex').slice(0, 12);

export const istVerschluesselt = (s: unknown): s is string => typeof s === 'string' && s.startsWith(PRAEFIX);

export function verschluesseln(klartext: string): string {
	const iv = randomBytes(12);
	const c = createCipheriv('aes-256-gcm', schluessel(), iv);
	const daten = Buffer.concat([c.update(klartext, 'utf8'), c.final()]);
	return PRAEFIX + Buffer.concat([iv, c.getAuthTag(), daten]).toString('base64');
}

/** Entschlüsselt „vc1:…“; alles andere (Altbestand im Klartext) kommt unverändert zurück */
export function entschluesseln(s: string): string {
	if (!istVerschluesselt(s)) return s;
	const b = Buffer.from(s.slice(PRAEFIX.length), 'base64');
	const d = createDecipheriv('aes-256-gcm', schluessel(), b.subarray(0, 12));
	d.setAuthTag(b.subarray(12, 28));
	return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

/** Für Spalten, die leer sein dürfen (z. B. 2FA-Geheimnis) */
export const verschluesselnWennGesetzt = (s: string) => (s && !istVerschluesselt(s) ? verschluesseln(s) : s);
