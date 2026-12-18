// E-Mail über den eigenen SMTP-Zugang (z. B. Postfach beim Mail-Anbieter).
// Das Passwort liegt getrennt als Geheimnis (secret.smtp_password) und wird nie an den Browser gegeben.
import nodemailer from 'nodemailer';
import { getSetting, setSetting } from './db';
import { listUsers } from './auth';
import { log } from './log';
import { DEFAULT_LAYOUT, layoutOf, renderMail, renderTemplate, type MailTemplates, type Rendered, type TemplateKey, type TemplateText } from '#lib/mailTemplates.ts';

export interface MailConfig {
	host: string;
	port: number;
	security: 'starttls' | 'ssl' | 'keine';
	user: string;
	from: string; // Absenderadresse
	fromName: string;
}
export const DEFAULT_MAIL: MailConfig = { host: '', port: 587, security: 'starttls', user: '', from: '', fromName: 'ViuCore' };

export interface AlertConfig {
	enabled: boolean;
	ha: boolean;
	offline: boolean;
	akku: boolean;
	pending: boolean;
	hardware: boolean; // Platte voll, RAM knapp, Überlastung, Hitze
	update: boolean;
	resolved: boolean; // auch melden, wenn es wieder in Ordnung ist
	delay: number; // Minuten, die ein Problem bestehen muss
	extra: string; // weitere Empfänger, durch Komma getrennt
}
export const DEFAULT_ALERTS: AlertConfig = {
	enabled: false,
	ha: true,
	offline: true,
	akku: true,
	pending: false,
	hardware: true,
	update: false,
	resolved: true,
	delay: 10,
	extra: ''
};

export const getMail = (): MailConfig => ({ ...DEFAULT_MAIL, ...getSetting<Partial<MailConfig>>('mail', {}) });
export const getAlerts = (): AlertConfig => ({ ...DEFAULT_ALERTS, ...getSetting<Partial<AlertConfig>>('mail_alerts', {}) });
export const hasPassword = () => !!getSetting('secret.smtp_password', '');

export function saveMail(c: MailConfig, password?: string) {
	setSetting('mail', c);
	if (password !== undefined) setSetting('secret.smtp_password', password);
}
export const saveAlerts = (a: AlertConfig) => setSetting('mail_alerts', a);

/** E-Mail ist eingerichtet (Server und Absender vorhanden) */
export function mailReady(): boolean {
	const c = getMail();
	return !!(c.host && c.from);
}

export const validEmail = (s: string) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s);

function transport() {
	const c = getMail();
	const pass = getSetting('secret.smtp_password', '');
	return nodemailer.createTransport({
		host: c.host,
		port: c.port,
		secure: c.security === 'ssl',
		requireTLS: c.security === 'starttls',
		ignoreTLS: c.security === 'keine',
		auth: c.user ? { user: c.user, pass } : undefined,
		connectionTimeout: 15_000,
		greetingTimeout: 15_000,
		socketTimeout: 30_000
	});
}

export const getTemplates = (): MailTemplates => getSetting<MailTemplates>('mail_templates', { layout: DEFAULT_LAYOUT, templates: {} });
export const saveTemplates = (t: MailTemplates) => setSetting('mail_templates', t);
const instanceName = () => getSetting('instance_name', 'ViuCore');

type Attachment = { filename: string; content: string | Buffer; contentType?: string };

async function deliver(to: string[], r: Rendered, attachments?: Attachment[]) {
	if (!mailReady()) throw new Error('E-Mail ist noch nicht eingerichtet.');
	if (!to.length) throw new Error('Kein Empfänger mit E-Mail-Adresse.');
	const c = getMail();
	await transport().sendMail({
		from: { name: c.fromName || instanceName(), address: c.from },
		to,
		subject: r.subject,
		text: r.text,
		html: r.html,
		...(attachments ? { attachments } : {})
	});
	log.info('mail', `Gesendet an ${to.length} Empfänger: ${r.subject}`);
}

/** Freie Mail im ViuCore-Stil (Layout aus den Vorlagen); text ist auch der Klartext-Teil. Optional ein Knopf mit Link. */
export async function sendMail(to: string[], subject: string, text: string, button?: { label: string; url: string }, attachments?: Attachment[]) {
	await deliver(to, renderMail({ instance: instanceName(), layout: layoutOf(getTemplates()), subject, body: text, button }), attachments);
}

/** Mail nach Vorlage (Verwaltung → E-Mail → Vorlagen); url = Ziel des Knopfs */
export async function sendTemplate(key: TemplateKey, to: string[], vars: Record<string, string>, opts: { url?: string; attachments?: Attachment[]; override?: TemplateText; store?: MailTemplates } = {}) {
	const r = renderTemplate(opts.store ?? getTemplates(), key, vars, { instance: instanceName(), url: opts.url, override: opts.override });
	await deliver(to, r, opts.attachments);
}

/** Empfänger für Benachrichtigungen: alle Admins mit E-Mail + zusätzliche Adressen */
export function alertRecipients(): string[] {
	const a = getAlerts();
	const admins = listUsers()
		.filter((u) => u.role === 'admin' && u.email)
		.map((u) => u.email);
	const extra = a.extra
		.split(/[,;\s]+/)
		.map((s) => s.trim())
		.filter(validEmail);
	return [...new Set([...admins, ...extra])];
}
