// Zeichenstile für die Linien-Darstellung des Hauses (Hintergrund-Skizze und Haus-3D-Widget „Bleistift“).
// Vorbilder: Architektur-Bleistiftskizze, Handzeichnung mit Schraffur, Blaupause, Konstruktionszeichnung.

export type LineStyle = 'standard' | 'architektur' | 'handskizze' | 'blaupause' | 'konstruktion';

export const LINE_STYLES: { value: LineStyle; label: string; hint: string }[] = [
	{ value: 'standard', label: 'Skizze', hint: 'Lockere Kanten, wenige Hilfslinien' },
	{ value: 'architektur', label: 'Architektur', hint: 'Kräftiger Bleistift, schraffierte Fenster, Schattenwurf am Boden' },
	{ value: 'handskizze', label: 'Handzeichnung', hint: 'Dicke Konturen, schraffiertes Dach und Schattenseiten' },
	{ value: 'blaupause', label: 'Blaupause', hint: 'Feine blaue Tuschelinien mit Überständen an den Ecken' },
	{ value: 'konstruktion', label: 'Konstruktion', hint: 'Feine graue Linien, lange Fluchtlinien, keine Flächen' }
];

/** Grundfarbe des Strichs je Stil – auf dunklem Grund (Himmel, dunkles Widget) hell, auf hellem Grund dunkel */
const INK: Record<LineStyle, [string, string]> = {
	standard: ['#ffffff', '#2b2f3a'],
	architektur: ['#f3eee4', '#2a2622'],
	handskizze: ['#ffffff', '#18181e'],
	blaupause: ['#a9d0ff', '#1f5fa8'],
	konstruktion: ['#d4dae6', '#5b6474']
};

const hex2 = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

/** Strichfarbe: Stil + Untergrund, Sättigung 0 (grau) … 100 (volle Farbe) */
export function lineInk(style: LineStyle | undefined, onDark: boolean, sat = 100): string {
	const [d, l] = INK[style ?? 'standard'] ?? INK.standard;
	const c = hex2(onDark ? d : l);
	const g = c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;
	const k = Math.max(0, Math.min(100, sat)) / 100;
	return toHex(c.map((v) => g + (v - g) * k));
}

/** Dunkelheit des Strichs 0 … 100 (50 = normal) → Faktor für die Deckkraft */
export const inkGain = (dark = 50) => 0.35 + (Math.max(0, Math.min(100, dark)) / 100) * 1.3;
