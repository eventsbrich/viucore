// Weitere Systeme in der Hardware-Überwachung (HA-Host, Synology, FRITZ!Box, Glances …) – Werte kommen aus Home Assistant.
// Reine Logik: Typen, Kennzahlen, automatische Erkennung aus den HA-Zuständen.

export type Kennzahl = 'cpu' | 'ram' | 'swap' | 'disk' | 'temp' | 'rx' | 'tx' | 'maxRx' | 'maxTx' | 'load' | 'uptime';
export type SysTyp = 'hahost' | 'synology' | 'fritz' | 'glances' | 'andere';

export interface HwSystem {
	id: string;
	name: string;
	typ: SysTyp;
	enabled: boolean;
	/** Kennzahl → Entität(en); bei Platte/Temperatur mehrere möglich (es zählt der höchste Wert) */
	s: Partial<Record<Kennzahl, string[]>>;
}

export const KENNZAHLEN: { k: Kennzahl; label: string; hint: string }[] = [
	{ k: 'cpu', label: 'Prozessor-Auslastung', hint: '%' },
	{ k: 'ram', label: 'Arbeitsspeicher', hint: '% belegt' },
	{ k: 'swap', label: 'Auslagerung (Swap)', hint: '% belegt' },
	{ k: 'disk', label: 'Festplatte / Volumes', hint: '% belegt – höchster Wert zählt' },
	{ k: 'temp', label: 'Temperatur', hint: '°C – höchster Wert zählt' },
	{ k: 'rx', label: 'Netz empfangen', hint: 'Durchsatz' },
	{ k: 'tx', label: 'Netz gesendet', hint: 'Durchsatz' },
	{ k: 'maxRx', label: 'Leitung max. empfangen', hint: 'für Auslastung in %' },
	{ k: 'maxTx', label: 'Leitung max. gesendet', hint: 'für Auslastung in %' },
	{ k: 'load', label: 'Systemlast', hint: 'Load' },
	{ k: 'uptime', label: 'Betriebszeit / letzter Start', hint: 'Zeitpunkt' }
];

export const TYP_NAME: Record<SysTyp, string> = { hahost: 'Home-Assistant-Host', synology: 'Synology NAS', fritz: 'FRITZ!Box', glances: 'Rechner (Glances)', andere: 'System' };

/** Endungen der Entitäts-IDs je Kennzahl (deutsche und englische Namen der HA-Integrationen) */
const RULES: [Kennzahl, RegExp][] = [
	['cpu', /_(prozessor_auslastung|processor_use|cpu_auslastung_gesamt|cpu_utilization_total|cpu_used|cpu_genutzt|cpu_usage)$/],
	['ram', /_(arbeitsspeicher_auslastung|memory_use_percent|speichernutzung_real|memory_usage_real|ram_used_percent|ram_genutzt_prozent|memory_use)$/],
	['swap', /_(swap_auslastung|swap_use_percent)$/],
	['disk', /_(massenspeicher_auslastung|disk_use_percent|volume_\d+_volume_nutzung|volume_\d+_volume_used)$/],
	['temp', /_(prozessortemperatur|processor_temperature|cpu_temperatur|cpu_temperature|temperatur|temperature)$/],
	['maxRx', /_(maximaler_download_durchsatz_der_verbindung|max_connection_download_throughput)$/],
	['maxTx', /_(maximaler_upload_durchsatz_der_verbindung|max_connection_upload_throughput)$/],
	['rx', /_(eingehender_netzwerkdurchsatz_[a-z0-9]+|network_throughput_in_[a-z0-9]+|download_durchsatz|download_throughput)$/],
	['tx', /_(ausgehender_netzwerkdurchsatz_[a-z0-9]+|network_throughput_out_[a-z0-9]+|upload_durchsatz|upload_throughput)$/],
	['load', /_(last_1_min|load_1m|durchschnittliche_cpu_auslastung_5_min|cpu_load)$/],
	['uptime', /_(betriebszeit(_\d+)?|last_boot|system_boot|uptime)$/]
];

