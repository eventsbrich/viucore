// Temperaturkurven aller Kernfühler (Kern und Garraum am Fleisch) für den Glutwerk-Verlauf: /api/glutwerk/verlauf?stunden=8
// Die Sensoren kommen aus der Verwaltung, nicht aus der Anfrage – deshalb genügt die Freigabe des Widgets.
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deviceWidgets } from '#lib/server/devices.ts';
import { getFuehler } from '#lib/server/glutkammern.ts';
import { ha } from '#lib/server/ha.ts';
import type { LueckenPunkt } from '#lib/verlauf.ts';

const cache = new Map<string, { at: number; punkte: LueckenPunkt[] }>();

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user && !(locals.device && deviceWidgets(locals.device, 'glutverlauf').length)) error(403, 'Für dieses Tablet nicht freigegeben');
	const stunden = Math.min(168, Math.max(1, Math.ceil(Number(url.searchParams.get('stunden')) || 24)));
	const ids = [...new Set(getFuehler().flatMap((f) => [f.entity, f.garraum ?? '']).filter(Boolean))];
	const kurven = await Promise.all(
		ids.map(async (id) => {
			const key = `${id}|${stunden}`;
			let hit = cache.get(key);
			if (!hit || Date.now() - hit.at > 60_000) {
				// ein fehlender Fühler soll die anderen Kurven nicht verhindern
				hit = { at: Date.now(), punkte: await ha.verlaufMitLuecken(id, stunden).catch(() => []) };
				if (cache.size > 200) cache.clear();
				cache.set(key, hit);
			}
			return [id, hit.punkte] as const;
		})
	);
	return json(Object.fromEntries(kurven));
};
