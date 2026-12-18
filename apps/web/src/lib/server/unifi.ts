// UniFi-Anbindung für das Netzwerkdiagramm – nur lesend.
// Der API-Schlüssel (UniFi Network → Einstellungen → Control Plane → Integrations) bleibt im Server
// (secret.unifi_key, verschlüsselt). ViuCore ändert nichts am Netzwerk.
// Ohne Adresse/Schlüssel liefert netzwerk() ein Beispielnetz (unifi-demo.ts).
import { request as httpsRequest } from 'node:https';
import { request as httpRequest } from 'node:http';
import { getSetting, setSetting } from './db.ts';
import { getHouse } from './house.ts';
import { demoModell } from './unifi-demo.ts';
import { ansichtSauber, type NetAnsicht, type NetClient, type NetEtage, type NetEvent, type NetModell, type NetNode, type NetPort, type NetRadio, type NetRule, type NetZone } from '#lib/netzwerk/typen.ts';

export interface UnifiConfig {
	url: string;
	site: string;
}
export const getUnifi = (): UnifiConfig => ({ url: '', site: '', ...getSetting<Partial<UnifiConfig>>('unifi', {}) });
export const hasUnifiKey = () => !!getSetting('secret.unifi_key', '');
export const unifiAktiv = () => !!getUnifi().url && hasUnifiKey();

/**
 * Adresse großzügig lesen: „192.168.50.1“, „192.168.50.1:443“, „unifi.local“ oder eine kopierte Browser-Adresse
 * wie „https://192.168.50.1/network/default/dashboard“ → https://192.168.50.1 (+ Site „default“ aus dem Pfad).
 * Ohne Schema wird https:// angenommen – UniFi-Konsolen liefern die API nur verschlüsselt (http leitet nur um).
 */
export function unifiAdresse(eingabe: string): { url: string; site: string } {
	let s = eingabe.trim().replace(/\s+/g, '');
	if (!s) return { url: '', site: '' };
	if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
	let u: URL;
	try {
		u = new URL(s);
	} catch {
		throw new Error('Diese Adresse verstehe ich nicht – bitte z. B. 192.168.1.1 eintragen.');
	}
	if (u.protocol !== 'http:' && u.protocol !== 'https:') u = new URL('https://' + u.host);
	const site = /\/network\/([^/]+)/.exec(u.pathname)?.[1] ?? '';
	return { url: `${u.protocol}//${u.host}`, site: site === 'default' ? '' : decodeURIComponent(site) };
}

export function saveUnifi(c: UnifiConfig, key?: string) {
	const { url, site } = unifiAdresse(String(c.url ?? ''));
	setSetting('unifi', { url, site: String(c.site ?? '').trim().slice(0, 64) || site });
	if (key !== undefined) setSetting('secret.unifi_key', key.trim());
	cache = null;
}
export const getAnsicht = (): NetAnsicht => ansichtSauber(getSetting<Partial<NetAnsicht>>('netz_ansicht', {}));
export const saveAnsicht = (a: Partial<NetAnsicht>) => setSetting('netz_ansicht', ansichtSauber(a));

