// Textfeld: „wenn Entität … dann Text, Symbol, Farbe“. Die erste zutreffende Regel gilt.
import type { HaState } from './types.ts';

export type TextRegel = {
	/** leer = Entität des Textfelds */
	entity?: string;
	wenn: 'an' | 'aus' | 'gleich' | 'nicht' | 'ueber' | 'unter';
	wert?: string;
	/** leer = normaler Text */
	text?: string;
	icon?: string;
	farbe?: string;
	/** Textfeld ausblenden */
	weg?: boolean;
};
export const WENN: { value: TextRegel['wenn']; label: string }[] = [
	{ value: 'gleich', label: 'ist gleich' },
	{ value: 'nicht', label: 'ist nicht' },
	{ value: 'an', label: 'ist an / offen' },
	{ value: 'aus', label: 'ist aus / zu' },
	{ value: 'ueber', label: 'ist über' },
	{ value: 'unter', label: 'ist unter' }
];
export const mitWert = (w: TextRegel['wenn']) => w !== 'an' && w !== 'aus';

const AN = ['on', 'open', 'opening', 'home', 'playing', 'unlocked', 'heat', 'cool'];
const WEG = ['unavailable', 'unknown', ''];
const zahl = (s: unknown): number | null => {
	const t = String(s ?? '').trim().replace(',', '.');
	return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null;
};

export const regeln = (v: unknown): TextRegel[] => (Array.isArray(v) ? v.filter((r) => r && typeof r === 'object' && typeof r.wenn === 'string') : []);

export function trifftZu(r: TextRegel, st: HaState | undefined): boolean {
	if (!st) return false;
	const n = zahl(st.state), v = zahl(r.wert);
	const soll = String(r.wert ?? '').trim();
	const gleich = st.state.toLowerCase() === soll.toLowerCase() || (n != null && n === v);
	switch (r.wenn) {
		case 'an': return AN.includes(st.state);
		case 'aus': return !AN.includes(st.state) && !WEG.includes(st.state);
		case 'gleich': return soll !== '' && gleich;
		case 'nicht': return soll !== '' && !gleich && !WEG.includes(st.state);
		case 'ueber': return n != null && v != null && n > v;
		case 'unter': return n != null && v != null && n < v;
		default: return false;
	}
}

/** Erste zutreffende Regel */
export const passende = (liste: TextRegel[], entity: string, get: (id: string) => HaState | undefined) => liste.find((r) => trifftZu(r, get(r.entity || entity)));

/** Platzhalter {wert}, {name}, {seit} ersetzen; Unbekanntes bleibt stehen */
export const fuelle = (text: string, werte: Record<string, string>) => text.replace(/\{([a-z]+)\}/gi, (m, k: string) => werte[k.toLowerCase()] ?? m);
