// Glutwerk für die Widgets (nur lesen). Tablets nur, wenn auf ihren Seiten ein Glutwerk-Widget liegt.
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deviceWidgets } from '#lib/server/devices.ts';
import { glutAnzeige } from '#lib/server/glutwerk.ts';

export const GET: RequestHandler = async ({ locals }) => {
	const d = locals.device;
	if (!locals.user && !(d && ['glutverlauf', 'glutkammer', 'glutablauf', 'glutrezept'].some((t) => deviceWidgets(d, t).length))) error(403, 'Für dieses Tablet nicht freigegeben');
	return json(glutAnzeige());
};
