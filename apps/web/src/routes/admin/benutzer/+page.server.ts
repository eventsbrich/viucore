import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	adminCount,
	checkName,
	checkPassword,
	createUser,
	deleteUser,
	endSessions,
	findUserByName,
	getUser,
	listUsers,
	setPassword,
	updateUser,
	SESSION_COOKIE
} from '#lib/server/auth.ts';
import { ago } from '#lib/server/status.ts';
import { isRole } from '#lib/roles.ts';
import { mailReady } from '#lib/server/mail.ts';
import { log } from '#lib/server/log.ts';
import { setzeZfPflicht, zfAus, zfPflicht } from '#lib/server/zweifaktor.ts';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export const load: PageServerLoad = async ({ locals }) => ({
	users: listUsers().map((u) => ({ ...u, last: ago(u.lastLogin) })),
	me: locals.user!.id,
	meZf: !!locals.user!.zf,
	mail: mailReady(),
	zfPflicht: zfPflicht()
});

export const actions: Actions = {
	create: async ({ request }) => {
		const f = await request.formData();
		const name = str(f, 'name');
		const role = str(f, 'role');
		const email = str(f, 'email');
		const pw = String(f.get('pw') ?? '');
		const err = checkName(name) || checkPassword(pw) || (!isRole(role) ? 'Bitte eine Rolle wählen.' : '') || (email && !EMAIL.test(email) ? 'Die E-Mail-Adresse sieht nicht richtig aus.' : '');
		if (err) return fail(400, { scope: 'create', error: err });
		if (findUserByName(name)) return fail(400, { scope: 'create', error: `Den Benutzernamen „${name}“ gibt es schon.` });
		const u = createUser(name, pw, role);
		if (email) updateUser(u.id, { email });
		return { scope: 'create', ok: `„${name}“ wurde angelegt.` };
	},

	update: async ({ request, locals }) => {
		const f = await request.formData();
		const id = str(f, 'id');
		const role = str(f, 'role');
		const email = str(f, 'email');
		const u = getUser(id);
		if (!u) return fail(404, { scope: id, error: 'Benutzer nicht gefunden.' });
		if (!isRole(role)) return fail(400, { scope: id, error: 'Unbekannte Rolle.' });
		if (email && !EMAIL.test(email)) return fail(400, { scope: id, error: 'Die E-Mail-Adresse sieht nicht richtig aus.' });
		if (u.role === 'admin' && role !== 'admin') {
			if (id === locals.user!.id) return fail(400, { scope: id, error: 'Die eigene Admin-Rolle kann man sich nicht selbst nehmen.' });
			if (adminCount() <= 1) return fail(400, { scope: id, error: 'Es muss mindestens einen Admin geben.' });
		}
		updateUser(id, { role, email });
		return { scope: id, ok: 'Gespeichert.' };
	},

	password: async ({ request, locals, cookies }) => {
		const f = await request.formData();
		const id = str(f, 'id');
		const pw = String(f.get('pw') ?? '');
		const err = checkPassword(pw);
		if (err) return fail(400, { scope: id, error: err });
		if (!getUser(id)) return fail(404, { scope: id, error: 'Benutzer nicht gefunden.' });
		setPassword(id, pw);
		// andere Geräte dieses Benutzers abmelden (die eigene Sitzung bleibt)
		endSessions(id, id === locals.user!.id ? cookies.get(SESSION_COOKIE) : undefined);
		return { scope: id, ok: 'Neues Passwort gesetzt – andere Anmeldungen wurden beendet.' };
	},

	logout: async ({ request, locals, cookies }) => {
		const id = str(await request.formData(), 'id');
		endSessions(id, id === locals.user!.id ? cookies.get(SESSION_COOKIE) : undefined);
		return { scope: id, ok: 'Auf allen anderen Geräten abgemeldet.' };
	},

	zfReset: async ({ request, locals }) => {
		const id = str(await request.formData(), 'id');
		const u = getUser(id);
		if (!u) return fail(404, { scope: id, error: 'Benutzer nicht gefunden.' });
		if (id === locals.user!.id) return fail(400, { scope: id, error: 'Das eigene Zwei-Faktor-Verfahren unter „Mein Konto“ ändern.' });
		zfAus(id);
		endSessions(id);
		log.warn('sicherheit', `Zwei-Faktor-Anmeldung von „${u.name}“ zurückgesetzt durch ${locals.user!.name}`);
		return { scope: id, ok: `Zwei-Faktor für „${u.name}“ zurückgesetzt und überall abgemeldet. ${u.role === 'admin' && zfPflicht() ? 'Bei der nächsten Anmeldung muss es neu eingerichtet werden.' : ''}` };
	},

	zfPflicht: async ({ request, locals }) => {
		const an = str(await request.formData(), 'an') === 'ja';
		if (an && !locals.user!.zf) return fail(400, { scope: 'zf', error: 'Richte zuerst für dein eigenes Konto die Zwei-Faktor-Anmeldung ein (Mein Konto) – sonst sperrst du dich aus.' });
		setzeZfPflicht(an);
		log.info('sicherheit', `Zwei-Faktor-Pflicht für Admins ${an ? 'eingeschaltet' : 'ausgeschaltet'} von ${locals.user!.name}`);
		return { scope: 'zf', ok: an ? 'Zwei-Faktor ist jetzt Pflicht für alle Admins.' : 'Zwei-Faktor ist für Admins wieder freiwillig.' };
	},

	remove: async ({ request, locals }) => {
		const id = str(await request.formData(), 'id');
		const u = getUser(id);
		if (!u) return fail(404, { scope: id, error: 'Benutzer nicht gefunden.' });
		if (id === locals.user!.id) return fail(400, { scope: id, error: 'Das eigene Konto kann man nicht löschen.' });
		if (u.role === 'admin' && adminCount() <= 1) return fail(400, { scope: id, error: 'Es muss mindestens einen Admin geben.' });
		deleteUser(id);
		return { scope: 'create', ok: `„${u.name}“ wurde gelöscht.` };
	}
};
