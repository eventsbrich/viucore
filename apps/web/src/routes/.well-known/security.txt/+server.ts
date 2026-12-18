// security.txt nach RFC 9116 – wohin Sicherheitslücken gemeldet werden (ohne Anmeldung erreichbar)
import type { RequestHandler } from './$types';
import { SICHERHEIT_KONTAKT } from '#lib/server/lizenztext.ts';

export const GET: RequestHandler = ({ url }) => {
	const ablauf = new Date(Date.now() + 180 * 864e5).toISOString().replace(/\.\d{3}Z$/, 'Z');
	const text = [
		`Contact: mailto:${SICHERHEIT_KONTAKT}`,
		`Expires: ${ablauf}`,
		'Preferred-Languages: de, en',
		`Policy: ${url.origin}/lizenz?tab=sicherheit`,
		`Canonical: ${url.origin}/.well-known/security.txt`,
		''
	].join('\n');
	return new Response(text, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'max-age=86400' } });
};
