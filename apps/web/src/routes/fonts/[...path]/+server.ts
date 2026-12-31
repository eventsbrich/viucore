// Lokal gespeicherte Schriften (ohne Anmeldung, Tablets und Login-Seite brauchen sie auch)
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { fontFile, holeSchrift } from '#lib/server/design.ts';

export const GET: RequestHandler = async ({ params }) => {
	const f = fontFile(params.path) ?? ((await holeSchrift(params.path)) ? fontFile(params.path) : null);
	if (!f) error(404, 'Schrift nicht gefunden');
	return new Response(new Uint8Array(f.body), {
		headers: { 'Content-Type': f.type, 'Cache-Control': 'public, max-age=31536000, immutable' }
	});
};
