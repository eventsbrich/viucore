// Anbindung an Node-RED, n8n & Co.: API-Token für eingehende Aufrufe, Webhooks für ausgehende (Widget „Flow starten“)
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { getSetting, setSetting, deleteSetting } from './db';
import { log } from './log';

const KEY = 'secret.api';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
type Secret = { hash: string; created: string; lastUsed?: string };

export function apiStatus(): { enabled: boolean; created?: string; lastUsed?: string } {
	const s = getSetting<Secret | null>(KEY, null);
	return s ? { enabled: true, created: s.created, lastUsed: s.lastUsed } : { enabled: false };
}
export function newApiToken(): string {
	const token = 'wda_' + randomBytes(24).toString('base64url');
	setSetting(KEY, { hash: sha(token), created: new Date().toISOString() } satisfies Secret);
	return token;
}
export const revokeApi = () => deleteSetting(KEY);
export function checkApiToken(header: string | null): boolean {
	const s = getSetting<Secret | null>(KEY, null);
	const m = /^Bearer\s+(\S+)$/i.exec(header ?? '');
	if (!s || !m) return false;
	const a = Buffer.from(sha(m[1]), 'hex');
	const b = Buffer.from(s.hash, 'hex');
	const ok = a.length === b.length && timingSafeEqual(a, b);
	if (ok && (!s.lastUsed || Date.now() - Date.parse(s.lastUsed) > 60_000)) setSetting(KEY, { ...s, lastUsed: new Date().toISOString() });
	return ok;
}

// ---------- Webhooks (ViuCore → Flow) ----------
export interface Webhook {
	id: string;
	name: string;
	url: string;
	method: 'POST' | 'GET';
	lastStatus?: number;
	lastAt?: string;
}
export const listWebhooks = () => getSetting<Webhook[]>('webhooks', []);
export function saveWebhook(h: { id?: string; name: string; url: string; method: 'POST' | 'GET' }): Webhook {
	if (!/^https?:\/\/[^\s]+$/i.test(h.url)) throw new Error('Adresse muss mit http:// oder https:// beginnen');
	if (!h.name.trim()) throw new Error('Bitte einen Namen eingeben');
	const list = listWebhooks();
	const id = h.id || randomBytes(5).toString('hex');
	const item: Webhook = { ...list.find((x) => x.id === id), id, name: h.name.trim(), url: h.url.trim(), method: h.method === 'GET' ? 'GET' : 'POST' };
	setSetting('webhooks', list.some((x) => x.id === id) ? list.map((x) => (x.id === id ? item : x)) : [...list, item]);
	return item;
}
export const deleteWebhook = (id: string) => setSetting('webhooks', listWebhooks().filter((x) => x.id !== id));

/** Webhook auslösen; Antwort (Text, gekürzt) zurückgeben – n8n/Node-RED können damit z. B. „Erledigt“ melden */
export async function fireWebhook(id: string, payload: Record<string, unknown>): Promise<{ ok: boolean; status: number; text: string }> {
	const h = listWebhooks().find((x) => x.id === id);
	if (!h) throw new Error('Webhook nicht gefunden');
	let status = 0;
	let text = '';
	try {
		const body = JSON.stringify({ source: 'viucore', webhook: h.name, at: new Date().toISOString(), ...payload });
		const url = new URL(h.url);
		if (h.method === 'GET') for (const [k, v] of Object.entries(payload)) url.searchParams.set(k, String(v));
		const r = await fetch(url, {
			method: h.method,
			headers: h.method === 'POST' ? { 'Content-Type': 'application/json', 'User-Agent': 'ViuCore' } : { 'User-Agent': 'ViuCore' },
			body: h.method === 'POST' ? body : undefined,
			signal: AbortSignal.timeout(15_000)
		});
		status = r.status;
		const raw = (await r.text()).trim();
		// JSON-Antwort mit „message“/„text“ bevorzugen
		try {
			const j = JSON.parse(raw);
			text = String(j?.message ?? j?.text ?? (typeof j === 'string' ? j : ''));
		} catch {
			text = raw.startsWith('<') ? '' : raw;
		}
		text = text.slice(0, 200);
	} catch (e) {
		text = (e as Error).name === 'TimeoutError' ? 'Keine Antwort (Zeitüberschreitung)' : 'Nicht erreichbar';
	}
	setSetting('webhooks', listWebhooks().map((x) => (x.id === id ? { ...x, lastStatus: status, lastAt: new Date().toISOString() } : x)));
	log.info('automation', `Webhook „${h.name}“ → ${status || 'Fehler'}`);
	return { ok: status >= 200 && status < 300, status, text };
}
