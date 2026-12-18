// Verwaltung → Sicherheit: Prüfvermerke je Control und Live-Prüfungen des aktuellen Zustands
import { getSetting, setSetting } from './db.ts';
import { listUsers } from './auth.ts';
import { listBackupFiles } from './backup.ts';
import { enabledTargets } from './cloudbackup.ts';
import { getWg } from './wireguard.ts';
import { FERNZUGRIFF_AKTIV } from '#lib/funktionen.ts';
import { apiStatus } from './automation.ts';
import { mcpStatus } from './mcp.ts';
import { bremsStatus } from './bremse.ts';
import { komponentenLage } from './komponenten.ts';
import { updateInfo } from './updates.ts';
import { isDebug } from './log.ts';
import { zfPflicht } from './zweifaktor.ts';
import { httpsEinstellung } from './https.ts';
import { CONTROLS } from '#lib/sicherheit.ts';

export interface Vermerk {
	am: string;
	von: string;
	notiz?: string;
}
const KEY = 'sicherheit_pruefungen';

export const vermerke = () => getSetting<Record<string, Vermerk>>(KEY, {});

export function markiereGeprueft(ids: string[], von: string, notiz = '') {
	const gueltig = new Set(CONTROLS.map((c) => c.id));
	const v = vermerke();
	const am = new Date().toISOString();
	for (const id of ids) if (gueltig.has(id)) v[id] = { am, von, ...(notiz ? { notiz: notiz.slice(0, 500) } : {}) };
	setSetting(KEY, v);
}

export type Ampel = 'gruen' | 'gelb' | 'rot' | 'info';
export interface Check {
	id: string;
	titel: string;
	ampel: Ampel;
	text: string;
	href?: string;
	control: string;
}

const tage = (ms: number) => Math.floor((Date.now() - ms) / 864e5);

