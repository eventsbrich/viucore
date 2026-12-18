// Lokal gespeicherte Schriften (ohne Anmeldung, Tablets und Login-Seite brauchen sie auch)
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { fontFile } from '#lib/server/design.ts';

export const GET: RequestHandler = ({ params }) => {
	const f = fontFile(params.path);
	if (!f) error(404, 'Schrift nicht gefunden');
	return new Response(new Uint8Array(f.body), {
		headers: { 'Content-Type': f.type, 'Cache-Control': 'public, max-age=31536000, immutable' }
	});
};
