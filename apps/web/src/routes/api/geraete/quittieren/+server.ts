// Gerätestatus: „fertig“ per Tipp zurücksetzen (angemeldete Nutzer und Tablets mit dem Widget „Gerätestatus“)
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deviceWidgets } from '#lib/server/devices.ts';
import { quittieren } from '#lib/server/geraete.ts';

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user && deviceWidgets(locals.device, 'geraete').length === 0) error(403, 'Für dieses Tablet nicht freigegeben');
	const { id } = await request.json();
	return json({ ok: quittieren(String(id ?? '')) });
};
