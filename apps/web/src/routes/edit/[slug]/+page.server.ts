import { error } from '@sveltejs/kit';
import { houseIds } from '#lib/server/house.ts';
import { listenIds } from '#lib/server/listen.ts';
import type { PageServerLoad } from './$types';
import { getPage, listPages } from '#lib/server/db.ts';
import { menusById } from '#lib/server/menus.ts';
import { ha } from '#lib/server/ha.ts';
import { layoutEntities, type PageLayout } from '#lib/types.ts';

export const load: PageServerLoad = async ({ params }) => {
	const row = getPage(params.slug);
	if (!row) error(404, 'Seite nicht gefunden');
	const layout = JSON.parse(row.layout) as PageLayout;
	const listen = listenIds();
	return {
		page: { slug: row.slug, title: row.title },
		layout,
		states: ha.pick(layoutEntities(layout, houseIds(), listen)),
		houseIds: houseIds(),
		listenIds: listen,
		menus: menusById(),
		pageTitles: Object.fromEntries(listPages().map((p) => [p.slug, p.title]))
	};
};
