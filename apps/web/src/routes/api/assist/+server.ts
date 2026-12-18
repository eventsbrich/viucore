// Sprachassistent: Frage an Home Assistant Assist (Tablets nur mit Assist-Widget auf ihren Seiten)
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { converse } from '#lib/server/assist.ts';
import { deviceWidgets } from '#lib/server/devices.ts';
import { log } from '#lib/server/log.ts';

export const POST: RequestHandler = async ({ request, locals }) => {
	const b = (await request.json().catch(() => ({}))) as { text?: string; agent?: string; conversationId?: string };
	const text = String(b.text ?? '').trim().slice(0, 500);
	const agent = String(b.agent ?? '');
	if (!text) error(400, 'Text fehlt');
	if (agent && !/^conversation\.[a-z0-9_]+$/.test(agent) && !/^[a-z0-9_]+$/.test(agent)) error(400, 'Ungültiger Agent');
	if (!locals.user) {
		if (locals.device?.config.readOnly) error(403, 'Dieses Tablet darf nur anzeigen');
		const ws = deviceWidgets(locals.device, 'assist');
		if (!ws.length || !ws.some((p) => String(p.agent ?? '') === agent)) error(403, 'Für dieses Tablet nicht freigegeben');
	}
	try {
		const r = await converse(text, agent, String(b.conversationId ?? '').slice(0, 100));
		return json(r);
	} catch (e) {
		log.warn('assist', 'Fehler', (e as Error).message);
		error(502, (e as Error).message || 'Home Assistant antwortet nicht');
	}
};
