// E-Mail-Vorlagen: Standardtexte, Platzhalter, Testdaten und die HTML-Darstellung.
// Reine Logik – der Server verschickt damit, die Verwaltung zeigt damit die Live-Vorschau (identisches Ergebnis).

export type TemplateKey = 'hinweise' | 'passwort' | 'test' | 'protokoll';

export interface TemplateText {
	subject: string;
	body: string;
	button: string;
}
export interface MailLayout {
	accent: string; // Farbe des Knopfs und der Kopfzeile
	footer: string;
	greeting: string; // leer = keine Anrede-Zeile davor
}
export interface MailTemplates {
	layout: MailLayout;
	templates: Partial<Record<TemplateKey, Partial<TemplateText>>>;
}

export interface VarDef {
	name: string;
	label: string;
}
export interface TemplateDef {
	key: TemplateKey;
	label: string;
	when: string;
	vars: VarDef[];
	defaults: TemplateText;
	/** Mehrere Sätze Testdaten zum Durchschalten in der Vorschau */
	samples: Record<string, string>[];
	hasButton: boolean;
}

export const DEFAULT_LAYOUT: MailLayout = {
	accent: '#ffb878',
	footer: 'Diese Nachricht kommt von deiner ViuCore-Installation.',
	greeting: ''
};

export const TEMPLATES: TemplateDef[] = [
	{
		key: 'hinweise',
		label: 'Hinweise',
		when: 'Wenn ein Problem eine Weile besteht (Tablet offline, Akku leer, Home Assistant weg …) – und wenn es behoben ist.',
		vars: [
			{ name: 'titel', label: 'Kurzfassung' },
			{ name: 'neu', label: 'Neue Hinweise (Liste)' },
			{ name: 'behoben', label: 'Wieder in Ordnung (Liste)' },
			{ name: 'anzahl', label: 'Anzahl neuer Hinweise' },
			{ name: 'instanz', label: 'Name der Installation' }
		],
		defaults: {
			subject: '{{titel}}',
			body: '{{#neu}}**Neue Hinweise:**\n{{neu}}{{/neu}}\n\n{{#behoben}}**Wieder in Ordnung:**\n{{behoben}}{{/behoben}}',
			button: 'Übersicht öffnen'
		},
		samples: [
			{ titel: 'Tablet „Küche“ ist offline', neu: '• Tablet „Küche“ ist offline (zuletzt vor 14 Minuten)', behoben: '', anzahl: '1', instanz: 'ViuCore' },
			{ titel: '2 neue Hinweise', neu: '• Tablet „Flur“ hat nur noch 8 % Akku\n• Home Assistant ist nicht erreichbar', behoben: '• Tablet „Küche“ ist offline', anzahl: '2', instanz: 'Haus Brich' },
			{ titel: 'Wieder alles in Ordnung', neu: '', behoben: '• Home Assistant ist nicht erreichbar', anzahl: '0', instanz: 'ViuCore' }
		],
		hasButton: true
	},
	{
		key: 'passwort',
		label: 'Passwort vergessen',
		when: 'Wenn jemand auf der Anmeldeseite „Passwort vergessen“ wählt.',
		vars: [
			{ name: 'name', label: 'Name des Kontos' },
			{ name: 'gueltig', label: 'Gültigkeit des Links' },
			{ name: 'instanz', label: 'Name der Installation' }
		],
		defaults: {
			subject: 'Passwort zurücksetzen',
			body: 'Hallo {{name}},\n\njemand (hoffentlich du) möchte das Passwort für ViuCore zurücksetzen. Der Link gilt {{gueltig}}.\n\nWenn du das nicht warst, ignoriere diese Mail einfach.',
			button: 'Neues Passwort festlegen'
		},
		samples: [
			{ name: 'Max', gueltig: 'eine Stunde', instanz: 'ViuCore' },
			{ name: 'Oma Erika', gueltig: 'eine Stunde', instanz: 'Haus Brich' }
		],
		hasButton: true
	},
	{
		key: 'test',
		label: 'Testmail',
		when: 'Beim Knopf „Testmail senden“ unter Verwaltung → E-Mail.',
		vars: [
			{ name: 'name', label: 'Wer testet' },
			{ name: 'instanz', label: 'Name der Installation' }
		],
		defaults: { subject: 'Testmail', body: 'Wenn du das liest, kann ViuCore E-Mails verschicken. 🎉', button: 'ViuCore öffnen' },
		samples: [{ name: 'Max', instanz: 'ViuCore' }],
		hasButton: true
	},
	{
		key: 'protokoll',
		label: 'Protokoll senden',
		when: 'Wenn das Protokoll per E-Mail verschickt wird (Datei im Anhang).',
		vars: [
			{ name: 'absender', label: 'Wer sendet' },
			{ name: 'nachricht', label: 'Nachricht (optional)' },
			{ name: 'instanz', label: 'Name der Installation' }
		],
		defaults: {
			subject: 'Protokoll',
			body: '{{absender}} schickt das ViuCore-Protokoll (Datei im Anhang).{{#nachricht}}\n\n**Nachricht:**\n{{nachricht}}{{/nachricht}}',
			button: ''
		},
		samples: [
			{ absender: 'Max', nachricht: 'Seit gestern Abend hängt das Tablet im Flur ab und zu.', instanz: 'ViuCore' },
			{ absender: 'Max', nachricht: '', instanz: 'ViuCore' }
		],
		hasButton: false
	}
];

