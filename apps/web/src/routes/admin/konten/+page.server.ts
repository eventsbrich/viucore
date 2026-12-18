import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getKonten, hatGoogleSecret, kontenStatus, saveKonten } from '#lib/server/konten.ts';

export const load: PageServerLoad = () => ({ cfg: getKonten(), status: kontenStatus(), googleSecret: hatGoogleSecret() });

export const actions: Actions = {
	speichern: async ({ request }) => {
		const { konto, clientId, mandant, secret } = JSON.parse(String((await request.formData()).get('json'))) as { konto: string; clientId?: string; mandant?: string; secret?: string };
		try {
			if (konto === 'google') saveKonten({ google: { clientId } }, secret ? String(secret) : undefined);
			else saveKonten({ microsoft: { clientId, mandant } });
			return { ok: 'Gespeichert.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	}
};
