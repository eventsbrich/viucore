// Eindeutige Cookie-Namen je Installation.
// Browser trennen Cookies nicht nach Port: Laufen mehrere ViuCore-Installationen auf einem Rechner (z. B. Test-Sandbox
// auf :8095 neben der echten auf :8080/:8443), teilten sie sich „viucore_session“. Eine Anmeldung meldete die andere ab –
// und seit Cookies unter HTTPS „Secure“ sind, darf eine HTTP-Installation das Cookie gar nicht mehr überschreiben
// (Anmeldung „passiert nichts“). Deshalb hängt an jedem Namen ein Kürzel aus der Installations-ID.
import { createHash, randomUUID } from 'node:crypto';
import { getSetting, setSetting } from './db';
import { IS_DEV } from './instanz';

function installId(): string {
	let i = getSetting<{ id: string; firstStart: string } | null>('install', null);
	if (!i) {
		// Installations-ID (für Support und Cookie-Namen)
		i = { id: randomUUID().slice(0, 13), firstStart: new Date().toISOString() };
		setSetting('install', i);
	}
	return i.id;
}

const kuerzel = createHash('sha256').update(installId()).digest('hex').slice(0, 6);
const basis = (name: string) => (IS_DEV ? `viucore_dev_${name}` : `viucore_${name}`);

/** Name für diese Installation, z. B. viucore_session_3fa91c */
export const cookieName = (name: string) => `${basis(name)}_${kuerzel}`;
/** Frühere Namen (ohne Kürzel, aus WallDeck-Zeiten) – werden beim nächsten Aufruf übernommen, wenn sie hier gültig sind */
export const alteCookieNamen = (name: string) => [basis(name), ...(IS_DEV ? [] : [`walldeck_${name}`])];
