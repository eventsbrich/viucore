// Netzwerkdiagramm (UniFi): gemeinsames Datenmodell für Server, Verwaltung und Widget

export type NodeKind = 'wan' | 'gw' | 'sw' | 'ap' | 'dev';
export type RuleAction = 'allow' | 'limit' | 'block';

export interface NetPort {
	name: string;
	/** Gegenstelle (Gerät oder Client), leer = frei */
	peer: string;
	/** Geschwindigkeit in Mbit/s, 0 = kein Link */
	speed: number;
	poe?: number; // Watt, wenn PoE aktiv
	uplink?: boolean;
}
export interface NetRadio {
	band: string; // „5 GHz“
	channel: string; // „36 · 80 MHz“
	util: number; // Auslastung %
	retries?: number;
}
export interface NetNode {
	id: string;
	name: string;
	sub: string; // Modell oder IP
	kind: NodeKind;
	online: boolean;
	/** übergeordnetes Gerät (Uplink), bei WAN leer */
	parent: string;
	/** Link-Geschwindigkeit zum Parent in Mbit/s */
	speed: number;
	mesh?: boolean;
	/** WAN in Bereitschaft (Failover) */
	standby?: boolean;
	zone?: string;
	mac?: string;
	ip?: string;
	details: [string, string][];
	ports?: NetPort[];
	radios?: NetRadio[];
}
export interface NetClient {
	id: string;
	name: string;
	/** Symbol: phone, laptop, tablet, tv, bulb, plug, cam, speaker, robot, printer, pc, thermo, mower, nas */
	type: string;
	zone: string;
	parent: string; // AP/Switch
	ip: string;
	wired: boolean;
	signal?: number; // dBm
	band?: string;
	/** Datenmenge (GB) seit Verbindungsbeginn bzw. heute */
	gb: number;
	active: boolean;
}
export interface NetZone {
	id: string;
	name: string;
	vlan: number;
	subnet: string;
	isolated?: boolean;
}
export interface NetRule {
	from: string; // Zonen-ID oder 'wan'
	to: string;
	action: RuleAction;
	name: string;
	ports: string;
	hits: number;
}
export interface NetEvent {
	t: number;
	name: string;
	text: string;
	off?: boolean;
	client?: string;
}
export interface NetModell {
	quelle: 'demo' | 'unifi';
	fehler: string;
	stand: number;
	wanText: string;
	wanDown: boolean;
	down: number; // Mbit/s
	up: number;
	blocked: number | null;
	/** Download der letzten 24 Std, 48 Werte (halbe Stunden) */
	verlauf: number[];
	nodes: NetNode[];
	clients: NetClient[];
	zones: NetZone[];
	rules: NetRule[];
	events: NetEvent[];
	/** Etagen aus dem Haus-Editor (oder Beispiel) */
	etagen: NetEtage[];
}
export interface NetRaum {
	name: string;
	x: number;
	y: number;
	w: number;
	d: number;
}
export interface NetEtage {
	name: string;
	level: number;
	outline: [number, number][];
	walls: [[number, number], [number, number]][];
	rooms: NetRaum[];
	/** Position von Geräten auf dieser Etage (Node-ID → x,y in Metern) */
	at: Record<string, [number, number]>;
}

// ---------- Darstellung (Verwaltung → Netzwerk; einzelne Werte pro Widget überschreibbar) ----------
export type Layout = 'baum' | 'radial' | 'etagen' | 'segmente' | 'rack' | 'kacheln';
export type Stil = 'neon' | 'graphit' | 'aurora' | 'hell' | 'papier';
export interface NetAnsicht {
	layout: Layout;
	stil: Stil;
	fx: 'aus' | 'dezent' | 'lebendig';
	clients: 'alle' | 'aktiv' | 'keine';
	labels: 'namen' | 'symbole';
	cam: 'iso' | 'steil' | 'flach';
	rot: boolean;
	cov: boolean;
	rl: boolean;
	exp: number;
	rules: 'alle' | 'block' | 'aus';
	wanr: boolean;
	sp: boolean;
	tp: boolean;
	wanw: boolean;
	/** ausgeblendete Zonen */
	hidden: string[];
}
export const ANSICHT_STANDARD: NetAnsicht = {
	layout: 'baum',
	stil: 'neon',
	fx: 'dezent',
	clients: 'alle',
	labels: 'namen',
	cam: 'iso',
	rot: true,
	cov: true,
	rl: true,
	exp: 1.4,
	rules: 'alle',
	wanr: true,
	sp: true,
	tp: true,
	wanw: true,
	hidden: []
};
export const LAYOUTS: [Layout, string][] = [
	['baum', 'Baum'],
	['radial', 'Radial'],
	['etagen', 'Etagen 3D'],
	['segmente', 'Segmente & Firewall'],
	['rack', 'Rack & WLAN'],
	['kacheln', 'Kacheln']
];
export const STILE: [Stil, string][] = [
	['neon', 'Neon'],
	['graphit', 'Graphit'],
	['aurora', 'Aurora'],
	['hell', 'Hell'],
	['papier', 'Papier']
];

/** Werte aus der Verwaltung säubern (unbekannte Werte → Standard) */
export function ansichtSauber(x: Partial<NetAnsicht> | null | undefined): NetAnsicht {
	const a = { ...ANSICHT_STANDARD, ...(x ?? {}) };
	const pickS = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
	const D = ANSICHT_STANDARD;
	return {
		layout: pickS(a.layout, LAYOUTS.map((l) => l[0]), D.layout),
		stil: pickS(a.stil, STILE.map((l) => l[0]), D.stil),
		fx: pickS(a.fx, ['aus', 'dezent', 'lebendig'] as const, D.fx),
		clients: pickS(a.clients, ['alle', 'aktiv', 'keine'] as const, D.clients),
		labels: pickS(a.labels, ['namen', 'symbole'] as const, D.labels),
		cam: pickS(a.cam, ['iso', 'steil', 'flach'] as const, D.cam),
		rot: !!a.rot,
		cov: !!a.cov,
		rl: !!a.rl,
		exp: Math.min(1.8, Math.max(1, Number(a.exp) || D.exp)),
		rules: pickS(a.rules, ['alle', 'block', 'aus'] as const, D.rules),
		wanr: !!a.wanr,
		sp: !!a.sp,
		tp: !!a.tp,
		wanw: !!a.wanw,
		hidden: Array.isArray(a.hidden) ? a.hidden.map(String).slice(0, 32) : []
	};
}
