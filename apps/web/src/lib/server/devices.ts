// Tablets: Kopplung per Code, Geräte-Cookie, Seitenzuweisung, Befehle an verbundene Geräte
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookieName } from './cookienamen';
import { houseIds } from './house';
import { listenIds } from './listen';
import { db, getPage, listPages } from './db';
import { log } from './log';
import { layoutMenus, menuPages, menusById } from './menus';
import { layoutFenster } from '#lib/menu.ts';
import { layoutEntities, type PageLayout } from '#lib/types.ts';

// Eigener Name je Installation (Browser trennen Cookies nicht nach Port) – siehe cookienamen.ts
export const DEVICE_COOKIE = cookieName('device');
/** Chrome/WebView begrenzt Cookies auf 400 Tage – wird bei jedem Aufruf von /d erneuert */
export const DEVICE_COOKIE_MAX_AGE = 400 * 86400;

export interface DeviceConfig {
	page: string; // Hauptseite
	pages: string[]; // weitere Seiten, zwischen denen man wechseln darf
	saver: string; // Bildschirmschoner-Seite ('' = aus)
	saverAfter: number; // Minuten ohne Berührung bis zum Bildschirmschoner (0 = aus)
	backAfter: number; // Minuten bis zurück zur Hauptseite (0 = nie)
	fullscreen: boolean; // beim ersten Tippen Vollbild anfordern
	nightFrom: string; // Nachtmodus von 'HH:MM' ('' = aus)
	nightTo: string; // bis 'HH:MM'
	nightDim: number; // Abdunklung nachts in Prozent (100 = schwarz)
	brightness: number; // nur App: Helligkeit tagsüber in % (0 = wie im System)
	autoBright: boolean; // nur App: Helligkeit nach Umgebungslicht (Lichtsensor), brightness = Obergrenze
	wakeMotion: 'aus' | 'nah' | 'kamera'; // nur App: Aufwecken bei Annäherung (Annäherungssensor oder Kamera-Bewegung)
	wakeSens: number; // 1 = unempfindlich … 3 = sehr empfindlich
	voice: boolean; // nur App: Sprachsteuerung mit Aktivierungswort (Mikrofon → HA-Sprach-Pipeline)
	voicePipeline: string; // Sprachassistent in HA ('' = bevorzugter)
	nightMode: 'dim' | 'off'; // nur App: nachts abdunkeln oder Bildschirm ausschalten
	readOnly: boolean; // Geräte-Rolle „nur anzeigen“: nichts schalten
	updateHinweis: boolean; // Schild „Update verfügbar“ oben rechts – ViuCore-/App-Update direkt am Tablet starten
	updatePin: boolean; // dafür die Schalt-PIN verlangen (wenn eine gesetzt ist)
	wischen: boolean; // Seiten per Wischen wechseln (Karussell mit Vorschau)
	wischAnsicht: 'karussell' | 'kacheln' | 'beides'; // was beim Wischen erscheint (kacheln = Übersicht 4×3)
	sprache: '' | 'de' | 'en'; // Sprache dieses Tablets ('' = wie die Installation)
	menu: string; // Menüleiste: '' = automatisch (zugewiesene Seiten), 'aus', sonst Menü-ID
	menuPos: 'unten' | 'oben' | 'links' | 'rechts';
	menuShow: 'tippen' | 'immer'; // nach Berührung einblenden oder dauerhaft
	chargeSwitch: string; // Akku-Schonung: Steckdose des Ladegeräts (switch.*) – '' = aus
	chargeMin: number; // ab hier wieder laden (%)
	chargeMax: number; // bis hier laden (%)
	auto: AutoFavorit[]; // Android Auto: Favoriten in dieser Reihenfolge (zählen als Freigabe für dieses Gerät)
}
/** Ein Favorit für die Android-Auto-Ansicht der App: Entität + eigener Name ("" = Name aus HA) */
export interface AutoFavorit {
	e: string;
	n: string;
}
export const AUTO_MAX = 12;
export interface Device {
	id: string;
	name: string;
	status: 'pending' | 'active';
	code: string | null;
	config: DeviceConfig;
	userAgent: string;
	ip: string;
	created: number;
	lastSeen: number;
}

export const DEFAULT_CONFIG: DeviceConfig = {
	page: '',
	pages: [],
	saver: '',
	saverAfter: 0,
	backAfter: 2,
	fullscreen: true,
	nightFrom: '',
	nightTo: '06:00',
	nightDim: 90,
	brightness: 0,
	autoBright: false,
	wakeMotion: 'aus',
	wakeSens: 2,
	chargeSwitch: '',
	chargeMin: 20,
	chargeMax: 80,
	voice: false,
	voicePipeline: '',
	nightMode: 'dim',
	readOnly: false,
	sprache: '',
	wischen: true,
	wischAnsicht: 'karussell',
	updateHinweis: false,
	updatePin: false,
	menu: '',
	menuPos: 'unten',
	menuShow: 'tippen',
	auto: []
};

