// Hardware-Überwachung des ViuCore-Rechners (z. B. Raspberry Pi): CPU, RAM, Platte, Plattenwarteschlange, Netz, Temperatur.
// Liest unter Linux /proc und /sys. Im Docker-Container sieht /proc CPU, RAM und Platten des Rechners;
// das Netz des Rechners nur, wenn /proc zusätzlich unter /host/proc eingebunden ist (compose.yaml, wie bei node-exporter).
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { cpus, freemem, loadavg, totalmem, uptime } from 'node:os';
import { VIUCORE_DATA } from '$app/env/private';

export interface Sample {
	t: number;
	cpu: number; // % gesamt
	iowait: number; // % der CPU-Zeit, die auf die Platte wartet
	mem: number; // % belegt (ohne Cache)
	swap: number; // % belegt
	rd: number; // Byte/s gelesen (alle Platten)
	wr: number; // Byte/s geschrieben
	queue: number; // mittlere Warteschlangenlänge (aqu-sz, höchste Platte)
	util: number; // % Auslastung (höchste Platte)
	rx: number; // Byte/s empfangen
	tx: number; // Byte/s gesendet
	temp: number | null; // °C
}
export interface DiskNow {
	name: string;
	rd: number;
	wr: number;
	queue: number;
	inflight: number;
	util: number;
	await: number; // ms je Zugriff
}
export interface HardwareNow {
	ok: boolean;
	demo: boolean;
	host: boolean; // Netz des Rechners sichtbar (nicht nur des Containers)
	cores: number;
	model: string;
	load: number[];
	uptime: number;
	mem: { total: number; used: number; avail: number; swapTotal: number; swapUsed: number };
	space: { total: number; used: number; free: number } | null;
	disks: DiskNow[];
	nets: { name: string; rx: number; tx: number }[];
	last: Sample | null;
	hour: Sample[]; // alle 5 s, 1 Stunde
	day: Sample[]; // Minutenmittel, 24 Stunden
}

const STEP = 5_000;
const HOUR = 3600_000 / STEP;
const DAY = 24 * 60;

const PROC = existsSync('/host/proc/1/net/dev') ? '/host/proc' : '/proc';
const linux = process.platform === 'linux' && existsSync(PROC + '/stat');
const demo = !linux && process.env.NODE_ENV !== 'production';

const rd = (p: string) => {
	try {
		return readFileSync(p, 'utf8');
	} catch {
		return '';
	}
};

type Raw = {
	t: number;
	cpu: number[];
	disks: Map<string, number[]>;
	nets: Map<string, [number, number]>;
};

const DISK_RE = /^(sd[a-z]+|nvme\d+n\d+|mmcblk\d+|vd[a-z]+|xvd[a-z]+|hd[a-z]+)$/;
const NET_SKIP = /^(lo|veth|docker|br-|virbr|wg|tailscale|tun|zt)/;

function readRaw(): Raw {
	const t = Date.now();
	let cpu: number[] = [];
	const disks = new Map<string, number[]>();
	const nets = new Map<string, [number, number]>();
	if (linux) {
		const l = rd(PROC + '/stat').split('\n')[0];
		cpu = l.trim().split(/\s+/).slice(1).map(Number);
		for (const line of rd(PROC + '/diskstats').split('\n')) {
			const f = line.trim().split(/\s+/);
			if (f.length < 14 || !DISK_RE.test(f[2])) continue;
			disks.set(f[2], f.slice(3).map(Number));
		}
		const netFile = PROC === '/host/proc' ? PROC + '/1/net/dev' : PROC + '/net/dev';
		for (const line of rd(netFile).split('\n').slice(2)) {
			const [name, rest] = line.split(':');
			if (!rest) continue;
			const n = name.trim();
			if (NET_SKIP.test(n)) continue;
			const f = rest.trim().split(/\s+/).map(Number);
			nets.set(n, [f[0], f[8]]);
		}
	} else {
		// Windows/macOS (Entwicklung): CPU aus os.cpus()
		const c = cpus();
		const s = c.reduce((a, x) => [a[0] + x.times.user, a[1] + x.times.nice, a[2] + x.times.sys, a[3] + x.times.idle, a[4] + x.times.irq], [0, 0, 0, 0, 0]);
		cpu = [s[0], s[1], s[2], s[3], 0, s[4], 0, 0];
	}
	return { t, cpu, disks, nets };
}

