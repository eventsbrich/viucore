// Webhook auslösen (Widget „Flow starten“). Tablets nur für Webhooks, die auf ihren Seiten liegen.
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { fireWebhook } from '#lib/server/automation.ts';
import { deviceWidgets } from '#lib/server/devices.ts';

export const POST: RequestHandler = async ({ request, locals }) => {
	const b = (await request.json().catch(() => ({}))) as { id?: string; label?: string; value?: string };
	const id = String(b.id ?? '');
	if (!id) error(400, 'id fehlt');
	if (!locals.user) {
		if (locals.device?.config.readOnly) error(403, 'Dieses Tablet darf nur anzeigen');
		if (!deviceWidgets(locals.device, 'flow').some((p) => p.hook === id)) error(403, 'Für dieses Tablet nicht freigegeben');
	}
	const who = locals.user ? { user: locals.user.name } : { tablet: locals.device?.name ?? locals.device?.id };
	try {
		return json(await fireWebhook(id, { trigger: 'widget', label: b.label ?? '', value: b.value ?? '', ...who }));
	} catch (e) {
		error(404, (e as Error).message);
	}
};
