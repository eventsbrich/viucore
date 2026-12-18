import type { PageServerLoad } from './$types';
import { getHouse, aiEntities } from '#lib/server/house.ts';
import { getSetting } from '#lib/server/db.ts';

export const load: PageServerLoad = async () => {
	const m = getHouse();
	return {
		summary: m
			? {
					name: m.name,
					floors: m.floors.length,
					walls: m.floors.reduce((s, f) => s + f.walls.length, 0),
					lamps: m.floors.reduce((s, f) => s + f.lamps.length, 0),
					net: m.floors.reduce((s, f) => s + f.net.length, 0),
					pv: m.pv.reduce((s, a) => s + a.rows * a.cols, 0),
					updated: m.updated
				}
			: null,
		ai: await aiEntities(),
		draft: getSetting<{ survey?: unknown } | null>('house_draft', null)
	};
};
