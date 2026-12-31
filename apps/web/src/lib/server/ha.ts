// Verbindung zu Home Assistant: OAuth-Tokens (Login über HA), WebSocket, Zustände, Dienstaufrufe.
// Läuft einmal im Server; Browser bekommen die Werte über /api/stream.
import { getSetting, setSetting } from './db';
import { log } from './log';
import { VIUCORE_HA_URL, VIUCORE_HA_TOKEN } from '$app/env/private';

// Alternative zum Login: Adresse + Token aus der Umgebung (z. B. docker compose), nie gespeichert
const ENV_MODE = !!(VIUCORE_HA_URL && VIUCORE_HA_TOKEN);

import type { HaState } from '#lib/types.ts';
import { verdichte } from '../verlauf';
export type { HaState };

interface Tokens {
	access_token: string;
	refresh_token: string;
	expires_at: number; // ms
}
export interface HaConfig {
	url: string; // z. B. http://192.168.178.130
	client_id: string; // Adresse von ViuCore, z. B. http://192.168.178.131:8080/
}

type Listener = (s: HaState) => void;
type Aufruf = { domain: string; service: string; data: Record<string, unknown>; target: Record<string, unknown> };

class HaClient {
	states = new Map<string, HaState>();
	/** ViuCore-eigene Entitäten (z. B. Schaltergruppen „gruppe.*“) – nur hier, nicht in Home Assistant */
	private virtual = new Map<string, HaState>();
	/** Zerlegen Aufrufe an ViuCore-eigene Entitäten in echte Aufrufe (null = nicht zuständig) – gesetzt von gruppen.ts/szenen.ts */
	zerleger = new Map<string, (domain: string, service: string, data: Record<string, unknown>, target?: Record<string, unknown>) => Aufruf[] | null>();
	/** Nach dem (Neu-)Laden aller Zustände – virtuelle Entitäten neu berechnen */
	nachLaden = new Map<string, () => void>();
	status: 'getrennt' | 'verbinde' | 'verbunden' | 'fehler' = 'getrennt';
	lastError = '';
	private ws: WebSocket | null = null;
	private msgId = 1;
	private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
	private listeners = new Set<Listener>();
	/** laufende Sprach-Pipelines: Befehls-ID → Ereignis-Empfänger */
	private runs = new Map<number, (ev: { type: string; data?: Record<string, unknown> }) => void>();
	private retry = 0;
	private timer: ReturnType<typeof setTimeout> | null = null;
	/** Wächter: Verbindungsaufbau darf nicht ewig dauern */
	private watchdog: ReturnType<typeof setTimeout> | null = null;
	/** Herzschlag: erkennt still abgerissene Verbindungen */
	private heartbeat: ReturnType<typeof setInterval> | null = null;
	/** laufende Token-Erneuerung (nur eine gleichzeitig) */
	private refreshing: Promise<Tokens> | null = null;

	get config(): HaConfig | null {
		if (ENV_MODE) return { url: VIUCORE_HA_URL!, client_id: '' };
		return getSetting<HaConfig | null>('ha_config', null);
	}
	private get tokens(): Tokens | null {
		if (ENV_MODE) return { access_token: VIUCORE_HA_TOKEN!, refresh_token: '', expires_at: Number.MAX_SAFE_INTEGER };
		return getSetting<Tokens | null>('ha_tokens', null);
	}
	get envMode() {
		return ENV_MODE;
	}
	get configured() {
		return !!(this.config && this.tokens);
	}

	// ---------- OAuth ----------
	authorizeUrl(cfg: HaConfig, redirectUri: string, state: string) {
		const u = new URL('/auth/authorize', cfg.url);
		u.searchParams.set('response_type', 'code');
		u.searchParams.set('client_id', cfg.client_id);
		u.searchParams.set('redirect_uri', redirectUri);
		u.searchParams.set('state', state);
		return u.toString();
	}

