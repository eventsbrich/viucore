import type { LayoutServerLoad } from './$types';
import { navFor } from '#lib/admin/nav.ts';
import { installStatus } from '#lib/server/status.ts';

export const load: LayoutServerLoad = async ({ locals, depends }) => {
	depends('viucore:admin');
	const me = locals.user!;
	const st = installStatus();
	const admin = me.role === 'admin';
	return {
		nav: navFor(me.role),
		badges: {
			tablets: admin ? st.pending : 0,
			warnungen: admin ? st.warnings.filter((w) => w.level !== 'info').length : 0
		}
	};
};