type Row = {
	id: string;
	token_hash: string;
	code: string | null;
	name: string;
	status: string;
	config: string;
	user_agent: string;
	ip: string;
	created: number;
	last_seen: number;
};
const toDevice = (r: Row): Device => ({
	id: r.id,
	name: r.name,
	status: r.status === 'active' ? 'active' : 'pending',
	code: r.code,
	config: { ...DEFAULT_CONFIG, ...(JSON.parse(r.config) as Partial<DeviceConfig>) },
	userAgent: r.user_agent,
	ip: r.ip,
	created: r.created,
	lastSeen: r.last_seen
});
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** Grenzen für offene Kopplungen: /d ist ohne Anmeldung erreichbar und darf den Server nicht fluten oder blockieren */
const MAX_OFFEN = 30;
const PRO_IP = 5; // neue Kopplungen je Adresse …
const PRO_IP_MS = 10 * 60_000; // … in 10 Minuten
const neuJeIp = new Map<string, number[]>();
export class KopplungVoll extends Error {}

/** Neues, noch nicht gekoppeltes Gerät mit 4-stelligem Code */
export function createPendingDevice(userAgent: string, ip: string): { device: Device; cookie: string } {
	// liegengebliebene Kopplungen aufräumen (nach 24 h, bei vielen offenen schon nach 1 h)
	db.prepare("DELETE FROM devices WHERE status = 'pending' AND last_seen < ?").run(Date.now() - 86400_000);
	const jetzt = Date.now();
	const liste = (neuJeIp.get(ip) ?? []).filter((t) => jetzt - t < PRO_IP_MS);
	if (liste.length >= PRO_IP) throw new KopplungVoll('Zu viele neue Kopplungen von diesem Gerät – bitte in ein paar Minuten erneut versuchen.');
	let offen = (db.prepare("SELECT COUNT(*) AS n FROM devices WHERE status = 'pending'").get() as { n: number }).n;
	if (offen >= MAX_OFFEN) {
		db.prepare("DELETE FROM devices WHERE status = 'pending' AND last_seen < ?").run(jetzt - 3600_000);
		offen = (db.prepare("SELECT COUNT(*) AS n FROM devices WHERE status = 'pending'").get() as { n: number }).n;
		if (offen >= MAX_OFFEN) throw new KopplungVoll('Gerade warten zu viele Geräte auf die Kopplung – bitte in der Verwaltung koppeln oder später erneut versuchen.');
	}
	const taken = new Set(
		(db.prepare("SELECT code FROM devices WHERE status = 'pending'").all() as { code: string }[]).map((r) => r.code)
	);
	// höchstens MAX_OFFEN Codes belegt → ein freier ist schnell gefunden; die Schleife ist trotzdem begrenzt
	let code = '';
	for (let i = 0; i < 200 && (!code || taken.has(code)); i++) code = String(1000 + Math.floor(Math.random() * 9000));
	if (taken.has(code)) throw new KopplungVoll('Kein freier Kopplungscode – bitte später erneut versuchen.');
	liste.push(jetzt);
	neuJeIp.set(ip, liste);
	if (neuJeIp.size > 1000) for (const [k, v] of neuJeIp) if (!v.some((t) => jetzt - t < PRO_IP_MS)) neuJeIp.delete(k);
	const id = crypto.randomUUID();
	const secret = randomBytes(32).toString('base64url');
	const now = Date.now();
	db.prepare(
		'INSERT INTO devices (id, token_hash, code, status, config, user_agent, ip, created, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
	).run(id, sha(secret), code, 'pending', '{}', userAgent.slice(0, 300), ip, now, now);
	return { device: getDevice(id)!, cookie: `${id}.${secret}` };
}

export function deviceFromCookie(value: string | undefined): Device | null {
	if (!value) return null;
	const [id, secret] = value.split('.');
	if (!id || !secret) return null;
	const row = db.prepare('SELECT * FROM devices WHERE id = ?').get(id) as Row | undefined;
	if (!row) return null;
	const a = Buffer.from(sha(secret), 'hex');
	const b = Buffer.from(row.token_hash, 'hex');
	if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
	return toDevice(row);
}

export function getDevice(id: string): Device | null {
	const row = db.prepare('SELECT * FROM devices WHERE id = ?').get(id) as Row | undefined;
	return row ? toDevice(row) : null;
}
export function listDevices(): Device[] {
	return (db.prepare("SELECT * FROM devices ORDER BY status = 'pending' DESC, name, created").all() as Row[]).map(toDevice);
}

