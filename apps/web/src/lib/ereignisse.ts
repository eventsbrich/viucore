import { t as tr } from '#lib/i18n.svelte.ts';
import type { EffektArt } from '#lib/effekt.ts';
// Ereignisse – wenn in Home Assistant etwas passiert, erscheint es auf den Tablets:
// dringend als großes Popup (z. B. Türklingel mit Kamerabild), sonst als ruhiger Hinweis am Rand (Waschmaschine fertig).
// Reine Logik ohne Server-Abhängigkeiten.

export type Level = 'popup' | 'hinweis';
export type Op = 'wird' | 'aendert' | 'unter' | 'ueber';

export interface EventRule {
	id: string;
	name: string;
	enabled: boolean;
	entity: string;
	op: Op;
	value: string; // Zielzustand (wird) oder Schwelle (unter/über)
	level: Level;
	title: string;
	text: string; // {{name}} = Name der Entität, {{zustand}} = neuer Zustand
	camera: string; // nur bei Popup: Live-Bild
	seconds: number; // wie lange sichtbar (0 = bis zum Antippen)
	tablets: string[]; // leer = alle
	seiten?: string[]; // nur auf diesen Seiten zeigen (leer = auf jeder Seite)
	farbe?: string; // Akzentfarbe (ACCENTS-Schlüssel, '' = Standard)
	blinken?: boolean; // Hinweis/Popup pulsiert, bis es weg ist
	effekt?: EffektArt; // fehlt bei älteren Regeln: dann entscheidet blinken
	farbeVerlauf?: string; // zweite Farbe beim Verlauf (ACCENTS-Schlüssel)
	effektDauer?: number; // Sekunden für einen Durchgang
	effektPause?: number; // Sekunden Ruhe danach
	verlaufStaerke?: number; // Deckkraft in %
	verlaufBreite?: number; // Länge einer Farbwelle in % der Kachel
	verlaufRichtung?: string; // quer, schraeg, hoch
	farbRand?: boolean; // farbiger Rand (fehlt = ja)
	verlaufWeich?: number; // weiche Kanten in %, nur ohne farbigen Rand
	rahmen?: boolean; // feine Linie und farbiger Schein um die Karte (fehlt = ja)
	schliessText?: string; // eigener Text statt „Schließen“ bzw. „antippen zum Schließen“ ('' = Standard)
	sound: boolean;
	wake: boolean; // Bildschirm einschalten
	quietFrom: string; // HH:MM – in dieser Zeit nichts zeigen (leer = nie still)
	quietTo: string;
	cooldown: number; // Sekunden bis zum nächsten Auslösen
	page?: string; // zusätzlich diese Seite auf den Tablets zeigen ('' = nicht)
	untilEntity?: string; // ausblenden, sobald diese Entität … ('' = Auslöser-Entität)
	untilState?: string; // … diesen Zustand hat ('' = nicht an einen Zustand gebunden)
}

/** Befehl an die Tablets */
export interface EventShow {
	id: string;
	rule: string;
	level: Level;
	title: string;
	text: string;
	camera: string;
	seconds: number;
	sound: boolean;
	wake: boolean;
	seiten?: string[]; // nur zeigen, wenn das Tablet gerade eine dieser Seiten zeigt (leer/fehlt = immer)
	farbe?: string;
	blinken?: boolean;
	effekt?: EffektArt;
	farbeVerlauf?: string;
	effektDauer?: number;
	effektPause?: number;
	verlaufStaerke?: number; // Deckkraft in %
	verlaufBreite?: number; // Länge einer Farbwelle in % der Kachel
	verlaufRichtung?: string; // quer, schraeg, hoch
	farbRand?: boolean; // farbiger Rand (fehlt = ja)
	verlaufWeich?: number; // weiche Kanten in %, nur ohne farbigen Rand
	rahmen?: boolean; // feine Linie und farbiger Schein um die Karte (fehlt = ja)
	schliessText?: string; // eigener Text statt „Schließen“ bzw. „antippen zum Schließen“ ('' = Standard)
}

/** Effekt einer Regel, auch für ältere mit nur „blinken“ */
export const effektVon = (r: Pick<EventRule, 'effekt' | 'blinken'>): EffektArt => r.effekt ?? (r.blinken ? 'blinken' : '');

export const OPS: { value: Op; label: string }[] = [
	{ value: 'wird', label: 'wird zu' },
	{ value: 'aendert', label: 'ändert sich (jede Änderung)' },
	{ value: 'unter', label: 'fällt unter' },
	{ value: 'ueber', label: 'steigt über' }
];

