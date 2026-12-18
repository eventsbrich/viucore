// MCP-Server (Model Context Protocol, „Streamable HTTP“ ohne Streaming): Claude & Co. steuern ViuCore.
// Endpunkt /mcp, Anmeldung per Bearer-Token (in der Verwaltung unter „Sprache & KI“ erzeugt, nur als Hash gespeichert).
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { deleteSetting, getSetting, listPages, setSetting } from './db';
import { devicePages, getShowing, isOnline, listDevices, sendToDevice, type Device } from './devices';
import { ha } from './ha';
import { announce, converse } from './assist';
import { viucoreVersion } from './version';
import { log } from './log';
import { brauchtPin } from './pin';

// ---------- Token ----------
interface McpSecret {
	hash: string;
	created: string;
	lastUsed?: string;
}
const KEY = 'secret.mcp';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export function mcpStatus(): { enabled: boolean; created?: string; lastUsed?: string } {
	const s = getSetting<McpSecret | null>(KEY, null);
	return s ? { enabled: true, created: s.created, lastUsed: s.lastUsed } : { enabled: false };
}
/** Neues Token – wird nur dieses eine Mal im Klartext zurückgegeben */
export function newMcpToken(): string {
	const token = 'wd_' + randomBytes(24).toString('base64url');
	setSetting(KEY, { hash: sha(token), created: new Date().toISOString() } satisfies McpSecret);
	return token;
}
export const revokeMcp = () => deleteSetting(KEY);

let lastTouch = 0;
export function checkMcpToken(header: string | null): boolean {
	const s = getSetting<McpSecret | null>(KEY, null);
	const m = /^Bearer\s+(\S+)$/i.exec(header ?? '');
	if (!s || !m) return false;
	const a = Buffer.from(sha(m[1]), 'hex');
	const b = Buffer.from(s.hash, 'hex');
	const ok = a.length === b.length && timingSafeEqual(a, b);
	if (ok && Date.now() - lastTouch > 60_000) {
		lastTouch = Date.now();
		setSetting(KEY, { ...s, lastUsed: new Date().toISOString() });
	}
	return ok;
}

// ---------- Werkzeuge ----------
// Schalten nur in diesen Bereichen – Schlösser, Alarmanlagen, Garagentore bewusst nicht
const SAFE_DOMAINS = new Set([
	'light', 'switch', 'fan', 'cover', 'climate', 'media_player', 'scene', 'script', 'button', 'input_button',
	'input_boolean', 'input_select', 'select', 'input_number', 'number', 'vacuum', 'lawn_mower', 'timer', 'humidifier', 'water_heater'
]);

type Json = Record<string, unknown>;
interface Tool {
	name: string;
	description: string;
	inputSchema: Json;
	run: (a: Json) => Promise<unknown> | unknown;
}

const str = (v: unknown, max = 300) => String(v ?? '').trim().slice(0, max);
function findDevices(sel: string): Device[] {
	const all = listDevices().filter((d) => d.status === 'active');
	const s = sel.trim().toLowerCase();
	if (!s || s === 'alle' || s === 'all') return all;
	return all.filter((d) => d.id === sel || d.name.toLowerCase() === s || d.name.toLowerCase().includes(s));
}
function findPage(sel: string) {
	const s = sel.trim().toLowerCase();
	const pages = listPages();
	return pages.find((p) => p.slug === s) ?? pages.find((p) => p.title.toLowerCase() === s) ?? pages.find((p) => p.title.toLowerCase().includes(s));
}

