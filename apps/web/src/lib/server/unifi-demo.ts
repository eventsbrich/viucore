// Beispielnetz für das Netzwerkdiagramm, solange keine UniFi-Konsole verbunden ist.
// Alle Namen, Adressen und Werte sind erfunden. Bei jedem Abruf ändert sich ein wenig (Clients kommen/gehen).
import type { NetClient, NetEtage, NetEvent, NetModell, NetNode, NetRule, NetZone } from '#lib/netzwerk/typen.ts';

const ZONES: NetZone[] = [
	{ id: 'std', name: 'Standard', vlan: 1, subnet: '192.168.1.0/24' },
	{ id: 'iot', name: 'Smart Home', vlan: 30, subnet: '192.168.30.0/24' },
	{ id: 'srv', name: 'Server', vlan: 50, subnet: '192.168.50.0/24' },
	{ id: 'gst', name: 'Gäste', vlan: 40, subnet: '192.168.40.0/24', isolated: true }
];
const NET = (n: Partial<NetNode> & Pick<NetNode, 'id' | 'name' | 'sub' | 'kind' | 'parent' | 'speed'>): NetNode => ({ online: true, details: [], ...n });
const NODES: NetNode[] = [
	NET({ id: 'wan1', name: 'Glasfaser', sub: 'WAN 1 · primär', kind: 'wan', parent: '', speed: 2500, details: [['Status', 'online'], ['Down / Up', '312 / 28 Mbit/s'], ['Latenz', '14 ms']] }),
	NET({ id: 'wan2', name: 'LTE-Backup', sub: 'WAN 2 · Bereitschaft', kind: 'wan', parent: '', speed: 1000, standby: true, details: [['Status', 'Bereitschaft'], ['Down / Up', '150 / 40 Mbit/s'], ['Umschaltung', 'automatisch']] }),
	NET({ id: 'gw', name: 'Gateway', sub: '10.0.0.1', kind: 'gw', parent: 'wan1', speed: 2500, details: [['CPU', '14 %'], ['RAM', '38 %'], ['Laufzeit', '12 T 4 Std'], ['Firmware', '4.3.6']],
		ports: [
			{ name: 'WAN 1', peer: 'Glasfaser', speed: 2500, uplink: true },
			{ name: 'WAN 2', peer: 'LTE-Backup', speed: 1000 },
			{ name: 'LAN 1', peer: 'Switch Büro', speed: 2500 },
			{ name: 'LAN 2', peer: 'Switch Technik', speed: 2500 },
			{ name: 'LAN 3', peer: '', speed: 0 },
			{ name: 'SFP+', peer: '', speed: 0 }
		] }),
	NET({ id: 'sw1', name: 'Switch Büro', sub: 'Switch 8 PoE', kind: 'sw', parent: 'gw', speed: 2500, details: [['Ports aktiv', '6 / 8'], ['PoE', '23 W von 52 W'], ['Temperatur', '41 °C']],
		ports: [
			{ name: '1', peer: 'Gateway', speed: 2500, uplink: true },
			{ name: '2', peer: 'AP Obergeschoss', speed: 2500, poe: 9.1 },
			{ name: '3', peer: 'AP Erdgeschoss', speed: 2500, poe: 8.4 },
			{ name: '4', peer: 'PC Büro', speed: 1000 },
			{ name: '5', peer: 'Drucker', speed: 100 },
			{ name: '6', peer: 'NAS', speed: 1000 },
			{ name: '7', peer: '', speed: 0 },
			{ name: '8', peer: '', speed: 0 }
		] }),
	NET({ id: 'sw2', name: 'Switch Technik', sub: 'Switch Flex 2.5G', kind: 'sw', parent: 'gw', speed: 2500, details: [['Ports aktiv', '4 / 8'], ['Temperatur', '38 °C']],
		ports: [
			{ name: '1', peer: 'Gateway', speed: 2500, uplink: true },
			{ name: '2', peer: 'Hausserver', speed: 1000 },
			{ name: '3', peer: 'Mini-PC', speed: 1000 },
			{ name: '4', peer: 'Funk-Zentrale', speed: 100 },
			{ name: '5', peer: '', speed: 0 },
			{ name: '6', peer: '', speed: 0 },
			{ name: '7', peer: '', speed: 0 },
			{ name: '8', peer: '', speed: 0 }
		] }),
	NET({ id: 'ap1', name: 'AP Obergeschoss', sub: 'AP WiFi 7', kind: 'ap', parent: 'sw1', speed: 2500, radios: [{ band: '5 GHz', channel: '36 · 80 MHz', util: 22, retries: 3 }, { band: '6 GHz', channel: '37 · 160 MHz', util: 9, retries: 2 }], details: [['Kanal 5 GHz', '36 / 80 MHz'], ['Kanal 6 GHz', '37 / 160 MHz']] }),
	NET({ id: 'ap2', name: 'AP Erdgeschoss', sub: 'AP WiFi 7', kind: 'ap', parent: 'sw1', speed: 2500, radios: [{ band: '5 GHz', channel: '100 · 80 MHz', util: 31, retries: 5 }, { band: '6 GHz', channel: '69 · 160 MHz', util: 12, retries: 2 }], details: [['Kanal 5 GHz', '100 / 80 MHz']] }),
	NET({ id: 'ap3', name: 'AP Garten', sub: 'Mesh-AP · kabellos', kind: 'ap', parent: 'sw2', speed: 866, mesh: true, radios: [{ band: '2,4 GHz', channel: '6 · 20 MHz', util: 44, retries: 9 }, { band: '5 GHz', channel: '149 · 80 MHz', util: 18, retries: 4 }], details: [['Mesh-Signal', '−58 dBm'], ['Uplink', '866 Mbit/s (Funk)']] }),
	NET({ id: 'ha', name: 'Hausserver', sub: '10.0.50.10', kind: 'dev', parent: 'sw2', speed: 1000, zone: 'srv', details: [['Port', 'Switch Technik · 2'], ['Link', '1 Gbit/s']] }),
	NET({ id: 'pi', name: 'Mini-PC', sub: '10.0.50.11', kind: 'dev', parent: 'sw2', speed: 1000, zone: 'srv', details: [['Port', 'Switch Technik · 3'], ['Link', '1 Gbit/s']] })
];
// [Name, Typ, Zone, AP, x, y, GB]
const CL: [string, string, string, string, number, number, number][] = [
	['Handy 1', 'phone', 'std', 'ap1', 2, 2, 1.9], ['Handy 2', 'phone', 'std', 'ap1', 3, 7, 0.8], ['Tablet Kinderz.', 'tablet', 'std', 'ap1', 10, 7, 1.2], ['Laptop 2', 'laptop', 'std', 'ap1', 9, 2.5, 1.4], ['TV Schlafzimmer', 'tv', 'std', 'ap1', 1.5, 3.5, 1.1], ['Lautsprecher OG', 'speaker', 'iot', 'ap1', 2.5, 6, 0.2], ['Steckdose Bad', 'plug', 'iot', 'ap1', 10.5, 2.5, 0], ['Kamera Flur', 'cam', 'iot', 'ap1', 4, 8.4, 0.9],
	['Wandtablet', 'tablet', 'std', 'ap2', 2, 6, 2.3], ['TV Wohnzimmer', 'tv', 'std', 'ap2', 1, 8, 18.4], ['Handy 3', 'phone', 'std', 'ap2', 4, 7.5, 0.6], ['Lautsprecher Küche', 'speaker', 'iot', 'ap2', 10.5, 7.5, 0.3], ['Saugroboter', 'robot', 'iot', 'ap2', 7, 6.5, 0.1], ['Steckdose Waschm.', 'plug', 'iot', 'ap2', 11, 8.3, 0], ['Kühlschrank', 'plug', 'iot', 'ap2', 9.5, 8.3, 0], ['Lautsprecher', 'speaker', 'std', 'ap2', 3, 5.5, 0.9], ['Gast-Handy', 'phone', 'gst', 'ap2', 2, 1.2, 0.4], ['Gast-Laptop', 'laptop', 'gst', 'ap2', 4, 1.2, 1.1],
	['Mähroboter', 'mower', 'iot', 'ap3', 17.5, 7.5, 0], ['Grill links', 'bulb', 'iot', 'ap3', 14, 1.2, 0], ['Grill rechts', 'bulb', 'iot', 'ap3', 15.2, 1.2, 0], ['Grillthermometer', 'thermo', 'iot', 'ap3', 18, 2, 0], ['Kamera Einfahrt', 'cam', 'iot', 'ap3', 18.4, 5, 3.2],
	['PC Büro', 'pc', 'std', 'sw1', 8, 1, 9.1], ['Drucker', 'printer', 'std', 'sw1', 11.2, 3, 0], ['NAS', 'nas', 'srv', 'sw1', 10.5, 1, 6.7]
];
const RULES: NetRule[] = [
	{ from: 'std', to: 'srv', action: 'allow', name: 'Verwaltung & Dashboards', ports: 'alle', hits: 1240 },
	{ from: 'std', to: 'iot', action: 'allow', name: 'Geräte steuern', ports: 'alle', hits: 3810 },
	{ from: 'srv', to: 'iot', action: 'allow', name: 'Hausserver steuert Geräte', ports: 'alle', hits: 22950 },
	{ from: 'iot', to: 'srv', action: 'limit', name: 'MQTT & API', ports: '1883, 8123', hits: 18420 },
	{ from: 'iot', to: 'std', action: 'block', name: 'Nur Antworten erlaubt', ports: '–', hits: 412 },
	{ from: 'gst', to: 'std', action: 'block', name: 'Gäste isoliert', ports: '–', hits: 57 },
	{ from: 'gst', to: 'iot', action: 'block', name: 'Gäste isoliert', ports: '–', hits: 12 },
	{ from: 'gst', to: 'srv', action: 'block', name: 'Gäste isoliert', ports: '–', hits: 3 },
	{ from: 'std', to: 'wan', action: 'allow', name: 'Internet', ports: 'alle', hits: 0 },
	{ from: 'srv', to: 'wan', action: 'allow', name: 'Updates, Cloud-Backup', ports: '443', hits: 0 },
	{ from: 'iot', to: 'wan', action: 'limit', name: 'Nur Hersteller-Clouds', ports: '443, 8883', hits: 0 },
	{ from: 'gst', to: 'wan', action: 'allow', name: 'Nur Internet', ports: 'alle', hits: 0 }
];
const ROOMS: [string, number, number, number, number][][] = [
	[['Technik', 0, 0, 6, 4.5], ['Hobbyraum', 6, 0, 6, 4.5], ['Vorrat', 0, 4.5, 6, 4.5], ['Werkstatt', 6, 4.5, 6, 4.5]],
	[['Flur', 0, 0, 6, 4.5], ['Büro', 6, 0, 6, 4.5], ['Wohnzimmer', 0, 4.5, 6, 4.5], ['Küche', 6, 4.5, 6, 4.5]],
	[['Schlafzimmer', 0, 0, 6, 5], ['Bad', 6, 0, 6, 4.5], ['Arbeitszimmer', 0, 5, 6, 4], ['Kinderzimmer', 6, 4.5, 6, 4.5]]
];
const POS: Record<string, [number, number, number]> = { wan1: [9, 2, 2], wan2: [-2.5, 1, 0], gw: [3, 2, 0], sw1: [9.5, 2, 1], sw2: [4.5, 6.5, 0], ap1: [6, 4.5, 2], ap2: [5, 4.5, 1], ap3: [16, 4.5, 1], ha: [7.5, 7, 0], pi: [9, 7, 0] };

