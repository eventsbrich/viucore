import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { aktiviere, ausVorlage, deletePlan, getSpeicher, kopiere, savePlan } from '#lib/server/glutwerk.ts';

export const load: PageServerLoad = async () => getSpeicher();

const tu = (fn: (d: unknown) => { ok: string; id?: string }) => async ({ request }: { request: Request }) => {
	try {
		return fn(JSON.parse(String((await request.formData()).get('json'))));
	} catch (e) {
		return fail(400, { error: (e as Error).message });
	}
};

export const actions: Actions = {
	save: tu((d) => ({ id: savePlan(d as object).id, ok: 'Plan gespeichert.' })),
	vorlage: tu(() => ({ id: ausVorlage().id, ok: 'Vorlage angelegt. Bitte noch das Datum eintragen.' })),
	kopie: tu((id) => ({ id: kopiere(String(id), '(2)').id, ok: 'Plan kopiert. Bitte noch das Datum eintragen.' })),
	del: tu((id) => (deletePlan(String(id)), { ok: 'Plan gelöscht.' })),
	aktiv: tu((id) => (aktiviere(String(id)), { ok: id ? 'Der Plan läuft jetzt auf den Tablets.' : 'Der Plan ist von den Tablets genommen.' }))
};
