// Gemeinsame Typen für Server und Browser
import { ausschluss, ausgeschlossen, listenModus, type ListenIds } from '#lib/topliste.ts';
import { regeln } from './textregeln.ts';

export interface HaState {
	entity_id: string;
	state: string;
	attributes: Record<string, unknown>;
	last_changed: string;
	last_updated: string;
}

export interface WidgetInstance {
	id: string;
	type: string;
	x: number;
	y: number;
	w: number;
	h: number;
	props: Record<string, unknown>;
}

/** Haus als Bleistift-Skizze über dem Hintergrund */
export interface BgHouse {
	pos: 'links' | 'mitte' | 'rechts';
	size: number; // % der Bühnenhöhe
	opacity: number; // %
	rotate: boolean;
	/** Senkrecht: 0 = auf dem Hügelkamm, 100 = Oberkante am oberen Rand, negativ = sinkt aus dem Bild (in % der Kastenhöhe) */
	lift?: number;
	/** Waagerecht: 0 = bündig links, 100 = bündig rechts, −50…150 ragt seitlich hinaus; fehlt → pos */
	x?: number;
	/** Zeichenstil (lineStyles.ts), Dunkelheit der Striche 0–100 (50 = normal), Sättigung 0–100 */
	style?: import('#lib/house/lineStyles.ts').LineStyle;
	dark?: number;
	sat?: number;
}

export interface PageLayout {
	version: 1;
	canvas: { w: number; h: number };
	background: ({ type: 'sky'; weather?: string } | { type: 'color'; color: string } | { type: 'motiv'; motiv: string; c1?: string; c2?: string; c3?: string; tempo?: number }) & {
		house?: BgHouse;
		/** Deckkraft des Hintergrunds in % (Standard 100); darunter liegt die Grundfarbe des Designs */
		opacity?: number;
	};
	widgets: WidgetInstance[];
	/** Menü einblenden: Berührung irgendwo (Standard) oder nur in der Ecke oben links */
	menu?: { trigger?: 'ganz' | 'ecke' };
	/** Knopffarbe der Seite: Name aus der Palette oder #rrggbb; fehlt → jedes Widget hat seine Standardfarbe */
	knopf?: string;
	/** Eckenrundung der Seite in px; fehlt → Design */
	rundung?: { kachel?: number; knopf?: number };
}
/** Ecke für das Menü: 2×2 cm auf dem Fire HD 10 (≈ 59 CSS-Pixel je cm bei 224 ppi und Pixelverhältnis 1,5) */
export const MENU_CORNER = 118;
export const inMenuCorner = (x: number, y: number) => x <= MENU_CORNER && y <= MENU_CORNER;

/** Alle Entitäten, die eine Seite braucht (für Live-Updates) */
/** Widgets, die Entitäten aus dem Hausmodell anzeigen */
export const HOUSE_WIDGETS = ['house3d', 'mesh3d', 'netdevices'];

/** listen: Kandidaten der Top-10-Listen (Akkus, Updates) – ermittelt der Server aus allen Zuständen */
export function layoutEntities(l: PageLayout, house: string[] = [], listen: ListenIds = {}): string[] {
	const ids = new Set<string>();
	if (house.length && l.widgets.some((w) => HOUSE_WIDGETS.includes(w.type))) for (const id of house) ids.add(id);
	for (const w of l.widgets) {
		if (w.type !== 'topliste') continue;
		const weg = ausschluss(w.props.exclude);
		for (const id of listen[listenModus(w.props.mode)] ?? []) if (!ausgeschlossen(weg, id)) ids.add(id);
	}
	// Haus verlassen: automatisch alle Fenster/Türen/Tore/Schlösser, auf Wunsch alle Lichter
	for (const w of l.widgets) {
		if (w.type !== 'verlassen') continue;
		const weg = ausschluss(w.props.exclude);
		const quellen = [...(w.props.auto === 'nein' ? [] : (listen.offen ?? [])), ...(w.props.lichter === 'alle' ? (listen.licht ?? []) : [])];
		for (const id of quellen) if (!ausgeschlossen(weg, id)) ids.add(id);
	}
	if (l.background.type === 'sky' && l.background.weather) ids.add(l.background.weather);
	for (const w of l.widgets) {
		for (const [k, v] of Object.entries(w.props)) {
			if ((k === 'entity' || k.endsWith('Entity')) && typeof v === 'string' && v) ids.add(v);
		}
		if (w.type === 'text') for (const r of regeln(w.props.regeln)) if (r.entity) ids.add(r.entity);
		const e = w.props.entity;
		if (w.type === 'alexa' && typeof e === 'string' && e.startsWith('media_player.')) {
			const base = e.split('.')[1];
			if (!w.props.alarmEntity) ids.add(`sensor.${base}_next_alarm`).add(`sensor.${base}_nachster_wecker`);
			if (!w.props.timerEntity) ids.add(`sensor.${base}_next_timer`).add(`sensor.${base}_nachster_timer`);
		}
	}
	return [...ids];
}