/** Namen der gekoppelten Geräte, auf deren Seiten ein passendes Widget liegt */
export const geraeteMitWidget = (passt: (type: string) => boolean): string[] => tabletsMitWidget(passt).map((d) => d.name);
export const tabletsMitWidget = (passt: (type: string) => boolean): Device[] =>
	listDevices()
		.filter((d) => d.status === 'active' && devicePages(d).some((s) => (JSON.parse(getPage(s)?.layout ?? '{"widgets":[]}') as PageLayout).widgets.some((w) => passt(w.type))));

export function activateDevice(id: string, name: string, page: string) {
	const d = getDevice(id);
	if (!d) return;
	const config = { ...d.config, page };
	db.prepare("UPDATE devices SET status = 'active', code = NULL, name = ?, config = ? WHERE id = ?").run(name, JSON.stringify(config), id);
	log.info('tablet', `„${name}“ gekoppelt (Seite ${page})`);
}

export function updateDevice(id: string, patch: { name?: string; config?: Partial<DeviceConfig> }) {
	const d = getDevice(id);
	if (!d) return null;
	const name = patch.name ?? d.name;
	const config = { ...d.config, ...patch.config };
	db.prepare('UPDATE devices SET name = ?, config = ? WHERE id = ?').run(name, JSON.stringify(config), id);
	return getDevice(id);
}

export function deleteDevice(id: string) {
	db.prepare('DELETE FROM devices WHERE id = ?').run(id);
}

const lastWrite = new Map<string, number>();
/** „Zuletzt gesehen“ – höchstens einmal pro Minute in die Datenbank */
export function touchDevice(id: string, userAgent?: string, ip?: string) {
	const now = Date.now();
	if (now - (lastWrite.get(id) ?? 0) < 60_000 && !userAgent) return;
	lastWrite.set(id, now);
	if (userAgent !== undefined) {
		db.prepare('UPDATE devices SET last_seen = ?, user_agent = ?, ip = ? WHERE id = ?').run(now, userAgent.slice(0, 300), ip ?? '', id);
	} else db.prepare('UPDATE devices SET last_seen = ? WHERE id = ?').run(now, id);
}

/** Hauptseite (fällt auf die Startseite zurück, wenn die gewählte gelöscht wurde) */
export function mainPage(d: Device): string {
	if (d.config.page && getPage(d.config.page)) return d.config.page;
	return listPages()[0]?.slug ?? '';
}

/** Alle Seiten, die das Gerät zeigen darf (Hauptseite zuerst) */
export function devicePages(d: Device): string[] {
	const alle = wechselSeiten(d);
	return [...new Set([...alle, ...fensterSeiten(alle)])];
}
/** Seiten, die Fenster-Knöpfe auf diesen Seiten öffnen – auch wenn im Fenster wieder ein Knopf liegt */
export function fensterSeiten(slugs: string[]): string[] {
	const out = new Set<string>();
	const offen = [...slugs];
	for (let s = offen.pop(); s; s = offen.pop()) {
		const row = getPage(s);
		if (row) for (const f of layoutFenster(JSON.parse(row.layout) as PageLayout)) if (!out.has(f) && getPage(f)) (out.add(f), offen.push(f));
	}
	return [...out];
}
/** Seiten, zwischen denen man wechseln kann (ohne reine Fenster-Seiten) */
export function wechselSeiten(d: Device): string[] {
	const base = [mainPage(d), ...d.config.pages, d.config.saver].filter(Boolean);
	// Seiten aus der Menüleiste und aus Menü-Widgets auf diesen Seiten gehören automatisch dazu
	const menus = new Set<string>(d.config.menu && d.config.menu !== 'aus' ? [d.config.menu] : []);
	for (const s of base) {
		const row = getPage(s);
		if (row) for (const m of layoutMenus(JSON.parse(row.layout) as PageLayout)) menus.add(m);
	}
	const all = [...base, ...[...menus].flatMap(menuPages)];
	return [...new Set(all)].filter((s) => getPage(s));
}

/** Fingerabdruck von Einstellungen, Seiten und Menüs eines Tablets – ändert er sich, lädt das Tablet neu */
export function deviceStamp(d: Device): string {
	const h = createHash('sha1');
	h.update(JSON.stringify(d.config));
	for (const s of devicePages(d)) h.update(s + (getPage(s)?.layout ?? ''));
	h.update(JSON.stringify(menusById()));
	return h.digest('hex').slice(0, 16);
}

/** Entitäten, die auf den Seiten des Geräts vorkommen – nur diese darf ein Tablet lesen und schalten */
export function deviceEntities(d: Device | null): Set<string> {
	const ids = new Set<string>();
	if (!d || d.status !== 'active') return ids;
	const house = houseIds();
	const listen = listenIds();
	for (const slug of devicePages(d)) {
		const row = getPage(slug);
		if (row) for (const id of layoutEntities(JSON.parse(row.layout) as PageLayout, house, listen)) ids.add(id);
	}
	// Favoriten der Android-Auto-Ansicht hat der Admin diesem Gerät ausdrücklich zugewiesen
	for (const f of d.config.auto ?? []) ids.add(f.e);
	return ids;
}

