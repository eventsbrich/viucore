import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { ha } from '#lib/server/ha.ts';
import { erfassen, listSzenen, loescheSzene, metaVon, speichereSzene } from '#lib/server/szenen.ts';
import { SZENE_DOMAIN, type Szene } from '#lib/szenen.ts';

export const load: PageServerLoad = async () => {
	const szenen = listSzenen();
	const meta: Record<string, ReturnType<typeof metaVon>> = {};
	for (const id of new Set(szenen.flatMap((s) => s.schritte.map((x) => x.entity)))) meta[id] = metaVon(id);
	const aktiv: Record<string, boolean> = {};
	for (const s of szenen) aktiv[s.id] = ha.states.get(`${SZENE_DOMAIN}.${s.id}`)?.state === 'on';
	return { szenen, meta, aktiv };
};

const json = async (request: Request) => JSON.parse(String((await request.formData()).get('json')));

export const actions: Actions = {
	save: async ({ request }) => {
		try {
			const { szene, alteId } = (await json(request)) as { szene: Partial<Szene>; alteId?: string };
			const s = speichereSzene(szene, alteId ?? '');
			return { ok: `„${s.name}“ gespeichert – im Widget „Szene / Skript“ als ${SZENE_DOMAIN}.${s.id} wählbar.` };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	del: async ({ request }) => {
		loescheSzene(String(await json(request)));
		return { ok: 'Szene gelöscht.' };
	},
	// Jetzigen Zustand der Geräte holen (schaltet nichts)
	erfassen: async ({ request }) => {
		const ids = ((await json(request)) as unknown[]).map(String).slice(0, 40);
		return erfassen(ids);
	},
	// Von Hand in der Verwaltung: Szene auslösen bzw. zurücknehmen
	schalten: async ({ request }) => {
		const { id, an } = (await json(request)) as { id: string; an: boolean };
		try {
			await ha.callService(SZENE_DOMAIN, an ? 'turn_on' : 'turn_off', {}, { entity_id: `${SZENE_DOMAIN}.${String(id)}` });
			return { ok: an ? 'Szene ausgelöst.' : 'Szene zurückgenommen.' };
		} catch (e) {
			return fail(502, { error: (e as Error).message });
		}
	}
};
