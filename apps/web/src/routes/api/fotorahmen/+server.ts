// Bilderliste für das Fotorahmen-Widget (angemeldete Nutzer und gekoppelte Tablets)
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { immichAssets, listFotos } from '#lib/server/fotorahmen.ts';
import { quelleIds, type Quelle } from '#lib/server/fotoquellen.ts';

export const GET: RequestHandler = async ({ url, locals }) => {
	if (!locals.user && !(locals.device && locals.device.status === 'active')) error(403, 'Nicht angemeldet');
	const q = url.searchParams.get('quelle') ?? '';
	if (q === 'synology' || q === 'google' || q === 'onedrive') return json({ items: (await quelleIds(q as Quelle)).map((id) => `/api/fotorahmen/bild/${q}/${encodeURIComponent(id)}`) });
	if (url.searchParams.get('quelle') === 'immich') return json({ items: (await immichAssets()).map((id) => `/api/fotorahmen/immich/${id}`) });
	return json({ items: listFotos().map((f) => `/api/photo/${f.name}`) });
};
