// CA-Zertifikat dieser Installation (öffentlich, ohne Schlüssel) – DER-kodiert, das verstehen Windows, macOS, iOS, Android und Firefox
import { error } from '@sveltejs/kit';
import { X509Certificate } from 'node:crypto';
import type { RequestHandler } from './$types';
import { caZertifikat, hatCa } from '#lib/server/https.ts';

export const GET: RequestHandler = () => {
	if (!hatCa()) error(404, 'HTTPS ist auf dieser ViuCore noch nicht eingerichtet.');
	const der = new X509Certificate(caZertifikat()).raw;
	return new Response(new Uint8Array(der), {
		headers: { 'content-type': 'application/x-x509-ca-cert', 'content-disposition': 'attachment; filename="viucore-ca.crt"', 'cache-control': 'no-cache' }
	});
};
