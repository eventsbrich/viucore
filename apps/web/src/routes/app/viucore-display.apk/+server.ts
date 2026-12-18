// Download der Tablet-App (ohne Anmeldung, damit ein neues Tablet sie holen kann)
import { error } from '@sveltejs/kit';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import type { RequestHandler } from './$types';
import { appDist } from '#lib/server/appdist.ts';

export const GET: RequestHandler = () => {
	const d = appDist();
	if (!d) error(404, 'Die Tablet-App ist auf diesem Server noch nicht vorhanden.');
	const body = Readable.toWeb(createReadStream(d.path)) as unknown as ReadableStream;
	return new Response(body, {
		headers: {
			'Content-Type': 'application/vnd.android.package-archive',
			'Content-Length': String(d.size),
			'Content-Disposition': `attachment; filename="viucore-display-${d.versionName || 'app'}.apk"`,
			'Cache-Control': 'no-cache'
		}
	});
};
