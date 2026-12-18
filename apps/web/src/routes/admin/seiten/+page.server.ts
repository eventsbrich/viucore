import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { db, deletePage, getPage, listPages, savePage, setStartPage, uniqueSlug } from '#lib/server/db.ts';
import { notifyPage, listDevices } from '#lib/server/devices.ts';
import { getScreen, listScreens, screenName, validSize } from '#lib/server/screens.ts';
import { ago } from '#lib/server/status.ts';
import type { PageLayout } from '#lib/types.ts';
import { geraetKlasse } from '#lib/geraet.ts';
import { handyLayout } from '#lib/server/handy.ts';
import { multimediaLayout } from '#lib/server/starter.ts';
import { ha } from '#lib/server/ha.ts';

export const load: PageServerLoad = async () => {
	const updated = new Map((db.prepare('SELECT slug, updated FROM pages').all() as { slug: string; updated: number }[]).map((r) => [r.slug, r.updated]));
	const devices = listDevices().filter((d) => d.status === 'active');
	return {
		pages: listPages().map((p, i) => {
			const l = JSON.parse(p.layout) as PageLayout;
			const usedBy = devices.filter((d) => d.config.page === p.slug || d.config.pages.includes(p.slug) || d.config.saver === p.slug).map((d) => d.name);
			return {
				slug: p.slug,
				title: p.title,
				start: i === 0,
				w: l.canvas.w,
				h: l.canvas.h,
				screen: screenName(l.canvas.w, l.canvas.h),
				klasse: geraetKlasse(l.canvas),
				widgets: l.widgets.length,
				when: ago(updated.get(p.slug) ?? 0),
				usedBy
			};
		}),
		screens: listScreens().map((s) => ({ id: s.id, label: `${s.label} (${s.w}×${s.h})` }))
	};
};

const slugOf = async (request: Request) => String((await request.formData()).get('slug') ?? '');

export const actions: Actions = {
	create: async ({ request }) => {
		const f = await request.formData();
		const title = String(f.get('title') ?? '').trim().slice(0, 60);
		const screen = getScreen(String(f.get('screen') ?? '')) ?? listScreens()[0];
		if (!title) return fail(400, { error: 'Bitte einen Namen für die Seite eingeben.' });
		const slug = uniqueSlug(title);
		const layout: PageLayout =
			f.get('vorlage') === 'multimedia'
				? multimediaLayout([...ha.states.values()], { w: screen.w, h: screen.h })
				: { version: 1, canvas: { w: screen.w, h: screen.h }, background: { type: 'sky' }, widgets: [] };
		savePage({ slug, title, device: screen.id, layout, sort: listPages().length });
		redirect(303, `/edit/${slug}`);
	},

	// Handy-Version einer Seite (oder aller Tablet-/Bildschirm-Seiten ohne Handy-Version)
	handy: async ({ request }) => {
		const f = await request.formData();
		const ziel = getScreen(String(f.get('screen') ?? 'handy-s26')) ?? getScreen('handy-s26')!;
		const alle = f.get('alle') === 'ja';
		const pages = listPages();
		const titel = new Set(pages.map((p) => p.title));
		const quellen = alle ? pages.filter((p) => geraetKlasse((JSON.parse(p.layout) as PageLayout).canvas) !== 'handy') : pages.filter((p) => p.slug === String(f.get('slug') ?? ''));
		if (!quellen.length) return fail(404, { error: 'Seite nicht gefunden.' });
		let n = 0;
		let sort = pages.length;
		for (const q of quellen) {
			const title = `${q.title} · Handy`.slice(0, 60);
			if (titel.has(title)) continue;
			savePage({ slug: uniqueSlug(title), title, device: ziel.id, layout: handyLayout(JSON.parse(q.layout) as PageLayout, ziel), sort: sort++ });
			titel.add(title);
			n++;
		}
		return { ok: n ? `${n} Handy-Seite${n === 1 ? '' : 'n'} angelegt (${ziel.label}, ${ziel.w}×${ziel.h}). Feinschliff im Editor.` : 'Für diese Seiten gibt es schon Handy-Versionen.' };
	},

	duplicate: async ({ request }) => {
		const row = getPage(await slugOf(request));
		if (!row) return fail(404, { error: 'Seite nicht gefunden.' });
		const title = `${row.title} (Kopie)`.slice(0, 60);
		const layout = JSON.parse(row.layout) as PageLayout;
		// neue Widget-IDs, damit Kopie und Original unabhängig sind
		layout.widgets = layout.widgets.map((w) => ({ ...w, id: crypto.randomUUID().slice(0, 8) }));
		savePage({ slug: uniqueSlug(title), title, device: row.device, layout, sort: listPages().length });
		return { ok: `„${title}“ angelegt.` };
	},

	format: async ({ request }) => {
		const f = await request.formData();
		const row = getPage(String(f.get('slug') ?? ''));
		if (!row) return fail(404, { error: 'Seite nicht gefunden.' });
		const screen = getScreen(String(f.get('screen') ?? ''));
		if (!screen || !validSize(screen.w, screen.h)) return fail(400, { error: 'Bitte eine Bildschirmgröße wählen.' });
		const layout = JSON.parse(row.layout) as PageLayout;
		if (f.get('scale') === 'ja') {
			const sx = screen.w / layout.canvas.w;
			const sy = screen.h / layout.canvas.h;
			layout.widgets = layout.widgets.map((w) => ({
				...w,
				x: Math.round(w.x * sx),
				y: Math.round(w.y * sy),
				w: Math.max(40, Math.round(w.w * sx)),
				h: Math.max(40, Math.round(w.h * sy))
			}));
		}
		layout.canvas = { w: screen.w, h: screen.h };
		savePage({ slug: row.slug, title: row.title, device: screen.id, layout, sort: row.sort });
		notifyPage(row.slug);
		return { ok: `„${row.title}“ hat jetzt ${screen.w}×${screen.h}.` };
	},

	remove: async ({ request }) => {
		const slug = await slugOf(request);
		if (listPages().length <= 1) return fail(400, { error: 'Die letzte Seite kann nicht gelöscht werden.' });
		deletePage(slug);
		notifyPage(slug); // Tablets mit dieser Seite wechseln auf ihre Ersatzseite
		return { ok: 'Seite gelöscht.' };
	},

	start: async ({ request }) => {
		const slug = await slugOf(request);
		if (getPage(slug)) setStartPage(slug);
		return { ok: 'Startseite geändert.' };
	}
};
