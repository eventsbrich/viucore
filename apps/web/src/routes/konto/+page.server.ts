import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { checkPassword, endSessionByKennung, endSessions, getUser, listSessions, passwordMatches, setPassword, updateUser, SESSION_COOKIE } from '#lib/server/auth.ts';
import { getSetting } from '#lib/server/db.ts';
import { qrSvg } from '#lib/server/qr.ts';
import { log } from '#lib/server/log.ts';
import { zfAus, zfBestaetigen, zfNeueCodes, zfOffen, zfPflicht, zfStarten, zfStatus, zfUri } from '#lib/server/zweifaktor.ts';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const aussteller = () => getSetting<string>('instance_name', '') || 'ViuCore';

export const load: PageServerLoad = async ({ locals, url, cookies }) => {
	const u = getUser(locals.user!.id)!;
	const offen = zfOffen(u.id);
	const st = zfStatus(u.id);
	return {
		me: { name: u.name, role: u.role, email: u.email, sessions: u.sessions },
		sitzungen: listSessions(u.id, cookies.get(SESSION_COOKIE)),
		zf: {
			...st,
			pflicht: u.role === 'admin' && zfPflicht(),
			hinweis: url.searchParams.get('zf') === 'pflicht' && !st.aktiv,
			// Einrichtung läuft: QR-Code und Schlüssel zum Abtippen
			einrichtung: !st.aktiv && offen ? { qr: qrSvg(zfUri(u.name, offen, aussteller()), 'QR-Code für die Authenticator-App'), geheimnis: offen.replace(/(.{4})/g, '$1 ').trim() } : null
		}
	};
};

export const actions: Actions = {
	email: async ({ request, locals }) => {
		const email = String((await request.formData()).get('email') ?? '').trim();
		if (email && !EMAIL.test(email)) return fail(400, { scope: 'email', error: 'Die E-Mail-Adresse sieht nicht richtig aus.' });
		updateUser(locals.user!.id, { email });
		return { scope: 'email', ok: 'E-Mail gespeichert.' };
	},
	password: async ({ request, locals, cookies }) => {
		const f = await request.formData();
		const old = String(f.get('old') ?? '');
		const pw = String(f.get('pw') ?? '');
		if (!passwordMatches(locals.user!.id, old)) return fail(400, { scope: 'pw', error: 'Das bisherige Passwort stimmt nicht.' });
		const err = checkPassword(pw);
		if (err) return fail(400, { scope: 'pw', error: err });
		setPassword(locals.user!.id, pw);
		endSessions(locals.user!.id, cookies.get(SESSION_COOKIE));
		return { scope: 'pw', ok: 'Passwort geändert – andere Geräte wurden abgemeldet.' };
	},
	sitzungEnde: async ({ request, locals }) => {
		const k = String((await request.formData()).get('kennung') ?? '');
		if (!endSessionByKennung(locals.user!.id, k)) return fail(400, { scope: 'others', error: 'Diese Anmeldung gibt es nicht mehr.' });
		return { scope: 'others', ok: 'Gerät abgemeldet.' };
	},
	others: async ({ locals, cookies }) => {
		endSessions(locals.user!.id, cookies.get(SESSION_COOKIE));
		return { scope: 'others', ok: 'Auf allen anderen Geräten abgemeldet.' };
	},

	// ---------- Zwei-Faktor ----------
	zfStart: async ({ locals }) => {
		if (zfStatus(locals.user!.id).aktiv) return fail(400, { scope: 'zf', error: 'Zwei-Faktor ist schon eingerichtet.' });
		zfStarten(locals.user!.id);
		return { scope: 'zf' };
	},
	zfBestaetigen: async ({ request, locals, cookies }) => {
		const code = String((await request.formData()).get('code') ?? '');
		const codes = zfBestaetigen(locals.user!.id, code);
		if (!codes) return fail(400, { scope: 'zf', error: 'Der Code stimmt nicht. Uhrzeit von Handy und Server prüfen und den aktuellen Code eingeben.' });
		// andere Sitzungen beenden – sie wurden ohne zweiten Faktor angemeldet
		endSessions(locals.user!.id, cookies.get(SESSION_COOKIE));
		log.info('sicherheit', `${locals.user!.name} hat die Zwei-Faktor-Anmeldung eingerichtet`);
		return { scope: 'zf', ok: 'Zwei-Faktor-Anmeldung ist aktiv. Andere Geräte wurden abgemeldet.', codes };
	},
	zfAbbrechen: async ({ locals }) => {
		if (!zfStatus(locals.user!.id).aktiv) zfAus(locals.user!.id);
		return { scope: 'zf' };
	},
	zfCodes: async ({ request, locals }) => {
		if (!passwordMatches(locals.user!.id, String((await request.formData()).get('pw') ?? ''))) return fail(400, { scope: 'zf', error: 'Das Passwort stimmt nicht.' });
		const codes = zfNeueCodes(locals.user!.id);
		log.info('sicherheit', `${locals.user!.name} hat neue Wiederherstellungscodes erzeugt`);
		return { scope: 'zf', ok: 'Neue Wiederherstellungscodes erzeugt – die alten gelten nicht mehr.', codes };
	},
	zfAus: async ({ request, locals }) => {
		const u = locals.user!;
		if (u.role === 'admin' && zfPflicht()) return fail(400, { scope: 'zf', error: 'Für Admins ist Zwei-Faktor Pflicht (Verwaltung → Benutzer & Rollen).' });
		if (!passwordMatches(u.id, String((await request.formData()).get('pw') ?? ''))) return fail(400, { scope: 'zf', error: 'Das Passwort stimmt nicht.' });
		zfAus(u.id);
		log.warn('sicherheit', `${u.name} hat die Zwei-Faktor-Anmeldung ausgeschaltet`);
		return { scope: 'zf', ok: 'Zwei-Faktor-Anmeldung ist aus.' };
	}
};
