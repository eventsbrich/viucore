// Hochgeladenes Bild (Luftbild als Unterlage im Plan und im 3D-Modell)
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readImage } from '#lib/server/house.ts';

export const GET: RequestHandler = async ({ params }) => {
	const img = readImage(params.name);
	if (!img) error(404, 'Bild nicht gefunden');
	return new Response(new Uint8Array(img.buf), { headers: { 'Content-Type': img.type, 'Cache-Control': 'private, max-age=31536000, immutable' } });
};
