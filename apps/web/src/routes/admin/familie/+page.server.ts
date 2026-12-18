import type { Actions, PageServerLoad } from './$types';
import { getFamilie, resetStars, saveSetup } from '#lib/server/familie.ts';
import { echoListe } from '#lib/server/alexa.ts';
import { listDevices } from '#lib/server/devices.ts';

// Echos für die Wecker-Zuordnung (ohne HA-Verbindung bzw. ohne Alexa: leere Liste)
export const load: PageServerLoad = async () => ({ familie: getFamilie(), echos: await echoListe().catch(() => []), tablets: listDevices().filter((d) => d.status === 'active').map((d) => ({ id: d.id, name: d.name })) });

const json = async (request: Request) => JSON.parse(String((await request.formData()).get('json')));

export const actions: Actions = {
	save: async ({ request }) => {
		saveSetup(await json(request));
		return { ok: 'Familien-Board gespeichert.' };
	},
	reset: async () => {
		resetStars();
		return { ok: 'Sterne zurückgesetzt – ab jetzt wird neu gezählt.' };
	}
};
