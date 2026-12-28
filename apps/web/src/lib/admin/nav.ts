// Navigation des Admin-Backends (Symbole als SVG-Pfade im 24er Raster)
import type { Role } from '#lib/roles.ts';
import { FERNZUGRIFF_AKTIV } from '#lib/funktionen.ts';

export interface NavItem {
	href: string;
	label: string;
	icon: string;
	roles: Role[];
	badge?: 'tablets' | 'warnungen';
}
export interface NavGroup {
	label: string;
	items: NavItem[];
}

const ED: Role[] = ['admin', 'bearbeiter'];
const AD: Role[] = ['admin'];

export const NAV: NavGroup[] = [
	{
		label: '',
		items: [{ href: '/admin', label: 'Übersicht', icon: 'M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10', roles: ED, badge: 'warnungen' }]
	},
	{
		label: 'Inhalte',
		items: [
			{ href: '/admin/seiten', label: 'Seiten', icon: 'M4 4h16v16H4zM4 9h16M9 9v11', roles: ED },
			{ href: '/admin/design', label: 'Design', icon: 'M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4A4.6 4.6 0 0 0 21 9.8C21 6 17 3 12 3zM7.5 12a1 1 0 1 0 0-.01M10 8a1 1 0 1 0 0-.01M15 8a1 1 0 1 0 0-.01', roles: ED },
			{ href: '/admin/haus', label: 'Haus & Netzwerk', icon: 'M3 11l9-8 9 8M5 10v10h14V10M9.5 15.5a3.5 3.5 0 0 1 5 0M12 18h.01', roles: ED },
			{ href: '/admin/familie', label: 'Familie', icon: 'M9 7a3 3 0 1 0 0-.01M17 9a2 2 0 1 0 0-.01M3 20a6 6 0 0 1 12 0M15 20a4 4 0 0 1 6-3.5', roles: ED },
			{ href: '/admin/glutwerk', label: 'Glutwerk', icon: 'M12 22c4 0 7-2.7 7-7 0-3.5-2.5-6-4-8-.5 2-1.5 3-3 3 .5-3-1-6-3-8 0 4-4 7-4 13 0 4.3 3 7 7 7z', roles: ED },
			{ href: '/admin/bilder', label: 'Galerie', icon: 'M7 3h14v14H7zM3 7v14h14M11 8a1.200 1.200 0 1 0 0-.01M21 13l-4-4-7 8', roles: ED },
			{ href: '/admin/fotos', label: 'Fotos', icon: 'M3 5h18v14H3zM8 11a2 2 0 1 0 0-.01M21 17l-5-5-8 7', roles: ED },
			{ href: '/admin/menues', label: 'Menüs', icon: 'M3 6h18M3 12h18M3 18h12', roles: ED },
			{ href: '/admin/bildschirme', label: 'Bildschirmgrößen', icon: 'M3 5h18v11H3zM8 20h8M12 16v4', roles: ED }
		]
	},
	{
		label: 'Geräte',
		items: [
			{ href: '/admin/tablets', label: 'Tablets & Handys', icon: 'M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2', roles: AD, badge: 'tablets' },
			{ href: '/admin/gruppen', label: 'Gruppen', icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', roles: ED },
			{ href: '/admin/szenen', label: 'Szenen', icon: 'M12 3l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L12 15.4 7 18.2l1.2-5.6L4 8.8l5.6-.6z', roles: ED },
			{ href: '/admin/ereignisse', label: 'Ereignisse', icon: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21a2 2 0 0 0 4 0', roles: AD },
			{ href: '/admin/geraete', label: 'Wächter & Regeln', icon: 'M4 3h16v18H4zM4 7h16M7 5h.01M10 5h.01M12 10a4 4 0 1 0 0 8a4 4 0 1 0 0-8', roles: AD },
			{ href: '/admin/netzwerk', label: 'Netzwerk (UniFi)', icon: 'M10 3h4v4h-4zM3 17h4v4H3zM10 17h4v4h-4zM17 17h4v4h-4zM12 7v5M5 17v-3h14v3M12 12v5', roles: AD },
			{ href: '/admin/uhrwerk', label: 'Uhrwerk', icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3 2M12 1v2M4.2 4.2l1.4 1.4M19.8 4.2l-1.4 1.4', roles: AD }
		]
	},
	{
		label: 'Verwaltung',
		items: [
			{ href: '/admin/benutzer', label: 'Benutzer & Rollen', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75', roles: AD },
			{ href: '/admin/ha', label: 'Home Assistant', icon: 'M3 11l9-8 9 8v10H3zM9 21v-6h6v6', roles: AD },
			{ href: '/admin/spotify', label: 'Spotify', icon: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M7 9.5c3.5-1 7-.6 10 1M7.5 12.8c3-.8 6-.4 8.5 1M8 15.8c2.4-.6 4.7-.3 6.7.8', roles: AD },
			{ href: '/admin/konten', label: 'Konten (Microsoft, Google)', icon: 'M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 21a8 8 0 0 1 16 0M17 8h5M19.5 5.5v5', roles: AD },
			{ href: '/admin/email', label: 'E-Mail', icon: 'M3 5h18v14H3zM3 6l9 7 9-7', roles: AD },
			{ href: '/admin/fernzugriff', label: 'Fernzugriff', icon: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20', roles: AD },
			{ href: '/admin/https', label: 'HTTPS', icon: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4M12 15v2', roles: AD },
			{ href: '/admin/ki', label: 'Sprache & KI', icon: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3M19 2l.6 1.4L21 4l-1.4.6L19 6l-.6-1.4L17 4l1.4-.6z', roles: AD },
			{ href: '/admin/automation', label: 'Automationen', icon: 'M6 3a3 3 0 1 0 0 6a3 3 0 1 0 0-6M18 15a3 3 0 1 0 0 6a3 3 0 1 0 0-6M9 6h4a3 3 0 0 1 3 3v6M6 9v6a3 3 0 0 0 3 3h6', roles: AD },
			{ href: '/lizenz', label: 'Lizenz (AGPL)', icon: 'M15 7a2 2 0 1 0 0-.01M21 2l-9.6 9.6M15.5 7.5l3 3L22 7l-3-3M7.5 21a5.5 5.5 0 1 0 0-11a5.5 5.5 0 0 0 0 11z', roles: AD },
			{ href: '/admin/sicherung', label: 'Sicherung', icon: 'M12 3v12M7 10l5 5 5-5M4 17v3h16v-3', roles: AD },
			{ href: '/admin/updates', label: 'Updates', icon: 'M21 12a9 9 0 1 1-3-6.7M21 4v5h-5M12 8v5l3 2', roles: AD },
			{ href: '/admin/sicherheit', label: 'Sicherheit', icon: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4', roles: AD },
			{ href: '/admin/protokoll', label: 'Protokoll', icon: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5', roles: AD },
			{ href: '/admin/system', label: 'System', icon: 'M12 15a3 3 0 1 0 0-6a3 3 0 1 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z', roles: AD }
		]
	},
	{
		label: 'Mitmachen',
		items: [{ href: '/admin/feedback', label: 'Feedback & Wünsche', icon: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5', roles: ED }]
	}
];

// Noch nicht gebaut – erscheinen erst, wenn es die Seite gibt
// vorübergehend abgeschaltete Bereiche (Code bleibt, nur ausgeblendet) – siehe lib/funktionen.ts
const SOON = new Set<string>(FERNZUGRIFF_AKTIV ? [] : ['/admin/fernzugriff']);

export const navFor = (role: string) =>
	NAV.map((g) => ({ ...g, items: g.items.filter((i) => !SOON.has(i.href) && i.roles.includes(role as Role)) })).filter((g) => g.items.length);
