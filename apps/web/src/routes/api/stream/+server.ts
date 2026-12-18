// Live-Zustände per Server-Sent Events: /api/stream?e=light.a,sensor.b
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { deviceEntities } from '#lib/server/devices.ts';

export const GET: RequestHandler = ({ url, request, locals }) => {
	let ids = new Set((url.searchParams.get('e') ?? '').split(',').filter(Boolean));
	if (!locals.user) {
		// Tablets bekommen nur die Entitäten ihrer eigenen Seiten
		const allowed = deviceEntities(locals.device);
		ids = new Set([...ids].filter((id) => allowed.has(id)));
	}
	const enc = new TextEncoder();
	let cleanup = () => {};

	const stream = new ReadableStream({
		start(controller) {
			const send = (event: string, data: unknown) => {
				try {
					controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
				} catch {
					cleanup();
				}
			};
			send('snapshot', ha.pick([...ids]));
			send('status', { ha: ha.status });
			const off = ha.subscribe((s) => {
				if (ids.has(s.entity_id)) send('state', s);
			});
			const ping = setInterval(() => send('status', { ha: ha.status }), 25_000);
			cleanup = () => {
				off();
				clearInterval(ping);
			};
			request.signal.addEventListener('abort', () => {
				cleanup();
				try {
					controller.close();
				} catch {}
			});
		},
		cancel() {
			cleanup();
		}
	});

	return new Response(stream, {
		headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' }
	});
};
