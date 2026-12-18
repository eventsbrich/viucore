import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getAnsicht, getUnifi, hasUnifiKey, saveAnsicht, saveUnifi, unifiTest } from '#lib/server/unifi.ts';

export const load: PageServerLoad = async () => ({ unifi: getUnifi(), hasKey: hasUnifiKey(), ansicht: getAnsicht() });

const json = async (request: Request) => JSON.parse(String((await request.formData()).get('json')));

export const actions: Actions = {
	verbindung: async ({ request }) => {
		const { url, site, key } = await json(request);
		try {
			saveUnifi({ url: String(url ?? ''), site: String(site ?? '') }, key ? String(key) : undefined);
			if (!url) return { ok: 'Gespeichert – ohne Adresse zeigt das Widget ein Beispielnetz.' };
			return { ok: await unifiTest() };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	loeschen: async () => {
		saveUnifi({ url: getUnifi().url, site: getUnifi().site }, '');
		return { ok: 'API-Schlüssel gelöscht.' };
	},
	testen: async () => {
		try {
			return { ok: await unifiTest() };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	ansicht: async ({ request }) => {
		saveAnsicht(await json(request));
		return { ok: 'Darstellung gespeichert.' };
	}
};
