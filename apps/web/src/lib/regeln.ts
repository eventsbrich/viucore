import { t as tr } from '#lib/i18n.svelte.ts';
// Regeln im Wächter: „Wenn … dann …“ – z. B. Bewegung erkannt → Licht an, 5 Minuten nach der letzten Bewegung wieder aus.
// Für Server und Browser (keine Server-Importe).

export type Bedingung = 'an' | 'aus' | 'ueber' | 'unter' | 'gleich' | 'aendert';
export type AktionArt = 'an' | 'aus' | 'umschalten' | 'meldung';

export interface Aktion {
	art: AktionArt;
	/** Gerät bei an/aus/umschalten */
	entity: string;
	/** Text bei „Meldung auf den Tablets“ – {name} = Auslöser */
	text: string;
}

/** Zusätzliche Bedingung, die beim Auslösen ebenfalls gelten muss (z. B. Tür offen UND Schalter an) */
export interface Zusatz {
	entity: string;
	bed: Exclude<Bedingung, 'aendert'>;
	wert: string;
}

export interface Regel {
	id: string;
	name: string;
	aktiv: boolean;
	wenn: {
		entity: string;
		bed: Bedingung;
		/** Zahl bei über/unter, Zustand bei „gleich“ */
		wert: string;
		/** erst auslösen, wenn die Bedingung so lange anhält (z. B. Tür 10 min offen) */
		fuerMin: number;
	};
	/** und außerdem muss gelten … (alle zusammen) */
	auch: Zusatz[];
	/** nur wenn die Sonne untergegangen ist (sun.sun) */
	nurDunkel: boolean;
	/** nur in diesem Zeitfenster (HH:MM, leer = immer) */
	von: string;
	bis: string;
	dann: Aktion[];
	/** nach x Minuten die eingeschalteten Geräte wieder ausschalten (0 = nie) */
	nachlaufMin: number;
	/** Nachlauf ab Ende der Bedingung (z. B. letzte Bewegung) oder ab Auslösung */
	nachlaufAb: 'ende' | 'start';
}

export const blankRegel = (): Regel => ({
	id: '',
	name: '',
	aktiv: true,
	wenn: { entity: '', bed: 'an', wert: '', fuerMin: 0 },
	auch: [],
	nurDunkel: false,
	von: '',
	bis: '',
	dann: [{ art: 'an', entity: '', text: '' }],
	nachlaufMin: 0,
	nachlaufAb: 'ende'
});

/** Vorlagen für den schnellen Einstieg */
export const VORLAGEN: { label: string; regel: Partial<Regel> }[] = [
	{ label: 'Bewegung → Licht an, danach aus', regel: { name: 'Licht bei Bewegung', wenn: { entity: '', bed: 'an', wert: '', fuerMin: 0 }, nurDunkel: true, nachlaufMin: 5, nachlaufAb: 'ende', dann: [{ art: 'an', entity: '', text: '' }] } },
	{ label: 'Tür zu lange offen → Meldung', regel: { name: 'Tür steht offen', wenn: { entity: '', bed: 'an', wert: '', fuerMin: 10 }, dann: [{ art: 'meldung', entity: '', text: '{name} steht seit 10 Minuten offen' }] } },
	{ label: 'Bewegung + weitere Bedingung → Licht', regel: { name: 'Licht bei Bewegung, wenn …', wenn: { entity: '', bed: 'an', wert: '', fuerMin: 0 }, auch: [{ entity: '', bed: 'an', wert: '' }], nachlaufMin: 5, nachlaufAb: 'ende', dann: [{ art: 'an', entity: '', text: '' }] } },
	{ label: 'Schalter an → nach x Minuten aus', regel: { name: 'Automatisch aus', wenn: { entity: '', bed: 'an', wert: '', fuerMin: 0 }, nachlaufMin: 30, nachlaufAb: 'start', dann: [] } }
];

const AN = new Set(['on', 'open', 'opening', 'unlocked', 'home', 'playing', 'detected', 'heat', 'cool', 'cleaning', 'mowing']);
const AUS = new Set(['off', 'closed', 'closing', 'locked', 'not_home', 'idle', 'paused', 'standby', 'docked', 'clear']);

/** Ist die Bedingung bei diesem Zustand erfüllt? (aendert: jede Änderung, siehe Engine) */
export function erfuellt(r: Regel, zustand: string | undefined): boolean {
	return bedErfuellt(r.wenn, zustand);
}

/** Einzelne Bedingung (Auslöser oder Zusatz) prüfen */
export function bedErfuellt(w: { bed: Bedingung; wert: string }, zustand: string | undefined): boolean {
	if (zustand === undefined || zustand === 'unavailable' || zustand === 'unknown') return false;
	const zahl = (s: string) => Number(String(s).replace(',', '.'));
	switch (w.bed) {
		case 'an':
			return AN.has(zustand);
		case 'aus':
			return AUS.has(zustand);
		case 'ueber':
			return Number.isFinite(zahl(zustand)) && zahl(zustand) > zahl(w.wert);
		case 'unter':
			return Number.isFinite(zahl(zustand)) && zahl(zustand) < zahl(w.wert);
		case 'gleich':
			return zustand === w.wert.trim();
		default:
			return false;
	}
}

