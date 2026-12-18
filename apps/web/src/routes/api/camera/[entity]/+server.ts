// Kamerabild über den Server holen (der HA-Zugang bleibt im Server)
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { mayUse } from '#lib/server/devices.ts';
import { eventCameras } from '#lib/server/ereignisse.ts';

export const GET: RequestHandler = async ({ params, locals }) => {
	if (!/^camera\.[a-z0-9_]+$/.test(params.entity)) error(400, 'Keine Kamera-Entität');
	if (!mayUse(locals, params.entity) && !eventCameras(locals.device?.id).has(params.entity)) error(403, 'Für dieses Tablet nicht freigegeben');
	try {
		const r = await ha.cameraImage(params.entity);
		if (!r.ok) error(r.status === 404 ? 404 : 502, `Kamera liefert kein Bild (${r.status})`);
		return new Response(r.body, {
			headers: { 'Content-Type': r.headers.get('content-type') ?? 'image/jpeg', 'Cache-Control': 'no-store' }
		});
	} catch (e) {
		if ((e as { status?: number }).status) throw e;
		error(502, (e as Error).message);
	}
};
