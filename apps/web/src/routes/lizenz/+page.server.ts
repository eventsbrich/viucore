import type { PageServerLoad } from './$types';
import { agplText, datenschutzHtml, fremdHtml, lizenzHtml, meldenHtml } from '#lib/server/lizenztext.ts';
import { viucoreVersion } from '#lib/server/version.ts';

export const load: PageServerLoad = ({ url }) => ({
	lizenz: lizenzHtml(),
	agpl: agplText(),
	fremd: fremdHtml(),
	melden: meldenHtml(),
	datenschutz: datenschutzHtml(),
	version: viucoreVersion(),
	tab: url.searchParams.get('tab') === 'sicherheit' ? 'melden' : url.searchParams.get('tab') === 'datenschutz' ? 'datenschutz' : url.searchParams.get('tab') === 'fremd' ? 'fremd' : 'lizenz'
});
