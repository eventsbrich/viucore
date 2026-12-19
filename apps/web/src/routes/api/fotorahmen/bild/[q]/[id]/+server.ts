// Bild aus Synology, Google Fotos oder OneDrive über ViuCore (Zugangsdaten bleiben im Server)
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { quelleImage, type Quelle } from '#lib/server/fotoquellen.ts';

export const GET: RequestHandler = async ({ params, locals, url }) => {
	if (!locals.user && !(locals.device && locals.device.status === 'active')) error(403, 'Nicht angemeldet');
	if (!['synology', 'google', 'onedrive'].includes(params.q)) error(404, 'Unbekannte Quelle');
	try {
		const r = await quelleImage(params.q as Quelle, params.id, url.searchParams.has('klein'));
		if (!r) error(404, 'Bild nicht gefunden');
		return r;
	} catch (e) {
		if ((e as { status?: number }).status) throw e;
		error(502, (e as Error).message);
	}
};
