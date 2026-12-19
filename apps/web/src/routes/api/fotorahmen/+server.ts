// Bilderliste für das Fotorahmen-Widget (angemeldete Nutzer und gekoppelte Tablets) – mit Notizen zu den Fotos
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { immichAssets, listFotos } from '#lib/server/fotorahmen.ts';
import { quelleIds, type Quelle } from '#lib/server/fotoquellen.ts';
import { notizenAnstossen, notizenFuer } from '#lib/server/fotonotizen.ts';
import { fontInstalled, fontSlug, installFont } from '#lib/server/design.ts';

const SCHRIFT = 'Caveat';

export const GET: RequestHandler = async ({ url, locals }) => {
	if (!locals.user && !(locals.device && locals.device.status === 'active')) error(403, 'Nicht angemeldet');
	const q = url.searchParams.get('quelle') ?? '';
	let items: string[];
	let hinweis = '';
	if (q === 'synology' || q === 'google' || q === 'onedrive') {
		let ids = await quelleIds(q as Quelle);
		// leer → einmal frisch nachfragen, damit das Widget den Grund nennen kann (z. B. „bitte einen Ordner auswählen“)
		if (!ids.length) ids = await quelleIds(q as Quelle, true).catch((e) => ((hinweis = (e as Error).message), []));
		items = ids.map((id) => `/api/fotorahmen/bild/${q}/${encodeURIComponent(id)}`);
	} else if (q === 'immich') items = (await immichAssets()).map((id) => `/api/fotorahmen/immich/${id}`);
	else items = listFotos().map((f) => `/api/photo/${f.name}`);
	// neue Fotos bekommen im Hintergrund eine Notiz (falls eingeschaltet)
	notizenAnstossen(items);
	// Handschrift für Pinnwand/Fotostapel: einmalig von Google Fonts holen, danach liefert ViuCore sie selbst aus
	if (url.searchParams.get('schrift') && !fontInstalled(SCHRIFT)) installFont(SCHRIFT).catch(() => {});
	return json({ items, hinweis, notizen: notizenFuer(items), schrift: fontInstalled(SCHRIFT) ? `/fonts/${fontSlug(SCHRIFT)}/font.css` : '' });
};
