// Restlaufzeit kabelloser Kernfühler, geschätzt aus dem Akkuverlauf in Home Assistant
import { ha } from './ha';
import { akkuRest } from '../glutakku';

const stand = new Map<string, { at: number; min: number | null }>();
/** Minuten bis der Akku leer ist, null = noch nicht abschätzbar. Rechnet im Hintergrund, höchstens alle 2 Minuten. */
export function restlaufzeit(entity: string): number | null {
	const s = stand.get(entity);
	if (!s || Date.now() - s.at > 120_000) {
		stand.set(entity, { at: Date.now(), min: s?.min ?? null });
		ha.rohverlauf(entity, 12)
			.then((p) => stand.set(entity, { at: Date.now(), min: akkuRest(p, Date.now()) }))
			.catch(() => stand.set(entity, { at: Date.now(), min: null }));
	}
	return stand.get(entity)?.min ?? null;
}