export function liveChecks(url: URL): Check[] {
	const out: Check[] = [];
	const users = listUsers();
	const admins = users.filter((u) => u.role === 'admin');
	out.push({
		id: 'admins',
		titel: 'Admin-Konten',
		ampel: admins.length <= 2 ? 'gruen' : 'gelb',
		text: `${admins.length} Admin${admins.length === 1 ? '' : 's'} von ${users.length} Benutzer${users.length === 1 ? '' : 'n'}${admins.length > 2 ? ' – Admin-Rolle sparsam vergeben' : ''}`,
		href: '/admin/benutzer',
		control: 'A.8.2'
	});
	const ohne = admins.filter((u) => !u.zf);
	const pflicht = zfPflicht();
	out.push({
		id: 'zweifaktor',
		titel: 'Zwei-Faktor für Admins',
		ampel: !ohne.length ? (pflicht ? 'gruen' : 'info') : pflicht ? 'gelb' : 'rot',
		text: !ohne.length
			? `Alle Admins nutzen Zwei-Faktor${pflicht ? ', Pflicht ist an' : ' – Pflicht einschalten, damit es so bleibt'}`
			: `Ohne zweiten Faktor: ${ohne.map((u) => u.name).join(', ')}${pflicht ? ' (müssen ihn bei der nächsten Anmeldung einrichten)' : ''}`,
		href: '/admin/benutzer',
		control: 'A.8.5'
	});
	const alt = users.filter((u) => u.lastLogin && tage(Number(u.lastLogin)) > 180);
	if (alt.length)
		out.push({ id: 'alt', titel: 'Ungenutzte Konten', ampel: 'gelb', text: `${alt.map((u) => u.name).join(', ')}: seit über 180 Tagen nicht angemeldet`, href: '/admin/benutzer', control: 'A.5.18' });

	const h = httpsEinstellung();
	const sicher = url.protocol === 'https:';
	out.push({
		id: 'https',
		titel: 'Verschlüsselte Verbindung',
		ampel: !h.an ? 'gelb' : h.umleiten ? 'gruen' : 'info',
		text: !h.an
			? 'HTTPS ist aus – Passwörter gehen im Heimnetz unverschlüsselt über die Leitung'
			: `HTTPS an (Port ${h.port})${h.umleiten ? ', Browser werden umgeleitet' : ' – Umleitung einschalten, sobald das CA-Zertifikat auf den Geräten ist'}${sicher ? '' : '; diese Sitzung läuft noch über HTTP'}`,
		href: '/admin/https',
		control: 'A.8.24'
	});

	const b = bremsStatus();
	out.push({
		id: 'fehlversuche',
		titel: 'Fehlgeschlagene Anmeldungen (24 h)',
		ampel: b.gesperrt ? 'rot' : b.fehlversuche24h > 10 ? 'gelb' : 'gruen',
		text: `${b.fehlversuche24h} Fehlversuch${b.fehlversuche24h === 1 ? '' : 'e'}${b.gesperrt ? `, ${b.gesperrt} Adresse${b.gesperrt === 1 ? '' : 'n'} gerade gesperrt` : ''} (seit Neustart gezählt)`,
		href: '/admin/protokoll',
		control: 'A.8.5'
	});

	const s = listBackupFiles()[0];
	out.push({
		id: 'sicherung',
		titel: 'Letzte Sicherung',
		ampel: !s ? 'rot' : tage(s.at) > 2 ? 'gelb' : 'gruen',
		text: s ? `${new Date(s.at).toLocaleString('de-DE')} (${s.kind})` : 'Noch keine Sicherung vorhanden',
		href: '/admin/sicherung',
		control: 'A.8.13'
	});
	const ziele = enabledTargets();
	const pass = !!getSetting('secret.backup_pass', '');
	out.push({
		id: 'cloud',
		titel: 'Sicherung außer Haus',
		ampel: !ziele.length ? 'gelb' : pass ? 'gruen' : 'gelb',
		text: !ziele.length ? 'Keine Cloud-Sicherung eingerichtet – bei Defekt des Rechners sind die Daten weg' : `${ziele.join(', ')}${pass ? ', verschlüsselt' : ' – ohne eigenes Passwort (unverschlüsselt)'}`,
		href: '/admin/sicherung',
		control: 'A.5.30'
	});

	const k = komponentenLage();
	out.push({
		id: 'komponenten',
		titel: 'Komponenten',
		ampel: !k.am ? 'gelb' : k.kritisch ? 'rot' : k.hinweise ? 'gelb' : 'gruen',
		text: !k.am
			? 'Noch nicht geprüft'
			: `${k.hinweise} Sicherheitshinweis${k.hinweise === 1 ? '' : 'e'} (${k.kritisch} hoch/kritisch), ${k.updates} neuere Version${k.updates === 1 ? '' : 'en'} – geprüft ${new Date(k.am).toLocaleString('de-DE')}`,
		href: '#komponenten',
		control: 'A.8.8'
	});
	const u = updateInfo();
	out.push({
		id: 'update',
		titel: 'ViuCore-Version',
		ampel: u.available ? 'gelb' : 'gruen',
		text: u.available ? `${u.current} installiert, ${u.latest} verfügbar` : `${u.current} – aktuell${u.checked ? '' : ' (noch nicht geprüft)'}`,
		href: '/admin/updates',
		control: 'A.8.19'
	});

	const wg = getWg();
	out.push({
		id: 'fernzugriff',
		titel: 'Fernzugriff',
		ampel: !FERNZUGRIFF_AKTIV || !wg.enabled || wg.mode === 'viucore' ? 'gruen' : 'info',
		text: !FERNZUGRIFF_AKTIV ? 'Deaktiviert (vorübergehend)' : !wg.enabled ? 'Aus' : wg.mode === 'viucore' ? 'WireGuard an, nur ViuCore erreichbar' : 'WireGuard an, Zugriff aufs Heimnetz erlaubt',
		href: FERNZUGRIFF_AKTIV ? '/admin/fernzugriff' : undefined,
		control: 'A.8.21'
	});
	const api = apiStatus();
	const mcp = mcpStatus();
	const offen = [api.enabled && 'Automationen-API', mcp.enabled && 'KI-Schnittstelle (MCP)'].filter(Boolean);
	out.push({
		id: 'token',
		titel: 'Zugangs-Token',
		ampel: offen.length ? 'info' : 'gruen',
		text: offen.length ? `Aktiv: ${offen.join(', ')} – nicht mehr genutzte Token widerrufen` : 'Keine Token aktiv',
		href: '/admin/automation',
		control: 'A.5.17'
	});
	out.push({
		id: 'debug',
		titel: 'Ausführliches Protokoll',
		ampel: isDebug() ? 'gelb' : 'gruen',
		text: isDebug() ? 'Debug-Protokoll ist an (schreibt jede Anfrage mit)' : 'Normal',
		href: '/admin/protokoll',
		control: 'A.8.15'
	});
	out.push({
		id: 'eula',
		titel: 'Lizenz',
		ampel: 'gruen',
		text: 'Freie Software unter GNU AGPL-3.0 – Quelltext öffentlich, ohne Gewährleistung',
		href: '/lizenz',
		control: 'A.5.31'
	});
	return out;
}
