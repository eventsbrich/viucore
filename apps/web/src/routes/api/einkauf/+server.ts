// Einkaufszettel lesen und abgleichen. Geräte nur, wenn auf ihren Seiten das Einkaufszettel-Widget liegt.
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deviceWidgets } from '#lib/server/devices.ts';
import { getEinkauf, mergeEinkauf } from '#lib/server/einkauf.ts';

function erlaubt(locals: App.Locals) {
	if (!locals.user && !deviceWidgets(locals.device, 'einkaufszettel').length) error(403, 'Für dieses Gerät nicht freigegeben');
}
export const GET: RequestHandler = async ({ locals }) => {
	erlaubt(locals);
	return json(getEinkauf());
};
export const POST: RequestHandler = async ({ locals, request }) => {
	erlaubt(locals);
	return json(mergeEinkauf(await request.json().catch(() => null)));
};