// ---------- HTTP (selbstsigniertes Zertifikat der Konsole erlaubt – nur für diese eine Adresse) ----------
function holen<T = unknown>(pfad: string, timeout = 8000, umleitung = 0): Promise<T> {
	const c = getUnifi();
	const key = getSetting('secret.unifi_key', '');
	if (!c.url || !key) return Promise.reject(new Error('UniFi ist nicht eingerichtet.'));
	const u = new URL(pfad, c.url + '/');
	return new Promise((res, rej) => {
		const req = (u.protocol === 'https:' ? httpsRequest : httpRequest)(
			u,
			{ method: 'GET', headers: { 'X-API-KEY': key, accept: 'application/json' }, rejectUnauthorized: false, timeout },
			(r) => {
				const teile: Buffer[] = [];
				r.on('data', (d: Buffer) => teile.push(d));
				r.on('end', () => {
					const st = r.statusCode ?? 0;
					// http:// eingetragen, Konsole leitet auf https um → dort noch einmal fragen und Adresse merken
					const ziel = r.headers.location;
					if (st >= 300 && st < 400 && ziel && umleitung < 2) {
						const n = new URL(ziel, u);
						if (n.protocol === 'https:' && n.host.split(':')[0] === u.host.split(':')[0] && u.protocol === 'http:') setSetting('unifi', { ...getUnifi(), url: n.protocol + '//' + n.host });
						return holen<T>(n.pathname + n.search, timeout, umleitung + 1).then(res, rej);
					}
					if (st === 401 || st === 403) return rej(new Error('UniFi lehnt den API-Schlüssel ab.'));
					if (st >= 400) return rej(new Error(`UniFi antwortet mit ${st}`));
					try {
						res(JSON.parse(Buffer.concat(teile).toString('utf8')) as T);
					} catch {
						rej(new Error('UniFi liefert keine gültigen Daten.'));
					}
				});
			}
		);
		req.on('timeout', () => req.destroy(new Error('UniFi antwortet nicht (Zeitüberschreitung).')));
		req.on('error', (e) => rej(new Error(/ECONNREFUSED|EHOSTUNREACH|ENOTFOUND|ETIMEDOUT/.test(String(e)) ? 'UniFi-Konsole nicht erreichbar.' : (e as Error).message)));
		req.end();
	});
}
const vielleicht = async <T>(p: Promise<T>): Promise<T | null> => {
	try {
		return await p;
	} catch {
		return null;
	}
};
type Liste<T> = { data?: T[]; totalCount?: number };
const INT = '/proxy/network/integration/v1';

async function alle<T>(pfad: string): Promise<T[]> {
	const out: T[] = [];
	for (let off = 0; off < 2000; off += 200) {
		const r = await holen<Liste<T>>(`${pfad}${pfad.includes('?') ? '&' : '?'}offset=${off}&limit=200`);
		out.push(...(r.data ?? []));
		if (!r.data?.length || out.length >= (r.totalCount ?? 0)) break;
	}
	return out;
}

// ---------- Rohdaten (Integrations-API, ergänzt durch die klassische API, wenn der Schlüssel dort gilt) ----------
interface ISite { id: string; name?: string; internalReference?: string }
interface IDevice { id: string; name?: string; model?: string; macAddress?: string; ipAddress?: string; state?: string; features?: string[]; firmwareVersion?: string }
interface IDetail extends IDevice {
	uplink?: { deviceId?: string };
	interfaces?: {
		ports?: { idx?: number; state?: string; connector?: string; maxSpeedMbps?: number; speedMbps?: number; poe?: { enabled?: boolean; state?: string } }[];
		radios?: { wlanStandard?: string; frequencyGHz?: number; channelWidthMHz?: number; channel?: number }[];
	};
}
interface IStats {
	uptimeSec?: number;
	cpuUtilizationPct?: number;
	memoryUtilizationPct?: number;
	uplink?: { txRateBps?: number; rxRateBps?: number };
	interfaces?: { radios?: { frequencyGHz?: number; txRetriesPct?: number }[] };
}
interface IClient { id: string; type?: string; name?: string; ipAddress?: string; macAddress?: string; uplinkDeviceId?: string; connectedAt?: string }
interface LSta { mac?: string; network?: string; network_id?: string; signal?: number; radio?: string; tx_bytes?: number; rx_bytes?: number; 'tx_bytes-r'?: number; 'rx_bytes-r'?: number; hostname?: string; name?: string; oui?: string; is_wired?: boolean }
interface LNet { _id?: string; name?: string; vlan?: number | string; ip_subnet?: string; purpose?: string; network_isolation_enabled?: boolean; vlan_enabled?: boolean }
interface LDevice { mac?: string; type?: string; wan1?: LWan; wan2?: LWan; port_table?: { port_idx?: number; name?: string; poe_power?: string | number; is_uplink?: boolean; up?: boolean; speed?: number; lldp_table?: { chassis_name?: string }[] }[]; radio_table_stats?: { radio?: string; cu_total?: number; channel?: number }[]; general_temperature?: number; uplink?: { type?: string; speed?: number } }
interface LWan { up?: boolean; name?: string; ifname?: string; ip?: string; is_uplink?: boolean; enable?: boolean; 'rx_bytes-r'?: number; 'tx_bytes-r'?: number }
interface LZone { _id?: string; name?: string; zone_key?: string; network_ids?: string[] }
interface LZiel { zone_id?: string; matching_target?: string; network_ids?: string[]; ips?: string[]; client_macs?: string[]; port?: string; port_matching_type?: string }
interface LPolicy { name?: string; action?: string; enabled?: boolean; predefined?: boolean; index?: number; source?: LZiel; destination?: LZiel }