	private async tokenRequest(cfg: HaConfig, body: Record<string, string>): Promise<Tokens> {
		const res = await fetch(new URL('/auth/token', cfg.url), {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({ ...body, client_id: cfg.client_id }),
			signal: AbortSignal.timeout(15_000) // ohne Zeitlimit kann ein hängender Aufruf die Verbindung für immer blockieren
		});
		if (!res.ok) throw new Error(`HA-Anmeldung fehlgeschlagen (${res.status})`);
		const j = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number };
		const old = this.tokens;
		const t: Tokens = {
			access_token: j.access_token,
			refresh_token: j.refresh_token ?? old?.refresh_token ?? '',
			expires_at: Date.now() + j.expires_in * 1000
		};
		setSetting('ha_tokens', t);
		return t;
	}

	async exchangeCode(cfg: HaConfig, code: string) {
		setSetting('ha_config', cfg);
		await this.tokenRequest(cfg, { grant_type: 'authorization_code', code });
		this.connect();
	}

	private async freshToken(): Promise<string> {
		const cfg = this.config;
		const t = this.tokens;
		if (!cfg || !t) throw new Error('Home Assistant ist noch nicht verbunden');
		if (t.expires_at - Date.now() > 60_000) return t.access_token;
		this.refreshing ??= this.tokenRequest(cfg, { grant_type: 'refresh_token', refresh_token: t.refresh_token }).finally(() => (this.refreshing = null));
		const n = await this.refreshing;
		return n.access_token;
	}

	/** Zustand einer (ViuCore-eigenen) Entität in HA setzen – REST /api/states; legt sie bei Bedarf an (bis zum HA-Neustart) */
	async setState(entityId: string, state: string, attributes: Record<string, unknown>) {
		const cfg = this.config;
		if (!cfg) throw new Error('Home Assistant ist noch nicht verbunden');
		const r = await fetch(new URL('/api/states/' + entityId, cfg.url), {
			method: 'POST',
			headers: { authorization: 'Bearer ' + (await this.freshToken()), 'content-type': 'application/json' },
			body: JSON.stringify({ state, attributes }),
			signal: AbortSignal.timeout(10_000)
		});
		if (!r.ok) throw new Error(`HA: Zustand nicht gesetzt (${r.status})`);
	}

	// ---------- WebSocket ----------
	connect() {
		const cfg = this.config;
		if (!cfg || !this.tokens) return;
		if (this.ws) {
			try {
				this.ws.close();
			} catch {}
		}
		if (this.timer) clearTimeout(this.timer);
		this.status = 'verbinde';
		const url = cfg.url.replace(/^http/, 'ws').replace(/\/$/, '') + '/api/websocket';
		log.debug('ha', 'Verbinde mit', url);
		const ws = new WebSocket(url);
		this.ws = ws;
		this.stopTimers();
		this.watchdog = setTimeout(() => {
			if (this.ws !== ws || this.status === 'verbunden') return;
			log.warn('ha', 'Verbindungsaufbau dauert zu lange – neuer Versuch');
			this.lastError = 'Home Assistant antwortet nicht';
			this.restart(ws);
		}, 25_000);
		ws.onmessage = async (ev) => {
			const msg = JSON.parse(String(ev.data));
			if (msg.type === 'auth_required') {
				try {
					ws.send(JSON.stringify({ type: 'auth', access_token: await this.freshToken() }));
				} catch (e) {
					this.fail((e as Error).message);
				}
			} else if (msg.type === 'auth_ok') {
				this.status = 'verbunden';
				this.retry = 0;
				this.lastError = '';
				if (this.watchdog) clearTimeout(this.watchdog);
				this.startHeartbeat(ws);
				// Fehler hier nicht durchreichen: eine unbehandelte Ablehnung würde den ganzen Server beenden
				try {
					const all = (await this.send({ type: 'get_states' })) as HaState[];
					this.states = new Map(all.map((s) => [s.entity_id, s]));
					for (const [id, v] of this.virtual) this.states.set(id, v);
					for (const f of this.nachLaden.values())
						try {
							f();
						} catch (e) {
							log.warn('ha', 'Virtuelle Entitäten: ' + (e as Error).message);
						}
					log.info('ha', `Verbunden (${all.length} Entitäten)`);
					await this.send({ type: 'subscribe_events', event_type: 'state_changed' });
				} catch (e) {
					log.warn('ha', `Einrichten der Verbindung fehlgeschlagen (${(e as Error).message}) – neuer Versuch`);
					this.lastError = 'Home Assistant antwortet nicht';
					this.restart(ws);
				}
			} else if (msg.type === 'auth_invalid') {
				log.error('ha', 'Anmeldung abgelehnt (auth_invalid)');
				this.fail('Home Assistant hat die Anmeldung abgelehnt');
			} else if (msg.type === 'event' && this.runs.has(msg.id)) {
				this.runs.get(msg.id)!(msg.event);
			} else if (msg.type === 'event' && msg.event?.event_type === 'state_changed') {
				const ns = msg.event.data.new_state as HaState | null;
				const id = msg.event.data.entity_id as string;
				if (ns) {
					this.states.set(id, ns);
					this.listeners.forEach((l) => l(ns));
				} else this.states.delete(id);
			} else if (msg.type === 'result' || msg.type === 'pong') {
				const p = this.pending.get(msg.id);
				if (p) {
					this.pending.delete(msg.id);
					if (msg.type === 'pong' || msg.success) p.resolve(msg.result);
					else p.reject(new Error(msg.error?.message ?? 'Fehler von Home Assistant'));
				}
			}
		};
		ws.onclose = () => {
			if (this.ws !== ws) return;
			this.stopTimers();
			this.status = this.status === 'fehler' ? 'fehler' : 'getrennt';
			this.pending.forEach((p) => p.reject(new Error('Verbindung getrennt')));
			this.pending.clear();
			this.endRuns();
			const wait = Math.min(30_000, 1000 * 2 ** this.retry++);
			(this.retry === 1 ? log.warn : log.debug)('ha', `Verbindung getrennt – neuer Versuch in ${wait / 1000} s`);
			this.timer = setTimeout(() => this.connect(), wait);
		};
		ws.onerror = (e) => {
			log.debug('ha', 'WebSocket-Fehler:', (e as ErrorEvent).message ?? e.type);
			this.lastError = 'Home Assistant nicht erreichbar';
		};
	}

	private stopTimers() {
		if (this.watchdog) clearTimeout(this.watchdog);
		if (this.heartbeat) clearInterval(this.heartbeat);
		this.watchdog = this.heartbeat = null;
	}
	/** Hängende Verbindung verwerfen und neu aufbauen (onclose kommt bei toten Sockets evtl. nie) */
	private restart(ws: WebSocket) {
		if (this.ws !== ws) return;
		this.stopTimers();
		this.ws = null;
		this.status = 'getrennt';
		this.pending.forEach((p) => p.reject(new Error('Verbindung getrennt')));
		this.pending.clear();
		this.endRuns();
		try {
			ws.close();
		} catch {}
		const wait = Math.min(30_000, 1000 * 2 ** this.retry++);
		if (this.timer) clearTimeout(this.timer);
		this.timer = setTimeout(() => this.connect(), wait);
	}
	/** alle 30 s ein Ping; ohne Antwort in 10 s gilt die Verbindung als tot. Token rechtzeitig erneuern. */
	private startHeartbeat(ws: WebSocket) {
		if (this.heartbeat) clearInterval(this.heartbeat);
		this.heartbeat = setInterval(() => {
			if (this.ws !== ws) return;
			this.send({ type: 'ping' }, 10_000).catch(() => {
				log.warn('ha', 'Keine Antwort auf Ping – Verbindung wird neu aufgebaut');
				this.lastError = 'Home Assistant antwortet nicht';
				this.restart(ws);
			});
			// Token vor Ablauf erneuern, damit ein späterer Neuaufbau nicht erst warten muss
			const t = this.tokens;
			if (t && !ENV_MODE && t.expires_at - Date.now() < 5 * 60_000) this.freshToken().catch((e) => log.warn('ha', 'Token-Erneuerung fehlgeschlagen:', (e as Error).message));
		}, 30_000);
	}

	private fail(message: string) {
		log.error('ha', message);
		this.status = 'fehler';
		this.lastError = message;
		this.ws?.close();
	}

	private send(payload: Record<string, unknown>, timeout = 15_000): Promise<unknown> {
		const gesperrt = schlossBefehl(payload);
		if (gesperrt) {
			log.warn('ha', `Befehl an Schloss abgelehnt (${gesperrt}) – Schlösser sind in ViuCore nur lesbar`);
			return Promise.reject(new Error('Türschlösser sind in ViuCore nur zum Anzeigen eingebunden – bitte in der App des Schlosses bedienen.'));
		}
		const ws = this.ws;
		if (!ws || ws.readyState !== WebSocket.OPEN) return Promise.reject(new Error('Keine Verbindung zu Home Assistant'));
		const id = this.msgId++;
		return new Promise((resolve, reject) => {
			this.pending.set(id, { resolve, reject });
			ws.send(JSON.stringify({ ...payload, id }));
			setTimeout(() => {
				if (this.pending.delete(id)) reject(new Error('Zeitüberschreitung'));
			}, timeout);
		});
	}

	private endRuns() {
		const r = [...this.runs.values()];
		this.runs.clear();
		for (const fn of r) {
			try {
				fn({ type: 'error', data: { code: 'disconnected', message: 'Verbindung getrennt' } });
			} catch {}
		}
	}

	/**
	 * Sprach-Pipeline starten (assist_pipeline/run). Ereignisse kommen an onEvent; Audio als Binärrahmen
	 * mit vorangestellter stt_binary_handler_id (aus „run-start“). end() beendet das Zuhören.
	 */
	runPipeline(payload: Record<string, unknown>, onEvent: (ev: { type: string; data?: Record<string, unknown> }) => void) {
		const ws = this.ws;
		if (!ws || ws.readyState !== WebSocket.OPEN) throw new Error('Keine Verbindung zu Home Assistant');
		const id = this.msgId++;
		this.runs.set(id, onEvent);
		const accepted = new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
		accepted.catch(() => this.runs.delete(id));
		ws.send(JSON.stringify({ ...payload, type: 'assist_pipeline/run', id }));
		return {
			id,
			accepted,
			audio: (handler: number, chunk: Uint8Array) => {
				if (this.ws !== ws || ws.readyState !== WebSocket.OPEN) return false;
				const b = new Uint8Array(chunk.length + 1);
				b[0] = handler;
				b.set(chunk, 1);
				ws.send(b);
				return true;
			},
			end: () => this.runs.delete(id)
		};
	}

	// ---------- Öffentliche Helfer ----------
	subscribe(fn: Listener) {
		this.listeners.add(fn);
		return () => this.listeners.delete(fn);
	}

	/** ViuCore-eigene Entität setzen (meldet die Änderung an alle Empfänger, wie ein HA-Zustand) */
	setVirtual(entityId: string, state: string, attributes: Record<string, unknown>) {
		const alt = this.virtual.get(entityId);
		const jetzt = new Date().toISOString();
		const ns: HaState = { entity_id: entityId, state, attributes, last_changed: alt && alt.state === state ? alt.last_changed : jetzt, last_updated: jetzt };
		this.virtual.set(entityId, ns);
		this.states.set(entityId, ns);
		this.listeners.forEach((l) => l(ns));
	}
	/** Alle Zustände frisch aus Home Assistant holen (neue/umbenannte Entitäten) – meldet nur Geänderte weiter */
	private letztesNeuLaden = 0;
	async neuLaden(): Promise<{ vorher: number; nachher: number; neu: number }> {
		if (this.status !== 'verbunden') throw new Error('Home Assistant ist nicht verbunden.');
		// höchstens alle 5 s – mehrere offene Auswahllisten sollen HA nicht fluten
		if (Date.now() - this.letztesNeuLaden < 5000) return { vorher: this.states.size, nachher: this.states.size, neu: 0 };
		this.letztesNeuLaden = Date.now();
		const all = (await this.send({ type: 'get_states' })) as HaState[];
		const vorher = this.states.size;
		const alt = this.states;
		this.states = new Map(all.map((s) => [s.entity_id, s]));
		for (const [id, v] of this.virtual) this.states.set(id, v);
		let neu = 0;
		for (const s of all) {
			const a = alt.get(s.entity_id);
			if (!a) neu++;
			if (!a || a.last_updated !== s.last_updated) this.listeners.forEach((l) => l(s));
		}
		for (const f of this.nachLaden.values())
			try {
				f();
			} catch (e) {
				log.warn('ha', 'Virtuelle Entitäten: ' + (e as Error).message);
			}
		log.info('ha', `Entitäten neu geladen: ${all.length} (${neu} neu)`);
		return { vorher, nachher: this.states.size, neu };
	}

	removeVirtual(entityId: string) {
		this.virtual.delete(entityId);
		this.states.delete(entityId);
	}

	async callService(domain: string, service: string, data: Record<string, unknown> = {}, target?: Record<string, unknown>): Promise<unknown> {
		let teile: Aufruf[] | null = null;
		for (const z of this.zerleger.values()) if ((teile = z(domain, service, data, target))) break;
		if (teile) {
			for (const a of teile) await this.callService(a.domain, a.service, a.data, a.target);
			return null;
		}
		log.debug('ha', `Dienst ${domain}.${service}`, JSON.stringify({ ...data, ...target }));
		return this.send({ type: 'call_service', domain, service, service_data: data, ...(target ? { target } : {}) });
	}

	async callServiceResponse(domain: string, service: string, data: Record<string, unknown>, target?: Record<string, unknown>, timeout = 15_000) {
		const r = (await this.send({
			type: 'call_service',
			domain,
			service,
			service_data: data,
			...(target ? { target } : {}),
			return_response: true
		}, timeout)) as { response?: unknown };
		return r?.response;
	}

	/** Beliebiger WebSocket-Befehl, z. B. conversation/process */
	command<T = unknown>(payload: Record<string, unknown>): Promise<T> {
		return this.send(payload) as Promise<T>;
	}

	pick(ids: string[]): HaState[] {
		return ids.map((id) => this.states.get(id)).filter((s): s is HaState => !!s);
	}

	/** Verlauf einer Entität ohne Verdichtung, null = kein Zahlenwert (z. B. nicht erreichbar) */
	async rohverlauf(entityId: string, hours: number): Promise<{ t: number; v: number | null }[]> {
		const start = new Date(Date.now() - hours * 3600_000).toISOString();
		const r = (await this.send({
			type: 'history/history_during_period',
			start_time: start,
			entity_ids: [entityId],
			minimal_response: true,
			no_attributes: true,
			significant_changes_only: false
		})) as Record<string, { s: string; lu: number }[]>;
		return (r[entityId] ?? [])
			.map((p) => ({ t: p.lu * 1000, v: p.s !== '' && Number.isFinite(Number(p.s)) ? Number(p.s) : null }));
	}
	/** Wie history, aber mit einem Punkt v = null, wo der Sensor länger nicht erreichbar war (Linie dort unterbrechen) */
	async verlaufMitLuecken(entityId: string, hours: number, maxPoints = 240): Promise<{ t: number; v: number | null }[]> {
		return verdichte(await this.rohverlauf(entityId, hours), (hours * 3600_000) / maxPoints);
	}
	/** Verlauf einer Entität (Zahlenwerte), auf maxPoints Punkte verdichtet */
	async history(entityId: string, hours: number, maxPoints = 240): Promise<{ t: number; v: number }[]> {
		const pts = (await this.rohverlauf(entityId, hours)).filter((p): p is { t: number; v: number } => p.v != null);
		if (pts.length <= maxPoints) return pts;
		// in Zeitfenster aufteilen und mitteln
		const t0 = Date.now() - hours * 3600_000;
		const step = (hours * 3600_000) / maxPoints;
		const buckets: { sum: number; n: number }[] = Array.from({ length: maxPoints }, () => ({ sum: 0, n: 0 }));
		for (const p of pts) {
			const i = Math.min(maxPoints - 1, Math.max(0, Math.floor((p.t - t0) / step)));
			buckets[i].sum += p.v;
			buckets[i].n++;
		}
		return buckets.flatMap((b, i) => (b.n ? [{ t: t0 + (i + 0.5) * step, v: b.sum / b.n }] : []));
	}

	/** Langzeitstatistik (Recorder, nur Sensoren mit state_class): Mittel/Min/Max je Stunde oder Tag, bei Zählern die Änderung */
	async statistics(entityId: string, hours: number, period: 'hour' | 'day'): Promise<{ t: number; mean: number | null; min: number | null; max: number | null; change: number | null }[]> {
		const r = (await this.send({
			type: 'recorder/statistics_during_period',
			start_time: new Date(Date.now() - hours * 3600_000).toISOString(),
			statistic_ids: [entityId],
			period,
			types: ['mean', 'min', 'max', 'change']
		})) as Record<string, { start: number | string; mean?: number | null; min?: number | null; max?: number | null; change?: number | null }[]>;
		const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
		return (r?.[entityId] ?? []).map((p) => {
			const s = typeof p.start === 'number' ? p.start : Date.parse(p.start);
			return { t: s < 1e12 ? s * 1000 : s, mean: n(p.mean), min: n(p.min), max: n(p.max), change: n(p.change) };
		});
	}

	/** Bild der Kamera über Home Assistant holen (Token bleibt im Server) */
	cameraImage(entityId: string): Promise<Response> {
		return this.authFetch(`/api/camera_proxy/${entityId}`);
	}

	/** Anfrage an Home Assistant mit Anmeldung (z. B. Datei-Upload) */
	async authRequest(path: string, init: RequestInit): Promise<Response> {
		const cfg = this.config;
		if (!cfg) throw new Error('Home Assistant ist nicht verbunden');
		const token = await this.freshToken();
		return fetch(new URL(path, cfg.url), { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60_000) });
	}

	/** Beliebigen /api/…-Pfad von Home Assistant mit Anmeldung holen (z. B. Cover-Bilder, Profilbilder) */
	async authFetch(path: string): Promise<Response> {
		const cfg = this.config;
		if (!cfg) throw new Error('Home Assistant ist nicht verbunden');
		const token = await this.freshToken();
		return fetch(new URL(path, cfg.url), { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) });
	}
}