export const templateDef = (k: TemplateKey) => TEMPLATES.find((t) => t.key === k)!;

/** Gespeicherte Änderungen mit den Standardtexten zusammenführen */
export function effective(store: MailTemplates | undefined, k: TemplateKey): TemplateText {
	const d = templateDef(k).defaults;
	const o = store?.templates?.[k] ?? {};
	return { subject: o.subject ?? d.subject, body: o.body ?? d.body, button: o.button ?? d.button };
}
export const layoutOf = (store?: MailTemplates): MailLayout => ({ ...DEFAULT_LAYOUT, ...(store?.layout ?? {}) });

/** Platzhalter füllen: {{name}} und Abschnitte {{#name}}…{{/name}} (nur wenn name nicht leer ist) */
export function fill(tpl: string, vars: Record<string, string>): string {
	const sec = tpl.replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, n: string, inner: string) => ((vars[n] ?? '').trim() ? inner : ''));
	return sec
		.replace(/\{\{(\w+)\}\}/g, (_, n: string) => vars[n] ?? '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
/** **fett** → <b> (nach dem Escapen) */
const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1');
const color = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : DEFAULT_LAYOUT.accent);
/** Dunkle oder helle Schrift auf dem Knopf, je nach Akzentfarbe */
function onAccent(c: string) {
	const n = parseInt(color(c).slice(1), 16);
	const l = ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255;
	return l > 0.6 ? '#0b0e13' : '#ffffff';
}

export interface Rendered {
	subject: string;
	text: string;
	html: string;
}

/** Fertige Mail (Betreff mit Installationsname, Klartext und HTML) */
export function renderMail(opts: { instance: string; layout: MailLayout; subject: string; body: string; button?: { label: string; url: string } }): Rendered {
	const { instance, layout } = opts;
	const accent = color(layout.accent);
	const body = (layout.greeting.trim() ? layout.greeting.trim() + '\n\n' : '') + opts.body;
	const paras = body
		.split(/\n{2,}/)
		.filter((p) => p.trim())
		.map((p) => `<p style="margin:0 0 14px;line-height:1.5">${inline(p)}</p>`)
		.join('');
	const btn =
		opts.button && opts.button.label
			? `<p style="margin:22px 0"><a href="${esc(opts.button.url)}" style="background:${accent};color:${onAccent(accent)};text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px;display:inline-block">${esc(opts.button.label)}</a></p>`
			: '';
	const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f4f2f7;padding:24px 12px;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#1b1830">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:18px;padding:28px">
<div style="font-size:12px;letter-spacing:3px;color:#8a5a2b;font-weight:700"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${accent};margin-right:8px;vertical-align:1px"></span>${esc(instance.toUpperCase())}</div>
<h1 style="font-size:20px;line-height:1.3;margin:8px 0 18px">${esc(plain(opts.subject))}</h1>${paras}${btn}
${layout.footer.trim() ? `<p style="margin:24px 0 0;font-size:12px;color:#6f6a85">${inline(layout.footer.trim())}</p>` : ''}</div></body></html>`;
	const text = plain(body) + (opts.button && opts.button.label ? `\n\n${opts.button.label}: ${opts.button.url}` : '') + (layout.footer.trim() ? `\n\n-- \n${plain(layout.footer.trim())}` : '');
	return { subject: `${instance}: ${plain(opts.subject)}`, text, html };
}

/** Vorlage mit Werten füllen und darstellen */
export function renderTemplate(store: MailTemplates | undefined, k: TemplateKey, vars: Record<string, string>, opts: { instance: string; url?: string; override?: TemplateText }): Rendered {
	const t = opts.override ?? effective(store, k);
	const v = { instanz: opts.instance, ...vars };
	return renderMail({
		instance: opts.instance,
		layout: layoutOf(store),
		subject: fill(t.subject, v) || templateDef(k).label,
		body: fill(t.body, v),
		button: t.button && opts.url ? { label: fill(t.button, v), url: opts.url } : undefined
	});
}
