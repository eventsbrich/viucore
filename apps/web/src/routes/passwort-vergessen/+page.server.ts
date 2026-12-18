import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createResetToken, findUserByEmail, findUserByName, getUser } from '#lib/server/auth.ts';
import { mailReady, sendTemplate } from '#lib/server/mail.ts';
import { getSetting } from '#lib/server/db.ts';

export const load: PageServerLoad = async () => {
	if (!mailReady()) redirect(303, '/login');
};

// Adresse für den Link: die beim Einrichten der E-Mail gespeicherte (nicht der Host-Header der Anfrage – der ließe sich fälschen)
const basis = (url: URL) => (getSetting<string>('base_url', '') || url.origin).replace(/\/$/, '');

// einfache Bremse gegen Massenanfragen
const recent = new Map<string, number>();

export const actions: Actions = {
	default: async ({ request, url, getClientAddress }) => {
		const who = String((await request.formData()).get('who') ?? '').trim();
		if (!who) return fail(400, { error: 'Bitte Benutzername oder E-Mail eingeben.' });
		const ip = getClientAddress();
		if (Date.now() - (recent.get(ip) ?? 0) < 30_000) return fail(429, { error: 'Bitte einen Moment warten und dann erneut versuchen.' });
		recent.set(ip, Date.now());
		const hit = findUserByEmail(who) ?? findUserByName(who);
		const u = hit ? getUser(hit.id) : null;
		if (u?.email) {
			const token = createResetToken(u.id);
			try {
				await sendTemplate('passwort', [u.email], { name: u.name, gueltig: 'eine Stunde' }, { url: `${basis(url)}/passwort-neu/${token}` });
			} catch (e) {
				console.error('[ViuCore] Passwort-Mail:', (e as Error).message);
			}
		}
		// immer dieselbe Antwort – verrät nicht, ob es das Konto gibt
		return { sent: true };
	}
};
