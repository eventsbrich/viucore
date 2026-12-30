// Glutwerk: ein Grill-Ablauf mit Sollwerten für zwei Kammern. Der Plan liegt zentral (Verwaltung → Glutwerk),
// alle Glutwerk-Widgets zeigen denselben Stand. Hier nur reine Rechenlogik – ohne Server und ohne Browser nutzbar.

/** a = Kammer 1, b = Kammer 2, '' = woanders (Backofen, Küche …, Name in `wo`) */
export type Ort = 'a' | 'b' | '';
export interface Schritt {
	zeit: string; // HH:MM; kleiner als der Schritt davor = nächster Tag
	ort: Ort;
	wo: string;
	soll: string; // '' = unverändert, '120', '110-120' oder 'aus'
	text: string;
	t?: number; // feste Zeit (ms), nur im manuellen Modus
}
export type Spannen = { a: number; b: number };
export interface Glutwerk {
	id: string;
	name: string;
	datum: string; // JJJJ-MM-TT
	kammerA: string;
	kammerB: string;
	schritte: Schritt[];
	portionen: string;
	zutaten: string; // eine je Zeile
	zubereitung: string; // ein Absatz je Zeile
	anzahl?: 1 | 2; // nur in der Anzeige: Zahl der Kammern
	fuehler?: (Kernfuehler & { ist: number | null; garIst: number | null; akkuIst?: number | null; akkuMin?: number | null })[]; // nur in der Anzeige: Messwerte, Akkustand in % und geschätzte Restlaufzeit in Minuten
	komma?: boolean; // nur in der Anzeige: Temperaturen mit einer Nachkommastelle
	spanne?: Spannen; // nur in der Anzeige: Breite des Sollbereichs (± °C) um feste Sollwerte, je Kammer
	warten?: { ort: 'a' | 'b'; ab: number; ist: number | null }; // nur in der Anzeige: Rezept wartet auf die Solltemperatur
	manuell?: { seit: number }; // nur in der Anzeige: Sollwerte kommen vom Tablet statt aus dem Zeitplan
}
/** Am Tablet gesetzter Sollwert: Grad als Text oder 'aus' */
export interface ManuellSchritt {
	t: number;
	ort: 'a' | 'b';
	soll: string;
}
export const MANUELL_MIN = 40;
export const MANUELL_MAX = 400;
/** Zentral in der Verwaltung eingestellt, gilt für alle Pläne */
export interface GlutKammern {
	anzahl: 1 | 2;
	kammerA: string;
	kammerB: string;
	fuehler: Kernfuehler[];
	sensorA: string; // Garraumtemperatur, '' = kein Fühler
	sensorB: string;
	rand: boolean; // Tablets blinken am Rand rot, wenn eine Kammer zu heiß ist
	randGrad: number; // erst ab so viel Grad über dem Sollbereich
	komma?: boolean; // Temperaturen mit einer Nachkommastelle anzeigen
	spanneA: number; // Sollbereich je Kammer: ± °C um feste Sollwerte
	spanneB: number;
}
/** Kerntemperaturfühler im Grillgut, fest einer Kammer zugeordnet */
export interface Kernfuehler {
	ort: 'a' | 'b';
	name: string;
	typ: 'kabel' | 'funk';
	entity: string; // Kern (Spitze), '' = noch nicht verbunden
	garraum?: string; // zweiter Messbereich am Griff: Garraum direkt am Fleisch, '' = hat der Fühler nicht
	akku?: string; // nur kabellos: Sensor für den Akkustand in %
	ziel: number; // Kerntemperatur in °C, 0 = ohne Ziel
	spanne?: number; // Zielbereich ± °C: ab der unteren Grenze fertig, über der oberen zu heiß; 0 = nur das Ziel
}
export const KERN_MIN = 40;
export const KERN_MAX = 110;
export const FUEHLER_MAX = 4; // je Kammer
export const LEER: Glutwerk = { id: '', name: 'Glutwerk', datum: '', kammerA: 'Kammer 1', kammerB: 'Kammer 2', schritte: [], portionen: '', zutaten: '', zubereitung: '' };

