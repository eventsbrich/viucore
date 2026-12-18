// Öffentliche Schnittstelle für Node-RED, n8n, Skripte (Bearer-Token aus Verwaltung → Automationen)
//   GET  /api/v1/tablets                         → Tablets mit Status
//   GET  /api/v1/pages                           → Seiten
//   POST /api/v1/tablets/<id|all>/message        { "text": "…", "seconds": 10 }
//   POST /api/v1/tablets/<id|all>/show           { "page": "<slug>" }
//   POST /api/v1/tablets/<id|all>/reload
//   POST /api/v1/tablets/<id|all>/screen         { "on": true }
//   POST /api/v1/webhooks/<id>                   (Webhook testen/auslösen)
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkApiToken, fireWebhook } from '#lib/server/automation.ts';
import { listDevices, sendToDevice, isOnline, getShowing, type DeviceCommand } from '#lib/server/devices.ts';
import { listPages, getPage } from '#lib/server/db.ts';

function auth(request: Request) {
	if (!checkApiToken(request.headers.get('authorization'))) error(401, 'Token fehlt oder ist ungültig (Verwaltung → Automationen)');
}

export const GET: RequestHandler = async ({ request, params }) => {
	auth(request);
	const p = params.path.split('/');
	if (p[0] === 'tablets' && p.length === 1)
		return json(
			listDevices()
				.filter((d) => d.status === 'active')
				.map((d) => ({ id: d.id, name: d.name, online: isOnline(d.id), page: getShowing(d.id)?.page ?? null }))
		);
	if (p[0] === 'pages' && p.length === 1) return json(listPages().map((x) => ({ slug: x.slug, title: x.title })));
	error(404, 'Unbekannter Pfad');
};

export const POST: RequestHandler = async ({ request, params }) => {
	auth(request);
	const p = params.path.split('/');
	const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
	if (p[0] === 'webhooks' && p[1]) return json(await fireWebhook(p[1], { trigger: 'api' }).catch((e) => error(404, (e as Error).message)));
	if (p[0] !== 'tablets' || p.length !== 3) error(404, 'Unbekannter Pfad');
	const targets = listDevices().filter((d) => d.status === 'active' && (p[1] === 'all' || d.id === p[1] || d.name.toLowerCase() === decodeURIComponent(p[1]).toLowerCase()));
	if (!targets.length) error(404, 'Tablet nicht gefunden');
	let cmd: DeviceCommand;
	switch (p[2]) {
		case 'message': {
			const text = String(body.text ?? '').trim().slice(0, 300);
			if (!text) error(400, '„text“ fehlt');
			cmd = { type: 'message', text, seconds: Math.min(600, Math.max(2, Number(body.seconds) || 10)) };
			break;
		}
		case 'show': {
			const page = String(body.page ?? '');
			if (!getPage(page)) error(404, 'Seite nicht gefunden');
			cmd = { type: 'show', page };
			break;
		}
		case 'reload':
			cmd = { type: 'reload' };
			break;
		case 'screen':
			cmd = { type: 'screen', on: body.on !== false };
			break;
		default:
			error(404, 'Unbekannte Aktion');
	}
	for (const d of targets) sendToDevice(d.id, cmd);
	return json({ ok: true, tablets: targets.map((d) => ({ id: d.id, name: d.name, online: isOnline(d.id) })) });
};
