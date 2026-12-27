// Speicher für Grill-Zeitpläne samt Rezept. Einer ist aktiv und erscheint in den Glutwerk-Widgets.
import { randomUUID } from 'node:crypto';
import { getSetting, setSetting } from './db';
import { LEER, MANUELL_MAX, MANUELL_MIN, SPANNE, SPANNE_MAX, mitSpanne, mitZeit, pruefe, type Glutwerk, type ManuellSchritt, type PlanStat } from '../glutwerk';
import { getFuehler, getKammern, messwert } from './glutkammern';

const KEY = 'glutwerk';
interface Speicher {
	aktiv: string;
	plaene: Glutwerk[];
	stat: Record<string, PlanStat>;
}
export function getSpeicher(): Speicher {
	const s = { aktiv: '', plaene: [], stat: {}, ...getSetting<Partial<Speicher>>(KEY, {}) };
	const { kammerA, kammerB } = getKammern();
	return { ...s, plaene: s.plaene.map((p) => ({ ...p, kammerA, kammerB })) };
}
export function getGlutwerk(): Glutwerk {
	const s = getSpeicher();
	const { kammerA, kammerB } = getKammern();
	return { ...LEER, kammerA, kammerB, ...s.plaene.find((p) => p.id === s.aktiv) };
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
	s.stat[p.id] = { ...s.stat[p.id], geaendert: Date.now() };
	setSetting(KEY, s);
	return p;
}
export function deletePlan(id: string) {
	const s = getSpeicher();
	delete s.stat[id];
	setSetting(KEY, { aktiv: s.aktiv === id ? '' : s.aktiv, plaene: s.plaene.filter((p) => p.id !== id), stat: s.stat });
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
export function setzeFavorit(id: string, an: boolean) {
	const s = getSpeicher();
	finde(s, id);
	s.stat[id] = { ...s.stat[id], favorit: an };
	setSetting(KEY, s);
}
/** Hintergrund-Job: Ist der aktive Plan in den letzten 24 Stunden zu Ende gelaufen, zählt er einmal als gegrillt */
export function zaehleGegrillt(jetzt = Date.now()) {
	const s = getSpeicher();
	const p = s.plaene.find((x) => x.id === s.aktiv);
	const ende = p && mitZeit(p).at(-1)?.t;
	if (!p || !ende || jetzt < ende || jetzt - ende > 86_400_000 || s.stat[p.id]?.gegrillt?.includes(p.datum)) return;
	s.stat[p.id] = { ...s.stat[p.id], gegrillt: [...(s.stat[p.id]?.gegrillt ?? []), p.datum].slice(-200) };
	setSetting(KEY, s);
}

// ---------- Manueller Modus: Sollwerte direkt vom Tablet, der Zeitplan ruht solange ----------
const MANUELL = 'glutwerk_manuell';
const VERGESSEN = 36 * 3600_000; // so lange ohne Änderung: gilt als vergessen, der Zeitplan übernimmt wieder
export function getManuell(jetzt = Date.now()): ManuellSchritt[] | null {
	const s = getSetting<{ schritte?: ManuellSchritt[] }>(MANUELL, {}).schritte ?? [];
	return s.length && jetzt - s.at(-1)!.t < VERGESSEN ? s : null;
}
export const beendeManuell = () => setSetting(MANUELL, {});
export function setzeManuell(ort: unknown, soll: unknown, jetzt = Date.now()) {
	if (ort !== 'a' && (ort !== 'b' || getKammern().anzahl === 1)) throw new Error('Unbekannte Kammer.');
	const n = Math.round(Number(soll));
	if (soll !== 'aus' && !(typeof soll === 'number' && n >= MANUELL_MIN && n <= MANUELL_MAX)) throw new Error(`Bitte ${MANUELL_MIN} bis ${MANUELL_MAX} °C eintragen.`);
	const wert = soll === 'aus' ? 'aus' : String(n);
	const s = getManuell(jetzt) ?? [];
	const letzter = s.findLast((x) => x.ort === ort);
	// mehrmals kurz hintereinander getippt ist eine Änderung, nicht fünf
	if (letzter && jetzt - letzter.t < 60_000) letzter.soll = wert;
	else if (letzter?.soll !== wert) s.push({ t: jetzt, ort, soll: wert });
	if (!s.some((x) => x.soll !== 'aus')) return beendeManuell();
	setSetting(MANUELL, { schritte: s.slice(-200) });
	beendeTest();
}
// ---------- Sollbereich: feste Sollwerte gelten auf Tablets und für Warnungen als Bereich ----------
export const getSpanne = () => getSetting<number>('glutwerk_spanne', SPANNE);
export function setzeSpanne(n: unknown) {
	if (typeof n !== 'number' || !(n >= 0 && n <= SPANNE_MAX)) throw new Error(`Bitte 0 bis ${SPANNE_MAX} °C eintragen.`);
	setSetting('glutwerk_spanne', Math.round(n));
}
/** Für die Anzeige: Sollbereiche statt fester Werte und nur vorhandene Kammern */
const alsBereich = (p: Glutwerk): Glutwerk => {
	const spanne = getSpanne();
	const { anzahl } = getKammern();
	// nur eine Kammer: Schritte alter Pläne für die zweite bleiben als Text stehen, ihr Sollwert zählt nicht mehr
	return { ...p, spanne, anzahl, schritte: p.schritte.map((s) => (s.ort === 'b' && anzahl === 1 ? { ...s, ort: '' as const, wo: p.kammerB, soll: '' } : { ...s, soll: mitSpanne(s.soll, spanne) })) };
};
/** Der gerade gültige Plan mit echten Zeiten und Sollbereichen: manueller Modus oder aktiver Zeitplan */
export const getLaufend = (jetzt = Date.now()) => alsBereich(laufend(jetzt));
function laufend(jetzt: number): Glutwerk {
	const p = getGlutwerk();
	const m = getManuell(jetzt);
	if (!m) return p;
	const uhr = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
	const ende = Math.ceil((jetzt + 30 * 60_000) / 600_000) * 600_000; // unsichtbarer Endpunkt, damit der letzte Sollwert weiterläuft
	return { ...p, manuell: { seit: m[0].t }, schritte: [...m.map((x) => ({ zeit: uhr(x.t), ort: x.ort, wo: '', soll: x.soll, text: '', t: x.t })), { zeit: uhr(ende), ort: '' as const, wo: '', soll: '', text: '', t: ende }] };
}

// ---------- Testlauf: ganzer Plan im Zeitraffer mit erfundenen Temperaturen ----------
// Nur im Speicher und nur Anzeige: weder Home Assistant noch der gespeicherte Plan werden verändert, ein Neustart beendet ihn.
export const TEST_DAUER = 5 * 60_000;
let test: { id: string; seit: number } | null = null;
export function getTest(): { id: string; vergangen: number; dauer: number } | null {
	const vergangen = test ? Date.now() - test.seit : 0;
	if (!test || vergangen >= TEST_DAUER || !getSpeicher().plaene.some((p) => p.id === test!.id)) test = null;
	return test && { id: test.id, vergangen, dauer: TEST_DAUER };
}
export function starteTest(id: string) {
	if (holePlan(id).schritte.length < 2) throw new Error('Für einen Testlauf braucht der Plan mindestens zwei Schritte.');
	if (getManuell()) throw new Error('Der manuelle Modus läuft. Ein Testlauf würde die echten Werte verdecken.');
	const echt = mitZeit(getGlutwerk());
	if (echt.length && Date.now() >= echt[0].t && Date.now() <= echt.at(-1)!.t) throw new Error('Der aktive Plan läuft gerade wirklich. Ein Testlauf würde die echten Werte verdecken.');
	test = { id, seit: Date.now() };
}
export const beendeTest = () => void (test = null);
/** Was die Widgets zeigen: manueller Modus oder aktiver Plan – oder während eines Testlaufs der Testplan */
export function glutAnzeige() {
	const t = getTest();
	const fuehler = getFuehler().map((f) => ({ ...f, ist: messwert(f.entity) }));
	if (!t) return { ...getLaufend(), fuehler };
	const p = holePlan(t.id);
	return { ...alsBereich(p), fuehler, datum: p.datum || new Date().toLocaleDateString('sv'), test: { vergangen: t.vergangen, dauer: t.dauer } };
}
