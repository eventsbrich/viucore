// Änderungsprotokoll als CSV (Excel-tauglich: Semikolon, UTF-8 mit BOM)
import type { RequestHandler } from './$types';
import { auditListe } from '#lib/server/audit.ts';

const zelle = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export const GET: RequestHandler = () => {
	const zeilen = auditListe({ limit: 50_000 }).map((e) =>
		[new Date(e.at).toLocaleString('de-DE'), e.user, e.rolle, e.pfad, e.aktion, e.status, e.status && e.status < 400 ? 'ok' : 'abgelehnt', e.ip, e.text].map(zelle).join(';')
	);
	const csv = '﻿' + ['Zeit;Benutzer;Rolle;Bereich;Aktion;Status;Ergebnis;Adresse;Hinweis', ...zeilen].join('\r\n');
	return new Response(csv, {
		headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="ViuCore-Aenderungen-${new Date().toLocaleDateString('sv-SE')}.csv"` }
	});
};