const TOOLS: Tool[] = [
	{
		name: 'viucore_overview',
		description: 'Übersicht: alle Seiten (Slug, Titel) und alle Tablets (Name, online, welche Seite sie gerade zeigen, welche Seiten sie haben).',
		inputSchema: { type: 'object', properties: {} },
		run: () => ({
			pages: listPages().map((p) => ({ slug: p.slug, title: p.title })),
			tablets: listDevices()
				.filter((d) => d.status === 'active')
				.map((d) => ({ id: d.id, name: d.name, online: isOnline(d.id), showing: getShowing(d.id)?.page ?? null, pages: devicePages(d) }))
		})
	},
	{
		name: 'show_page',
		description: 'Zeigt sofort eine Seite auf einem Tablet (oder auf allen). Die Seite muss dem Tablet zugewiesen sein.',
		inputSchema: {
			type: 'object',
			properties: { tablet: { type: 'string', description: 'Name oder ID des Tablets, „alle“ für alle' }, page: { type: 'string', description: 'Slug oder Titel der Seite' } },
			required: ['tablet', 'page']
		},
		run: (a) => {
			const page = findPage(str(a.page));
			if (!page) throw new Error(`Seite „${str(a.page)}“ gibt es nicht.`);
			const ds = findDevices(str(a.tablet));
			if (!ds.length) throw new Error(`Kein Tablet „${str(a.tablet)}“ gefunden.`);
			const done: string[] = [];
			const skipped: string[] = [];
			for (const d of ds) {
				if (devicePages(d).includes(page.slug)) {
					sendToDevice(d.id, { type: 'show', page: page.slug });
					done.push(d.name);
				} else skipped.push(d.name);
			}
			return { page: page.title, shownOn: done, notAssigned: skipped };
		}
	},
	{
		name: 'show_message',
		description: 'Blendet eine Nachricht groß auf Tablets ein (z. B. „Essen ist fertig“).',
		inputSchema: {
			type: 'object',
			properties: {
				text: { type: 'string', description: 'Nachricht, höchstens 160 Zeichen' },
				tablet: { type: 'string', description: 'Name oder ID, Standard „alle“' },
				seconds: { type: 'number', description: 'Anzeigedauer in Sekunden (3–120, Standard 15)' }
			},
			required: ['text']
		},
		run: (a) => {
			const text = str(a.text, 160);
			if (!text) throw new Error('Text fehlt');
			const seconds = Math.min(120, Math.max(3, Number(a.seconds) || 15));
			const ds = findDevices(str(a.tablet) || 'alle');
			for (const d of ds) sendToDevice(d.id, { type: 'message', text, seconds });
			return { shownOn: ds.map((d) => d.name), seconds };
		}
	},
	{
		name: 'find_entities',
		description: 'Sucht Geräte/Entitäten in Home Assistant nach Name oder ID, optional nur ein Bereich (light, switch, cover, climate, sensor …).',
		inputSchema: {
			type: 'object',
			properties: { search: { type: 'string' }, domain: { type: 'string' }, limit: { type: 'number', description: 'Standard 40' } }
		},
		run: (a) => {
			const q = str(a.search).toLowerCase();
			const dom = str(a.domain);
			const limit = Math.min(200, Number(a.limit) || 40);
			return [...ha.states.values()]
				.filter((s) => (!dom || s.entity_id.startsWith(dom + '.')) && (!q || s.entity_id.includes(q) || String(s.attributes.friendly_name ?? '').toLowerCase().includes(q)))
				.slice(0, limit)
				.map((s) => ({ entity_id: s.entity_id, name: s.attributes.friendly_name ?? null, state: s.state, unit: s.attributes.unit_of_measurement ?? null }));
		}
	},
	{
		name: 'get_state',
		description: 'Zustand und Attribute einer Entität.',
		inputSchema: { type: 'object', properties: { entity_id: { type: 'string' } }, required: ['entity_id'] },
		run: (a) => {
			const s = ha.states.get(str(a.entity_id));
			if (!s) throw new Error('Entität nicht gefunden');
			return s;
		}
	},
	{
		name: 'call_service',
		description:
			'Schaltet ein Gerät über einen Home-Assistant-Dienst, z. B. light.turn_on, cover.close_cover, climate.set_temperature. Erlaubt: Licht, Schalter, Lüfter, Rollos, Heizung, Medien, Szenen, Skripte, Knöpfe, Auswahlen, Saug-/Mähroboter, Timer. Schlösser und Alarmanlagen sind gesperrt.',
		inputSchema: {
			type: 'object',
			properties: {
				domain: { type: 'string' },
				service: { type: 'string' },
				entity_id: { type: 'string' },
				data: { type: 'object', description: 'z. B. {"brightness_pct": 50} oder {"temperature": 21}' }
			},
			required: ['domain', 'service', 'entity_id']
		},
		run: async (a) => {
			const domain = str(a.domain);
			const service = str(a.service);
			const entity = str(a.entity_id);
			if (!/^[a-z_]+$/.test(domain) || !/^[a-z_]+$/.test(service)) throw new Error('Ungültiger Dienst');
			const target = entity.split('.')[0];
			if (!SAFE_DOMAINS.has(domain) && domain !== 'homeassistant') throw new Error(`Bereich „${domain}“ ist für KI-Zugriff gesperrt.`);
			if (!SAFE_DOMAINS.has(target)) throw new Error(`„${entity}“ darf nicht geschaltet werden.`);
			if (!ha.states.has(entity)) throw new Error('Entität nicht gefunden');
			if (brauchtPin([entity])) throw new Error(`„${entity}“ ist PIN-geschützt und lässt sich nur am Tablet mit PIN schalten.`);
			const data = (a.data && typeof a.data === 'object' ? a.data : {}) as Json;
			for (const k of ['entity_id', 'device_id', 'area_id', 'label_id', 'floor_id']) delete data[k];
			await ha.callService(domain, service, data, { entity_id: entity });
			log.info('mcp', `${domain}.${service} → ${entity}`);
			return { ok: true };
		}
	},
	{
		name: 'ask_home_assistant',
		description: 'Gibt einen Satz an Home Assistant Assist weiter (z. B. „Mach im Wohnzimmer das Licht an“) und liefert die Antwort.',
		inputSchema: { type: 'object', properties: { text: { type: 'string' }, agent: { type: 'string', description: 'optional, z. B. conversation.home_assistant' } }, required: ['text'] },
		run: async (a) => converse(str(a.text, 500), str(a.agent, 100))
	},
	{
		name: 'announce_alexa',
		description: 'Durchsage auf einem Amazon Echo (braucht „Alexa Media Player“ in Home Assistant).',
		inputSchema: { type: 'object', properties: { echo: { type: 'string', description: 'media_player.… des Echos' }, text: { type: 'string' } }, required: ['echo', 'text'] },
		run: async (a) => {
			const echo = str(a.echo, 100);
			if (!/^media_player\.[a-z0-9_]+$/.test(echo)) throw new Error('Ungültiger Echo');
			await announce(echo, str(a.text, 200));
			return { ok: true };
		}
	}
];

