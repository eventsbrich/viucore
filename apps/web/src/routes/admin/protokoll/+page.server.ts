import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { clearLogs, DEBUG_HOURS, getLogSettings, log, logSize, recentLines, saveLogSettings, type LogLevel } from '#lib/server/log.ts';
import { buildReport, reportName } from '#lib/server/logreport.ts';
import { mailReady, sendTemplate, validEmail } from '#lib/server/mail.ts';
import { getUser } from '#lib/server/auth.ts';

export const load: PageServerLoad = async ({ locals }) => {
	const s = getLogSettings();
	return {
		level: s.level,
		debugUntil: s.debugUntil,
		recipient: s.recipient || (locals.user ? (getUser(locals.user.id)?.email ?? '') : ''),
		lines: recentLines(400),
		size: logSize(),
		mail: mailReady(),
		debugHours: DEBUG_HOURS
	};
};

const LEVELS: LogLevel[] = ['aus', 'normal', 'debug'];

export const actions: Actions = {
	level: async ({ request, locals }) => {
		const level = String((await request.formData()).get('level')) as LogLevel;
		if (!LEVELS.includes(level)) return fail(400, { error: 'Unbekannte Stufe.' });
		const s = getLogSettings();
		// Wechsel noch auf der alten Stufe vermerken, damit „aus“ auch sichtbar wird
		log.info('protokoll', `Stufe ${s.level} → ${level} (${locals.user?.name})`);
		saveLogSettings({ ...s, level, debugUntil: level === 'debug' ? Date.now() + DEBUG_HOURS * 3600_000 : 0 });
		log.info('protokoll', `Stufe ist jetzt ${level}`);
		return { ok: level === 'debug' ? `Debug ist an – endet automatisch nach ${DEBUG_HOURS} Stunden.` : level === 'aus' ? 'Protokoll ist aus.' : 'Protokoll auf „Normal“.' };
	},
	clear: async ({ locals }) => {
		clearLogs();
		log.info('protokoll', `Geleert von ${locals.user?.name}`);
		return { ok: 'Protokoll geleert.' };
	},
	send: async ({ request, locals }) => {
		const f = await request.formData();
		const to = String(f.get('to') ?? '')
			.split(/[,;\s]+/)
			.map((s) => s.trim())
			.filter(Boolean);
		const note = String(f.get('note') ?? '').trim().slice(0, 2000);
		if (!mailReady()) return fail(400, { scope: 'send', error: 'E-Mail ist noch nicht eingerichtet (Verwaltung → E-Mail).' });
		if (!to.length || !to.every(validEmail) || to.length > 5) return fail(400, { scope: 'send', error: 'Bitte eine oder mehrere gültige E-Mail-Adressen angeben.' });
		const s = getLogSettings();
		saveLogSettings({ ...s, recipient: to.join(', ') });
		try {
			// für die Mail höchstens die neuesten 4 MB
			const report = buildReport(4 * 1024 * 1024);
			await sendTemplate('protokoll', to, { absender: locals.user?.name ?? 'ViuCore', nachricht: note }, { attachments: [{ filename: reportName(), content: report, contentType: 'text/plain; charset=utf-8' }] });
			return { scope: 'send', ok: `Protokoll an ${to.join(', ')} gesendet.` };
		} catch (e) {
			log.warn('protokoll', 'Senden fehlgeschlagen:', (e as Error).message);
			return fail(502, { scope: 'send', error: 'Senden fehlgeschlagen: ' + (e as Error).message });
		}
	}
};
