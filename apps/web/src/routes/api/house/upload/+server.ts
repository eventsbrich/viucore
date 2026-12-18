// Bild hochladen (Rohdaten, Content-Type = Bildtyp) → Dateiname
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { saveImage } from '#lib/server/house.ts';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const name = saveImage(Buffer.from(await request.arrayBuffer()), request.headers.get('content-type') ?? '');
		return json({ file: name, url: `/api/house/file/${name}` });
	} catch (e) {
		error(400, (e as Error).message);
	}
};