/**
 * Türschlösser (Domain lock, z. B. Nuki) sind in ViuCore nur lesbar: kein Auf-/Zuschließen, kein Öffnen – egal über
 * welchen Weg (Widget, Tablet, Regel, Zeitplan, KI-Schnittstelle). Geprüft wird hier an der einzigen Stelle, über die
 * ViuCore Befehle an Home Assistant schickt. Liefert den Grund oder null.
 */
export function schlossBefehl(payload: Record<string, unknown>): string | null {
	const typ = payload.type;
	if (typ === 'execute_script') return /["'\s]lock\.[a-z_]/.test(JSON.stringify(payload)) ? 'Skript mit Schloss' : null;
	if (typ !== 'call_service') return null;
	if (payload.domain === 'lock') return `lock.${String(payload.service)}`;
	const ids: unknown[] = [];
	for (const quelle of [payload.target, payload.service_data] as (Record<string, unknown> | undefined)[]) {
		const e = quelle?.entity_id;
		if (e !== undefined) ids.push(...(Array.isArray(e) ? e : String(e).split(',')));
	}
	const schloss = ids.map((x) => String(x).trim()).find((x) => x.startsWith('lock.'));
	return schloss ? `${String(payload.domain)}.${String(payload.service)} → ${schloss}` : null;
}

// Ein Client pro Prozess (auch bei Hot-Reload in der Entwicklung)
const g = globalThis as unknown as { __viucoreHa?: HaClient };
export const ha = (g.__viucoreHa ??= new HaClient());