/** Merkmale je Plan für die Liste in der Verwaltung */
export interface PlanStat {
	favorit?: boolean;
	gegrillt?: string[]; // Tage (JJJJ-MM-TT), an denen der Plan zu Ende gelaufen ist
	geaendert?: number;
	basis?: Schritt[]; // Zeiten des Rezepts, bevor das Warten auf die Solltemperatur sie verschoben hat
}

export interface SollWert {
	lo: number;
	hi: number;
}
/** '120' → 120–120, '110-120' → Bereich, 'aus' → null, leer/ungültig → undefined (keine Änderung) */
export function parseSoll(s: string): SollWert | null | undefined {
	const t = s.trim().toLowerCase();
	if (t === 'aus') return null;
	const m = t.match(/^(\d{2,3})(?:\s*[-–]\s*(\d{2,3}))?$/);
	if (!m) return undefined;
	const a = Number(m[1]);
	const b = Number(m[2] ?? m[1]);
	return { lo: Math.min(a, b), hi: Math.max(a, b) };
}
export const SPANNE = 10;
export const SPANNE_MAX = 30;
export const KERN_SPANNE_MAX = 10;
/** Stand eines Kernfühlers zum Ziel: '' = noch nicht erreicht oder ohne Ziel */
export function kernStand(f: { ist: number | null; ziel: number; spanne?: number }): '' | 'fertig' | 'heiss' {
	const sp = f.spanne ?? 0;
	if (f.ist == null || !f.ziel || f.ist < f.ziel - sp) return '';
	return sp && f.ist > f.ziel + sp ? 'heiss' : 'fertig';
}
/** „54“ oder „52–56“ */
export const kernZiel = (f: { ziel: number; spanne?: number }) => (f.spanne ? `${f.ziel - f.spanne}–${f.ziel + f.spanne}` : `${f.ziel}`);
/** Fester Sollwert wird zum Bereich: '150' → '140-160'. Eingetragene Bereiche, 'aus' und leer bleiben. */
export function mitSpanne(s: string, spanne: number): string {
	const w = parseSoll(s);
	return w && w.lo === w.hi && spanne > 0 ? `${Math.max(10, w.lo - spanne)}-${Math.min(999, w.hi + spanne)}` : s;
}
export const sollText = (s: SollWert) => (s.lo === s.hi ? `${s.lo}` : `${s.lo}–${s.hi}`) + ' °C';

const ZEIT = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Eingaben prüfen und säubern; wirft eine Meldung für die Verwaltung */
export function pruefe(p: Partial<Glutwerk>): Glutwerk {
	const txt = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
	const datum = txt(p.datum, 10);
	if (datum && (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || Number.isNaN(Date.parse(datum)))) throw new Error('Das Datum ist ungültig.');
	const schritte = (Array.isArray(p.schritte) ? p.schritte : []).slice(0, 60).map((s, i): Schritt => {
		const zeit = txt(s.zeit, 5);
		if (!ZEIT.test(zeit)) throw new Error(`Schritt ${i + 1}: Bitte eine Uhrzeit eintragen.`);
		const ort: Ort = s.ort === 'a' || s.ort === 'b' ? s.ort : '';
		const soll = ort ? txt(s.soll, 12) : '';
		if (soll && parseSoll(soll) === undefined) throw new Error(`Schritt ${i + 1}: Sollwert bitte als 120, 110-120 oder aus eintragen.`);
		return { zeit, ort, wo: ort ? '' : txt(s.wo, 40), soll, text: txt(s.text, 160) };
	});
	return { id: txt(p.id, 40), name: txt(p.name, 60) || LEER.name, datum, kammerA: txt(p.kammerA, 30) || LEER.kammerA, kammerB: txt(p.kammerB, 30) || LEER.kammerB, schritte, portionen: txt(p.portionen, 40), zutaten: txt(p.zutaten, 4000), zubereitung: txt(p.zubereitung, 8000) };
}