const R = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const clientState = CL.map((c, i) => ({ on: i !== 7 && i !== 17, act: Math.random() < 0.5, sig: R(-76, -44), band: c[3] === 'sw1' ? '' : Math.random() < 0.5 ? '6 GHz' : '5 GHz', ip: '10.0.' + ZONES.find((z) => z.id === c[2])!.vlan + '.' + R(20, 220) }));
const events: NetEvent[] = [
	{ t: Date.now() - 18 * 60_000, name: 'Gast-Handy', text: 'blockiert → Standard' },
	{ t: Date.now() - 9 * 60_000, name: 'Gast-Laptop', text: 'getrennt', off: true },
	{ t: Date.now() - 4 * 60_000, name: 'Wandtablet', text: 'verbunden · AP Erdgeschoss', client: 'c8' }
];
const verlauf = Array.from({ length: 48 }, (_, i) => Math.round(60 + Math.sin(i / 7) * 40 + Math.sin(i / 2.3) * 14 + (i > 34 && i < 42 ? 90 : 0) + Math.random() * 12));
let letzterTick = 0;

/** Ein bisschen Leben: alle ~7 s kommt oder geht ein Client, Aktivität wechselt */
function tick() {
	const now = Date.now();
	if (now - letzterTick < 7000) return;
	letzterTick = now;
	// meist kommt ein getrenntes Gerät zurück, damit das Netz nicht leerläuft
	const aus = clientState.map((c, j) => (c.on ? -1 : j)).filter((j) => j >= 0);
	const i = aus.length > 2 || (aus.length && Math.random() < 0.5) ? aus[R(0, aus.length - 1)] : R(0, CL.length - 1);
	const s = clientState[i];
	s.on = !s.on;
	if (s.on) s.act = true;
	const ap = NODES.find((n) => n.id === CL[i][3])!;
	events.push({ t: now, name: CL[i][0], text: s.on ? 'verbunden · ' + ap.name : 'getrennt', off: !s.on, client: 'c' + i });
	if (events.length > 12) events.shift();
	for (const c of clientState) if (Math.random() < 0.15) c.act = !c.act;
}

