import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { listPages } from '#lib/server/db.ts';
import { geraetKlasse, istHandy } from '#lib/geraet.ts';
import type { PageLayout } from '#lib/types.ts';

// Start: erste Seite – auf dem Handy (auch als installierte App) die erste Handy-Seite, falls vorhanden
export const load: PageServerLoad = async ({ request }) => {
	const pages = listPages();
	if (!pages.length) redirect(303, '/setup');
	const handy = istHandy(request.headers.get('user-agent') ?? '') ? pages.find((p) => geraetKlasse((JSON.parse(p.layout) as PageLayout).canvas) === 'handy') : undefined;
	redirect(303, `/p/${(handy ?? pages[0]).slug}`);
};