export type SchrittZeit = Schritt & { t: number; tag: number };
/** Schritte mit echter Zeit (ms); springt die Uhrzeit zurück, beginnt der nächste Tag */
export function mitZeit(p: Glutwerk): SchrittZeit[] {
	if (p.manuell) return p.schritte.map((s) => ({ ...s, tag: 0, t: s.t ?? 0 }));
	if (!p.datum) return [];
	const [j, m, d] = p.datum.split('-').map(Number);
	let tag = 0;
	let davor = '';
	return p.schritte.map((s) => {
		if (davor && s.zeit < davor) tag++;
		davor = s.zeit;
		const [h, min] = s.zeit.split(':').map(Number);
		return { ...s, tag, t: new Date(j, m - 1, d + tag, h, min).getTime() };
	});
}

export type Abschnitt = SollWert & { von: number; bis: number };
/** Sollwert-Abschnitte einer Kammer; der letzte endet mit „aus“ oder am Planende */
export function abschnitte(liste: SchrittZeit[], ort: 'a' | 'b'): Abschnitt[] {
	const ende = liste.at(-1)?.t ?? 0;
	const out: Abschnitt[] = [];
	let offen: Abschnitt | null = null;
	for (const s of liste) {
		if (s.ort !== ort) continue;
		const w = parseSoll(s.soll);
		if (w === undefined) continue;
		if (offen && w && offen.lo === w.lo && offen.hi === w.hi) continue;
		if (offen) {
			offen.bis = s.t;
			out.push(offen);
		}
		offen = w ? { ...w, von: s.t, bis: ende } : null;
	}
	if (offen) out.push(offen);
	return out.filter((a) => a.bis > a.von);
}
export const sollBei = (a: Abschnitt[], t: number) => a.find((x) => t >= x.von && t < x.bis);

/** Erfundener Temperaturverlauf für den Testlauf: heizt auf, schwankt leicht, bricht beim Öffnen des Deckels ein */
export function simuliere(liste: SchrittZeit[], ort: 'a' | 'b'): { t: number; v: number }[] {
	const a = abschnitte(liste, ort);
	if (!a.length) return [];
	const t0 = liste[0].t, t1 = liste.at(-1)!.t;
	const dt = Math.max(2 * 60_000, (t1 - t0) / 400);
	const deckel = liste.filter((s) => s.ort === ort && s.t > a[0].von && s.soll !== 'aus').map((s) => s.t);
	const out: { t: number; v: number }[] = [];
	let v = 18;
	for (let t = t0; t <= t1; t += dt) {
		const s = sollBei(a, t);
		const ziel = s ? (s.lo + s.hi) / 2 : 18;
		v += (ziel - v) * (1 - Math.exp(-dt / ((s ? 10 : 45) * 60_000)));
		if (v > 60 && deckel.some((d) => d >= t && d < t + dt)) v -= 25;
		out.push({ t, v: Math.round((v + (s ? 2 * Math.sin(t / 420_000) + 1.2 * Math.sin(t / 138_000) : 0)) * 10) / 10 });
	}
	return out;
}

