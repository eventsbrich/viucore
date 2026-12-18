// Einmal-Code für die Ersteinrichtung: Solange es noch kein Konto gibt, darf nur Admin werden, wer Zugriff auf den
// Server hat (Container-Log oder Datei data/einrichtungscode.txt) – nicht der erste beliebige Client im Netz.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomInt, timingSafeEqual } from 'node:crypto';
import { VIUCORE_DATA } from '$app/env/private';
import { log } from './log.ts';

const DATEI = join(VIUCORE_DATA, 'einrichtungscode.txt');
const ZEICHEN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne 0/O und 1/I
let code: string | null = null;

/** Code holen bzw. beim ersten Aufruf erzeugen, in die Datei schreiben und ins Log ausgeben */
export function einrichtungsCode(): string {
	if (code) return code;
	try {
		if (existsSync(DATEI)) code = readFileSync(DATEI, 'utf8').trim().toUpperCase() || null;
	} catch {}
	if (!code) {
		code = Array.from({ length: 8 }, () => ZEICHEN[randomInt(ZEICHEN.length)]).join('');
		try {
			writeFileSync(DATEI, code + '\n');
		} catch {}
	}
	const zeile = `Einrichtungscode für das erste Konto: ${code.slice(0, 4)}-${code.slice(4)} (auch in data/einrichtungscode.txt)`;
	console.log(`[ViuCore] ${zeile}`);
	log.info('einrichtung', zeile);
	return code;
}

/** Eingabe prüfen (Groß/Klein, Bindestrich und Leerzeichen egal) */
export function einrichtungsCodeStimmt(eingabe: string): boolean {
	const soll = Buffer.from(einrichtungsCode());
	const ist = Buffer.from(eingabe.toUpperCase().replace(/[^A-Z0-9]/g, ''));
	return ist.length === soll.length && timingSafeEqual(ist, soll);
}

/** Nach dem Anlegen des ersten Kontos nicht mehr nötig */
export function einrichtungsCodeLoeschen() {
	code = null;
	try {
		rmSync(DATEI, { force: true });
	} catch {}
}
