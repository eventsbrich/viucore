import { fail, redirect, type Cookies } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { checkLogin, createSession, SESSION_COOKIE, touchLogin } from '#lib/server/auth.ts';
import { mailReady } from '#lib/server/mail.ts';
import { log } from '#lib/server/log.ts';
import { erfolg, fehlschlag, wartezeit } from '#lib/server/bremse.ts';
import { audit } from '#lib/server/audit.ts';
import { getUser } from '#lib/server/auth.ts';
import { ZF_COOKIE, zfPruefe, zfStatus, zfTicket, zfTicketEnde, zfTicketFehler, zfTicketLesen } from '#lib/server/zweifaktor.ts';

export const load: PageServerLoad = async ({ url, cookies }) => ({
	// „Passwort vergessen?“ nur, wenn E-Mail eingerichtet ist
	canReset: mailReady(),
	reset: url.searchParams.get('reset') === 'ok',
	// Passwort schon richtig, Code fehlt noch (z. B. nach Neuladen der Seite)
	zweiFaktor: !!zfTicketLesen(cookies.get(ZF_COOKIE))
});

/** Nur Pfade innerhalb von ViuCore als Ziel nach der Anmeldung (kein //host oder /\host) */
const sicheresZiel = (next: string | null) => (next && /^\/(?![/\\])/.test(next) && !/[\r\n]/.test(next) ? next : '/');

const gebremst = (ip: string, name = '') => {
	const warten = wartezeit('login:' + ip);
	if (!warten) return null;
	log.warn('login', `Anmeldung von ${ip} gebremst (noch ${warten} s)`);
	return fail(429, { error: `Zu viele Fehlversuche. Bitte ${warten > 90 ? Math.ceil(warten / 60) + ' Minuten' : warten + ' Sekunden'} warten.`, name });
};

function anmelden(userId: string, name: string, cookies: Cookies, url: URL, info: { agent: string; ip: string }, wie = ''): never {
	const s = createSession(userId, info);
	audit({ user: name, pfad: '/login', aktion: 'anmelden', status: 200, ip: info.ip, text: 'Anmeldung' + wie });
	touchLogin(userId);
	log.info('login', `${name} angemeldet${wie}`);
	cookies.set(SESSION_COOKIE, s.id, { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', expires: s.expires });
	redirect(303, sicheresZiel(url.searchParams.get('next')));
}

export const actions: Actions = {
	anmelden: async ({ request, cookies, url, getClientAddress }) => {
		const f = await request.formData();
		const name = String(f.get('name') ?? '').trim();
		const ip = getClientAddress();
		const halt = gebremst(ip, name);
		if (halt) return halt;
		const user = checkLogin(name, String(f.get('pw') ?? ''));
		if (!user) {
			fehlschlag('login:' + ip);
			log.warn('login', `Fehlgeschlagene Anmeldung als „${name.slice(0, 40)}“ von ${ip}`);
			return fail(400, { error: 'Benutzername oder Passwort stimmt nicht.', name });
		}
		if (zfStatus(user.id).aktiv) {
			// Passwort stimmt – jetzt noch der Code aus der App (5 Minuten Zeit)
			cookies.set(ZF_COOKIE, zfTicket(user.id), { path: '/login', httpOnly: true, sameSite: 'strict', secure: url.protocol === 'https:', maxAge: 300 });
			return { zweiFaktor: true, name };
		}
		erfolg('login:' + ip);
		anmelden(user.id, user.name, cookies, url, { agent: request.headers.get('user-agent') ?? '', ip });
	},

	code: async ({ request, cookies, url, getClientAddress }) => {
		const ip = getClientAddress();
		const halt = gebremst(ip);
		if (halt) return halt;
		const id = cookies.get(ZF_COOKIE) ?? '';
		const t = zfTicketLesen(id);
		if (!t) return fail(400, { error: 'Die Anmeldung ist abgelaufen – bitte Benutzername und Passwort erneut eingeben.' });
		const u = getUser(t.userId);
		const wie = u ? zfPruefe(u.id, String((await request.formData()).get('code') ?? '')) : null;
		if (!u || !wie) {
			fehlschlag('login:' + ip);
			log.warn('login', `Falscher Zwei-Faktor-Code für „${u?.name ?? '?'}“ von ${ip}`);
			if (!zfTicketFehler(id)) {
				cookies.delete(ZF_COOKIE, { path: '/login' });
				return fail(400, { error: 'Zu viele falsche Codes – bitte erneut mit Passwort anmelden.' });
			}
			return fail(400, { error: 'Der Code stimmt nicht. Bitte den aktuellen Code aus der App eingeben.', zweiFaktor: true });
		}
		zfTicketEnde(id);
		cookies.delete(ZF_COOKIE, { path: '/login' });
		erfolg('login:' + ip);
		if (wie === 'code') log.warn('login', `${u.name} hat einen Wiederherstellungscode benutzt (noch ${zfStatus(u.id).restcodes} übrig)`);
		anmelden(u.id, u.name, cookies, url, { agent: request.headers.get('user-agent') ?? '', ip }, wie === 'code' ? ' (Wiederherstellungscode)' : ' (Zwei-Faktor)');
	},

	abbrechen: async ({ cookies }) => {
		const id = cookies.get(ZF_COOKIE);
		if (id) zfTicketEnde(id);
		cookies.delete(ZF_COOKIE, { path: '/login' });
		return {};
	}
};