// ---------- Temperaturwarnungen aufs Handy ----------
export interface GlutWarnung {
	an: boolean;
	handys: string[]; // Dienste notify.mobile_app_… ohne „notify.“
	kammerA: string; // Temperatur-Entität, '' = nicht überwachen
	kammerB: string;
	grad: number; // erlaubte Abweichung vom Sollwert
	minuten: number; // so lange muss sie bestehen
	kern: { entity: string; name: string; ziel: number; spanne?: number }[];
}
export const WARN_LEER: GlutWarnung = { an: false, handys: [], kammerA: '', kammerB: '', grad: 15, minuten: 5, kern: [] };
/** Nach jedem neuen Sollwert darf die Kammer so lange aufheizen oder abkühlen, ohne dass gewarnt wird */
export const AUFHEIZEN = 30 * 60_000;
/** Gedächtnis der Überwachung: seit wann es abweicht und was schon gemeldet ist */
export type WarnMerker = Record<string, { seit?: number; art?: string; gemeldet?: string }>;
export interface WarnMeldung {
	key: string; // gleiche Meldung ersetzt auf dem Handy die vorherige
	titel: string;
	text: string;
}
const grad = (v: number) => Math.round(v) + ' °C';
/** Ein Prüfschritt: liefert neue Meldungen und merkt sich den Stand in `m` (jede Störung nur einmal, plus Entwarnung) */
export function pruefeTemperaturen(p: Glutwerk, w: GlutWarnung, wert: (entity: string) => number | null, jetzt: number, m: WarnMerker): WarnMeldung[] {
	const out: WarnMeldung[] = [];
	const liste = mitZeit(p);
	for (const ort of ['a', 'b'] as const) {
		const entity = ort === 'a' ? w.kammerA : w.kammerB;
		const name = ort === 'a' ? p.kammerA : p.kammerB;
		const soll = entity ? sollBei(abschnitte(liste, ort), jetzt) : undefined;
		if (!soll) {
			delete m[ort];
			continue;
		}
		const ist = wert(entity);
		const ab = ist === null ? 0 : abweichung(ist, soll);
		const art = ist === null ? 'weg' : ab < -w.grad ? 'kalt' : ab > w.grad ? 'heiss' : '';
		const e = (m[ort] ??= {});
		if (!art) {
			if (e.gemeldet) out.push({ key: ort, titel: `${name}: wieder im Soll`, text: `${grad(ist!)}, Soll ${sollText(soll)}` });
			m[ort] = {};
			continue;
		}
		if (e.art !== art) Object.assign(e, { art, seit: jetzt });
		if (e.gemeldet === art || jetzt - Math.max(e.seit!, soll.von + (art === 'weg' ? 0 : AUFHEIZEN)) < w.minuten * 60_000) continue;
		e.gemeldet = art;
		out.push(art === 'weg' ? { key: ort, titel: `${name}: kein Messwert`, text: `Der Fühler liefert nichts. Soll ${sollText(soll)}` } : { key: ort, titel: `${name} ist zu ${art === 'kalt' ? 'kalt' : 'heiß'}`, text: `${grad(ist!)}, Soll ${sollText(soll)}` });
	}
	for (const k of w.kern) {
		const key = 'kern:' + k.entity;
		const ist = wert(k.entity);
		if (ist === null) continue;
		const stand = kernStand({ ...k, ist });
		const ziel = kernZiel(k);
		const art = ziel + (stand === 'heiss' ? ' heiss' : '');
		if (stand) {
			const war = m[key]?.gemeldet;
			// aus „zu heiß“ zurück in den Bereich: nicht noch einmal „erreicht“ melden
			if (war === art || (stand === 'fertig' && war === ziel + ' heiss')) continue;
			out.push({ key, titel: stand === 'heiss' ? `${k.name}: über dem Zielbereich` : `${k.name}: Kerntemperatur erreicht`, text: `${grad(ist)}, Ziel ${ziel} °C` });
			m[key] = { gemeldet: art };
		} else if (ist < k.ziel - (k.spanne ?? 0) - 10) delete m[key]; // Fühler wieder kalt: nächstes Stück Fleisch
	}
	return out;
}

/** Sollbereich, den die Kammer gerade überschreitet; null = alles gut. Beim Abkühlen auf einen niedrigeren Sollwert bleibt Zeit. */
export function zuHeiss(p: Glutwerk, ort: 'a' | 'b', ist: number | null, grad: number, jetzt: number): SollWert | null {
	const a = abschnitte(mitZeit(p), ort);
	const i = a.findIndex((x) => jetzt >= x.von && jetzt < x.bis);
	if (i < 0 || ist === null || ist <= a[i].hi + grad) return null;
	const davor = a[i - 1];
	if (davor && davor.bis === a[i].von && davor.hi > a[i].hi && jetzt - a[i].von < AUFHEIZEN) return null;
	return a[i];
}
/** Meldung an die Tablets: Rand blinkt rot. Leere Liste = Entwarnung. */
export interface GlutAlarm {
	kammern: { name: string; ist: number; soll: string }[];
	sekunden: number; // danach von selbst aus, falls keine neue Meldung kommt
	test?: boolean;
}

/** Abweichung vom Sollbereich in Grad: 0 = im Bereich, negativ = zu kalt */
export const abweichung = (ist: number, s: SollWert) => (ist < s.lo ? ist - s.lo : ist > s.hi ? ist - s.hi : 0);

const s = (zeit: string, ort: Ort | string, soll: string, text: string): Schritt =>
	ort === 'a' || ort === 'b' ? { zeit, ort, wo: '', soll, text } : { zeit, ort: '', wo: ort, soll: '', text };
