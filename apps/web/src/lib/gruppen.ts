// Schaltergruppen – in ViuCore zusammengefasste Lichter/Schalter, erscheinen überall als Entität „gruppe.<id>“.
// Reine Logik ohne Server-Abhängigkeiten.

export const GRUPPE_DOMAIN = 'gruppe';
/** Diese Gerätearten dürfen in eine Gruppe (Schlösser bewusst nicht; Garagentore/Tore/Türen werden beim Speichern ausgefiltert) */
export const GRUPPE_MITGLIEDER = ['light', 'switch', 'fan', 'input_boolean', 'cover'];
/** Rollos ja – Garagentore, Tore und Türen nie */
export const TOR_KLASSEN = ['garage', 'gate', 'door'];

/** Gilt das Mitglied als „an“? (Rollo: offen bzw. nicht ganz zu) */
export function istAn(id: string, s: { state: string; attributes: Record<string, unknown> }): boolean {
	if (id.startsWith('cover.')) {
		const p = s.attributes.current_position;
		return typeof p === 'number' ? p > 0 : s.state === 'open' || s.state === 'opening';
	}
	return s.state === 'on';
}
/** Gruppenzustand „an“ (Rollo-Gruppen melden open/opening) */
export const gruppeAn = (state: string | undefined) => state === 'on' || state === 'open' || state === 'opening';

export interface Gruppe {
	id: string; // Teil nach „gruppe.“
	name: string;
	mitglieder: string[];
	modus: 'eine' | 'alle'; // an, sobald eines an ist – oder erst, wenn alle an sind
}

export const leereGruppe = (): Gruppe => ({ id: '', name: '', mitglieder: [], modus: 'eine' });

type St = { state: string; attributes: Record<string, unknown> } | undefined;

/** Zustand und Attribute der Gruppe aus den Zuständen der Mitglieder */
export function gruppenZustand(g: Gruppe, get: (id: string) => St) {
	const da = g.mitglieder.map((id) => [id, get(id)] as const).filter(([, s]) => s && s.state !== 'unavailable' && s.state !== 'unknown');
	const an = da.filter(([id, s]) => istAn(id, s!));
	const lichter = g.mitglieder.length > 0 && g.mitglieder.every((id) => id.startsWith('light.'));
	const rollos = g.mitglieder.length > 0 && g.mitglieder.every((id) => id.startsWith('cover.'));
	const ein = g.modus === 'alle' ? an.length === da.length : an.length > 0;
	let state = !da.length ? 'unavailable' : ein ? 'on' : 'off';
	if (rollos && da.length) {
		// Reine Rollo-Gruppe verhält sich wie ein Rollo: fährt, offen, zu
		const faehrt = da.find(([, s]) => s!.state === 'opening' || s!.state === 'closing');
		state = faehrt ? faehrt[1]!.state : ein ? 'open' : 'closed';
	}
	const attributes: Record<string, unknown> = {
		friendly_name: g.name,
		icon: lichter ? 'mdi:lightbulb-group' : 'mdi:toggle-switch-variant',
		entity_id: g.mitglieder,
		viucore_gruppe: true,
		an: an.length,
		von: g.mitglieder.length
	};
	if (rollos) {
		attributes.viucore_rollo = true;
		attributes.icon = 'mdi:window-shutter';
		attributes.device_class = 'shutter';
		const pos = da.map(([, s]) => s!.attributes.current_position).filter((p): p is number => typeof p === 'number');
		if (pos.length) attributes.current_position = Math.round(pos.reduce((a, b) => a + b, 0) / pos.length);
		// hoch/runter/stopp (1|2|8), Position (4) nur, wenn alle Rollos sie können
		const allePos = g.mitglieder.every((id) => (Number(get(id)?.attributes.supported_features ?? 0) & 4) === 4);
		attributes.supported_features = 1 | 2 | 8 | (allePos ? 4 : 0);
	}
	if (lichter) {
		attributes.viucore_licht = true;
		// Helligkeit/Farbe vom ersten leuchtenden Licht – damit die Kachel in der echten Farbe leuchtet und dimmbar ist
		const hell = an.map(([, s]) => s!.attributes.brightness).filter((b): b is number => typeof b === 'number');
		if (hell.length) attributes.brightness = Math.round(hell.reduce((a, b) => a + b, 0) / hell.length);
		const erstes = an[0]?.[1]?.attributes;
		for (const k of ['rgb_color', 'color_mode', 'color_temp_kelvin']) if (erstes?.[k] !== undefined) attributes[k] = erstes[k];
		const modi = new Set(g.mitglieder.flatMap((id) => (get(id)?.attributes.supported_color_modes as string[] | undefined) ?? []));
		attributes.supported_color_modes = modi.has('brightness') || [...modi].some((m) => m !== 'onoff') ? ['brightness'] : ['onoff'];
	}
	return { state, attributes };
}

/** Aus einem Namen eine ID machen: „Grill komplett“ → grill_komplett */
export const gruppenId = (name: string) =>
	name
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_+|_+$/g, '')
		.slice(0, 40);
