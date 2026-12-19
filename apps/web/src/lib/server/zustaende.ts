// Welche Zustände kennt eine Entität? Für die Auswahl in Ereignissen und Wächtern.
// Quellen: Optionsliste der Entität (enum-Sensor, select, input_select …), Verlauf der letzten 14 Tage und der jetzige Zustand.
import { ha } from '#lib/server/ha.ts';

const IGNORE = new Set(['unavailable', 'unknown', '']);
const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
const cache = new Map<string, { at: number; werte: Zustand[] }>();

export type Zustand = { value: string; quelle: 'optionen' | 'verlauf' | 'jetzt'; jetzt?: boolean; anzahl?: number };

export async function zustaende(entity: string): Promise<Zustand[]> {
	if (!ENTITY.test(entity)) return [];
	const c = cache.get(entity);
	if (c && Date.now() - c.at < 60_000) return c.werte;
	const st = ha.states.get(entity);
	const jetzt = st?.state ?? '';
	const werte = new Map<string, Zustand>();
	const opts = st?.attributes?.options;
	if (Array.isArray(opts)) for (const o of opts.slice(0, 60)) if (!IGNORE.has(String(o))) werte.set(String(o), { value: String(o), quelle: 'optionen' });
	// Verlauf: wie oft kam welcher Zustand vor (Zahlen-Sensoren überspringen – da hilft „fällt unter / steigt über“)
	try {
		const r = (await ha.command({
			type: 'history/history_during_period',
			start_time: new Date(Date.now() - 14 * 86_400_000).toISOString(),
			entity_ids: [entity],
			minimal_response: true,
			no_attributes: true,
			significant_changes_only: false
		})) as Record<string, { s: string }[]>;
		const zaehl = new Map<string, number>();
		for (const p of r?.[entity] ?? []) if (!IGNORE.has(p.s)) zaehl.set(p.s, (zaehl.get(p.s) ?? 0) + 1);
		const zahlen = [...zaehl.keys()].length > 0 && [...zaehl.keys()].every((s) => Number.isFinite(Number(s)));
		if (!zahlen)
			for (const [s, n] of [...zaehl].sort((a, b) => b[1] - a[1]).slice(0, 30)) {
				const w = werte.get(s);
				if (w) w.anzahl = n;
				else werte.set(s, { value: s, quelle: 'verlauf', anzahl: n });
			}
	} catch {
		/* ohne Verlauf (z. B. Recorder aus) reichen Optionen und jetziger Zustand */
	}
	if (!IGNORE.has(jetzt) && !Number.isFinite(Number(jetzt)) && !werte.has(jetzt)) werte.set(jetzt, { value: jetzt, quelle: 'jetzt' });
	const liste = [...werte.values()].map((w) => (w.value === jetzt ? { ...w, jetzt: true } : w));
	cache.set(entity, { at: Date.now(), werte: liste });
	if (cache.size > 300) cache.delete(cache.keys().next().value as string);
	return liste;
}
