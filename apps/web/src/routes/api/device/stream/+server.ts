// Befehlskanal zum Tablet (Server-Sent Events): gekoppelt, neue Einstellungen, neu laden, erkennen
import type { RequestHandler } from './$types';
import { connectDevice, touchDevice, deviceStamp } from '#lib/server/devices.ts';
import { viucoreVersion } from '#lib/server/version.ts';

export const GET: RequestHandler = ({ locals, request }) => {
	const d = locals.device;
	if (!d) return new Response('Kein Tablet', { status: 401 });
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
			// Version + Fingerabdruck: nach Server-Update oder geänderten Einstellungen lädt das Tablet selbst neu
			send('hello', { status: d.status, version: viucoreVersion(), stamp: d.status === 'active' ? deviceStamp(d) : '' });
			const off = connectDevice(d.id, (cmd) => send('cmd', cmd));
			touchDevice(d.id);
			const ping = setInterval(() => {
				send('ping', {});
				touchDevice(d.id);
			}, 25_000);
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
