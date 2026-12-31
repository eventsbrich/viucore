import { gebiet, t as tr } from '#lib/i18n.svelte.ts';
import { ACCENTS } from './util';

/** Temperatur ohne Einheit; mit Kommastelle immer eine, damit die Zahl nicht in der Breite springt */
export const gradZahl = (v: number | null, komma = false): string => (v == null ? '–' : v.toLocaleString(gebiet(), { minimumFractionDigits: komma ? 1 : 0, maximumFractionDigits: komma ? 1 : 0 }));

/** Farben der Kernfühler in fester Reihenfolge, ohne die Farbe der Kammer. Grün bleibt frei für „Ziel erreicht“ */
export const kernFarben = (erste: string, kammer: string): string[] => [erste, ...['lila', 'gelb', 'blau', 'orange', 'tuerkis'].filter((k) => k !== erste && k !== kammer)].map((k) => ACCENTS[k] ?? ACCENTS.lila);

/** Akkustand eines kabellosen Fühlers mit geschätzter Restlaufzeit: „83 % · ~2,5 Std“ */
export function akkuText(f: { akkuIst?: number | null; akkuMin?: number | null }): string {
	const m = f.akkuMin;
	const rest = m == null ? '' : m < 90 ? tr('{m} Min', { m: Math.max(5, Math.round(m / 5) * 5) }) : m > 24 * 60 ? tr('{h} Std', { h: '24+' }) : tr('{h} Std', { h: (Math.round(m / 30) / 2).toLocaleString(gebiet()) });
	return `${Math.round(f.akkuIst ?? 0)} %${rest ? ` · ~${rest}` : ''}`;
}

/** Restzeit für die Glutwerk-Widgets: „25 Min“, „2 Std 10 Min“, „3 Tagen“ */
export function dauer(ms: number): string {
	const m = Math.max(1, Math.ceil(ms / 60_000));
	if (m < 60) return tr('{m} Min', { m });
	if (m < 48 * 60) return tr('{h} Std {m} Min', { h: Math.floor(m / 60), m: m % 60 });
	return tr('{n} Tagen', { n: Math.floor(m / 1440) });
}
