// Änderungsprotokoll (M8): Wer hat wann was in Verwaltung, Editor und Haus geändert.
// Erfasst wird jede ändernde Anfrage (POST/PUT/PATCH/DELETE) angemeldeter Benutzer auf diese Bereiche – mit Pfad,
// Aktion und Ergebnis, aber ohne Formularinhalte (darin können Passwörter stehen). Dazu Anmeldungen.
// Nur Admins sehen es (Verwaltung → Sicherheit); es gibt keine Funktion zum Löschen einzelner Einträge.
import { db } from './db.ts';

export interface AuditEintrag {
	id: number;
	at: number;
	user: string;
	rolle: string;
	pfad: string;
	aktion: string;
	status: number;
	ip: string;
	text: string;
}

const HALTEN_TAGE = 365;
const MAX = 50_000;
let geschrieben = 0;

export function audit(e: { user: string; rolle?: string; pfad: string; aktion?: string; status?: number; ip?: string; text?: string }) {
	try {
		db.prepare('INSERT INTO audit (at, user, rolle, pfad, aktion, status, ip, text) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
			Date.now(),
			e.user.slice(0, 60),
			(e.rolle ?? '').slice(0, 20),
			e.pfad.slice(0, 200),
			(e.aktion ?? '').slice(0, 60),
			e.status ?? 0,
			(e.ip ?? '').slice(0, 60),
			(e.text ?? '').slice(0, 300)
		);
		// gelegentlich aufräumen: älter als ein Jahr oder mehr als 50 000 Einträge
		if (++geschrieben % 200 === 0) {
			db.prepare('DELETE FROM audit WHERE at < ?').run(Date.now() - HALTEN_TAGE * 864e5);
			db.prepare('DELETE FROM audit WHERE id <= (SELECT MAX(id) FROM audit) - ?').run(MAX);
		}
	} catch (err) {
		console.error('[ViuCore] Änderungsprotokoll:', (err as Error).message);
	}
}

/** Bereiche, deren Änderungen protokolliert werden */
const BEREICHE = /^\/(admin|edit|haus|konto|setup|tablets)(\/|$)|^\/api\/(pages|entities|agents|webhooks|house|photo|devices|admin|geraete)(\/|$)/;
const AENDERND = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const sollProtokolliert = (method: string, pfad: string) => AENDERND.has(method) && BEREICHE.test(pfad) && !pfad.startsWith('/api/house/net');

/** Aktion aus der Adresse („?/speichern“ → „speichern“) */
export const aktionAus = (url: URL) => {
	const k = [...url.searchParams.keys()].find((x) => x.startsWith('/'));
	return k ? k.slice(1) : '';
};

export function auditListe(o: { limit?: number; user?: string; suche?: string } = {}): AuditEintrag[] {
	const w: string[] = [];
	const p: (string | number)[] = [];
	if (o.user) {
		w.push('user = ?');
		p.push(o.user);
	}
	if (o.suche) {
		w.push('(pfad LIKE ? OR aktion LIKE ? OR text LIKE ?)');
		p.push(`%${o.suche}%`, `%${o.suche}%`, `%${o.suche}%`);
	}
	return db.prepare(`SELECT * FROM audit ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT ?`).all(...p, o.limit ?? 200) as unknown as AuditEintrag[];
}

export const auditAnzahl = () => (db.prepare('SELECT COUNT(*) AS n FROM audit').get() as { n: number }).n;
