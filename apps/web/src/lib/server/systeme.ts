// Weitere Systeme in der Hardware-Überwachung: Werte aus Home Assistant (System Monitor, Synology DSM, FRITZ!Box Tools, Glances …)
// alle 30 Sekunden abfragen, Verlauf 1 h (30-s-Werte) und 24 h (Minutenmittel) im Speicher, Warnungen wie beim eigenen Rechner.
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import type { HardwareNow, Sample } from './hardware';
import { erkenneSysteme, toBytesPerSec, TYP_NAME, type HwSystem, type Kennzahl } from '#lib/systeme.ts';

const KEY = 'hw_systeme';
const STEP = 30_000;
const HOUR = 3600_000 / STEP;
const DAY = 24 * 60;

export const listSysteme = (): HwSystem[] => getSetting<HwSystem[]>(KEY, []);
export function saveSysteme(list: HwSystem[]) {
	const clean = list
		.map((s) => ({
			id: String(s.id).replace(/[^a-z0-9_]/gi, '').slice(0, 60) || 'sys' + Date.now(),
			name: String(s.name ?? '').trim().slice(0, 40) || 'System',
			typ: (['hahost', 'synology', 'fritz', 'glances', 'andere'] as const).includes(s.typ) ? s.typ : 'andere',
			enabled: s.enabled !== false,
			s: Object.fromEntries(
				Object.entries(s.s ?? {})
					.map(([k, v]) => [k, (Array.isArray(v) ? v : [v]).map(String).filter((e) => /^sensor\.[a-z0-9_]+$/.test(e)).slice(0, 8)])
					.filter(([, v]) => (v as string[]).length)
			)
		}))
		.filter((s, i, a) => a.findIndex((x) => x.id === s.id) === i);
	setSetting(KEY, clean);
	return clean;
}
/** von HA erkannte Systeme, die noch nicht eingetragen sind */
export const erkannte = (): HwSystem[] => {
	const have = new Set(listSysteme().map((s) => s.id));
	return erkenneSysteme(ha.states.values()).filter((s) => !have.has(s.id));
};

// ---------- Werte lesen ----------
function zahl(id: string): { v: number; unit: string } | null {
	const st = ha.states.get(id);
	const v = Number(st?.state);
	return st && Number.isFinite(v) ? { v, unit: String(st.attributes?.unit_of_measurement ?? '') } : null;
}
function wert(sys: HwSystem, k: Kennzahl): number | null {
	const ids = sys.s[k] ?? [];
	let best: number | null = null;
	for (const id of ids) {
		const z = zahl(id);
		if (!z) continue;
		let v = z.v;
		if (k === 'rx' || k === 'tx' || k === 'maxRx' || k === 'maxTx') v = toBytesPerSec(v, z.unit);
		best = best == null ? v : Math.max(best, v);
	}
	return best;
}
function uptimeSec(sys: HwSystem): number {
	const id = sys.s.uptime?.[0];
	const st = id ? ha.states.get(id) : undefined;
	if (!st) return 0;
	const t = Date.parse(st.state);
	if (Number.isFinite(t)) return Math.max(0, Math.round((Date.now() - t) / 1000));
	const n = Number(st.state);
	return Number.isFinite(n) ? n : 0;
}
function sample(sys: HwSystem, t: number): Sample {
	return {
		t,
		cpu: wert(sys, 'cpu') ?? 0,
		iowait: 0,
		mem: wert(sys, 'ram') ?? 0,
		swap: wert(sys, 'swap') ?? 0,
		rd: 0,
		wr: 0,
		queue: 0,
		util: 0,
		rx: wert(sys, 'rx') ?? 0,
		tx: wert(sys, 'tx') ?? 0,
		temp: wert(sys, 'temp')
	};
}

// ---------- Verlauf ----------
type Ring = { hour: Sample[]; day: Sample[]; minute: Sample[] };
type SysState = { rings: Map<string, Ring>; timer?: ReturnType<typeof setInterval> };
const g = globalThis as unknown as { __viucoreSys?: SysState };
const S: SysState = (g.__viucoreSys ??= { rings: new Map() });

function tick() {
	if (ha.status !== 'verbunden') return;
	const now = Date.now();
	for (const sys of listSysteme()) {
		if (!sys.enabled) continue;
		const r: Ring = S.rings.get(sys.id) ?? { hour: [], day: [], minute: [] };
		const smp = sample(sys, now);
		r.hour.push(smp);
		if (r.hour.length > HOUR) r.hour.shift();
		r.minute.push(smp);
		// Minutenmittel für 24 h
		if (r.minute.length >= 60_000 / STEP) {
			const avg = (k: keyof Sample) => r.minute.reduce((a, x) => a + ((x[k] as number) ?? 0), 0) / r.minute.length;
			const temps = r.minute.map((x) => x.temp).filter((x): x is number => x != null);
			r.day.push({ t: now, cpu: avg('cpu'), iowait: 0, mem: avg('mem'), swap: avg('swap'), rd: 0, wr: 0, queue: 0, util: 0, rx: avg('rx'), tx: avg('tx'), temp: temps.length ? temps.reduce((a, b) => a + b, 0) / temps.length : null });
			if (r.day.length > DAY) r.day.shift();
			r.minute = [];
		}
		S.rings.set(sys.id, r);
	}
}
export function startSysteme() {
	if (S.timer) return;
	setTimeout(tick, 5_000);
	S.timer = setInterval(tick, STEP);
}

