import type { PageServerLoad } from './$types';
import { httpsStatus } from '#lib/server/https.ts';

export const load: PageServerLoad = ({ url }) => {
	const st = httpsStatus();
	return {
		ca: st.ca ? { name: st.ca.subjekt.split('\n').find((z) => z.startsWith('CN='))?.slice(3) ?? 'ViuCore CA', fingerabdruck: st.ca.fingerabdruck, bis: st.ca.bis } : null,
		an: st.an,
		test: st.an ? `https://${st.namen.includes(url.hostname.toLowerCase()) ? url.hostname : (st.namen[0] ?? url.hostname)}:${st.port}/` : null,
		https: url.protocol === 'https:'
	};
};
