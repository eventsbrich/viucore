// Feedback & Wünsche: Wunschliste lesen (öffentlich, ohne Token); Senden und Abstimmen macht der Browser direkt auf
// GitHub bzw. per E-Mail – ViuCore braucht dafür keinen Zugang mehr.
import type { PageServerLoad } from './$types';
import { viucoreVersion } from '#lib/server/version.ts';
import { FEEDBACK_KINDS, FEEDBACK_MAIL, FEEDBACK_REPO, listWishes, type Wish } from '#lib/server/github.ts';

export const load: PageServerLoad = async () => {
	let wishes: Wish[] = [];
	let error = '';
	try {
		wishes = await listWishes();
	} catch (e) {
		error = (e as Error).message;
	}
	return {
		repo: FEEDBACK_REPO,
		mail: FEEDBACK_MAIL,
		version: viucoreVersion(),
		error,
		wishes,
		kinds: Object.entries(FEEDBACK_KINDS).map(([k, v]) => ({ key: k, label: v.label, desc: v.desc }))
	};
};
