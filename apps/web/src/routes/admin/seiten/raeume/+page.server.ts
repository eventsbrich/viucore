import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { ha } from '#lib/server/ha.ts';
import { getPage, listPages, savePage } from '#lib/server/db.ts';
import { notifyPage } from '#lib/server/devices.ts';
import { listRooms, roomLayout } from '#lib/server/raeume.ts';

const slugFor = (id: string) => 'raum-' + id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export const load: PageServerLoad = async () => {
	if (ha.status !== 'verbunden') return { rooms: [], error: 'Home Assistant ist nicht verbunden.' };
	try {
		const rooms = await listRooms();
		return {
			rooms: rooms.map((r) => ({ id: r.id, name: r.name, floor: r.floor, counts: r.counts, total: r.entities.length, slug: slugFor(r.id), exists: !!getPage(slugFor(r.id)) })),
			error: ''
		};
	} catch (e) {
		return { rooms: [], error: 'Räume konnten nicht gelesen werden: ' + (e as Error).message };
	}
};

export const actions: Actions = {
	create: async ({ request }) => {
		const { ids, overwrite } = JSON.parse(String((await request.formData()).get('json'))) as { ids: string[]; overwrite: boolean };
		const rooms = (await listRooms()).filter((r) => ids.includes(r.id));
		if (!rooms.length) return fail(400, { error: 'Bitte mindestens einen Raum wählen.' });
		let made = 0, kept = 0, empty = 0, skippedWidgets = 0;
		let sort = listPages().length;
		for (const r of rooms) {
			const slug = slugFor(r.id);
			if (getPage(slug) && !overwrite) {
				kept++;
				continue;
			}
			const { layout, skipped } = roomLayout(r);
			// nur Überschrift = keine passenden Geräte → keine leere Seite anlegen
			if (layout.widgets.length <= 1) {
				empty++;
				continue;
			}
			skippedWidgets += skipped;
			savePage({ slug, title: r.name.slice(0, 60), device: 'tablet', layout, sort: getPage(slug)?.sort ?? sort++ });
			notifyPage(slug);
			made++;
		}
		return {
			ok: `${made} Seite${made === 1 ? '' : 'n'} erzeugt` + (kept ? `, ${kept} vorhandene behalten` : '') + (empty ? `, ${empty} ohne passende Geräte übersprungen` : '') + (skippedWidgets ? ` – ${skippedWidgets} Geräte passten nicht mehr auf die Seite (im Editor ergänzen)` : '') + '.'
		};
	}
};
