import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getSetting } from '#lib/server/db.ts';
import { getUser } from '#lib/server/auth.ts';
import { getTemplates, mailReady, saveTemplates, sendTemplate, validEmail } from '#lib/server/mail.ts';
import { DEFAULT_LAYOUT, TEMPLATES, type MailTemplates, type TemplateKey } from '#lib/mailTemplates.ts';

export const load: PageServerLoad = async ({ locals, url }) => ({
	store: getTemplates(),
	instance: getSetting('instance_name', 'ViuCore'),
	base: getSetting('base_url', '') || url.origin,
	ready: mailReady(),
	myEmail: getUser(locals.user!.id)?.email ?? ''
});

const KEYS = TEMPLATES.map((t) => t.key);
const str = (v: unknown, max: number) => String(v ?? '').slice(0, max);

/** Eingaben aus dem Editor prüfen (nur bekannte Vorlagen und Felder, Längen begrenzt) */
function clean(raw: unknown): MailTemplates {
	const r = (raw ?? {}) as MailTemplates;
	const accent = /^#[0-9a-f]{6}$/i.test(r.layout?.accent ?? '') ? r.layout.accent : DEFAULT_LAYOUT.accent;
	const out: MailTemplates = {
		layout: { accent, footer: str(r.layout?.footer ?? DEFAULT_LAYOUT.footer, 500), greeting: str(r.layout?.greeting, 200) },
		templates: {}
	};
	for (const k of KEYS) {
		const t = r.templates?.[k];
		if (!t) continue;
		out.templates[k] = {
			...(t.subject !== undefined ? { subject: str(t.subject, 200) } : {}),
			...(t.body !== undefined ? { body: str(t.body, 5000) } : {}),
			...(t.button !== undefined ? { button: str(t.button, 60) } : {})
		};
	}
	return out;
}

export const actions: Actions = {
	save: async ({ request }) => {
		saveTemplates(clean(JSON.parse(String((await request.formData()).get('json')))));
		return { ok: 'Vorlagen gespeichert.' };
	},
	// Testmail mit dem aktuellen (auch ungespeicherten) Stand und den Testdaten an die eigene Adresse
	test: async ({ request, locals, url }) => {
		const { store, key, vars, to } = JSON.parse(String((await request.formData()).get('json')));
		const me = getUser(locals.user!.id)?.email ?? '';
		const target = String(to || me);
		if (!validEmail(target)) return fail(400, { error: 'Bitte eine gültige Adresse angeben (oder im Konto eine E-Mail-Adresse hinterlegen).' });
		if (!KEYS.includes(key)) return fail(400, { error: 'Unbekannte Vorlage.' });
		if (!mailReady()) return fail(400, { error: 'E-Mail ist noch nicht eingerichtet (Verwaltung → E-Mail).' });
		const v: Record<string, string> = {};
		for (const [k, x] of Object.entries(vars ?? {})) v[k] = str(x, 2000);
		try {
			await sendTemplate(key as TemplateKey, [target], v, { store: clean(store), url: getSetting('base_url', '') || url.origin + '/admin' });
			return { ok: `Testmail „${TEMPLATES.find((t) => t.key === key)?.label}“ an ${target} geschickt (mit Testdaten).` };
		} catch (e) {
			return fail(502, { error: 'Senden fehlgeschlagen: ' + (e as Error).message });
		}
	}
};
