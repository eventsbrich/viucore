import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { addFotos, getImmich, hasImmichKey, immichAlbums, listFotos, removeFoto, saveImmich } from '#lib/server/fotorahmen.ts';
import { getQuellen, hasSynologyPass, quelleIds, saveQuellen, synologyAlbums, type Quelle } from '#lib/server/fotoquellen.ts';
import { apiConnected, disconnectApi, getApi, googleApiIds, googlePickPoll, googlePickStart, hasGoogleSecret, onedriveBrowse, pickStatus, pollLogin, saveApi, startLogin, type Anbieter } from '#lib/server/fotoapi.ts';
import { qrSvg } from '#lib/server/qr.ts';
import { getKonten } from '#lib/server/konten.ts';
import { getFotoKi, kiAufgaben, notizenAnzahl, notizenDetails, notizenLoeschen, notizenStatus, notizNeu, notizSetzen, saveFotoKi } from '#lib/server/fotonotizen.ts';

export const load: PageServerLoad = async ({ locals }) => {
	const im = getImmich();
	let albums: { id: string; name: string; count: number }[] = [];
	let immichError = '';
	if (im.url && hasImmichKey()) {
		try {
			albums = await immichAlbums();
		} catch (e) {
			immichError = (e as Error).message;
		}
	}
	const quellen = getQuellen();
	let synoAlbums: { id: string; name: string; count: number }[] = [];
	let synoError = '';
	if (quellen.synology.url && quellen.synology.user && hasSynologyPass()) {
		try {
			synoAlbums = await synologyAlbums();
		} catch (e) {
			synoError = (e as Error).message;
		}
	}
	return { fotos: listFotos().slice().reverse(), immich: im, hasKey: hasImmichKey(), albums, immichError, admin: locals.user?.role === 'admin', quellen, hasSynoPass: hasSynologyPass(), synoAlbums, synoError, api: getApi(), apiOn: { onedrive: apiConnected('onedrive'), google: apiConnected('google') }, hasGoogleSecret: hasGoogleSecret(), pick: pickStatus(), googleCount: googleApiIds().length, msKonto: getKonten().microsoft.name.replace(/^verbunden$/, ''), fotoKi: getFotoKi(), kiAufgaben: kiAufgaben(), notizen: { anzahl: notizenAnzahl(), ...notizenStatus() } };
};

const json = async (request: Request) => JSON.parse(String((await request.formData()).get('json')));
const anbieter = (x: unknown): Anbieter => (x === 'google' ? 'google' : 'onedrive');

export const actions: Actions = {
	add: async ({ request }) => {
		const n = addFotos((await json(request)) as string[]);
		return { ok: `Fotos gespeichert – ${n} im Album.` };
	},
	del: async ({ request }) => {
		removeFoto(String(await json(request)));
		return { ok: 'Foto gelöscht.' };
	},
	// Synology / Google Fotos / OneDrive speichern (nur Admins – Zugangsdaten)
	quellen: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins können Fotoquellen einrichten.' });
		const { quellen, synoPass } = await json(request);
		try {
			saveQuellen(quellen, synoPass ? String(synoPass) : undefined);
			return { ok: 'Fotoquellen gespeichert.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	// Quelle ausprobieren: wie viele Bilder werden gefunden?
	pruefen: async ({ request }) => {
		const q = String(await json(request)) as Quelle;
		if (!['synology', 'google', 'onedrive'].includes(q)) return fail(400, { error: 'Unbekannte Quelle' });
		try {
			const n = (await quelleIds(q, true)).length;
			return n ? { ok: `${n} Fotos gefunden.` } : fail(400, { error: 'Keine Fotos gefunden.' });
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	// ---------- OneDrive / Google per Anmeldung (nur Admins) ----------
	apiSave: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins.' });
		const { a, cfg, secret } = await json(request);
		try {
			saveApi({ [a === 'google' ? 'google' : 'onedrive']: cfg }, secret === undefined ? undefined : String(secret));
			// wer hier speichert, will diesen Weg nutzen
			saveQuellen({ [a === 'google' ? 'google' : 'onedrive']: { modus: 'api' } });
			return { ok: 'Gespeichert.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	apiLogin: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins.' });
		try {
			return await startLogin(anbieter(await json(request)));
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	apiPoll: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins.' });
		return { result: await pollLogin(anbieter(await json(request))).catch((e) => (e as Error).message) };
	},
	apiOff: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins.' });
		try {
			disconnectApi(anbieter(await json(request)));
			return { ok: 'Getrennt.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	odBrowse: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins.' });
		try {
			return { browse: await onedriveBrowse(String((await json(request)) ?? '')) };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	gPick: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins.' });
		try {
			const url = await googlePickStart((await json(request)) === 'dazu' ? 'dazu' : 'neu');
			return { url, qr: qrSvg(url, 'Google-Fotos-Auswahl') };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	gPoll: async ({ locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins.' });
		try {
			return { status: await googlePickPoll() };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	// Notizen zu Fotos per KI (nur Admins)
	fotoKi: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins.' });
		try {
			saveFotoKi(await json(request));
			return { ok: 'Gespeichert. Neue Fotos bekommen ihre Notiz beim nächsten Abruf durch den Fotorahmen.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	// einzelne Notizen ansehen / ändern / neu schreiben lassen
	notizDetails: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins.' });
		const urls = ((await json(request)) as unknown[]).map(String).slice(0, 2000);
		return { details: notizenDetails(urls) };
	},
	notizSetzen: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins.' });
		const { url, text } = await json(request);
		try {
			notizSetzen(String(url), String(text ?? ''));
			return { ok: 'Notiz gespeichert.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	notizNeu: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins.' });
		try {
			notizNeu(String(await json(request)));
			return { ok: 'Die KI schreibt die Notiz neu.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	notizenNeu: async ({ locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins.' });
		notizenLoeschen();
		return { ok: 'Notizen gelöscht – sie werden neu erzeugt.' };
	},
	// Immich-Zugang nur für Admins (der Schlüssel öffnet die ganze Fotosammlung)
	immich: async ({ request, locals }) => {
		if (locals.user?.role !== 'admin') return fail(403, { error: 'Nur Admins können Immich einrichten.' });
		const { url, album, key } = await json(request);
		try {
			saveImmich({ url, album }, key ? String(key) : undefined);
			return { ok: 'Immich gespeichert.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	}
};
