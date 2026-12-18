import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { setSetting } from '#lib/server/db.ts';
import { getUser } from '#lib/server/auth.ts';
import {
	alertRecipients,
	getAlerts,
	getMail,
	hasPassword,
	mailReady,
	saveAlerts,
	saveMail,
	sendTemplate,
	validEmail,
	type MailConfig
} from '#lib/server/mail.ts';

export const load: PageServerLoad = async ({ locals }) => ({
	mail: getMail(),
	hasPassword: hasPassword(),
	ready: mailReady(),
	alerts: getAlerts(),
	recipients: alertRecipients(),
	myEmail: getUser(locals.user!.id)?.email ?? ''
});

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export const actions: Actions = {
	smtp: async ({ request, url }) => {
		const f = await request.formData();
		const c: MailConfig = {
			host: s(f, 'host'),
			port: Math.round(Number(s(f, 'port'))) || 587,
			security: s(f, 'security') === 'ssl' ? 'ssl' : s(f, 'security') === 'keine' ? 'keine' : 'starttls',
			user: s(f, 'user'),
			from: s(f, 'from'),
			fromName: s(f, 'fromName').slice(0, 60)
		};
		if (!/^[a-z0-9.-]+$/i.test(c.host)) return fail(400, { scope: 'smtp', error: 'Bitte den Postausgangsserver angeben, z. B. mail.gmx.net' });
		if (c.port < 1 || c.port > 65535) return fail(400, { scope: 'smtp', error: 'Ungültiger Port.' });
		if (!validEmail(c.from)) return fail(400, { scope: 'smtp', error: 'Bitte eine gültige Absenderadresse angeben.' });
		const pw = String(f.get('password') ?? '');
		// leeres Passwortfeld = bisheriges behalten; „entfernen“ löscht es
		saveMail(c, f.get('clearPassword') === 'ja' ? '' : pw ? pw : undefined);
		// Adresse für Links in E-Mails (so, wie der Admin ViuCore gerade erreicht)
		setSetting('base_url', url.origin);
		return { scope: 'smtp', ok: 'Gespeichert. Schick dir zur Probe eine Testmail.' };
	},

	test: async ({ request, url, locals }) => {
		const to = s(await request.formData(), 'to');
		if (!validEmail(to)) return fail(400, { scope: 'test', error: 'Bitte eine gültige Empfängeradresse angeben.' });
		try {
			await sendTemplate('test', [to], { name: locals.user?.name ?? '' }, { url: url.origin + '/admin' });
		} catch (e) {
			return fail(502, { scope: 'test', error: 'Senden fehlgeschlagen: ' + (e as Error).message });
		}
		return { scope: 'test', ok: `Testmail an ${to} verschickt.` };
	},

	alerts: async ({ request }) => {
		const f = await request.formData();
		const on = (k: string) => f.get(k) === 'ja';
		const extra = s(f, 'extra');
		const bad = extra
			.split(/[,;\s]+/)
			.filter(Boolean)
			.filter((e) => !validEmail(e));
		if (bad.length) return fail(400, { scope: 'alerts', error: `Ungültige Adresse: ${bad[0]}` });
		saveAlerts({
			enabled: on('enabled'),
			ha: on('ha'),
			offline: on('offline'),
			akku: on('akku'),
			pending: on('pending'),
			hardware: on('hardware'),
			update: on('update'),
			resolved: on('resolved'),
			delay: Math.min(240, Math.max(1, Math.round(Number(s(f, 'delay'))) || 10)),
			extra
		});
		return { scope: 'alerts', ok: 'Benachrichtigungen gespeichert.' };
	}
};
