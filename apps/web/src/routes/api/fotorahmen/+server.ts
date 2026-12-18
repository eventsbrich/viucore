// Bilderliste für das Fotorahmen-Widget (angemeldete Nutzer und gekoppelte Tablets)
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { immichAssets, listFotos } from '#lib/server/fotorahmen.ts';
import { quelleIds, type Quelle } from '#lib/server/fotoquellen.ts';

export const GET: RequestHandler = async ({ url, locals }) => {
	if (!locals.user && !(locals.device && locals.device.status === 'active')) error(403, 'Nicht angemeldet');
	const q = url.searchParams.get('quelle') ?? '';
	if (q === 'synology' || q === 'google' || q === 'onedrive') {
		let ids = await quelleIds(q as Quelle);
		let hinweis = '';
		// leer → einmal frisch nachfragen, damit das Widget den Grund nennen kann (z. B. „bitte einen Ordner auswählen“)
		if (!ids.length) ids = await quelleIds(q as Quelle, true).catch((e) => ((hinweis = (e as Error).message), []));
		return json({ items: ids.map((id) => `/api/fotorahmen/bild/${q}/${encodeURIComponent(id)}`), hinweis });
	}
	if (url.searchParams.get('quelle') === 'immich') return json({ items: (await immichAssets()).map((id) => `/api/fotorahmen/immich/${id}`) });
	return json({ items: listFotos().map((f) => `/api/photo/${f.name}`) });
};
