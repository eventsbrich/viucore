// Benachrichtigungen per E-Mail: Hinweise aus der Übersicht, sobald sie eine Weile bestehen (gesammelt in einer Mail)
import { getSetting } from './db';
import { alertRecipients, getAlerts, mailReady, sendTemplate, type AlertConfig } from './mail';
import { installStatus } from './status';

type Entry = { since: number; sent: boolean; text: string };
const g = globalThis as unknown as { __viucoreAlerts?: Map<string, Entry> };
const state = (g.__viucoreAlerts ??= new Map());

function wanted(key: string, a: AlertConfig) {
	if (key === 'ha') return a.ha;
	if (key.startsWith('offline:')) return a.offline;
	if (key.startsWith('akku:')) return a.akku;
	if (key === 'pending') return a.pending;
	if (key.startsWith('hw:')) return a.hardware;
	if (key.startsWith('update:') || key.startsWith('viucore-update:')) return a.update;
	return false;
}

export async function checkAlerts() {
	const a = getAlerts();
	if (!a.enabled || !mailReady()) {
		state.clear();
		return;
	}
	const now = Date.now();
	const current = installStatus().warnings.filter((w) => wanted(w.key, a));
	const keys = new Set(current.map((w) => w.key));
	for (const w of current) {
		const e = state.get(w.key);
		if (e) e.text = w.text;
		else state.set(w.key, { since: now, sent: false, text: w.text });
	}
	const due: [string, Entry][] = [...state].filter(([k, e]) => keys.has(k) && !e.sent && now - e.since >= a.delay * 60_000);
	const resolved: Entry[] = [];
	for (const [k, e] of [...state]) {
		if (keys.has(k)) continue;
		state.delete(k);
		if (e.sent && a.resolved) resolved.push(e);
	}
	if (!due.length && !resolved.length) return;
	const to = alertRecipients();
	if (!to.length) return;
	const titel = due.length ? (due.length === 1 ? due[0][1].text : `${due.length} neue Hinweise`) : 'Wieder alles in Ordnung';
	const base = getSetting('base_url', '');
	try {
		await sendTemplate(
			'hinweise',
			to,
			{
				titel,
				anzahl: String(due.length),
				neu: due.map(([, e]) => '• ' + e.text).join('\n'),
				behoben: resolved.map((e) => '• ' + e.text.replace(/ \(zuletzt .*\)$/, '')).join('\n')
			},
			{ url: base ? base + '/admin' : undefined }
		);
		for (const [, e] of due) e.sent = true;
	} catch (e) {
		console.error('[ViuCore] Benachrichtigung nicht gesendet:', (e as Error).message);
	}
}
