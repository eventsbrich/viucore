// Szenen – jedes Gerät auf seinen eigenen Wert (Licht 30 % warmweiß, Lüfter Stufe 3 …), ein Tipp stellt alles ein.
// Erscheinen als Entität „szene.<id>“; „Zurück“ stellt den Zustand von vorher wieder her.
// Reine Logik ohne Server-Abhängigkeiten.

export const SZENE_DOMAIN = 'szene';
/** Diese Gerätearten dürfen in eine Szene (Schlösser, Alarm bewusst nicht; Tore werden beim Speichern ausgefiltert) */
export const SZENE_MITGLIEDER = ['light', 'switch', 'fan', 'input_boolean', 'gruppe', 'select', 'input_select', 'cover'];
/** Rollos ja – Garagentore, Tore und Türen nie */
export const TOR_KLASSEN = ['garage', 'gate', 'door'];

export interface Schritt {
	entity: string;
	an: boolean;
	hell?: number | null; // Licht: 1–100 %
	farbe?: [number, number, number] | null; // Licht: RGB
	kelvin?: number | null; // Licht: Farbtemperatur
	prozent?: number | null; // Lüfter: 1–100 %
	option?: string; // Auswahl
	position?: number | null; // Rollo: 0 = zu, 100 = offen
}

export interface Szene {
	id: string; // Teil nach „szene.“
	name: string;
	schritte: Schritt[];
	zurueck: boolean; // zweiter Tipp stellt den Zustand von vorher wieder her
}

export const leereSzene = (): Szene => ({ id: '', name: '', schritte: [], zurueck: true });

type St = { state: string; attributes: Record<string, unknown> } | undefined;
const dom = (id: string) => id.split('.')[0];
const zahl = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Den jetzigen Zustand eines Geräts als Schritt festhalten (für „Aktuellen Zustand übernehmen“ und „Zurück“) */
export function ausZustand(entity: string, s: St): Schritt | null {
	if (!s || s.state === 'unavailable' || s.state === 'unknown') return null;
	const d = dom(entity);
	const a = s.attributes;
	if (d === 'light') {
		const an = s.state === 'on';
		const b = zahl(a.brightness);
		const modus = String(a.color_mode ?? '');
		const rgb = Array.isArray(a.rgb_color) && a.rgb_color.length === 3 ? (a.rgb_color.map(Number) as [number, number, number]) : null;
		return {
			entity,
			an,
			hell: an && b !== null ? Math.max(1, Math.round((b / 255) * 100)) : null,
			farbe: an && rgb && ['rgb', 'rgbw', 'rgbww', 'hs', 'xy'].includes(modus) ? rgb : null,
			kelvin: an && modus === 'color_temp' ? zahl(a.color_temp_kelvin) : null
		};
	}
	if (d === 'fan') return { entity, an: s.state === 'on', prozent: s.state === 'on' ? zahl(a.percentage) : null };
	if (d === 'select' || d === 'input_select') return { entity, an: true, option: s.state };
	if (d === 'cover') {
		const p = zahl(a.current_position) ?? (s.state === 'open' || s.state === 'opening' ? 100 : 0);
		return { entity, an: p > 0, position: p };
	}
	// Schalter, Helfer, Gruppen (Rollo-Gruppen melden open/closed)
	return { entity, an: ['on', 'open', 'opening'].includes(s.state) };
}

export type Aufruf = { domain: string; service: string; data: Record<string, unknown>; target: { entity_id: string[] } };

/** Welche Dienstaufrufe stellen diesen Schritt her? */
export function aufrufe(x: Schritt, s: St): Aufruf[] {
	const d = dom(x.entity);
	const t = { entity_id: [x.entity] };
	if (d === 'light') {
		if (!x.an) return [{ domain: 'light', service: 'turn_off', data: {}, target: t }];
		const data: Record<string, unknown> = {};
		if (x.hell) data.brightness_pct = Math.max(1, Math.min(100, Math.round(x.hell)));
		if (x.farbe) data.rgb_color = x.farbe;
		else if (x.kelvin) data.color_temp_kelvin = Math.round(x.kelvin);
		return [{ domain: 'light', service: 'turn_on', data, target: t }];
	}
	if (d === 'fan') {
		if (!x.an) return [{ domain: 'fan', service: 'turn_off', data: {}, target: t }];
		return [x.prozent ? { domain: 'fan', service: 'set_percentage', data: { percentage: Math.round(x.prozent) }, target: t } : { domain: 'fan', service: 'turn_on', data: {}, target: t }];
	}
	if (d === 'select' || d === 'input_select') return x.option ? [{ domain: d, service: 'select_option', data: { option: x.option }, target: t }] : [];
	if (d === 'cover') {
		const p = x.position ?? (x.an ? 100 : 0);
		if (zahl(s?.attributes.current_position) !== null) return [{ domain: 'cover', service: 'set_cover_position', data: { position: Math.round(p) }, target: t }];
		return [{ domain: 'cover', service: p > 0 ? 'open_cover' : 'close_cover', data: {}, target: t }];
	}
	return [{ domain: 'homeassistant', service: x.an ? 'turn_on' : 'turn_off', data: {}, target: t }];
}

/** Weicht das Gerät inzwischen von der Szene ab? (dann gilt die Szene als beendet) – nur grob: an/aus, Auswahl */
export function weichtAb(x: Schritt, s: St): boolean {
	if (!s || ['unavailable', 'unknown', 'opening', 'closing'].includes(s.state)) return false;
	const d = dom(x.entity);
	if (d === 'select' || d === 'input_select') return !!x.option && s.state !== x.option;
	if (d === 'cover') return false; // Rollos melden Zwischenstände – nicht als Abweichung werten
	if (s.state === 'opening' || s.state === 'closing') return false;
	return ['on', 'open'].includes(s.state) !== x.an;
}

/** Text für die Liste, z. B. „an · 30 % · 2700 K“ */
export function schrittText(x: Schritt): string {
	const d = dom(x.entity);
	if (d === 'select' || d === 'input_select') return x.option ?? '';
	if (d === 'cover') return `${x.position ?? (x.an ? 100 : 0)} %`;
	if (!x.an) return 'aus';
	const teile = ['an'];
	if (x.hell) teile.push(`${x.hell} %`);
	if (x.prozent) teile.push(`Stufe ${x.prozent} %`);
	if (x.farbe) teile.push(`rgb(${x.farbe.join(',')})`);
	else if (x.kelvin) teile.push(`${x.kelvin} K`);
	return teile.join(' · ');
}

export const szenenId = (name: string) =>
	name
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_+|_+$/g, '')
		.slice(0, 40);
