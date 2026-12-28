// Form der Kacheln: Eckenrundung je Seite (layout.rundung, px; fehlt ein Wert, gilt das Design) und Rahmen je Widget
import type { PageLayout, WidgetInstance } from './types.ts';

export const KACHEL_MAX = 48;
export const KNOPF_MAX = 24;
/** Vorgabe der Knöpfe ohne eigene Wahl (wie --wd-btn-radius in layout.css) */
export const KNOPF_STANDARD = 16;

const px = (v: unknown, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : null);
/** CSS-Variablen für die Bühne einer Seite */
export function rundungStil(r: PageLayout['rundung']): string {
	const k = px(r?.kachel, KACHEL_MAX);
	const b = px(r?.knopf, KNOPF_MAX);
	// --wd-pille: Schalter im Stil „Pille“ sind sonst ganz rund
	return (k === null ? '' : `;--wd-radius:${k}px;--wd-pille:${k}px`) + (b === null ? '' : `;--wd-btn-radius:${b}px`);
}

/** Widgets ohne eigene Kachel – dort gibt es keinen Rahmen zum Abschalten */
const OHNE_KACHEL = new Set(['clock', 'weather', 'text', 'fotorahmen', 'house3d', 'mesh3d', 'netzwerk', 'nettopo', 'netetagen', 'menu']);
export const hatKachel = (type: string) => !OHNE_KACHEL.has(type);
/** Klasse für den Rahmen je Widget: props.kartenRahmen = 'ohne' (nur die Linie weg) oder 'frei' (ganz ohne Kachel) */
export const rahmenKlasse = (w: WidgetInstance): string => (w.props.kartenRahmen === 'ohne' ? 'wd-ohne-linie' : w.props.kartenRahmen === 'frei' ? 'wd-ohne-kachel' : '');