let siteCache: { id: string; ref: string } | null = null;
async function site(): Promise<{ id: string; ref: string }> {
	if (siteCache) return siteCache;
	const want = getUnifi().site.toLowerCase();
	const sites = await alle<ISite>(`${INT}/sites`);
	if (!sites.length) throw new Error('Keine UniFi-Site gefunden.');
	const s = sites.find((x) => want && (x.name?.toLowerCase() === want || x.internalReference?.toLowerCase() === want || x.id === want)) ?? sites[0];
	siteCache = { id: s.id, ref: s.internalReference || 'default' };
	return siteCache;
}

// ---------- Aufbereitung ----------
const GW = /^(UDM|UCG|UXG|USG|UDR|UDW|UX|UCK-?G|EFG)/i;
const kindOf = (d: IDevice): NetNode['kind'] =>
	GW.test(d.model ?? '') || d.features?.includes('gateway') ? 'gw' : d.features?.includes('accessPoint') && !d.features?.includes('switching') ? 'ap' : d.features?.includes('accessPoint') ? 'ap' : 'sw';
const band = (ghz?: number) => (ghz ? (ghz < 3 ? '2,4 GHz' : ghz < 5.9 ? '5 GHz' : '6 GHz') : '');
const legacyBand = (r?: string) => (r === 'ng' ? '2,4 GHz' : r === 'na' ? '5 GHz' : r === '6e' ? '6 GHz' : '');
const dauer = (s?: number) => (s == null ? '' : s >= 86400 ? `${Math.floor(s / 86400)} T ${Math.floor((s % 86400) / 3600)} Std` : `${Math.floor(s / 3600)} Std ${Math.floor((s % 3600) / 60)} min`);
const macN = (m?: string) => (m ?? '').toLowerCase();

const TYPEN: [RegExp, string][] = [
	[/handy|phone|iphone|pixel|galaxy|smartphone|android/i, 'phone'],
	[/ipad|tablet|fire|tab\b/i, 'tablet'],
	[/tv|fernseh|bravia|webos|chromecast|apple-?tv|shield/i, 'tv'],
	[/echo|alexa|sonos|homepod|lautsprech|speaker|nest-?mini/i, 'speaker'],
	[/kamera|camera|\bcam|g4|g5|reolink|doorbell|klingel/i, 'cam'],
	[/shelly|plug|steckdose|tasmota|sonoff|switch-?\d/i, 'plug'],
	[/lampe|light|bulb|hue|govee|wled|led|nanoleaf/i, 'bulb'],
	[/drucker|printer|brother|epson|canon|laserjet|hp-/i, 'printer'],
	[/nas|synology|diskstation|qnap|truenas/i, 'nas'],
	[/deebot|roborock|roomba|sauger|vacuum|dreame/i, 'robot'],
	[/landroid|mäher|maeher|mower|automower/i, 'mower'],
	[/laptop|macbook|thinkpad|notebook|surface/i, 'laptop'],
	[/thermo|sensor|klima|wetter/i, 'thermo'],
	[/pc|desktop|imac|workstation/i, 'pc']
];
const typOf = (name: string, oui: string, wired: boolean) => TYPEN.find(([re]) => re.test(name) || re.test(oui))?.[1] ?? (wired ? 'pc' : 'phone');

function imNetz(ip: string, subnet: string): boolean {
	const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)\/(\d+)$/.exec(subnet);
	const a = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip);
	if (!m || !a) return false;
	const n = (x: RegExpExecArray) => ((+x[1] << 24) | (+x[2] << 16) | (+x[3] << 8) | +x[4]) >>> 0;
	const bits = +m[5];
	const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
	return (n(a) & mask) === (n(m) & mask);
}

