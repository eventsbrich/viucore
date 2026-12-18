// Zentrale Konten (nur Admins, siehe hooks): Anmeldung per Gerätecode und Ordnerauswahl für Sicherung und Fotorahmen
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ordnerAnlegen, ordnerListe, pollLogin, startLogin, trennen, type Konto } from '#lib/server/konten.ts';

const konto = (x: unknown): Konto => (x === 'google' ? 'google' : 'microsoft');

export const POST: RequestHandler = async ({ request }) => {
	const b = (await request.json().catch(() => ({}))) as { tun?: string; konto?: string; parent?: string; name?: string };
	const k = konto(b.konto);
	try {
		switch (b.tun) {
			case 'login':
				return json(await startLogin(k));
			case 'poll':
				return json({ result: await pollLogin(k) });
			case 'trennen':
				trennen(k);
				return json({ ok: true });
			case 'ordner':
				return json({ ordner: await ordnerListe(k, String(b.parent ?? '')) });
			case 'anlegen':
				return json({ ordner: await ordnerAnlegen(k, String(b.parent ?? ''), String(b.name ?? '')) });
			default:
				return json({ error: 'Unbekannte Aktion' }, { status: 400 });
		}
	} catch (e) {
		return json({ error: (e as Error).message }, { status: 400 });
	}
};
