// Mikrofon-Audio vom Tablet (roh, 16 kHz / 16 bit / mono) – nur gekoppelte Tablets mit eingeschalteter Sprachsteuerung
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { feed } from '#lib/server/sprache.ts';

export const POST: RequestHandler = async ({ locals, request }) => {
	const d = locals.device;
	if (!d || d.status !== 'active') error(403, 'Nur für gekoppelte Tablets');
	if (!d.config.voice) error(403, 'Sprachsteuerung ist für dieses Tablet aus');
	const buf = new Uint8Array(await request.arrayBuffer());
	if (buf.length > 64_000) error(413, 'Zu groß');
	return json(feed(d.id, buf));
};