// ---------- Etagen aus dem Haus-Editor ----------
function etagenAusHaus(nodes: NetNode[]): NetEtage[] {
	const h = getHouse();
	if (!h?.floors?.length) return [];
	return h.floors
		.slice()
		.sort((a, b) => a.level - b.level)
		.map((f) => {
			const at: Record<string, [number, number]> = {};
			for (const nd of f.net ?? []) {
				// Zuordnung: ap_mac=… / mac=… im Feld „match“, sonst gleicher Name
				const mac = /mac=([0-9a-f:]{17})/i.exec(nd.match ?? '')?.[1]?.toLowerCase();
				const hit = nodes.find((n) => (mac && n.mac === mac) || n.name.toLowerCase() === nd.name.toLowerCase());
				if (hit) at[hit.id] = [nd.at[0], nd.at[1]];
			}
			return { name: f.name, level: f.level, outline: f.outline, walls: (f.walls ?? []).map((w) => [w.a, w.b] as [[number, number], [number, number]]), rooms: [], at };
		});
}

// ---------- Ereignisse, Verlauf ----------
let vorher: Map<string, string> | null = null;
const ereignisse: NetEvent[] = [];
const verlauf = new Map<number, { s: number; n: number }>();
const SLOT = 30 * 60_000;
function merkeVerlauf(down: number) {
	const k = Math.floor(Date.now() / SLOT);
	const v = verlauf.get(k) ?? { s: 0, n: 0 };
	v.s += down;
	v.n++;
	verlauf.set(k, v);
	for (const key of verlauf.keys()) if (key < k - 48) verlauf.delete(key);
}
function verlaufListe(): number[] {
	const k = Math.floor(Date.now() / SLOT);
	return Array.from({ length: 48 }, (_, i) => {
		const v = verlauf.get(k - 47 + i);
		return v ? Math.round(v.s / v.n) : 0;
	});
}
function merkeClients(clients: NetClient[], nodes: NetNode[]) {
	const jetzt = new Map(clients.map((c) => [c.id, c.name]));
	if (vorher) {
		const ap = (id: string) => nodes.find((n) => n.id === id)?.name ?? '';
		for (const c of clients) if (!vorher.has(c.id)) ereignisse.push({ t: Date.now(), name: c.name, text: 'verbunden' + (ap(c.parent) ? ' · ' + ap(c.parent) : ''), client: c.id });
		for (const [id, name] of vorher) if (!jetzt.has(id)) ereignisse.push({ t: Date.now(), name, text: 'getrennt', off: true });
		while (ereignisse.length > 12) ereignisse.shift();
	}
	vorher = jetzt;
}