/** Eigenschaften aller Widgets eines Typs auf den Seiten des Tablets (z. B. 'assist') */
export function deviceWidgets(d: Device | null, type: string): Record<string, unknown>[] {
	const out: Record<string, unknown>[] = [];
	if (!d || d.status !== 'active') return out;
	for (const slug of devicePages(d)) {
		const row = getPage(slug);
		if (!row) continue;
		for (const w of (JSON.parse(row.layout) as PageLayout).widgets) if (w.type === type) out.push(w.props);
	}
	return out;
}

/** Darf diese Anfrage die Entität benutzen? Admins alles, Tablets nur ihre eigenen. */
export function mayUse(locals: App.Locals, entityId: string): boolean {
	if (locals.user) return true;
	return deviceEntities(locals.device).has(entityId);
}

// ---------- Verbundene Tablets (im Speicher) ----------
export type DeviceCommand =
	| { type: 'paired' | 'config' | 'reload' | 'identify' | 'update' | 'allowScreenOff' }
	| { type: 'screen'; on: boolean }
	| { type: 'brightness'; pct: number } // −1 = wieder wie eingestellt
	| { type: 'show'; page: string } // Seite jetzt zeigen (z. B. über MCP)
	| { type: 'message'; text: string; seconds: number } // Nachricht groß einblenden
	| { type: 'event'; event: import('#lib/ereignisse.ts').EventShow } // Ereignis-Popup oder Hinweis
	| { type: 'glutalarm'; alarm: import('#lib/glutwerk.ts').GlutAlarm } // Glutwerk: Kammer zu heiß, Rand blinkt rot
	| { type: 'eventClose'; rule: string } // Ereignis dieser Regel ausblenden (Zustand erreicht)
	| { type: 'voice'; voice: import('#lib/server/sprache.ts').VoiceShow }; // Sprachsteuerung: zuhören, Text, Antwort, Ton
type Conn = (c: DeviceCommand) => void;
const g = globalThis as unknown as { __viucoreDeviceConns?: Map<string, Set<Conn>>; __viucoreShowing?: Map<string, DeviceReport> };
const conns: Map<string, Set<Conn>> = (g.__viucoreDeviceConns ??= new Map());
const showing: Map<string, DeviceReport> = (g.__viucoreShowing ??= new Map());

export function connectDevice(id: string, fn: Conn) {
	let set = conns.get(id);
	if (!set) conns.set(id, (set = new Set()));
	set.add(fn);
	log.debug('tablet', `${id} verbunden (${set.size} Verbindung${set.size > 1 ? 'en' : ''})`);
	return () => {
		set.delete(fn);
		log.debug('tablet', `${id} getrennt`);
		if (!set.size) conns.delete(id);
	};
}
export const isOnline = (id: string) => (conns.get(id)?.size ?? 0) > 0;
export function sendToDevice(id: string, cmd: DeviceCommand) {
	log.debug('tablet', `${id} ← ${cmd.type}`);
	conns.get(id)?.forEach((fn) => fn(cmd));
}
/** Nach dem Speichern/Löschen einer Seite: betroffene Tablets laden neu */
export function notifyPage(slug: string) {
	for (const d of listDevices()) {
		if (d.status === 'active' && (devicePages(d).includes(slug) || d.config.page === slug)) sendToDevice(d.id, { type: 'config' });
	}
}
/** Was das Tablet gerade zeigt (meldet es selbst) */
export interface DeviceReport {
	page: string;
	mode: 'seite' | 'schoner' | 'nacht';
	w: number;
	h: number;
	fullscreen: boolean;
	app: AppReport | null; // nur wenn das Tablet die ViuCore-App nutzt
	fps?: number; // Bildrate (Mittel der letzten Sekunden)
	fpsMin?: number;
	at: number;
}
export interface AppReport {
	version: string;
	versionCode: number;
	model: string;
	android: string;
	battery: number; // -1 = unbekannt
	charging: boolean;
	screenOff: boolean; // Bildschirm-Aus erlaubt (Geräteadministrator)
	light?: boolean; // Lichtsensor vorhanden
	proximity?: boolean; // Annäherungssensor vorhanden
	camera?: boolean; // Frontkamera vorhanden
	mic?: boolean; // Mikrofon vorhanden
	handy?: boolean; // App läuft auf einem Handy (Handy-Modus, Widgets)
}
export const setShowing = (id: string, r: DeviceReport) => showing.set(id, r);
export const getShowing = (id: string): DeviceReport | null => showing.get(id) ?? null;
