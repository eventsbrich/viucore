// Produktfoto ausliefern (auch an gekoppelte Tablets)
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readPhoto } from '#lib/server/photos.ts';

export const GET: RequestHandler = async ({ params }) => {
	const img = readPhoto(params.name);
	if (!img) error(404, 'Bild nicht gefunden');
	const headers: Record<string, string> = { 'Content-Type': img.type, 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' };
	// SVG direkt geöffnet: keine Skripte, keine Nachladungen (zusätzlich zur Prüfung beim Hochladen)
	if (img.type === 'image/svg+xml') headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";
	return new Response(new Uint8Array(img.buf), { headers });
};