// ---------- JSON-RPC ----------
interface Rpc {
	jsonrpc: '2.0';
	id?: string | number | null;
	method: string;
	params?: Json;
}
const ok = (id: Rpc['id'], result: unknown) => ({ jsonrpc: '2.0', id, result });
const fail = (id: Rpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } });

export async function handleRpc(m: Rpc): Promise<unknown | null> {
	if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return fail(m?.id ?? null, -32600, 'Invalid Request');
	const isNote = m.id === undefined;
	switch (m.method) {
		case 'initialize':
			return ok(m.id, {
				protocolVersion: typeof m.params?.protocolVersion === 'string' ? m.params.protocolVersion : '2025-06-18',
				capabilities: { tools: { listChanged: false } },
				serverInfo: { name: 'viucore', title: 'ViuCore', version: viucoreVersion() },
				instructions:
					'ViuCore ist das Wanddisplay für Home Assistant. Nutze viucore_overview für Seiten und Tablets, show_page/show_message für die Tablets und find_entities + call_service zum Schalten. Antworte auf Deutsch.'
			});
		case 'ping':
			return ok(m.id, {});
		case 'tools/list':
			return ok(m.id, { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
		case 'tools/call': {
			const t = TOOLS.find((x) => x.name === m.params?.name);
			if (!t) return fail(m.id, -32602, 'Unbekanntes Werkzeug');
			try {
				const res = await t.run((m.params?.arguments ?? {}) as Json);
				return ok(m.id, { content: [{ type: 'text', text: typeof res === 'string' ? res : JSON.stringify(res, null, 1) }] });
			} catch (e) {
				return ok(m.id, { content: [{ type: 'text', text: (e as Error).message }], isError: true });
			}
		}
		default:
			return isNote ? null : fail(m.id, -32601, 'Methode nicht gefunden');
	}
}
