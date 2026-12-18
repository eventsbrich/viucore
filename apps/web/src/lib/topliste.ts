// Top-10-Liste: welche Entitäten in welchen Modus gehören (Server und Browser gemeinsam)
import type { HaState } from '#lib/types.ts';

export type ListenModus = 'akku' | 'updates';
/** offen/licht: Kandidaten für das Widget „Haus verlassen“ */
export type ListenIds = Partial<Record<ListenModus | 'offen' | 'licht', string[]>>;

/** Akku-Sensor: sensor.* mit device_class battery in %, oder binary_sensor.* battery (an = schwach) */
export function istAkku(s: HaState): boolean {
	const a = s.attributes;
	if (a.device_class !== 'battery') return false;
	if (s.entity_id.startsWith('binary_sensor.')) return true;
	return s.entity_id.startsWith('sensor.') && a.unit_of_measurement === '%';
}
export const istUpdate = (s: HaState) => s.entity_id.startsWith('update.');

/** Haus verlassen: Kontakte an Fenstern/Türen/Toren, Tore/Fenster als cover, Schlösser (nur Anzeige) */
const OFFEN_DC = ['door', 'window', 'garage_door', 'opening', 'gate'];
const COVER_DC = ['garage', 'gate', 'door', 'window'];
export function istOffenKandidat(s: HaState): boolean {
	const [dom] = s.entity_id.split('.');
	const dc = String(s.attributes.device_class ?? '');
	if (dom === 'binary_sensor') return OFFEN_DC.includes(dc);
	if (dom === 'cover') return COVER_DC.includes(dc);
	return dom === 'lock';
}
export const istLicht = (s: HaState) => s.entity_id.startsWith('light.');

/** Kandidaten je Modus aus allen bekannten Zuständen (Server) */
export function listenKandidaten(states: Iterable<HaState>): ListenIds {
	const akku: string[] = [];
	const updates: string[] = [];
	const offen: string[] = [];
	const licht: string[] = [];
	for (const s of states) {
		if (istUpdate(s)) updates.push(s.entity_id);
		else if (istAkku(s)) akku.push(s.entity_id);
		else if (istOffenKandidat(s)) offen.push(s.entity_id);
		else if (istLicht(s)) licht.push(s.entity_id);
	}
	return { akku, updates, offen, licht };
}

/** „Handy, sensor.tablet“ → Suchbegriffe (klein) */
export const ausschluss = (v: unknown) =>
	String(v ?? '')
		.split(',')
		.map((x) => x.trim().toLowerCase())
		.filter(Boolean);

export const ausgeschlossen = (begriffe: string[], ...texte: string[]) => begriffe.some((b) => texte.some((t) => t.toLowerCase().includes(b)));

export const listenModus = (v: unknown): ListenModus => (v === 'updates' ? 'updates' : 'akku');