// ---------- Echtes Modell ----------
async function ladeUnifi(): Promise<NetModell> {
	const s = await site();
	const [devs, icl] = await Promise.all([alle<IDevice>(`${INT}/sites/${s.id}/devices`), alle<IClient>(`${INT}/sites/${s.id}/clients`)]);
	const details = await Promise.all(devs.map((d) => vielleicht(holen<IDetail>(`${INT}/sites/${s.id}/devices/${d.id}`))));
	const stats = await Promise.all(devs.map((d) => vielleicht(holen<IStats>(`${INT}/sites/${s.id}/devices/${d.id}/statistics/latest`))));
	// klassische API (liefert Netze/VLANs, Signal, Datenmenge, WAN) – nur wenn der Schlüssel dort gilt
	const L = `/proxy/network/api/s/${s.ref}`;
	const [lsta, lnet, ldev, lzone, lpol] = await Promise.all([
		vielleicht(holen<{ data?: LSta[] }>(`${L}/stat/sta`)),
		vielleicht(holen<{ data?: LNet[] }>(`${L}/rest/networkconf`)),
		vielleicht(holen<{ data?: LDevice[] }>(`${L}/stat/device`)),
		vielleicht(holen<LZone[] | { data?: LZone[] }>(`/proxy/network/v2/api/site/${s.ref}/firewall/zone`)),
		vielleicht(holen<LPolicy[] | { data?: LPolicy[] }>(`/proxy/network/v2/api/site/${s.ref}/firewall-policies`))
	]);
	const staByMac = new Map((lsta?.data ?? []).map((x) => [macN(x.mac), x]));
	const ldevByMac = new Map((ldev?.data ?? []).map((x) => [macN(x.mac), x]));

	// Zonen = Netze (VLANs)
	const netze = (lnet?.data ?? []).filter((n) => n.purpose !== 'wan' && n.purpose !== 'vpn-client' && n.purpose !== 'remote-user-vpn' && n.ip_subnet);
	const zones: NetZone[] = netze.map((n) => ({
		id: n._id || n.name || 'netz',
		name: n.name || 'Netz',
		vlan: Number(n.vlan_enabled ? n.vlan : 1) || 1,
		subnet: String(n.ip_subnet ?? '').replace(/\.\d+\/(\d+)$/, '.0/$1'),
		isolated: n.purpose === 'guest' || !!n.network_isolation_enabled
	}));
	if (!zones.length) zones.push({ id: 'lan', name: 'LAN', vlan: 1, subnet: '' });
	const zoneFor = (ip: string, netId?: string, netName?: string) =>
		zones.find((z) => z.id === netId) ?? zones.find((z) => netName && z.name === netName) ?? zones.find((z) => z.subnet && imNetz(ip, z.subnet)) ?? zones[0];

	// Geräte
	const nodes: NetNode[] = [];
	let down = 0;
	let up = 0;
	devs.forEach((d, i) => {
		const det = details[i];
		const st = stats[i];
		const ld = ldevByMac.get(macN(d.macAddress));
		const kind = kindOf(d);
		const radios: NetRadio[] = (det?.interfaces?.radios ?? []).map((r, j) => {
			const lr = ld?.radio_table_stats?.[j];
			const rs = st?.interfaces?.radios?.find((x) => x.frequencyGHz === r.frequencyGHz);
			return { band: band(r.frequencyGHz), channel: `${r.channel ?? lr?.channel ?? '–'} · ${r.channelWidthMHz ?? '?'} MHz`, util: Math.round(lr?.cu_total ?? 0), retries: rs?.txRetriesPct != null ? Math.round(rs.txRetriesPct) : undefined };
		});
		const ports: NetPort[] = (det?.interfaces?.ports ?? []).map((p) => {
			const lp = ld?.port_table?.find((x) => x.port_idx === p.idx);
			const poe = Number(lp?.poe_power ?? 0);
			return { name: lp?.name && !/^port \d+$/i.test(lp.name) ? lp.name : String(p.idx ?? ''), peer: lp?.lldp_table?.[0]?.chassis_name ?? '', speed: p.state === 'UP' ? (p.speedMbps ?? 0) : 0, poe: poe > 0 ? Math.round(poe * 10) / 10 : undefined, uplink: lp?.is_uplink };
		});
		const dt: [string, string][] = [];
		if (st?.cpuUtilizationPct != null) dt.push(['CPU', Math.round(st.cpuUtilizationPct) + ' %']);
		if (st?.memoryUtilizationPct != null) dt.push(['RAM', Math.round(st.memoryUtilizationPct) + ' %']);
		if (st?.uptimeSec != null) dt.push(['Laufzeit', dauer(st.uptimeSec)]);
		if (ld?.general_temperature) dt.push(['Temperatur', Math.round(ld.general_temperature) + ' °C']);
		if (det?.firmwareVersion ?? d.firmwareVersion) dt.push(['Firmware', String(det?.firmwareVersion ?? d.firmwareVersion)]);
		if (ports.length) dt.push(['Ports aktiv', `${ports.filter((p) => p.speed).length} / ${ports.length}`]);
		if (kind === 'gw' && st?.uplink) {
			down = Math.round((st.uplink.rxRateBps ?? 0) / 1e6);
			up = Math.round((st.uplink.txRateBps ?? 0) / 1e6);
		}
		nodes.push({
			id: d.id,
			name: d.name || d.model || 'Gerät',
			sub: d.model ?? d.ipAddress ?? '',
			kind,
			online: (d.state ?? 'ONLINE') === 'ONLINE',
			parent: det?.uplink?.deviceId ?? '',
			speed: 1000,
			mac: macN(d.macAddress),
			ip: d.ipAddress,
			details: dt,
			ports: ports.length ? ports : undefined,
			radios: radios.length ? radios : undefined
		});
	});
	// Link-Geschwindigkeit/Mesh: Uplink-Port der Kinder
	for (const n of nodes) {
		const up1 = n.ports?.find((p) => p.uplink);
		if (up1?.speed) n.speed = up1.speed;
		// Mesh nur, wenn die Konsole einen Funk-Uplink meldet (APs liefern oft keine Port-Daten)
		const lu = n.mac ? ldevByMac.get(n.mac)?.uplink : undefined;
		if (n.kind === 'ap') n.mesh = lu?.type === 'wireless';
		if (!up1?.speed && lu?.type === 'wire' && lu.speed) n.speed = lu.speed;
	}

	// WAN
	const gw = nodes.find((n) => n.kind === 'gw');
	const gl = gw ? ldevByMac.get(gw.mac ?? '') : undefined;
	const wans = ([['wan1', gl?.wan1], ['wan2', gl?.wan2]] as const).filter(([, w]) => w && w.enable !== false);
	let wanDown = false;
	let wanText = '';
	if (gw && wans.length) {
		const aktiv = wans.find(([, w]) => w!.is_uplink) ?? wans.find(([, w]) => w!.up);
		// UniFi liefert als Namen oft nur die Schnittstelle (eth4) – dann lesbar benennen
		const wName = (w: LWan, i: number) => (w.name && !/^(eth|wan|sfp|ppp)\d*$/i.test(w.name) ? w.name : wans.length === 1 ? 'Internet' : `WAN ${i + 1}`);
		wans.forEach(([id, w], i) => {
			const isA = aktiv?.[0] === id;
			nodes.push({ id, name: wName(w!, i), sub: `WAN ${i + 1}` + (isA ? ' · aktiv' : w!.up ? ' · Bereitschaft' : ''), kind: 'wan', online: !!w!.up, parent: '', speed: 1000, standby: !isA && !!w!.up, ip: w!.ip, details: [['Status', w!.up ? (isA ? 'aktiv' : 'Bereitschaft') : 'offline'], ...(w!.ip ? [['IP', w!.ip] as [string, string]] : [])] });
		});
		gw.parent = aktiv?.[0] ?? wans[0][0];
		const prim = wans[0][1]!;
		wanDown = !prim.up;
		wanText = wans.map(([, w], i) => `${wName(w!, i)} ${w!.up ? (aktiv?.[1] === w ? 'aktiv' : 'in Bereitschaft') : 'offline'}`).join(' · ');
	} else if (gw) {
		nodes.push({ id: 'wan', name: 'Internet', sub: 'WAN', kind: 'wan', online: gw.online, parent: '', speed: 1000, details: [] });
		gw.parent = 'wan';
		wanText = gw.online ? 'Internet verbunden' : 'Gateway offline';
	}

	// Clients
	const ids = new Set(nodes.map((n) => n.id));
	const clients: NetClient[] = icl
		.filter((c) => c.type !== 'VPN')
		.map((c) => {
			const ls = staByMac.get(macN(c.macAddress));
			const wired = c.type === 'WIRED' || !!ls?.is_wired;
			const name = c.name || ls?.name || ls?.hostname || c.macAddress || 'Gerät';
			const z = zoneFor(c.ipAddress ?? '', ls?.network_id, ls?.network);
			const rate = (ls?.['tx_bytes-r'] ?? 0) + (ls?.['rx_bytes-r'] ?? 0);
			return {
				id: c.id,
				name,
				type: typOf(name, ls?.oui ?? '', wired),
				zone: z.id,
				parent: c.uplinkDeviceId && ids.has(c.uplinkDeviceId) ? c.uplinkDeviceId : (gw?.id ?? ''),
				ip: c.ipAddress ?? '',
				wired,
				signal: ls?.signal,
				band: legacyBand(ls?.radio) || undefined,
				gb: Math.round(((ls?.tx_bytes ?? 0) + (ls?.rx_bytes ?? 0)) / 1e8) / 10,
				active: rate > 2000
			};
		});

	// Firewall: Zonen-Regeln (nur wenn lesbar) – auf Netze abgebildet
	const rules: NetRule[] = [];
	const zl = Array.isArray(lzone) ? lzone : (lzone?.data ?? []);
	const pl = Array.isArray(lpol) ? lpol : (lpol?.data ?? []);
	if (zl.length && pl.length) {
		const zoneByMac = new Map(icl.map((c) => [macN(c.macAddress), clients.find((k) => k.id === c.id)?.zone]));
		// Netze einer Regelseite; eng = nur auf einzelne IPs/Geräte beschränkt
		const netzeVon = (s?: LZiel): { ids: string[]; eng: boolean } => {
			const z = zl.find((x) => x._id === s?.zone_id);
			if (!z) return { ids: [], eng: false };
			if (z.zone_key === 'external') return { ids: ['wan'], eng: false };
			const alleNetze = (z.network_ids ?? []).filter((id) => zones.some((q) => q.id === id));
			const ziel = (s?.matching_target ?? 'ANY').toUpperCase();
			const nur = (ids: (string | undefined)[]) => [...new Set(ids.filter((id): id is string => !!id && alleNetze.includes(id)))];
			if (ziel === 'NETWORK' && s?.network_ids?.length) return { ids: nur(s.network_ids), eng: false };
			if (ziel === 'IP' && s?.ips?.length) return { ids: nur(s.ips.map((ip) => zones.find((q) => q.subnet && imNetz(ip.split(/[/-]/)[0].trim(), q.subnet))?.id)), eng: true };
			if (ziel === 'CLIENT' && s?.client_macs?.length) return { ids: nur(s.client_macs.map((m) => zoneByMac.get(macN(m)))), eng: true };
			return { ids: alleNetze, eng: false };
		};
		// eigene Regeln (nach Index) vor den Standardregeln; pro Paar von→nach gilt die erste.
		// Bei den Standardregeln zählt die allgemeine Zonenregel (höchster Index), nicht Sonderfälle wie „Block Invalid“ oder „(Return)“.
		const sortiert = pl.filter((p) => p.enabled !== false).sort((x, y) => Number(!!x.predefined) - Number(!!y.predefined) || (x.predefined ? (y.index ?? 0) - (x.index ?? 0) : (x.index ?? 0) - (y.index ?? 0)));
		const paare = new Set<string>();
		for (const p of sortiert) {
			const von = netzeVon(p.source);
			const nach = netzeVon(p.destination);
			const block = /block|reject|drop/i.test(p.action ?? '');
			const act = von.eng || nach.eng ? 'limit' : block ? 'block' : p.destination?.port ? 'limit' : 'allow';
			for (const a of von.ids)
				for (const b of nach.ids) {
					if (a === b || a === 'wan' || paare.has(a + '>' + b)) continue;
					paare.add(a + '>' + b);
					rules.push({ from: a, to: b, action: act, name: p.name || '', ports: p.destination?.port || 'alle', hits: 0 });
				}
		}
	}

	merkeClients(clients, nodes);
	merkeVerlauf(down);
	const etagen = etagenAusHaus(nodes);
	return { quelle: 'unifi', fehler: '', stand: Date.now(), wanText, wanDown, down, up, blocked: null, verlauf: verlaufListe(), nodes, clients, zones, rules, events: ereignisse.slice().reverse(), etagen };
}