/** Vorschläge für „wird zu“ je nach Gerätetyp */
export function stateHints(entity: string): { value: string; label: string }[] {
	const d = entity.split('.')[0];
	if (d === 'binary_sensor' || d === 'switch' || d === 'light' || d === 'input_boolean')
		return [
			{ value: 'on', label: tr('an / ausgelöst') },
			{ value: 'off', label: 'aus' }
		];
	if (d === 'cover')
		return [
			{ value: 'open', label: 'offen' },
			{ value: 'closed', label: 'geschlossen' }
		];
	if (d === 'lock')
		return [
			{ value: 'unlocked', label: 'aufgeschlossen' },
			{ value: 'locked', label: 'abgeschlossen' }
		];
	if (d === 'person' || d === 'device_tracker')
		return [
			{ value: 'home', label: tr('zu Hause') },
			{ value: 'not_home', label: 'unterwegs' }
		];
	if (d === 'alarm_control_panel') return [{ value: 'triggered', label: tr('Alarm ausgelöst') }];
	return [];
}

const num = (s: string | undefined) => {
	const n = Number(String(s ?? '').replace(',', '.'));
	return Number.isFinite(n) ? n : null;
};
const IGNORE = new Set(['unavailable', 'unknown', '']);

/** Löst der Wechsel prev → next die Regel aus? (prev = undefined: Zustand vorher unbekannt) */
export function matches(r: Pick<EventRule, 'op' | 'value'>, prev: string | undefined, next: string): boolean {
	if (IGNORE.has(next)) return false;
	if (prev === next) return false;
	switch (r.op) {
		case 'wird':
			return next === r.value.trim();
		case 'aendert':
			return prev !== undefined && !IGNORE.has(prev);
		case 'unter': {
			const t = num(r.value), a = num(prev), b = num(next);
			return t !== null && a !== null && b !== null && a >= t && b < t;
		}
		case 'ueber': {
			const t = num(r.value), a = num(prev), b = num(next);
			return t !== null && a !== null && b !== null && a <= t && b > t;
		}
	}
}

const mins = (hhmm: string) => {
	const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
	return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
/** Liegt jetzt in der Ruhezeit? (auch über Mitternacht, z. B. 22:00–07:00) */
export function inQuiet(r: Pick<EventRule, 'quietFrom' | 'quietTo'>, now: Date): boolean {
	const a = mins(r.quietFrom), b = mins(r.quietTo);
	if (a === null || b === null || a === b) return false;
	const t = now.getHours() * 60 + now.getMinutes();
	return a < b ? t >= a && t < b : t >= a || t < b;
}

export const fillText = (s: string, v: { name: string; zustand: string }) => s.replace(/\{\{name\}\}/g, v.name).replace(/\{\{zustand\}\}/g, v.zustand).trim();

export const blankRule = (): EventRule => ({
	id: '',
	name: '',
	enabled: true,
	entity: '',
	op: 'wird',
	value: 'on',
	level: 'popup',
	title: '',
	text: '',
	camera: '',
	seconds: 30,
	tablets: [],
	seiten: [],
	farbe: '',
	blinken: false,
	effekt: '',
	farbeVerlauf: 'tuerkis',
	effektDauer: 3,
	effektPause: 4,
	verlaufStaerke: 42,
	verlaufBreite: 150,
	verlaufRichtung: 'quer',
	farbRand: true,
	verlaufWeich: 40,
	rahmen: true,
	schliessText: '',
	sound: true,
	wake: true,
	quietFrom: '',
	quietTo: '',
	cooldown: 30,
	untilEntity: '',
	untilState: ''
});

export const TEMPLATES: { label: string; hint: string; make: () => EventRule }[] = [
	{ label: 'Türklingel', hint: 'Popup mit Kamerabild und Gong', make: () => ({ ...blankRule(), name: tr('Türklingel'), title: tr('Es klingelt'), text: tr('Jemand steht an der Tür.'), seconds: 45 }) },
	{
		label: 'Waschmaschine fertig',
		hint: 'leiser Hinweis, wenn die Leistung fällt',
		make: () => ({ ...blankRule(), name: tr('Waschmaschine fertig'), op: 'unter', value: '5', level: 'hinweis', title: tr('Waschmaschine fertig'), text: tr('Die Wäsche kann raus.'), seconds: 0, sound: false, wake: false, quietFrom: '22:00', quietTo: '07:00', cooldown: 600 })
	},
	{ label: 'Garage offen', hint: 'Hinweis, wenn das Tor aufgeht', make: () => ({ ...blankRule(), name: tr('Garage offen'), value: 'open', untilState: 'closed', level: 'hinweis', title: tr('Garage offen'), text: tr('{{name}} ist offen.'), seconds: 0, sound: false, wake: false }) },
	{ label: 'Paket / Bewegung', hint: 'Popup mit Kamera, nachts still', make: () => ({ ...blankRule(), name: tr('Bewegung an der Haustür'), title: tr('Bewegung an der Haustür'), text: '', seconds: 20, sound: false, quietFrom: '23:00', quietTo: '06:00', cooldown: 120 }) }
];
