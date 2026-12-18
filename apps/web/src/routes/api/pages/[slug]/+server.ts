// Seite speichern (Editor)
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPage, savePage } from '#lib/server/db.ts';
import type { PageLayout } from '#lib/types.ts';
import { notifyPage } from '#lib/server/devices.ts';

export const PUT: RequestHandler = async ({ params, request }) => {
	const row = getPage(params.slug);
	if (!row) error(404, 'Seite nicht gefunden');
	const b = (await request.json()) as { title?: string; layout?: PageLayout };
	const layout = b.layout;
	if (!layout || layout.version !== 1 || !Array.isArray(layout.widgets) || !layout.canvas) error(400, 'Ungültiges Layout');
	for (const w of layout.widgets) {
		if (typeof w.id !== 'string' || typeof w.type !== 'string' || [w.x, w.y, w.w, w.h].some((n) => typeof n !== 'number')) {
			error(400, 'Ungültiges Widget im Layout');
		}
	}
	const title = (b.title ?? row.title).trim().slice(0, 60) || row.title;
	savePage({ slug: row.slug, title, device: row.device, layout, sort: row.sort });
	notifyPage(row.slug); // Tablets mit dieser Seite zeigen die Änderung sofort
	return json({ ok: true });
};
