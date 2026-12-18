// Für die Tablet-App: Ist HTTPS an, unter welchem Port, und mit welcher CA? Die App prüft das HTTPS-Zertifikat
// damit selbst (ohne CA-Installation auf dem Tablet) und wechselt dann auf HTTPS.
// Nur für gekoppelte Tablets und nur, wenn die aufgerufene Adresse im Serverzertifikat steht.
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { caZertifikat, httpsStatus } from '#lib/server/https.ts';

export const GET: RequestHandler = ({ locals, url }) => {
	if (locals.device?.status !== 'active') error(401, 'Nur für gekoppelte Tablets');
	const st = httpsStatus();
	const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
	const an = st.an && st.dateien && !!st.server && st.server.namen.includes(host);
	return json(an ? { an: true, port: st.port, ca: caZertifikat(), fingerabdruck: st.ca?.fingerabdruck ?? '' } : { an: false }, { headers: { 'cache-control': 'no-store' } });
};
