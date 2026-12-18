// Englische Übersetzungen: deutscher Text → englischer Text (siehe lib/i18n.svelte.ts).
// Fehlende Einträge erscheinen auf Deutsch. Platzhalter wie {n} bleiben in beiden Sprachen gleich.
import { EN_TABLET } from './en-tablet.ts';
import { EN_ADMIN } from './en-admin.ts';
import { EN_ADMIN2 } from './en-admin2.ts';
import { EN_ADMIN3 } from './en-admin3.ts';
import { EN_NETZ } from './en-netz.ts';
import { EN_STATISTIK } from './en-statistik.ts';
import { EN_DETAIL } from './en-detail.ts';

export const EN: Record<string, string> = {
	...EN_TABLET,
	...EN_ADMIN,
	...EN_ADMIN2,
	...EN_ADMIN3,
	...EN_NETZ,
	...EN_STATISTIK,
	...EN_DETAIL,

	// ---------- Allgemein ----------
	Speichern: 'Save',
	Abbrechen: 'Cancel',
	Löschen: 'Delete',
	Bearbeiten: 'Edit',
	Schließen: 'Close',
	Weiter: 'Next',
	Zurück: 'Back',
	Fertig: 'Done',
	Ja: 'Yes',
	Nein: 'No',
	An: 'On',
	Aus: 'Off',
	Automatisch: 'Automatic',
	Sprache: 'Language',
	'Automatisch (Browsersprache)': 'Automatic (browser language)',
	'Wie die Installation': 'Same as the installation',

	// ---------- Verwaltung: Navigation ----------
	Verwaltung: 'Administration',
	Übersicht: 'Overview',
	Seiten: 'Pages',
	Menüs: 'Menus',
	Design: 'Design',
	Haus: 'House',
	'Haus 3D': 'House 3D',
	Tablets: 'Tablets',
	'Tablets & Handys': 'Tablets & phones',
	'Wächter & Regeln': 'Watchdog & rules',
	Uhrwerk: 'Schedules',
	Ereignisse: 'Events',
	Familie: 'Family',
	'Benutzer & Rollen': 'Users & roles',
	'Home Assistant': 'Home Assistant',
	'E-Mail': 'E-mail',
	Fernzugriff: 'Remote access',
	Sicherung: 'Backup',
	Updates: 'Updates',
	Protokoll: 'Log',
	System: 'System',
	Sicherheit: 'Security',
	HTTPS: 'HTTPS',
	KI: 'AI',
	Lizenz: 'License',
	Automationen: 'Automations',
	'Feedback & Wünsche': 'Feedback & wishes',
	Inhalte: 'Content',
	Geräte: 'Devices',
	Mitmachen: 'Get involved',
	Bildschirmgrößen: 'Screen sizes',
	Fotos: 'Photos',
	'Haus & Netzwerk': 'House & network',
	'Sprache & KI': 'Voice & AI',
	'Mein Konto': 'My account',
	Abmelden: 'Sign out',
	Anmelden: 'Sign in',

	// ---------- Übersicht ----------
	'Neue Seite': 'New page',
	'Tablet hinzufügen': 'Add tablet',
	'Guten Morgen': 'Good morning',
	'Guten Tag': 'Good afternoon',
	'Guten Abend': 'Good evening',
	'Gute Nacht': 'Good night',
	'ViuCore unterstützen': 'Support ViuCore',
	'Mit PayPal spenden': 'Donate with PayPal',
	'Gefällt dir ViuCore? Über eine kleine Spende freue ich mich.': 'Like ViuCore? A small donation makes me happy.',

	// ---------- Design: Sprache ----------
	'Sprache der Oberfläche': 'Interface language',
	'Gilt für Verwaltung, Seiten und Tablets. „Automatisch“ richtet sich nach der Sprache des Browsers bzw. Tablets; einzelne Tablets lassen sich unter Verwaltung → Tablets & Handys abweichend einstellen.':
		'Applies to administration, pages and tablets. "Automatic" follows the language of the browser or tablet; individual tablets can be set differently under Administration → Tablets & phones.',
	'Die Übersetzung ins Englische ist noch nicht vollständig – fehlende Texte erscheinen auf Deutsch.':
		'The English translation is not complete yet – missing texts appear in German.'
};
