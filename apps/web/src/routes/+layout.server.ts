import type { LayoutServerLoad } from './$types';
import { getSetting } from '#lib/server/db.ts';
import { designCss, uiPrefs } from '#lib/server/design.ts';
import { IS_DEV } from '#lib/server/instanz.ts';

// Angemeldeter Benutzer (für Menüs) und das gemeinsame Design (Schriften, Farben) für alle Seiten
export const load: LayoutServerLoad = async ({ locals, cookies }) => {
	const t = cookies.get('vc_theme');
	return {
		user: locals.user ? { name: locals.user.name, role: locals.user.role } : null,
		instance: getSetting('instance_name', 'ViuCore'),
		design: designCss(),
		ui: uiPrefs(),
		dev: IS_DEV,
		sprache: locals.sprache ?? 'de',
		// Farbmodus der Verwaltung (ViuCore-Oberfläche): hell, dunkel oder wie das System
		vcTheme: (t === 'light' || t === 'dark' ? t : 'auto') as 'light' | 'dark' | 'auto'
	};
};
