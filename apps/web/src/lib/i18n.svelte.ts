// Übersetzung der Oberfläche (Deutsch → Englisch). Für Server und Browser.
//
// Der deutsche Text ist der Schlüssel: t('Speichern') liefert auf Englisch „Save“ aus lib/i18n/en.ts.
// Fehlt eine Übersetzung, bleibt der deutsche Text stehen – so lässt sich ViuCore Schritt für Schritt umstellen.
// Platzhalter: t('Noch {n} Tage', { n: 3 }).
//
// Welche Sprache gilt, entscheidet der Server je Anfrage (hooks.server.ts → locals.sprache):
// Tablet-Einstellung → Einstellung der Installation (Verwaltung → Design) → Browsersprache.
// Die Seite übernimmt sie im Root-Layout mit setzeSprache(), bevor etwas gezeichnet wird.
import { EN } from './i18n/en.ts';

export type Sprache = 'de' | 'en';
export const SPRACHEN: { value: Sprache; label: string }[] = [
	{ value: 'de', label: 'Deutsch' },
	{ value: 'en', label: 'English' }
];

let aktuell = $state<Sprache>('de');

export function setzeSprache(s: string | null | undefined) {
	aktuell = s === 'en' ? 'en' : 'de';
}
export const sprache = (): Sprache => aktuell;
/** Gebietsschema für Datum, Uhrzeit und Zahlen (Intl / toLocale…) */
export const gebiet = (): string => (aktuell === 'en' ? 'en-GB' : 'de-DE');

function ersetzen(text: string, werte?: Record<string, string | number>): string {
	if (!werte) return text;
	return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in werte ? String(werte[k]) : m));
}

/** Übersetzt einen deutschen Text in die aktuelle Sprache */
export function t(text: string, werte?: Record<string, string | number>): string {
	return ersetzen(aktuell === 'en' ? (EN[text] ?? text) : text, werte);
}

/** Wie t(), aber für eine bestimmte Sprache – auf dem Server (Fehlermeldungen, E-Mails) */
export function tIn(s: Sprache, text: string, werte?: Record<string, string | number>): string {
	return ersetzen(s === 'en' ? (EN[text] ?? text) : text, werte);
}

/** Sprache aus dem Accept-Language-Kopf des Browsers (de… → Deutsch, sonst Englisch) */
export function ausBrowser(acceptLanguage: string | null | undefined): Sprache {
	const erste = String(acceptLanguage ?? '')
		.split(',')[0]
		.trim()
		.toLowerCase();
	if (!erste) return 'de';
	return erste.startsWith('de') ? 'de' : 'en';
}