type St = { entity_id: string; state: string; attributes: Record<string, unknown> };

/** Systeme aus den HA-Zuständen erkennen: gleiche Präfixe mit mindestens zwei Kennzahlen (davon Prozessor, Speicher oder Netz) */
export function erkenneSysteme(states: Iterable<St>): HwSystem[] {
	const groups = new Map<string, { s: HwSystem['s']; names: string[] }>();
	for (const st of states) {
		const id = st.entity_id;
		if (!id.startsWith('sensor.')) continue;
		const rest = id.slice(7);
		// „link_…“ (Anschlusskennwert) und Tagessummen nicht als Durchsatz zählen
		if (/_link_(up|down)load_durchsatz$|_gb_(gesendet|empfangen)$/.test(rest)) continue;
		for (const [k, re] of RULES) {
			const m = rest.match(re);
			if (!m) continue;
			const prefix = rest.slice(0, m.index);
			if (!prefix) continue;
			const g = groups.get(prefix) ?? { s: {}, names: [] };
			// Durchsatz/Last/Betriebszeit: nur ein Wert – Platte und Temperatur dürfen mehrere haben
			if (k === 'disk' || k === 'temp' || !g.s[k]) g.s[k] = [...(g.s[k] ?? []), id];
			g.names.push(String(st.attributes.friendly_name ?? ''));
			groups.set(prefix, g);
			break;
		}
	}
	const out: HwSystem[] = [];
	for (const [prefix, g] of groups) {
		const keys = Object.keys(g.s) as Kennzahl[];
		if (keys.length < 2 || !(g.s.cpu || g.s.ram || g.s.rx)) continue;
		// reine Temperaturgruppen (Thermometer) sind keine Systeme
		if (keys.every((k) => k === 'temp' || k === 'uptime')) continue;
		const typ: SysTyp = prefix === 'system_monitor' ? 'hahost' : g.s.maxRx || /fritz/.test(prefix) ? 'fritz' : /speichernutzung_real|memory_usage_real/.test((g.s.ram ?? []).join()) ? 'synology' : /glances/.test(prefix) ? 'glances' : 'andere';
		out.push({ id: prefix, name: typ === 'hahost' ? 'Home Assistant' : nameAus(g.names[0] ?? prefix, prefix), typ, enabled: true, s: g.s });
	}
	return out;
}

/** „STO-BRIBBELN-01 CPU-Auslastung (gesamt)“ → „STO-BRIBBELN-01“ */
function nameAus(friendly: string, prefix: string): string {
	const cut = friendly.split(/\s+(CPU|Prozessor|Arbeitsspeicher|Speicher|Upload|Download|Durchsatz|Temperatur|Betriebszeit|Last|Volume|Maximal|Eingehend|Ausgehend|Memory|Processor|Network|Load|Disk)/i)[0].trim();
	return cut || prefix.replace(/_/g, ' ');
}

/** Durchsatz in Byte/s aus Wert + Einheit (kB/s, MB/s, KiB/s, kbit/s, Mbit/s …) */
export function toBytesPerSec(v: number, unit: string): number {
	const u = unit.trim();
	const p = u[0]?.toLowerCase();
	const bin = /^[kmg]i/i.test(u);
	const mult = p === 'g' ? (bin ? 1024 ** 3 : 1e9) : p === 'm' ? (bin ? 1024 ** 2 : 1e6) : p === 'k' ? (bin ? 1024 : 1e3) : 1;
	// „bit“ oder kleines „b“ (kb/s, Mb/s) = Bit, großes „B“ = Byte
	const isBit = /bit/i.test(u) || /^[kmgKMG]?i?b\/s$/.test(u);
	return (v * mult) / (isBit ? 8 : 1);
}
