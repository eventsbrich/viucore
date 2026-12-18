// Bildschirmgrößen (Bühnenformate für Seiten): feste Vorlagen + eigene
import { getSetting, setSetting } from './db';
import { PRESETS } from '#lib/widgets/registry.ts';

export interface Screen {
	id: string;
	label: string;
	w: number;
	h: number;
	builtin?: boolean;
}

export function listScreens(): Screen[] {
	const custom = getSetting<Screen[]>('screens', []);
	return [...PRESETS.map((p) => ({ id: p.id, label: p.label, w: p.w, h: p.h, builtin: true })), ...custom];
}

export const getScreen = (id: string) => listScreens().find((s) => s.id === id);

export function validSize(w: number, h: number) {
	return Number.isInteger(w) && Number.isInteger(h) && w >= 240 && h >= 240 && w <= 7680 && h <= 4320;
}

export function addScreen(label: string, w: number, h: number): Screen {
	const custom = getSetting<Screen[]>('screens', []);
	const s = { id: 'eigen-' + crypto.randomUUID().slice(0, 8), label: label.slice(0, 40), w, h };
	setSetting('screens', [...custom, s]);
	return s;
}

export function removeScreen(id: string) {
	setSetting(
		'screens',
		getSetting<Screen[]>('screens', []).filter((s) => s.id !== id)
	);
}

/** Name einer Größe, falls eine Vorlage/eigene Größe passt */
export function screenName(w: number, h: number) {
	return listScreens().find((s) => s.w === w && s.h === h)?.label ?? '';
}