/** Vorlage: Brisket, Pulled Pork und Spareribs 3-2-1 auf einem Grill mit großer und kleiner Kammer, Essen um 18 Uhr */
export const VORLAGE: Glutwerk = {
	id: '',
	name: 'Brisket, Pulled Pork und Ribs',
	datum: '',
	portionen: 'ca. 25 Personen',
	zutaten: [
		'5 kg Rinderbrust am Stück (Full Packer)',
		'3 kg Schweinenacken ohne Knochen',
		'6 Leitern fleischige Spareribs',
		'Brisket-Rub: 60 g grobes Salz, 40 g Pfeffer, je 15 g Knoblauch und Paprika',
		'3 EL mittelscharfer Senf',
		'Rub für Nacken und Ribs: je 100 g Salz und brauner Zucker, 80 g Paprika edelsüß, je 30 g Pfeffer und Knoblauch',
		'150 ml Rinderbrühe',
		'400 ml Apfelsaft',
		'500 ml BBQ-Sauce',
		'500 g Räucherchips (Hickory oder Eiche)',
		'Butcher Paper, Alufolie, Rippchenhalter, Kühlbox, volle Reserveflasche Gas'
	].join('\n'),
	zubereitung: [
		'Am Vorabend: Brisket parieren, mit Senf einreiben und würzen. Silberhaut der Ribs abziehen. Ein Drittel des Rubs auf den Nacken, zwei Drittel auf die Ribs. Alles kalt stellen.',
		'Grill indirekt einregeln: nur den äußersten Brenner anzünden, Wasserschale hinein, Chips über den Brenner.',
		'Brisket und Nacken räuchern, bis etwa 74 °C Kerntemperatur erreicht sind.',
		'Brisket mit Brühe in Butcher Paper, Nacken mit 100 ml Apfelsaft einwickeln und fertig garen, bis etwa 95 °C im Kern. Das Thermometer muss fast ohne Widerstand hineingleiten.',
		'10 bis 15 Minuten ausdampfen lassen, dann eingewickelt in der Kühlbox ruhen lassen. Der Kern soll über 60 °C bleiben.',
		'Ribs nach 3-2-1: 3 Stunden räuchern, 2 Stunden mit Apfelsaft in Folie dämpfen, 1 Stunde mit Sauce offen garen.',
		'Nacken zerpflücken, Brisket erst kurz vor dem Servieren quer zur Faser schneiden.'
	].join('\n'),
	kammerA: 'Große Kammer',
	kammerB: 'Kleine Kammer',
	schritte: [
		s('04:00', 'a', '120', 'Vorheizen, Wasserschale hinein'),
		s('04:30', 'a', '120', 'Brisket und Nacken räuchern'),
		s('10:30', 'a', '', 'Beides einwickeln (Kern ca. 74 °C)'),
		s('11:00', 'b', '125', 'Vorheizen, Backofen ebenfalls auf 125 °C'),
		s('11:15', 'Backofen', '', 'Brisket umziehen (125 °C)'),
		s('11:15', 'b', '125', 'Nacken in der Schale umziehen'),
		s('11:30', 'a', '110-120', 'Ribs räuchern (3 Std.)'),
		s('14:30', 'a', '110-120', 'Ribs in Folie dämpfen (2 Std.)'),
		s('15:00', 'b', 'aus', 'Nacken und Brisket ausdampfen, dann in die Kühlbox (Kern ca. 95 °C)'),
		s('15:15', 'Backofen', '', '3 Rib-Pakete umziehen (120 °C)'),
		s('16:30', 'a', '110-120', 'Ribs mit Sauce offen garen (1 Std.)'),
		s('17:15', 'Küche', '', 'Nacken zerpflücken, über 60 °C warm halten'),
		s('17:30', 'a', 'aus', 'Ribs herunternehmen, ruhen lassen'),
		s('17:40', 'Küche', '', 'Brisket und Ribs aufschneiden'),
		s('18:00', 'Tisch', '', 'Servieren')
	]
};

