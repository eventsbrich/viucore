// Menüs: eigene Navigation zwischen Seiten – als Leiste am Tablet oder als Widget auf einer Seite
import { getContext, setContext } from 'svelte';

export type MenuLook = 'pillen' | 'symbole' | 'kacheln' | 'dock' | 'segment' | 'neon' | 'kugeln' | 'tabs' | 'karten' | 'minimal';
export type MenuDir = 'zeile' | 'spalte' | 'raster';
export type MenuPos = 'unten' | 'oben' | 'links' | 'rechts';

export interface MenuItem {
	id: string;
	page: string; // Seiten-Slug
	label: string;
	icon: string; // Schlüssel aus ICONS ('' = ohne)
}
export interface Menu {
	id: string;
	name: string;
	items: MenuItem[];
	look: MenuLook;
	color: string; // Akzent aus ACCENTS
	labels: boolean; // Beschriftung bei Symbolen/Kacheln zeigen
}

export const LOOKS: { value: MenuLook; label: string }[] = [
	{ value: 'pillen', label: 'Pillen' },
	{ value: 'symbole', label: 'Symbole' },
	{ value: 'kacheln', label: 'Kacheln' },
	{ value: 'dock', label: 'Dock' },
	{ value: 'segment', label: 'Segmente' },
	{ value: 'neon', label: 'Neon' },
	{ value: 'kugeln', label: 'Kugeln (3D)' },
	{ value: 'tabs', label: 'App-Leiste' },
	{ value: 'karten', label: 'Karten' },
	{ value: 'minimal', label: 'Minimal' }
];

/** Stile, die immer beschriftet sind */
export const ALWAYS_LABELS: MenuLook[] = ['pillen', 'segment', 'minimal', 'karten'];
/** Platz, den die dauerhafte Leiste braucht (Höhe unten/oben, Breite links/rechts) */
export const BAR_SIZE: Record<MenuLook, [number, number]> = {
	pillen: [84, 200], symbole: [116, 112], kacheln: [116, 200], dock: [124, 120], segment: [84, 210], neon: [92, 200],
	kugeln: [136, 130], tabs: [96, 110], karten: [140, 230], minimal: [72, 190]
};

export const MENU_ICONS = [
	'haus', 'blitz', 'flamme', 'wohnwagen', 'blatt', 'licht', 'sonne', 'mond', 'thermo', 'auto', 'garage', 'tuer',
	'fenster', 'kamera', 'musik', 'wetter', 'muell', 'waesche', 'herz', 'stern', 'raster', 'zahnrad'
];

/** Wer ein Menü zeigt, braucht: welche Seite gerade offen ist und wie man wechselt */
export interface NavContext {
	readonly current: string;
	readonly menus: Record<string, Menu>;
	readonly pages: Record<string, string>; // erreichbare Seiten: Slug → Titel
	go(slug: string): void;
}
const KEY = Symbol('viucore-nav');
export const provideNav = (ctx: NavContext) => setContext(KEY, ctx);
export const useNav = () => getContext<NavContext | undefined>(KEY);
