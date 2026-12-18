import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { addScreen, listScreens, removeScreen, validSize } from '#lib/server/screens.ts';
import { listPages } from '#lib/server/db.ts';
import { installStatus } from '#lib/server/status.ts';
import type { PageLayout } from '#lib/types.ts';

export const load: PageServerLoad = async ({ locals }) => {
	const pages = listPages().map((p) => ({ title: p.title, ...(JSON.parse(p.layout) as PageLayout).canvas }));
	const screens = listScreens();
	return {
		screens: screens.map((s) => ({ ...s, pages: pages.filter((p) => p.w === s.w && p.h === s.h).map((p) => p.title) })),
		// Von gekoppelten Tablets gemeldete Größen (nur Admins sehen Tablets)
		reported:
			locals.user?.role === 'admin'
				? installStatus()
						.tablets.filter((t) => t.w && t.h)
						.map((t) => ({ name: t.name, w: t.w, h: t.h, known: screens.some((s) => s.w === t.w && s.h === t.h) }))
				: []
	};
};

export const actions: Actions = {
	add: async ({ request }) => {
		const f = await request.formData();
		const label = String(f.get('label') ?? '').trim();
		const w = Number(f.get('w'));
		const h = Number(f.get('h'));
		if (!label) return fail(400, { error: 'Bitte einen Namen eingeben.' });
		if (!validSize(w, h)) return fail(400, { error: 'Breite und Höhe: ganze Zahlen zwischen 240 und 7680 × 4320.' });
		addScreen(label, w, h);
		return { ok: `„${label}“ (${w}×${h}) gespeichert.` };
	},
	remove: async ({ request }) => {
		removeScreen(String((await request.formData()).get('id') ?? ''));
		return { ok: 'Größe entfernt.' };
	}
};
