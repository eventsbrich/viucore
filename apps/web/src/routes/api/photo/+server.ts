// Produktfoto hochladen (Rohdaten, Content-Type = Bildtyp) → URL
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { savePhoto } from '#lib/server/photos.ts';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const name = savePhoto(Buffer.from(await request.arrayBuffer()), request.headers.get('content-type') ?? '');
		return json({ url: `/api/photo/${name}` });
	} catch (e) {
		error(400, (e as Error).message);
	}
};
