// Speicher für Grill-Zeitpläne samt Rezept. Einer ist aktiv und erscheint in den Glutwerk-Widgets.
import { randomUUID } from 'node:crypto';
import { getSetting, setSetting } from './db';
import { LEER, MANUELL_MAX, MANUELL_MIN, SPANNE, SPANNE_MAX, aufZiel, einzigeKammer, mitSpanne, mitZeit, pruefe, terminiere, verschiebeAb, wartePunkt, zielOk, parseSoll, START_MAX, type Startart, type Glutwerk, type ManuellSchritt, type PlanStat, type RezeptListe, type Schritt } from '../glutwerk';
import { GRUNDREZEPTE } from '../glutrezepte';
import { getFuehler, getKammern, messwert } from './glutkammern';
import { restlaufzeit } from './glutakku';

const KEY = 'glutwerk';
const WARTEN = 'glutwerk_warten';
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

/** Schritte ohne die Verschiebung durch das Warten auf die Solltemperatur */
const urspruenglich = (p: Glutwerk, s = getSpeicher()) => s.stat[p.id]?.basis ?? p.schritte;
export const holePlan = (id: string) => finde(getSpeicher(), id);

export function savePlan(roh: Partial<Glutwerk>, basis?: Schritt[]): Glutwerk {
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
	s.stat[p.id] = { ...s.stat[p.id], geaendert: Date.now(), basis };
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
	setSetting(WARTEN, {});
}
/** Kopie zum Wiederverwenden: ohne Datum, damit nichts versehentlich zur alten Zeit läuft */
export const kopiere = (id: string, zusatz: string) => {
	const p = finde(getSpeicher(), id);
	return savePlan({ ...p, schritte: urspruenglich(p), id: '', datum: '', name: `${p.name.slice(0, 50)} ${zusatz}` });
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
// ---------- Rezeptliste am Tablet ----------
export function rezeptListe(): RezeptListe {
	const s = getSpeicher();
	const rezepte = s.plaene
		.filter((p) => p.schritte.length)
		.map((p) => ({ ...p, schritte: urspruenglich(p, s) }))
		.map(({ id, name, portionen, zutaten, schritte }) => ({ id, name, portionen, zutaten, schritte, favorit: !!s.stat[id]?.favorit, gegrillt: s.stat[id]?.gegrillt?.length ?? 0 }))
		.sort((a, b) => Number(b.favorit) - Number(a.favorit) || a.name.localeCompare(b.name, 'de'));
	const { sensorA, sensorB } = getKammern();
	return { aktiv: s.aktiv, manuell: !!getManuell(), sensor: { a: !!sensorA, b: !!sensorB }, rezepte };
}
const uhrVon = (d: Date) => d.toLocaleTimeString('sv', { hour: '2-digit', minute: '2-digit' });
/** Rezept vom Tablet starten: Zeiten verschieben, aktivieren, manuellen Modus und Testlauf beenden */
export function starteRezept(id: unknown, roh: unknown, kammer: unknown, jetzt = new Date()) {
	const alt = holePlan(String(id));
	const p = { ...alt, schritte: urspruenglich(alt) };
	if (!p.schritte.length) throw new Error('Dieses Rezept hat noch keine Schritte.');
	const heute = jetzt.toLocaleDateString('sv');
	const w = roh as { art?: unknown; minuten?: unknown; zeit?: unknown } | null;
	let wann: Startart = { art: 'jetzt' };
	if (w?.art === 'essen') {
		if (!zielOk(heute, String(w.zeit))) throw new Error('Bitte eine gültige Uhrzeit wählen.');
		wann = { art: 'essen', zeit: String(w.zeit) };
	} else if (w?.art === 'minuten') {
		const n = Math.round(Number(w.minuten));
		if (!(n >= 1 && n <= START_MAX)) throw new Error(`Bitte 1 bis ${START_MAX} Minuten eintragen.`);
		wann = { art: 'minuten', minuten: n };
	} else if (w?.art === 'temp') wann = { art: 'temp' };
	const nur = einzigeKammer(p.schritte);
	const k = getKammern();
	const ort = k.anzahl === 1 ? 'a' : kammer === 'a' || kammer === 'b' ? kammer : nur;
	const schritte = nur ? p.schritte.map((s) => (s.ort ? { ...s, ort } : s)) : p.schritte;
	if (wann.art === 'temp') {
		const i = wartePunkt(schritte);
		if (i < 0) throw new Error('Dieses Rezept hat keinen Schritt mit Solltemperatur.');
		const sensor = schritte[i].ort === 'a' ? k.sensorA : k.sensorB;
		if (messwert(sensor) === null) throw new Error('Der Temperaturfühler dieser Kammer liefert gerade keinen Wert.');
	}
	const { ziel } = terminiere(schritte, wann, heute, uhrVon(jetzt));
	savePlan({ ...p, ...aufZiel(schritte, ziel.datum, ziel.zeit) }, wann.art === 'temp' ? schritte : undefined);
	aktiviere(p.id);
	beendeManuell();
	beendeTest();
	if (wann.art === 'temp') {
		setSetting(WARTEN, { id: p.id });
		pruefeWarten(jetzt.getTime());
	}
}
/** Worauf das laufende Rezept wartet; null = auf nichts */
function wartet() {
	const { id } = getSetting<{ id?: string }>(WARTEN, {});
	if (!id) return null;
	const s = getSpeicher();
	const p = s.aktiv === id ? s.plaene.find((x) => x.id === id) : undefined;
	const i = p ? wartePunkt(p.schritte) : -1;
	const ort = p?.schritte[i]?.ort;
	const soll = p && ort && parseSoll(mitSpanne(p.schritte[i].soll, getSpanne()));
	if (!p || !ort || !soll) return null;
	const k = getKammern();
	return { p, i, ort, ab: soll.lo, ist: messwert(ort === 'a' ? k.sensorA : k.sensorB) };
}
/** Hintergrund-Job: Solltemperatur erreicht → nächster Schritt beginnt jetzt; sonst rückt der Rest des Plans mit */
export function pruefeWarten(jetzt = Date.now(), weiter = false) {
	const w = wartet();
	if (!w) return;
	if (getManuell(jetzt)) return;
	const liste = mitZeit(w.p);
	if (jetzt < liste[w.i].t) return;
	const schieben = (t: number) => savePlan({ ...w.p, schritte: verschiebeAb(w.p.schritte, w.i + 1, uhrVon(new Date(t))) }, getSpeicher().stat[w.p.id]?.basis);
	const genug = weiter || (w.ist !== null && w.ist >= w.ab);
	if (genug) schieben(jetzt);
	else if (jetzt > liste[w.i + 1].t - 60_000) schieben(jetzt + 5 * 60_000);
	// nach zwölf Stunden gilt das Warten als vergessen
	if (genug || jetzt - liste[w.i].t > 12 * 3600_000) setSetting(WARTEN, {});
}
/** Grundrezepte ergänzen, die noch fehlen; liefert ihre Zahl */
export function grundrezepteAnlegen(): number {
	const da = new Set(getSpeicher().plaene.map((p) => p.name));
	const neu = GRUNDREZEPTE.filter((r) => !da.has(r.name));
	for (const r of neu) savePlan(r);
	return neu.length;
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
	const komma = getKammern().komma === true;
	const fuehler = getFuehler().map((f) => {
		const ist = messwert(f.entity), garIst = messwert(f.garraum ?? '');
		// der Akkusensor behält seinen letzten Wert noch lange, nachdem der Fühler aus ist
		const an = !!f.akku && (ist != null || garIst != null);
		return { ...f, ist, garIst, akkuIst: an ? messwert(f.akku!) : null, akkuMin: an ? restlaufzeit(f.akku!) : null };
	});
	if (!t) {
		const plan = getLaufend();
		const w = plan.manuell ? null : wartet();
		return { ...plan, fuehler, komma, ...(w && { warten: { ort: w.ort, ab: w.ab, ist: w.ist } }) };
	}
	const p = holePlan(t.id);
	return { ...alsBereich(p), fuehler, komma, datum: p.datum || new Date().toLocaleDateString('sv'), test: { vergangen: t.vergangen, dauer: t.dauer } };
}