export function demoModell(simAusfall = false): NetModell {
	tick();
	const clients: NetClient[] = CL.map(([name, type, zone, parent, , , gb], i) => {
		const s = clientState[i];
		return { id: 'c' + i, name, type, zone, parent, ip: s.ip, wired: parent === 'sw1', signal: parent === 'sw1' ? undefined : s.sig, band: s.band || undefined, gb, active: s.act, on: s.on };
	})
		.filter((c) => c.on)
		.map(({ on: _on, ...c }) => c);
	const nodes = NODES.map((n) => {
		if (!simAusfall) return n;
		if (n.id === 'wan1') return { ...n, online: false, details: [['Status', 'offline'], ['Letzte Verbindung', 'vor 42 s']] as [string, string][] };
		if (n.id === 'wan2') return { ...n, standby: false, details: [['Status', 'aktiv'], ['Down / Up', '146 / 39 Mbit/s']] as [string, string][] };
		if (n.id === 'gw') return { ...n, parent: 'wan2' };
		return n;
	});
	const etagen: NetEtage[] = ['Keller', 'Erdgeschoss', 'Obergeschoss'].map((name, f) => {
		const at: Record<string, [number, number]> = {};
		for (const [id, p] of Object.entries(POS)) if (p[2] === f) at[id] = [p[0], p[1]];
		CL.forEach((c, i) => {
			if (POS[c[3]][2] === f) at['c' + i] = [c[4], c[5]];
		});
		return {
			name,
			level: f === 0 ? -1 : f - 1,
			outline: [[0, 0], [12, 0], [12, 9], [0, 9]],
			walls: [],
			rooms: ROOMS[f].map(([n, x, y, w, d]) => ({ name: n, x, y, w, d })),
			at
		};
	});
	return {
		quelle: 'demo',
		fehler: '',
		stand: Date.now(),
		wanText: simAusfall ? 'LTE-Backup aktiv · Glasfaser offline' : 'Glasfaser aktiv · LTE-Backup in Bereitschaft',
		wanDown: simAusfall,
		down: simAusfall ? R(130, 150) : R(280, 340),
		up: simAusfall ? R(35, 42) : R(22, 34),
		blocked: 1284,
		verlauf,
		nodes,
		clients,
		zones: ZONES,
		rules: RULES,
		events: events.slice().reverse(),
		etagen
	};
}
