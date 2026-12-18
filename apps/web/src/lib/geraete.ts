import { gebiet } from '#lib/i18n.svelte.ts';
// Geräte-Wächter: Haushaltsgeräte an einer Mess-Steckdose (Shelly & Co.) erkennen, Läufe lernen, Restzeit schätzen.
// Reine Logik ohne Server-Abhängigkeiten (auch im Browser und in Tests nutzbar).

export type GeraetTyp = 'waschmaschine' | 'trockner' | 'spuelmaschine' | 'drucker3d' | 'sonstiges';
export type Meldung = 'aus' | 'hinweis' | 'popup';
export type Phase = 'aus' | 'laeuft' | 'fertig';

export interface Geraet {
	id: string;
	name: string;
	typ: GeraetTyp;
	/** Leistungssensor in Watt, z. B. sensor.keller_plugs_trockner_leistung */
	sensor: string;
	enabled: boolean;
	/** läuft, wenn länger als startMin Minuten über startW Watt */
	startW: number;
	startMin: number;
	/** fertig, wenn länger als endeMin Minuten unter endeW Watt */
	endeW: number;
	endeMin: number;
	/** „fertig“ so lange anzeigen (Minuten), danach „aus“ */
	fertigMin: number;
	meldungStart: Meldung;
	meldungEnde: Meldung;
	ton: boolean;
	tablets: string[];
	/** Status und Restzeit als Sensoren in HA anlegen */
	haSensoren: boolean;
}

/** Abtastung der Leistung im Verlauf (Sekunden) */
export const TAKT = 30;

export interface Lauf {
	id: number;
	geraet: string;
	start: number;
	ende: number;
	/** Sekunden */
	dauer: number;
	kwh: number;
	/** Watt je TAKT Sekunden */
	profil: number[];
}

export interface Prognose {
	/** Restzeit in Minuten */
	rest: number;
	/** voraussichtliches Ende (ms) */
	endeUm: number;
	/** 0…1 */
	fortschritt: number;
	sicherheit: 'lernt' | 'mittel' | 'gut';
	/** Anzahl ähnlicher Läufe, auf die sich die Schätzung stützt */
	basis: number;
}

export interface GeraetLive {
	id: string;
	name: string;
	sensor: string;
	typ: GeraetTyp;
	phase: Phase;
	watt: number | null;
	/** Start des laufenden/letzten Laufs */
	start: number;
	/** Ende des letzten Laufs (bei „fertig“) */
	ende: number;
	laufzeit: number;
	prognose: Prognose | null;
	/** letzte Minuten Leistung (für die Mini-Kurve) */
	kurve: number[];
	laeufe: number;
}

export const TYPEN: { value: GeraetTyp; label: string; dauer: number; icon: string }[] = [
	{ value: 'waschmaschine', label: 'Waschmaschine', dauer: 120, icon: 'M4 3h16v18H4zM4 7h16M7 5h.01M10 5h.01M12 10a4 4 0 1 0 0 8a4 4 0 1 0 0-8' },
	{ value: 'trockner', label: 'Trockner', dauer: 110, icon: 'M4 3h16v18H4zM4 7h16M16 5h.01M12 10a4 4 0 1 0 0 8a4 4 0 1 0 0-8M10.5 14c.5-1 1.5-1 2 0s1.5 1 2 0' },
	{ value: 'spuelmaschine', label: 'Spülmaschine', dauer: 150, icon: 'M4 3h16v18H4zM4 8h16M8 5.5h8M9 12v5M12 12v5M15 12v5' },
	{ value: 'drucker3d', label: '3D-Drucker', dauer: 180, icon: 'M4 4h16v16H4zM4 8h16M12 8v5M9 13h6l-3 3zM8 19h8' },
	{ value: 'sonstiges', label: 'Sonstiges Gerät', dauer: 60, icon: 'M13 2 4 14h7l-1 8 9-12h-7z' }
];
export const typInfo = (t: string) => TYPEN.find((x) => x.value === t) ?? TYPEN[TYPEN.length - 1];

export function blankGeraet(typ: GeraetTyp = 'waschmaschine'): Geraet {
	return {
		id: '',
		name: typInfo(typ).label,
		typ,
		sensor: '',
		enabled: true,
		startW: 8,
		startMin: 2,
		endeW: 3,
		endeMin: typ === 'spuelmaschine' ? 10 : 5,
		fertigMin: 60,
		meldungStart: 'hinweis',
		meldungEnde: 'popup',
		ton: true,
		tablets: [],
		haSensoren: false
	};
}

// ---------- Prognose ----------

