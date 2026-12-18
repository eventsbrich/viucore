import type { PageServerLoad } from './$types';
import { appInfo } from '#lib/server/appdist.ts';

export const load: PageServerLoad = async ({ url }) => ({ app: appInfo(), origin: url.origin });
