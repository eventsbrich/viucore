// Rollen (für Server und Browser). Tablets sind keine Benutzer, sondern Geräte – siehe devices.ts.
export type Role = 'admin' | 'bearbeiter' | 'bewohner';

export const ROLES: Record<Role, { label: string; desc: string }> = {
	admin: { label: 'Admin', desc: 'Darf alles: Seiten, Tablets, Benutzer, Home Assistant, System und Sicherung.' },
	bearbeiter: { label: 'Bearbeiter', desc: 'Gestaltet Seiten, Design und Bildschirmgrößen – keine Tablets, Benutzer oder Systemeinstellungen.' },
	bewohner: { label: 'Bewohner', desc: 'Sieht die Seiten und schaltet Geräte, z. B. auf dem Handy – ohne Bearbeiten.' }
};

/** Beschreibung der Geräte-Rolle (Tablets) für die Übersicht */
export const DEVICE_ROLE = {
	label: 'Tablet (Gerät)',
	desc: 'Meldet sich ohne Passwort über den Kopplungscode an, zeigt nur seine zugewiesenen Seiten und schaltet nur Geräte darauf – oder zeigt nur an.'
};

export const isRole = (r: unknown): r is Role => r === 'admin' || r === 'bearbeiter' || r === 'bewohner';
export const canEdit = (r: string | undefined) => r === 'admin' || r === 'bearbeiter';
export const isAdmin = (r: string | undefined) => r === 'admin';