/** mittlere Abweichung zweier Leistungsabschnitte, relativ zur Leistungshöhe (0 = gleich) */
function abstand(a: number[], b: number[]) {
	const n = Math.min(a.length, b.length);
	if (!n) return 1;
	let d = 0,
		m = 0;
	for (let i = 0; i < n; i++) {
		d += Math.abs(a[i] - b[i]);
		m += (Math.abs(a[i]) + Math.abs(b[i])) / 2;
	}
	return d / (m + n * 40);
}

/**
 * Restzeit schätzen.
 * Jeder frühere Lauf wird mit dem laufenden verglichen:
 *  1. Anfang (erste bis zu 20 Minuten) – unterscheidet die Programme (Heizspitze bei 60°, keine bei 30°)
 *  2. letzte 8 Minuten – wo im alten Lauf stehen wir gerade? (Programme dauern nicht immer gleich lang)
 * Die Restzeiten der ähnlichsten Läufe werden gewichtet gemittelt.
 * Ohne passende Läufe: typische Dauer des Gerätetyps.
 */
export function prognose(jetzt: number[], laeufe: Pick<Lauf, 'profil' | 'dauer'>[], typ: GeraetTyp, start: number, now = Date.now()): Prognose {
	const n = jetzt.length;
	const elapsedMin = Math.max(0, (now - start) / 60_000);
	const kopf = Math.min(n, 40);
	const fenster = Math.min(n, 16);
	const tail = jetzt.slice(n - fenster);
	const kandidaten: { rest: number; w: number }[] = [];
	for (const l of laeufe) {
		const p = l.profil;
		if (p.length < 6) continue;
		const dKopf = abstand(jetzt.slice(0, kopf), p.slice(0, kopf));
		// Position im alten Lauf suchen (etwa 60 % … 160 % der bisherigen Laufzeit)
		let best = Infinity,
			pos = Math.min(n, p.length);
		if (fenster >= 4) {
			const von = Math.max(fenster, Math.floor(n * 0.6));
			const bis = Math.min(p.length, Math.ceil(n * 1.6) + 2);
			for (let q = von; q <= bis; q++) {
				const d = abstand(tail, p.slice(q - fenster, q)) + (Math.abs(q - n) / Math.max(n, 20)) * 0.6;
				if (d < best) {
					best = d;
					pos = q;
				}
			}
		}
		if (!Number.isFinite(best)) best = 0.5;
		// Mittel aus „gefundener Stelle“ und „gleich weit wie jetzt“ – robust bei gleichförmigen Phasen (Waschen)
		const restMin = Math.max(0, ((p.length - (pos * 0.6 + Math.min(n, p.length) * 0.4)) * TAKT) / 60);
		// ist der alte Lauf schon deutlich kürzer als der jetzige, passt er kaum
		const zuKurz = p.length < n * 0.9 ? 1.5 : 0;
		const w = Math.exp(-(dKopf * 3 + best * 3 + zuKurz));
		kandidaten.push({ rest: restMin, w });
	}
	kandidaten.sort((a, b) => b.w - a.w);
	const top = kandidaten.slice(0, 5).filter((k) => k.w > 0.02);
	let rest: number;
	let sicherheit: Prognose['sicherheit'];
	if (top.length) {
		const sw = top.reduce((s, k) => s + k.w, 0);
		rest = top.reduce((s, k) => s + k.rest * k.w, 0) / sw;
		sicherheit = laeufe.length >= 5 && top[0].w > 0.25 ? 'gut' : laeufe.length >= 2 ? 'mittel' : 'lernt';
	} else if (laeufe.length) {
		// nichts Ähnliches: wenigstens die übliche Dauer der gelernten Läufe (Median)
		const d = laeufe.map((l) => l.dauer / 60).sort((x, y) => x - y);
		rest = Math.max(5, d[Math.floor(d.length / 2)] - elapsedMin);
		sicherheit = 'lernt';
	} else {
		rest = Math.max(5, typInfo(typ).dauer - elapsedMin);
		sicherheit = 'lernt';
	}
	// nie „0 Minuten“, solange das Gerät läuft
	rest = Math.max(1, Math.round(rest));
	return { rest, endeUm: now + rest * 60_000, fortschritt: elapsedMin / (elapsedMin + rest), sicherheit, basis: top.length };
}

export const dauerText = (min: number) => {
	const m = Math.max(0, Math.round(min));
	if (m < 60) return `${m} min`;
	return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h`;
};
export const uhrzeit = (ms: number) => new Date(ms).toLocaleTimeString(gebiet(), { hour: '2-digit', minute: '2-digit' });
