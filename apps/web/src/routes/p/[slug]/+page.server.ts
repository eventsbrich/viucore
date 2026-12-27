import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getPage, listPages } from '#lib/server/db.ts';
import { fensterSeiten } from '#lib/server/devices.ts';
import { ha } from '#lib/server/ha.ts';
import { layoutEntities, type PageLayout } from '#lib/types.ts';
import { menusById } from '#lib/server/menus.ts';
import { houseIds } from '#lib/server/house.ts';
import { listenIds } from '#lib/server/listen.ts';
import { geraetKlasse } from '#lib/geraet.ts';

export const load: PageServerLoad = async ({ params }) => {
	const row = getPage(params.slug);
	if (!row) error(404, 'Seite nicht gefunden');
	const layout = JSON.parse(row.layout) as PageLayout;
	const fenster = Object.fromEntries(fensterSeiten([params.slug]).map((s) => [s, JSON.parse(getPage(s)!.layout) as PageLayout]));
	const ids = [...new Set([layout, ...Object.values(fenster)].flatMap((l) => layoutEntities(l, houseIds(), listenIds())))];
	return {
		page: { slug: row.slug, title: row.title },
		pages: seitenGleicherArt(geraetKlasse(layout.canvas)),
		layout,
		fenster,
		fensterTitel: Object.fromEntries(Object.keys(fenster).map((s) => [s, getPage(s)!.title])),
		menus: menusById(),
		ids,
		states: ha.pick(ids)
	};
};

/** Im Seitenmenü nur Seiten derselben Art (Handy-Seiten auf dem Handy, Tablet-Seiten auf dem Tablet) – gibt es davon nur eine, alle */
function seitenGleicherArt(klasse: ReturnType<typeof geraetKlasse>) {
	const alle = listPages().map((p) => {
		const layout = JSON.parse(p.layout) as PageLayout;
		return { slug: p.slug, title: p.title, klasse: geraetKlasse(layout.canvas), layout };
	});
	const gleich = alle.filter((p) => p.klasse === klasse);
	// Layout nur für die Vorschau im Wisch-Karussell (Hintergrund + Kachelpositionen)
	return (gleich.length > 1 ? gleich : alle).map(({ slug, title, layout }) => ({ slug, title, vorschau: { version: 1 as const, canvas: layout.canvas, background: layout.background, widgets: layout.widgets.map((w) => ({ id: w.id, type: w.type, x: w.x, y: w.y, w: w.w, h: w.h, props: {} })) } satisfies PageLayout }));
}
