// Speicher für Grill-Zeitpläne samt Rezept. Einer ist aktiv und erscheint in den Glutwerk-Widgets.
import { randomUUID } from 'node:crypto';
import { getSetting, setSetting } from './db';
import { LEER, VORLAGE, pruefe, type Glutwerk } from '../glutwerk';

const KEY = 'glutwerk';
interface Speicher {
	aktiv: string;
	plaene: Glutwerk[];
}
export const getSpeicher = (): Speicher => ({ aktiv: '', plaene: [], ...getSetting<Partial<Speicher>>(KEY, {}) });
export function getGlutwerk(): Glutwerk {
	const s = getSpeicher();
	return { ...LEER, ...s.plaene.find((p) => p.id === s.aktiv) };
}
const finde = (s: Speicher, id: string) => {
	const p = s.plaene.find((x) => x.id === id);
	if (!p) throw new Error('Diesen Plan gibt es nicht mehr.');
	return p;
};

export const holePlan = (id: string) => finde(getSpeicher(), id);

export function savePlan(roh: Partial<Glutwerk>): Glutwerk {
	const s = getSpeicher();
	const p = pruefe(roh);
	const i = s.plaene.findIndex((x) => x.id === p.id);
	if (p.id && p.id === s.aktiv && !p.datum) throw new Error('Dieser Plan läuft auf den Tablets und braucht ein Datum.');
	if (i >= 0) s.plaene[i] = p;
	else {
		if (s.plaene.length >= 100) throw new Error('Mehr als 100 Pläne gehen nicht. Bitte zuerst einen löschen.');
		p.id = randomUUID();
		s.plaene.push(p);
	}
	setSetting(KEY, s);
	return p;
}
export function deletePlan(id: string) {
	const s = getSpeicher();
	setSetting(KEY, { aktiv: s.aktiv === id ? '' : s.aktiv, plaene: s.plaene.filter((p) => p.id !== id) });
}
/** Plan auf die Tablets schalten; leere id = keinen zeigen */
export function aktiviere(id: string) {
	const s = getSpeicher();
	if (id && !finde(s, id).datum) throw new Error('Bitte zuerst ein Datum eintragen und speichern.');
	setSetting(KEY, { ...s, aktiv: id });
}
/** Kopie zum Wiederverwenden: ohne Datum, damit nichts versehentlich zur alten Zeit läuft */
export const kopiere = (id: string, zusatz: string) => {
	const p = finde(getSpeicher(), id);
	return savePlan({ ...p, id: '', datum: '', name: `${p.name.slice(0, 50)} ${zusatz}` });
};
export const ausVorlage = () => savePlan(VORLAGE);
