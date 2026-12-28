// Knopffarbe: je Seite (layout.knopf) und je Widget (props.knopf). Eigene Farben gehen vor der Seite.
import type { PageLayout, WidgetInstance } from './types.ts';
import { WIDGETS } from './widgets/registry.ts';
import { ACCENTS } from './widgets/util.ts';

/** Widgets mit Knöpfen oder Schaltern. Nicht dabei: Alarm, Schloss, Haus verlassen und Familie – dort hat die Farbe eine Bedeutung. */
const MIT_KNOPF = new Set(['toggle', 'dimkachel', 'lightplus', 'scene', 'select', 'timer', 'fan', 'cover', 'vacuum', 'mower', 'vehicle', 'media', 'multimedia', 'spotify', 'medienraeume', 'alexa', 'assist', 'seitenfenster', 'glutrezepte', 'glutmanuell', 'glutablauf', 'todo', 'einkaufszettel', 'essensplan', 'netdevices']);
export const hatKnopf = (type: string) => MIT_KNOPF.has(type);
/** Hat das Widget ein eigenes Feld „Farbe“? Dann färbt die Knopffarbe auch dessen Akzente. */
const farbfeld = (type: string) => WIDGETS[type]?.fields.some((f) => f.key === 'color') ?? false;

/** Dunkle Farben aufhellen, bis die dunkle Schrift darauf gut lesbar ist (Kontrast 4,5) */
export function hellGenug(hex: string): string {
	let c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
	const lum = () => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
	while ((lum() + 0.05) / 0.056 < 4.5) c = c.map((v) => Math.min(255, Math.ceil(v + (255 - v) * 0.08)));
	return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
/** Name aus der Palette oder #rrggbb → Farbwert; alles andere → '' */
export const farbwert = (v: unknown): string => (typeof v !== 'string' ? '' : (ACCENTS[v] ?? (/^#[0-9a-f]{6}$/i.test(v) ? hellGenug(v) : '')));

/** Eigene Wahl des Widgets: '' = wie die Seite, 'auto' = Standard des Widgets, sonst Farbe */
export function eigeneFarbe(w: WidgetInstance): string {
	if (!hatKnopf(w.type)) return '';
	if (typeof w.props.knopf === 'string' && w.props.knopf) return w.props.knopf;
	// früher im Feld „Farbe“ gewählt und anders als der Standard: zählt als eigene Farbe
	const c = w.props.color;
	return farbfeld(w.type) && typeof c === 'string' && c && c !== (WIDGETS[w.type].defaults?.color ?? '') ? c : '';
}
export function setzeEigene(w: WidgetInstance, v: string) {
	if (v) w.props.knopf = v;
	else delete w.props.knopf;
	if (farbfeld(w.type)) w.props.color = WIDGETS[w.type].defaults?.color ?? '';
}
/** Farbe, die gerade gilt; '' = Standard des Widgets */
export function knopfFarbe(w: WidgetInstance, seite: PageLayout['knopf']): string {
	if (!hatKnopf(w.type)) return '';
	const e = eigeneFarbe(w);
	return e === 'auto' ? '' : farbwert(e || seite);
}
/** Eigenschaften für die Anzeige des Widgets */
export function widgetProps(w: WidgetInstance, seite: PageLayout['knopf']): Record<string, unknown> {
	const k = knopfFarbe(w, seite);
	return k && farbfeld(w.type) ? { ...w.props, color: k } : w.props;
}
