import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { ha } from '#lib/server/ha.ts';
import { listGruppen, loescheGruppe, speichereGruppe } from '#lib/server/gruppen.ts';
import { GRUPPE_DOMAIN, type Gruppe } from '#lib/gruppen.ts';

export const load: PageServerLoad = async () => {
	const gruppen = listGruppen();
	const ids = [...new Set(gruppen.flatMap((g) => [...g.mitglieder, `${GRUPPE_DOMAIN}.${g.id}`]))];
	const names: Record<string, string> = {};
	const states: Record<string, string> = {};
	for (const s of ha.pick(ids)) {
		names[s.entity_id] = String(s.attributes?.friendly_name ?? s.entity_id);
		states[s.entity_id] = s.state;
	}
	return { gruppen, names, states };
};

const json = async (request: Request) => JSON.parse(String((await request.formData()).get('json')));

export const actions: Actions = {
	save: async ({ request }) => {
		try {
			const { gruppe, alteId } = (await json(request)) as { gruppe: Partial<Gruppe>; alteId?: string };
			const g = speichereGruppe(gruppe, alteId ?? '');
			return { ok: `„${g.name}“ gespeichert – im Schalter-Widget als ${GRUPPE_DOMAIN}.${g.id} wählbar.` };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	del: async ({ request }) => {
		loescheGruppe(String(await json(request)));
		return { ok: 'Gruppe gelöscht.' };
	}
};
