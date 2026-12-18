import type { PageServerLoad } from './$types';
import { getHouse } from '#lib/server/house.ts';
import { emptyModel } from '#lib/house/model.ts';
import { ha } from '#lib/server/ha.ts';
import { houseEntities } from '#lib/house/model.ts';

export const load: PageServerLoad = async () => {
	const saved = getHouse();
	const model = saved ?? emptyModel();
	return { model, isNew: !saved, states: ha.pick(houseEntities(model)) };
};
