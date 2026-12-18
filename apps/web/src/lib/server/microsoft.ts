// Microsoft-Anmeldung (Gerätecode) für OneDrive – gemeinsam für Cloud-Sicherung und Fotorahmen.
// Ohne Mandant läuft alles über „common“ (persönliche Konten und mandantenfähige App-Registrierungen).
// Ist die App-Registrierung nur für das eigene Verzeichnis freigegeben (typisch bei Firmen-OneDrive),
// muss die Anmeldung über dieses Verzeichnis laufen – sonst AADSTS50059.

/** Verzeichnis prüfen und vereinheitlichen: leer, GUID, Domäne (firma.onmicrosoft.com, firma.de) oder organizations/consumers */
export function msMandant(v: unknown): string {
	const s = String(v ?? '').trim().toLowerCase();
	if (!s || s === 'common') return '';
	if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s)) return s;
	if (s === 'organizations' || s === 'consumers') return s;
	if (/^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(s)) return s;
	throw new Error('Verzeichnis (Mandanten-ID): bitte die „Verzeichnis-ID (Mandant)“ als GUID oder eine Domäne wie firma.onmicrosoft.com eintragen – oder leer lassen.');
}

/** Basisadresse der Anmeldung für das gewählte Verzeichnis */
export const msBasis = (mandant: string) => `https://login.microsoftonline.com/${mandant || 'common'}/oauth2/v2.0`;

/** Fehlermeldung von Microsoft verständlich machen (ohne Trace-/Correlation-ID) */
export function msFehler(j: { error?: string; error_description?: string }, status: number | string): string {
	const roh = String(j.error_description ?? j.error ?? status);
	const code = roh.match(/AADSTS(\d+)/)?.[1];
	if (code === '50059' || code === '50194')
		return 'Die App-Registrierung ist nur für dein eigenes Verzeichnis freigegeben. Trage unter „Verzeichnis (Mandanten-ID)“ die Verzeichnis-ID aus der App-Registrierung (Übersicht → „Verzeichnis-ID (Mandant)“) ein und speichere – oder stelle in der App-Registrierung die Kontotypen auf „beliebiges Organisationsverzeichnis und persönliche Microsoft-Konten“.';
	if (code === '7000218') return 'In der App-Registrierung unter „Authentifizierung“ ganz unten „Öffentliche Clientflows zulassen“ auf „Ja“ stellen.';
	if (code === '700016') return 'Diese Client-ID gibt es in dem Verzeichnis nicht – Client-ID und Verzeichnis (Mandanten-ID) prüfen.';
	if (code === '90002') return 'Dieses Verzeichnis (Mandanten-ID) kennt Microsoft nicht – bitte prüfen.';
	return roh.split(/\s*Trace ID/)[0].trim();
}