function memInfo() {
	if (linux) {
		const m = Object.fromEntries(
			rd(PROC + '/meminfo')
				.split('\n')
				.map((l) => l.match(/^(\w+):\s+(\d+)/))
				.filter((x): x is RegExpMatchArray => !!x)
				.map((x) => [x[1], Number(x[2]) * 1024])
		);
		const total = m.MemTotal ?? totalmem();
		const avail = m.MemAvailable ?? freemem();
		return { total, used: total - avail, avail, swapTotal: m.SwapTotal ?? 0, swapUsed: (m.SwapTotal ?? 0) - (m.SwapFree ?? 0) };
	}
	const total = totalmem();
	return { total, used: total - freemem(), avail: freemem(), swapTotal: 0, swapUsed: 0 };
}

function temperature(): number | null {
	if (!linux) return demo ? 48 + Math.sin(Date.now() / 90_000) * 4 + Math.random() : null;
	for (let i = 0; i < 4; i++) {
		const v = Number(rd(`/sys/class/thermal/thermal_zone${i}/temp`).trim());
		if (v > 0) return Math.round(v / 100) / 10;
	}
	return null;
}

function space() {
	try {
		const s = statfsSync(VIUCORE_DATA);
		const total = s.blocks * s.bsize;
		const free = s.bavail * s.bsize;
		return { total, free, used: total - s.bfree * s.bsize };
	} catch {
		return null;
	}
}

type State = {
	prev: Raw | null;
	hour: Sample[];
	day: Sample[];
	minute: Sample[];
	disks: DiskNow[];
	nets: { name: string; rx: number; tx: number }[];
	timer?: ReturnType<typeof setInterval>;
};
const g = globalThis as unknown as { __viucoreHw?: State };
const st: State = (g.__viucoreHw ??= { prev: null, hour: [], day: [], minute: [], disks: [], nets: [] });

const pct = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0);
const r1 = (n: number) => Math.round(n * 10) / 10;

function demoWave(base: number, amp: number, period: number, noise: number) {
	return Math.max(0, base + Math.sin(Date.now() / period) * amp + (Math.random() - 0.5) * noise);
}

function tick() {
	const now = readRaw();
	const p = st.prev;
	st.prev = now;
	if (!p) return;
	const dt = (now.t - p.t) / 1000;
	if (dt <= 0) return;
	// CPU: user nice system idle iowait irq softirq steal
	const d = now.cpu.map((v, i) => v - (p.cpu[i] ?? 0));
	const total = d.slice(0, 8).reduce((a, b) => a + b, 0);
	const idle = (d[3] ?? 0) + (d[4] ?? 0);
	const cpu = pct(total - idle, total);
	const iowait = pct(d[4] ?? 0, total);
	// Platten
	const disks: DiskNow[] = [];
	for (const [name, f] of now.disks) {
		const o = p.disks.get(name);
		if (!o) continue;
		const x = f.map((v, i) => v - o[i]);
		const ios = x[0] + x[4];
		disks.push({
			name,
			rd: (x[2] * 512) / dt,
			wr: (x[6] * 512) / dt,
			queue: r1(x[10] / (dt * 1000)),
			inflight: f[8],
			util: r1(pct(x[9], dt * 1000)),
			await: ios > 0 ? r1((x[3] + x[7]) / ios) : 0
		});
	}
	const nets: { name: string; rx: number; tx: number }[] = [];
	for (const [name, [rx, tx]] of now.nets) {
		const o = p.nets.get(name);
		if (o) nets.push({ name, rx: Math.max(0, (rx - o[0]) / dt), tx: Math.max(0, (tx - o[1]) / dt) });
	}
	const m = memInfo();
	let s: Sample = {
		t: now.t,
		cpu: r1(cpu),
		iowait: r1(iowait),
		mem: r1(pct(m.used, m.total)),
		swap: r1(pct(m.swapUsed, m.swapTotal)),
		rd: disks.reduce((a, x) => a + x.rd, 0),
		wr: disks.reduce((a, x) => a + x.wr, 0),
		queue: disks.reduce((a, x) => Math.max(a, x.queue), 0),
		util: disks.reduce((a, x) => Math.max(a, x.util), 0),
		rx: nets.reduce((a, x) => a + x.rx, 0),
		tx: nets.reduce((a, x) => a + x.tx, 0),
		temp: temperature()
	};
	if (demo) {
		// Entwicklung ohne Linux: plausible Beispielwerte für Platte und Netz
		const q = demoWave(0.4, 0.35, 47_000, 0.5);
		disks.splice(0, disks.length, { name: 'nvme0n1', rd: demoWave(2e6, 1.5e6, 31_000, 1e6), wr: demoWave(6e5, 5e5, 23_000, 4e5), queue: r1(q), inflight: Math.round(q), util: r1(demoWave(12, 9, 37_000, 6)), await: r1(demoWave(1.2, 0.6, 29_000, 0.4)) });
		nets.splice(0, nets.length, { name: 'eth0', rx: demoWave(1.4e6, 1e6, 41_000, 6e5), tx: demoWave(2.5e5, 2e5, 19_000, 1e5) });
		s = { ...s, rd: disks[0].rd, wr: disks[0].wr, queue: disks[0].queue, util: disks[0].util, rx: nets[0].rx, tx: nets[0].tx, iowait: r1(demoWave(1.5, 1, 27_000, 1)) };
	}
	st.disks = disks;
	st.nets = nets;
	st.hour.push(s);
	if (st.hour.length > HOUR) st.hour.splice(0, st.hour.length - HOUR);
	// Minutenmittel für 24 h
	st.minute.push(s);
	if (st.minute.length >= 60_000 / STEP) {
		const n = st.minute.length;
		const avg = (k: keyof Sample) => r1(st.minute.reduce((a, x) => a + ((x[k] as number) ?? 0), 0) / n);
		const temps = st.minute.map((x) => x.temp).filter((x): x is number => x != null);
		st.day.push({
			t: s.t,
			cpu: avg('cpu'),
			iowait: avg('iowait'),
			mem: avg('mem'),
			swap: avg('swap'),
			rd: avg('rd'),
			wr: avg('wr'),
			queue: Math.max(...st.minute.map((x) => x.queue)),
			util: avg('util'),
			rx: avg('rx'),
			tx: avg('tx'),
			temp: temps.length ? Math.max(...temps) : null
		});
		if (st.day.length > DAY) st.day.splice(0, st.day.length - DAY);
		st.minute = [];
	}
}

