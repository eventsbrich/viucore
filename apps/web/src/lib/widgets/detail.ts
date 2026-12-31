// Detailansicht: Widgets mit Messwerten öffnen sich per Tippen groß (Verlauf, Zeiträume, Min/Max).
// Jedes Widget beschreibt in der Registry (Feld `detail`), welche Werte die Detailansicht zeigt.

export type DetailReihe = { entity: string; name?: string };
export type Detail =
	| { titel?: string; farbe?: string; reihen: DetailReihe[]; stufen?: boolean } // stufen: Wert gilt bis zur nächsten Meldung (keine schrägen Linien)
	| { titel?: string; hardware: { system: string; anzeige: string } };

/** Feste Reihenfolge der Reihenfarben (geprüft auf Farbfehlsichtigkeit, je Hell/Dunkel eigene Stufen) */
export const REIHEN_DUNKEL = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23'];
export const REIHEN_HELL = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'];

/** Entitäts-Reihen aus den Einstellungen (leere weglassen) */
export const reihen = (...r: [unknown, unknown?][]): DetailReihe[] =>
	r.filter(([e]) => typeof e === 'string' && e).map(([e, n]) => ({ entity: String(e), name: n ? String(n) : undefined }));

export type Punkt = { t: number; v: number; lo?: number; hi?: number };
export type DiagrammReihe = { key: string; name: string; farbe: string; art: 'linie' | 'band' | 'summe'; punkte: Punkt[]; schritt?: number; stufen?: boolean };
