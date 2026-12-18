import type { PageServerLoad } from './$types';
import { db } from '#lib/server/db.ts';
import { ha } from '#lib/server/ha.ts';
import { ago, installStatus } from '#lib/server/status.ts';
import { uptimeText, viucoreVersion } from '#lib/server/version.ts';
import { listUsers } from '#lib/server/auth.ts';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('viucore:admin');
	const st = installStatus();
	const pages = db.prepare('SELECT slug, title, updated FROM pages ORDER BY updated DESC').all() as { slug: string; title: string; updated: number }[];
	const admin = locals.user?.role === 'admin';
	return {
		admin,
		warnings: admin ? st.warnings : st.warnings.filter((w) => w.key === 'ha').map((w) => ({ ...w, href: '' })),
		ha: { status: ha.status, url: ha.config?.url ?? '', entities: ha.states.size, error: ha.lastError },
		tablets: admin ? st.tablets.map((t) => ({ ...t, seen: ago(t.lastSeen) })) : [],
		pending: st.pending,
		pages: { count: pages.length, recent: pages.slice(0, 4).map((p) => ({ ...p, when: ago(p.updated) })) },
		app: st.app,
		users: admin ? listUsers().length : 0,
		version: viucoreVersion(),
		uptime: uptimeText()
	};
};