/** gleiche Form wie der eigene Rechner, damit Widget und Verwaltung sie genauso anzeigen */
export function systemNow(id: string): (HardwareNow & { remote: true; avail: Record<string, boolean>; netPct: number | null; name: string; typ: string }) | null {
	const sys = listSysteme().find((s) => s.id === id);
	if (!sys) return null;
	const r = S.rings.get(id);
	const last = sample(sys, Date.now());
	const disk = wert(sys, 'disk');
	const load = wert(sys, 'load');
	const maxRx = wert(sys, 'maxRx');
	const maxTx = wert(sys, 'maxTx');
	const netPct = maxRx || maxTx ? Math.min(100, Math.max(maxRx ? (last.rx / maxRx) * 100 : 0, maxTx ? (last.tx / maxTx) * 100 : 0)) : null;
	const has = (k: Kennzahl) => (sys.s[k]?.length ?? 0) > 0;
	return {
		ok: ha.status === 'verbunden',
		demo: false,
		host: true,
		cores: 0,
		model: `${sys.name} · ${TYP_NAME[sys.typ]}`,
		load: load != null ? [load] : [],
		uptime: uptimeSec(sys),
		mem: { total: 0, used: 0, avail: 0, swapTotal: 0, swapUsed: 0 },
		space: disk != null ? { total: 100, used: disk, free: 100 - disk } : null,
		disks: [],
		nets: [],
		last,
		hour: r?.hour ?? [],
		day: r?.day ?? [],
		remote: true,
		avail: { cpu: has('cpu'), ram: has('ram'), platte: has('disk'), queue: false, netz: has('rx') || has('tx'), temp: has('temp') },
		netPct,
		name: sys.name,
		typ: sys.typ
	};
}

/** Kurzübersicht aller Systeme (für die Übersichtsansicht des Widgets) */
export function systemUebersicht() {
	return listSysteme()
		.filter((s) => s.enabled)
		.map((s) => {
			const n = systemNow(s.id)!;
			return { id: s.id, name: s.name, typ: s.typ, ok: n.ok, cpu: n.avail.cpu ? n.last!.cpu : null, ram: n.avail.ram ? n.last!.mem : null, disk: n.space ? n.space.used : null, temp: n.last!.temp, rx: n.last!.rx, tx: n.last!.tx, netPct: n.netPct, uptime: n.uptime };
		});
}

/** Warnungen für alle eingetragenen Systeme (gemittelt über 5 Minuten, damit Spitzen nicht melden) */
export function systemWarnungen(): { key: string; level: 'rot' | 'gelb'; text: string }[] {
	const out: { key: string; level: 'rot' | 'gelb'; text: string }[] = [];
	for (const sys of listSysteme()) {
		if (!sys.enabled) continue;
		const n = systemNow(sys.id);
		if (!n) continue;
		const recent = n.hour.slice(-10);
		const avg = (k: 'cpu' | 'mem') => (recent.length ? recent.reduce((a, x) => a + x[k], 0) / recent.length : 0);
		if (n.space && n.space.used >= 90) out.push({ key: `hw:${sys.id}:platte`, level: n.space.used >= 95 ? 'rot' : 'gelb', text: `${sys.name}: Speicher zu ${Math.round(n.space.used)} % voll` });
		if (n.avail.ram && recent.length >= 6 && avg('mem') >= 93) out.push({ key: `hw:${sys.id}:ram`, level: 'gelb', text: `${sys.name}: Arbeitsspeicher zu ${Math.round(avg('mem'))} % belegt` });
		if (n.avail.cpu && recent.length >= 6 && avg('cpu') > 90) out.push({ key: `hw:${sys.id}:cpu`, level: 'gelb', text: `${sys.name}: Prozessor seit 5 Minuten über 90 % ausgelastet` });
		const t = n.last?.temp;
		if (t != null && t >= 80) out.push({ key: `hw:${sys.id}:temp`, level: t >= 85 ? 'rot' : 'gelb', text: `${sys.name}: ${Math.round(t)} °C heiß – Kühlung prüfen` });
		if (ha.status === 'verbunden' && (sys.s.cpu ?? sys.s.ram ?? sys.s.rx ?? []).every((id) => ['unavailable', undefined].includes(ha.states.get(id)?.state)))
			out.push({ key: `hw:${sys.id}:weg`, level: 'gelb', text: `${sys.name}: liefert keine Werte (nicht erreichbar?)` });
	}
	return out;
}
