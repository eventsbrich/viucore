// Bilder aus Home Assistant (entity_picture: Cover, Profilbilder) über den Server holen
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { mayUse } from '#lib/server/devices.ts';
import { eventCameras } from '#lib/server/ereignisse.ts';

const ALLOWED = /^\/api\/(media_player_proxy|image\/serve|image_proxy|camera_proxy)\//;

// Bilder, die zu einer Entität gehören: Tablets nur für Entitäten ihrer Seiten (sonst ginge z. B. jede Kamera)
const PROXY = /^\/api\/(media_player_proxy|image_proxy|camera_proxy)\//;
const MIT_ENTITAET = /^\/api\/(media_player_proxy|image_proxy|camera_proxy)\/([a-z_]+\.[a-z0-9_]+)(?:[/?]|$)/;

export const GET: RequestHandler = async ({ url, locals }) => {
	const p = url.searchParams.get('p') ?? '';
	if (!ALLOWED.test(p) || p.includes('..') || p.includes('%2e') || p.includes('%2E')) error(400, 'Pfad nicht erlaubt');
	if (!locals.user) {
		const m = MIT_ENTITAET.exec(p);
		if (PROXY.test(p) && !m) error(400, 'Pfad nicht erlaubt');
		if (m) {
			const e = m[2];
			const ok = mayUse(locals, e) || (m[1] === 'camera_proxy' && eventCameras(locals.device?.id).has(e));
			if (!ok) error(403, 'Für dieses Tablet nicht freigegeben');
		}
	}
	try {
		const r = await ha.authFetch(p);
		if (!r.ok) error(r.status === 404 ? 404 : 502, `Kein Bild (${r.status})`);
		return new Response(r.body, {
			headers: { 'Content-Type': r.headers.get('content-type') ?? 'image/jpeg', 'Cache-Control': 'private, max-age=300' }
		});
	} catch (e) {
		if ((e as { status?: number }).status) throw e;
		error(502, (e as Error).message);
	}
};
