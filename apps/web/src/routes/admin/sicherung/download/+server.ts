// Sicherung herunterladen: ?datei=<name> aus dem Ordner, sonst frisch erzeugt (?geheim=1 mit Zugangsdaten).
// Lokal liegen Sicherungen mit dem Schlüssel dieser Installation verschlüsselt – zum Mitnehmen wird entschlüsselt.
// Enthält sie Zugangsdaten und ist ein Sicherungs-Passwort gesetzt, kommt sie mit diesem Passwort verschlüsselt (.viucore).
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createBackup, readBackupFile } from '#lib/server/backup.ts';
import { encrypt } from '#lib/server/cloudbackup.ts';
import { getSetting } from '#lib/server/db.ts';

export const GET: RequestHandler = ({ url }) => {
	const name = url.searchParams.get('datei');
	const b = name ? readBackupFile(name) : createBackup(url.searchParams.get('geheim') === '1');
	if (!b) error(404, 'Sicherung nicht gefunden');
	const d = new Date(b.created);
	const basis = name ? name.replace(/\.json$/, '') : `viucore-sicherung-${d.toISOString().slice(0, 10)}${b.secrets ? '-mit-zugangsdaten' : ''}`;
	const pass = b.secrets ? getSetting('secret.backup_pass', '') : '';
	const body = pass ? JSON.stringify(encrypt(b, pass)) : JSON.stringify(b, null, 1);
	return new Response(body, {
		headers: {
			'Content-Type': 'application/json; charset=utf-8',
			'Content-Disposition': `attachment; filename="${basis}${pass ? '.viucore' : '.json'}"`,
			'Cache-Control': 'no-store'
		}
	});
};