// ---------- Zielzeit: vom Servieren aus zurückgerechnet ----------
// Rechnet nur mit Kalendertag und Uhrzeit (intern UTC), damit die Zeitzone des Servers keine Rolle spielt.
const TAG_MIN = 1440;
const minuten = (z: string) => Number(z.slice(0, 2)) * 60 + Number(z.slice(3, 5));
const zielMin = (datum: string, zeit: string) => Date.parse(datum + 'T00:00Z') / 60_000 + minuten(zeit);
const alsDatum = (m: number) => new Date(m * 60_000).toISOString().slice(0, 10);
const alsZeit = (m: number) => new Date(m * 60_000).toISOString().slice(11, 16);
export const zielOk = (datum: string, zeit: string) => /^\d{4}-\d{2}-\d{2}$/.test(datum) && !Number.isNaN(Date.parse(datum)) && ZEIT.test(zeit);

/** Schritte mit „Minuten vor dem Servieren“ in Uhrzeiten umrechnen (nach Zeit sortiert, Lücken unter 24 Stunden) */
export function rueckwaerts(liste: (Omit<Schritt, 'zeit'> & { vor: number })[], datum: string, zeit: string): { datum: string; schritte: Schritt[] } {
	const ziel = zielMin(datum, zeit);
	const sortiert = [...liste].sort((a, b) => b.vor - a.vor);
	return {
		datum: sortiert.length ? alsDatum(ziel - sortiert[0].vor) : datum,
		schritte: sortiert.map(({ vor, ...s }) => ({ ...s, zeit: alsZeit(ziel - vor) }))
	};
}
/** Minuten vom ersten bis zum letzten Schritt */
export function planDauer(schritte: Schritt[]): number {
	let tag = 0;
	schritte.forEach((s, i) => i && s.zeit < schritte[i - 1].zeit && tag++);
	return schritte.length ? tag * TAG_MIN + minuten(schritte.at(-1)!.zeit) - minuten(schritte[0].zeit) : 0;
}
/** Wann ein Rezept vom Tablet beginnt. temp = Vorheizen sofort, weiter erst bei erreichter Solltemperatur */
export type Startart = { art: 'jetzt' } | { art: 'temp' } | { art: 'minuten'; minuten: number } | { art: 'essen'; zeit: string };
export const START_MAX = 720;
/** Start und Essenszeit; bei „essen“ die nächste Uhrzeit, für die die Zeit noch reicht */
export function terminiere(schritte: Schritt[], wann: Startart, heute: string, uhr: string) {
	const dauer = planDauer(schritte);
	const jetzt = zielMin(heute, uhr);
	let ziel = wann.art === 'essen' ? zielMin(heute, wann.zeit) : jetzt + dauer + (wann.art === 'minuten' ? wann.minuten : 0);
	while (ziel - dauer < jetzt) ziel += TAG_MIN;
	const p = (m: number) => ({ datum: alsDatum(m), zeit: alsZeit(m) });
	return { dauer, start: p(ziel - dauer), ziel: p(ziel) };
}
/** Die eine Kammer, die ein Plan nutzt; '' = keine oder beide */
export function einzigeKammer(schritte: Schritt[]): Ort {
	const k = new Set(schritte.map((s) => s.ort).filter(Boolean));
	return k.size === 1 ? [...k][0] : '';
}
/** Schritt, bei dem auf die Solltemperatur gewartet werden kann (Vorheizen); -1 = keiner */
export function wartePunkt(schritte: Schritt[]): number {
	const i = schritte.findIndex((s) => s.ort && parseSoll(s.soll));
	return i < schritte.length - 1 ? i : -1;
}
/** Ab Schritt i alles so verschieben, dass er um `uhr` beginnt (höchstens zwölf Stunden vor oder zurück) */
export function verschiebeAb(schritte: Schritt[], i: number, uhr: string): Schritt[] {
	let d = minuten(uhr) - minuten(schritte[i].zeit);
	if (d > TAG_MIN / 2) d -= TAG_MIN;
	else if (d < -TAG_MIN / 2) d += TAG_MIN;
	return schritte.map((s, k) => (k < i ? s : { ...s, zeit: alsZeit(minuten(s.zeit) + d + TAG_MIN) }));
}
/** Eintrag der Rezeptliste am Tablet */
export interface Rezept {
	id: string;
	name: string;
	portionen: string;
	zutaten: string;
	schritte: Schritt[];
	favorit: boolean;
	gegrillt: number;
}
export interface RezeptListe {
	aktiv: string;
	manuell: boolean;
	sensor: { a: boolean; b: boolean }; // Kammern mit Temperaturfühler
	rezepte: Rezept[];
}