export function startHardware() {
	if (st.timer) return;
	tick();
	st.timer = setInterval(() => {
		try {
			tick();
		} catch (e) {
			console.error('[ViuCore] Hardware-Messung:', (e as Error).message);
		}
	}, STEP);
}

let modelCache = '';
function model() {
	if (modelCache) return modelCache;
	const dt = rd('/proc/device-tree/model').replace(/\0/g, '').trim();
	const ci = rd('/proc/cpuinfo').match(/^Model\s*:\s*(.+)$/m)?.[1]?.trim();
	modelCache = dt || ci || cpus()[0]?.model?.trim() || process.arch;
	return modelCache;
}

export function hardware(full = true): HardwareNow {
	startHardware();
	const last = st.hour.at(-1) ?? null;
	return {
		ok: linux || demo,
		demo,
		host: PROC === '/host/proc',
		cores: cpus().length,
		model: model(),
		load: loadavg().map(r1),
		uptime: linux ? Math.round(Number(rd(PROC + '/uptime').split(' ')[0]) || uptime()) : Math.round(uptime()),
		mem: memInfo(),
		space: space(),
		disks: st.disks,
		nets: st.nets,
		last,
		hour: full ? st.hour : [],
		day: full ? st.day : []
	};
}

/** Hinweise für die Übersicht/E-Mail (nur, wenn es wirklich eng wird) */
export function hardwareWarnings(): { key: string; level: 'rot' | 'gelb'; text: string }[] {
	const out: { key: string; level: 'rot' | 'gelb'; text: string }[] = [];
	if (!linux) return out;
	const sp = space();
	if (sp && sp.total) {
		const used = pct(sp.used, sp.total);
		if (used >= 90) out.push({ key: 'hw:platte', level: used >= 95 ? 'rot' : 'gelb', text: `Festplatte zu ${Math.round(used)} % voll (frei ${(sp.free / 1e9).toFixed(1).replace('.', ',')} GB)` });
	}
	const m = memInfo();
	if (m.total && m.avail / m.total < 0.08) out.push({ key: 'hw:ram', level: 'gelb', text: `Arbeitsspeicher knapp – nur ${Math.round(m.avail / 1048576)} MB frei` });
	// über die letzten 5 Minuten gemittelt, damit kurze Spitzen nicht melden
	const recent = st.hour.slice(-60);
	if (recent.length >= 30) {
		const avg = (k: 'cpu' | 'queue' | 'iowait') => recent.reduce((a, x) => a + x[k], 0) / recent.length;
		if (avg('cpu') > 90) out.push({ key: 'hw:cpu', level: 'gelb', text: `Prozessor seit 5 Minuten über 90 % ausgelastet` });
		if (avg('queue') > 4 || avg('iowait') > 30) out.push({ key: 'hw:queue', level: 'gelb', text: `Festplatte überlastet – Warteschlange ${r1(avg('queue'))}, IO-Wartezeit ${Math.round(avg('iowait'))} %` });
		const t = recent.at(-1)?.temp;
		if (t != null && t >= 80) out.push({ key: 'hw:temp', level: t >= 85 ? 'rot' : 'gelb', text: `Prozessor ${t} °C heiß – Kühlung prüfen` });
	}
	return out;
}