// ---------- Zwischenspeicher: höchstens alle 15 s zur Konsole ----------
let cache: { t: number; m: NetModell } | null = null;
let laeuft: Promise<NetModell> | null = null;
export async function netzwerk(sim = false): Promise<NetModell> {
	if (!unifiAktiv()) return demoModell(sim);
	if (cache && Date.now() - cache.t < 15_000) return cache.m;
	laeuft ??= ladeUnifi()
		.then((m) => ((cache = { t: Date.now(), m }), m))
		.catch((e) => {
			siteCache = null;
			const alt = cache?.m;
			const m: NetModell = alt ? { ...alt, fehler: (e as Error).message } : { ...demoModell(), quelle: 'unifi', fehler: (e as Error).message, nodes: [], clients: [], rules: [], zones: [], events: [], etagen: [], verlauf: [], down: 0, up: 0, blocked: null, wanText: '' };
			cache = { t: Date.now(), m };
			return m;
		})
		.finally(() => (laeuft = null));
	return laeuft;
}

/** Verbindungstest für die Verwaltung */
export async function unifiTest(): Promise<string> {
	siteCache = null;
	cache = null;
	const m = await ladeUnifi();
	const aps = m.nodes.filter((n) => n.kind === 'ap').length;
	const extra = m.zones.length > 1 ? `, ${m.zones.length} Netze` : '';
	const fw = m.rules.length ? `, ${m.rules.length} Firewall-Regeln` : '';
	return `Verbunden: ${m.nodes.filter((n) => n.kind !== 'wan').length} Geräte (${aps} Access Points), ${m.clients.length} Clients${extra}${fw}.`;
}