/** Ganzen Plan so verschieben, dass der letzte Schritt genau zur Zielzeit liegt */
export function aufZiel(schritte: Schritt[], datum: string, zeit: string): { datum: string; schritte: Schritt[] } {
	if (!schritte.length) return { datum, schritte };
	let tag = 0;
	const abs = schritte.map((s, i) => {
		if (i && s.zeit < schritte[i - 1].zeit) tag++;
		return tag * TAG_MIN + minuten(s.zeit);
	});
	const versatz = zielMin(datum, zeit) - abs[abs.length - 1];
	return { datum: alsDatum(abs[0] + versatz), schritte: schritte.map((s, i) => ({ ...s, zeit: alsZeit(abs[i] + versatz) })) };
}

/**
 * Antwort der KI lesen: je Zeile „GERICHT | ORT | SOLL | DAUER | TEXT“, je Gericht in zeitlicher Reihenfolge bis zum Servieren.
 * Die KI rechnet nicht selbst: Minuten vor dem Servieren, Vorheizen und Ausschalten der Kammern ergeben sich hier.
 */
export function leseKiSchritte(roh: string): (Omit<Schritt, 'zeit'> & { vor: number })[] {
	type Zeile = Omit<Schritt, 'zeit'> & { vor: number; dauer: number };
	const gerichte = new Map<string, Zeile[]>();
	for (const z of roh.split('\n')) {
		const t = z.split('|').map((x) => x.trim());
		const dauer = Number(t[3]?.match(/\d+/)?.[0]);
		const text = t.slice(4).join(' ').slice(0, 160);
		if (t.length < 5 || !text || !Number.isFinite(dauer) || dauer > 2880) continue;
		const gericht = t[0].replace(/^[-*•\s]+/, '');
		const ort: Ort = /^(kammer\s*)?1$/i.test(t[1]) ? 'a' : /^(kammer\s*)?2$/i.test(t[1]) ? 'b' : '';
		const soll = t[2].toLowerCase().replace(/°\s*c?|\s/g, '').replace('–', '-');
		const wert = ort ? parseSoll(soll) : undefined;
		const zeile: Zeile = { vor: 0, dauer, ort, wo: ort ? '' : t[1].replace(/^-$/, '').slice(0, 40), soll: wert ? soll : '', text };
		gerichte.set(gericht.toLowerCase(), [...(gerichte.get(gericht.toLowerCase()) ?? []), zeile]);
		if (gericht && gericht !== '-') zeile.text = text.toLowerCase().includes(gericht.toLowerCase()) ? text : `${gericht}: ${text}`.slice(0, 160);
	}
	for (const kette of gerichte.values()) {
		let vor = 0;
		for (const s of [...kette].reverse()) s.vor = vor += s.dauer;
	}
	const alle = [...gerichte.values()].flat();
	const out: (Omit<Schritt, 'zeit'> & { vor: number })[] = alle.map(({ dauer: _, ...s }) => s);
	for (const ort of ['a', 'b'] as const) {
		const hier = alle.filter((s) => s.ort === ort).sort((x, y) => y.vor - x.vor);
		const erster = hier.find((s) => s.soll);
		if (!erster) continue;
		out.push({ vor: hier[0].vor + 25, ort, wo: '', soll: erster.soll, text: 'Vorheizen' });
		out.push({ vor: Math.min(...hier.map((s) => s.vor - s.dauer)), ort, wo: '', soll: 'aus', text: 'Kammer ausschalten' });
	}
	out.sort((a, b) => b.vor - a.vor);
	if (out.length) out.push({ vor: 0, ort: '', wo: 'Tisch', soll: '', text: 'Servieren' });
	// Lücken ab 24 Stunden lassen sich nicht als Uhrzeit-Folge darstellen: alles davor weglassen
	for (let i = out.length - 1; i > 0; i--) if (out[i - 1].vor - out[i].vor >= TAG_MIN) return out.slice(i);
	return out.slice(-60);
}
