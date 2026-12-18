// HTTPS im Heimnetz: eigene Zertifizierungsstelle je Installation, Serverzertifikat für die eingetragenen Adressen.
// CA und Schlüssel liegen als Geheimnis in der Datenbank (mit Zugangsdaten gesichert); für den HTTPS-Server
// werden nur Serverzertifikat und -schlüssel nach <data>/tls geschrieben – server.js lädt sie von dort (auch im laufenden Betrieb).
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { isIP } from 'node:net';
import { VIUCORE_DATA } from '$app/env/private';
import { getSetting, setSetting } from './db.ts';
import { log } from './log.ts';
import { neueCa, neuesServerZertifikat, zertInfo, type Ausweis } from './zertifikat.ts';

export interface HttpsEinstellung {
	an: boolean;
	namen: string[];
	/** Anmeldung und Verwaltung im Browser auf HTTPS umleiten */
	umleiten: boolean;
	/** Port, unter dem HTTPS von außen erreichbar ist (compose.yaml) */
	port: number;
}
interface Geheim {
	ca: Ausweis;
	server: Ausweis | null;
}

const KEY = 'https';
const SECRET = 'secret.tls';
export const TLS_DIR = join(VIUCORE_DATA, 'tls');
const STANDARD: HttpsEinstellung = { an: false, namen: [], umleiten: false, port: 8443 };

/** Test-Instanz: anderer Port nach außen (compose.dev.yaml), unabhängig von der kopierten Einstellung */
const EXTERN_PORT = Number(process.env.VIUCORE_HTTPS_EXTERN_PORT) || 0;
export const httpsEinstellung = (): HttpsEinstellung => {
	const e = { ...STANDARD, ...getSetting<Partial<HttpsEinstellung>>(KEY, {}) };
	return EXTERN_PORT ? { ...e, port: EXTERN_PORT } : e;
};
const geheim = () => getSetting<Geheim | null>(SECRET, null);

/** Gültiger Rechner- oder Domainname bzw. IP-Adresse */
export const gueltigerName = (n: string) => isIP(n) > 0 || /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(n);

function caSicherstellen(): Geheim {
	let g = geheim();
	if (!g?.ca) {
		const name = getSetting<string>('instance_name', '') || 'Zuhause';
		g = { ca: neueCa(name), server: null };
		setSetting(SECRET, g);
		log.info('https', 'Eigene Zertifizierungsstelle erzeugt');
	}
	return g;
}

function dateienSchreiben(server: Ausweis | null) {
	mkdirSync(TLS_DIR, { recursive: true });
	for (const [datei, inhalt] of [
		['server.key', server?.key],
		['server.crt', server?.cert]
	] as const) {
		const ziel = join(TLS_DIR, datei);
		if (!inhalt) {
			rmSync(ziel, { force: true });
			continue;
		}
		const tmp = ziel + '.neu';
		writeFileSync(tmp, inhalt, { mode: 0o600 });
		try {
			chmodSync(tmp, 0o600);
		} catch {
			// Windows (lokale Entwicklung)
		}
		renameSync(tmp, ziel);
	}
}

function ausstellen(namen: string[]) {
	const g = caSicherstellen();
	const server = neuesServerZertifikat(g.ca, namen);
	setSetting(SECRET, { ...g, server });
	return server;
}

export function httpsSpeichern(e: Partial<HttpsEinstellung>) {
	const alt = httpsEinstellung();
	const neu: HttpsEinstellung = { ...alt, ...e, namen: [...new Set((e.namen ?? alt.namen).map((n) => n.trim().toLowerCase()).filter(Boolean))] };
	if (neu.an && !neu.namen.length) throw new Error('Bitte mindestens eine Adresse eintragen, unter der ViuCore erreichbar ist.');
	const bad = neu.namen.find((n) => !gueltigerName(n));
	if (bad) throw new Error(`„${bad}“ ist keine gültige Adresse.`);
	if (!Number.isInteger(neu.port) || neu.port < 1 || neu.port > 65535) throw new Error('Ungültiger Port.');
	setSetting(KEY, neu);
	const g = geheim();
	const namenGeaendert = JSON.stringify([...neu.namen].sort()) !== JSON.stringify([...(g?.server ? zertInfo(g.server.cert).namen : [])].sort());
	if (neu.an) dateienSchreiben(namenGeaendert || !g?.server ? ausstellen(neu.namen) : g.server);
	else dateienSchreiben(null);
	return neu;
}

/** Neues Serverzertifikat (gleiche CA – Geräte müssen nichts neu installieren) */
export function serverErneuern() {
	const e = httpsEinstellung();
	if (!e.namen.length) throw new Error('Keine Adressen eingetragen.');
	const s = ausstellen(e.namen);
	if (e.an) dateienSchreiben(s);
	log.info('https', `Serverzertifikat erneuert (gültig bis ${new Date(zertInfo(s.cert).bis).toLocaleDateString('de-DE')})`);
}

/** Neue CA – alle Geräte müssen das neue CA-Zertifikat installieren */
export function caErneuern() {
	const name = getSetting<string>('instance_name', '') || 'Zuhause';
	setSetting(SECRET, { ca: neueCa(name), server: null } satisfies Geheim);
	const e = httpsEinstellung();
	if (e.namen.length) serverErneuern();
	else dateienSchreiben(null);
	log.warn('https', 'Neue Zertifizierungsstelle erzeugt – Geräte brauchen das neue CA-Zertifikat');
}

/** Täglich: Serverzertifikat 30 Tage vor Ablauf erneuern; Dateien nach Wiederherstellung einer Sicherung neu schreiben */
export function httpsPflege() {
	const e = httpsEinstellung();
	const g = geheim();
	if (!e.an || !g?.server) return;
	const rest = Date.parse(zertInfo(g.server.cert).bis) - Date.now();
	if (rest < 30 * 864e5) serverErneuern();
	else if (!existsSync(join(TLS_DIR, 'server.crt'))) dateienSchreiben(g.server);
}

/** CA-Zertifikat (öffentlich) – erzeugt die CA bei Bedarf */
export const caZertifikat = () => caSicherstellen().ca.cert;
export const hatCa = () => !!geheim()?.ca;

export function httpsStatus() {
	const e = httpsEinstellung();
	const g = geheim();
	return {
		...e,
		ca: g?.ca ? zertInfo(g.ca.cert) : null,
		server: g?.server ? zertInfo(g.server.cert) : null,
		dateien: existsSync(join(TLS_DIR, 'server.crt'))
	};
}
