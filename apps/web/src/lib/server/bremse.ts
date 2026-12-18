// Bremse gegen Passwort-Raten: nach 5 Fehlversuchen je Adresse wächst die Wartezeit (30 s, 60 s, 2 min … max. 15 min).
// Nur im Speicher – ein Neustart setzt sie zurück, das ist für ein Heimnetz ausreichend.
const FREI = 5;
const FENSTER = 15 * 60_000;
const MAX_SPERRE = 15 * 60_000;

interface Eintrag {
	fehler: number;
	erster: number;
	bis: number;
}
const liste = new Map<string, Eintrag>();
let fehlversuche24h: number[] = [];

/** Sekunden, die diese Adresse noch warten muss (0 = darf) */
export function wartezeit(schluessel: string): number {
	const e = liste.get(schluessel);
	if (!e) return 0;
	const rest = e.bis - Date.now();
	return rest > 0 ? Math.ceil(rest / 1000) : 0;
}

export function fehlschlag(schluessel: string) {
	const jetzt = Date.now();
	fehlversuche24h = [...fehlversuche24h.filter((t) => jetzt - t < 864e5), jetzt].slice(-1000);
	let e = liste.get(schluessel);
	if (!e || jetzt - e.erster > FENSTER) e = { fehler: 0, erster: jetzt, bis: 0 };
	e.fehler++;
	if (e.fehler >= FREI) e.bis = jetzt + Math.min(MAX_SPERRE, 30_000 * 2 ** (e.fehler - FREI));
	liste.set(schluessel, e);
	if (liste.size > 5000) for (const [k, v] of liste) if (jetzt - v.erster > FENSTER && v.bis < jetzt) liste.delete(k);
}

export const erfolg = (schluessel: string) => liste.delete(schluessel);

/** Für die Sicherheitsseite: Fehlversuche der letzten 24 h und aktuell gesperrte Adressen */
export function bremsStatus() {
	const jetzt = Date.now();
	return {
		fehlversuche24h: fehlversuche24h.filter((t) => jetzt - t < 864e5).length,
		gesperrt: [...liste.values()].filter((e) => e.bis > jetzt).length
	};
}
