import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { listPages } from '#lib/server/db.ts';
import { cleanMenus, listMenus, saveMenus } from '#lib/server/menus.ts';
import { listDevices, sendToDevice } from '#lib/server/devices.ts';
import { log } from '#lib/server/log.ts';

export const load: PageServerLoad = async () => {
	const menus = listMenus();
	const devices = listDevices().filter((d) => d.status === 'active');
	return {
		menus,
		pages: listPages().map((p) => ({ slug: p.slug, title: p.title })),
		// wo wird welches Menü als Leiste benutzt?
		usedBy: Object.fromEntries(menus.map((m) => [m.id, devices.filter((d) => d.config.menu === m.id).map((d) => d.name)]))
	};
};

export const actions: Actions = {
	save: async ({ request, locals }) => {
		let raw: unknown;
		try {
			raw = JSON.parse(String((await request.formData()).get('menus') ?? '[]'));
		} catch {
			return fail(400, { error: 'Ungültige Daten.' });
		}
		try {
			const menus = cleanMenus(raw);
			saveMenus(menus);
			log.info('menue', `${menus.length} Menü(s) gespeichert von ${locals.user?.name}`);
			// Tablets laden ihre Einstellungen neu (Leiste und Menü-Widgets)
			for (const d of listDevices()) if (d.status === 'active') sendToDevice(d.id, { type: 'config' });
			return { ok: 'Gespeichert – Tablets übernehmen es sofort.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	}
};