/** Beschriftung der Bedingung passend zur Art des Geräts (Tür: „geöffnet“, Bewegungsmelder: „Bewegung erkannt“ …) */
export function bedingungen(entity: string, deviceClass = ''): { value: Bedingung; label: string }[] {
	const d = entity.split('.')[0];
	const an =
		d === 'binary_sensor'
			? ({ door: tr('Tür geöffnet'), window: tr('Fenster geöffnet'), garage_door: tr('Tor geöffnet'), opening: tr('geöffnet'), motion: tr('Bewegung erkannt'), occupancy: tr('jemand anwesend'), presence: tr('jemand anwesend'), moisture: tr('Wasser erkannt'), smoke: tr('Rauch erkannt') } as Record<string, string>)[deviceClass] ?? tr('ausgelöst / an')
			: d === 'cover'
				? 'offen'
				: d === 'lock'
					? 'aufgeschlossen'
					: d === 'person' || d === 'device_tracker'
						? tr('kommt nach Hause')
						: 'eingeschaltet';
	const aus =
		d === 'binary_sensor'
			? ({ door: tr('Tür geschlossen'), window: tr('Fenster geschlossen'), garage_door: tr('Tor geschlossen'), motion: tr('keine Bewegung mehr'), occupancy: tr('niemand mehr da') } as Record<string, string>)[deviceClass] ?? tr('nicht mehr ausgelöst / aus')
			: d === 'cover'
				? 'geschlossen'
				: d === 'lock'
					? 'abgeschlossen'
					: d === 'person' || d === 'device_tracker'
						? tr('geht weg')
						: 'ausgeschaltet';
	const liste: { value: Bedingung; label: string }[] = [
		{ value: 'an', label: an },
		{ value: 'aus', label: aus }
	];
	if (d === 'sensor' || d === 'input_number' || d === 'number') liste.unshift({ value: 'ueber', label: tr('Wert über …') }, { value: 'unter', label: tr('Wert unter …') });
	liste.push({ value: 'gleich', label: tr('Zustand ist genau …') }, { value: 'aendert', label: tr('ändert sich (jede Änderung)') });
	return liste;
}

export const AKTIONEN: { value: AktionArt; label: string }[] = [
	{ value: 'an', label: 'einschalten' },
	{ value: 'aus', label: 'ausschalten' },
	{ value: 'umschalten', label: 'umschalten' },
	{ value: 'meldung', label: 'Meldung auf den Tablets' }
];

const zeit = /^([01]\d|2[0-3]):[0-5]\d$/;
export const gueltigeZeit = (s: string) => zeit.test(s);

/** Liegt jetzt im Zeitfenster von–bis (auch über Mitternacht)? */
export function imFenster(r: Regel, jetzt = new Date()): boolean {
	if (!gueltigeZeit(r.von) || !gueltigeZeit(r.bis)) return true;
	const m = jetzt.getHours() * 60 + jetzt.getMinutes();
	const [a, b] = [r.von, r.bis].map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));
	return a <= b ? m >= a && m < b : m >= a || m < b;
}

/** Kurzbeschreibung für die Liste */
export function beschreibung(r: Regel, name: (id: string) => string): string {
	const b = bedingungen(r.wenn.entity).find((x) => x.value === r.wenn.bed)?.label ?? r.wenn.bed;
	const wenn = `${name(r.wenn.entity)}: ${b}${r.wenn.bed === 'ueber' || r.wenn.bed === 'unter' || r.wenn.bed === 'gleich' ? ' ' + r.wenn.wert : ''}${r.wenn.fuerMin ? tr(' ({fuerMin} min lang)', { fuerMin: r.wenn.fuerMin }) : ''}`;
	const auch = (r.auch ?? [])
		.map((z) => tr(' und {p0}: {p1}{p2}', { p0: name(z.entity), p1: bedingungen(z.entity).find((x) => x.value === z.bed)?.label ?? z.bed, p2: z.bed === 'an' || z.bed === 'aus' ? '' : ' ' + z.wert }))
		.join('');
	const dann = r.dann.map((a) => (a.art === 'meldung' ? tr('Meldung') : `${name(a.entity)} ${AKTIONEN.find((x) => x.value === a.art)?.label}`)).join(', ');
	const nach = r.nachlaufMin ? tr(' · nach {nachlaufMin} min {p1} wieder aus', { nachlaufMin: r.nachlaufMin, p1: r.nachlaufAb === 'ende' ? 'ohne Auslöser' : '' }) : '';
	return tr('Wenn {wenn}{auch} → {p2}{nach}{p4}{p5}', { wenn, auch, p2: dann || '–', nach, p4: r.nurDunkel ? ' · nur bei Dunkelheit' : '', p5: gueltigeZeit(r.von) && gueltigeZeit(r.bis) ? ` · ${r.von}–${r.bis}` : '' });
}
