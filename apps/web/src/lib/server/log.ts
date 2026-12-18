// Protokoll: Meldungen in data/logs/viucore.log (rotierend, 3 × 2 MB), Stufe Aus / Normal / Debug.
// console.* wird mitgeschrieben (Docker-Ausgabe bleibt unverändert). Debug schaltet sich nach 24 Stunden selbst zurück.
// Beim Exportieren werden Zugangsdaten (Tokens, Passwörter) unkenntlich gemacht.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, openSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { format } from 'node:util';
import { VIUCORE_DATA } from '$app/env/private';
import { getSetting, setSetting } from './db';

export type LogLevel = 'aus' | 'normal' | 'debug';
type Sev = 'debug' | 'info' | 'warn' | 'error';
export interface LogSettings {
	level: LogLevel;
	debugUntil: number; // Debug endet automatisch
	recipient: string; // zuletzt genutzte Empfänger-Adresse(n)
}

const DIR = join(VIUCORE_DATA, 'logs');
const FILE = join(DIR, 'viucore.log');
const MAX = 2 * 1024 * 1024;
const KEEP = 3;
export const DEBUG_HOURS = 24;

const g = globalThis as unknown as { __viucoreLog?: { settings: LogSettings | null; console: boolean } };
const st = (g.__viucoreLog ??= { settings: null, console: false });

export function getLogSettings(): LogSettings {
	if (!st.settings) st.settings = { level: 'normal', debugUntil: 0, recipient: '', ...getSetting<Partial<LogSettings>>('log', {}) };
	const s = st.settings;
	if (s.level === 'debug' && s.debugUntil && Date.now() > s.debugUntil) {
		saveLogSettings({ ...s, level: 'normal', debugUntil: 0 });
		write('info', 'protokoll', `Debug nach ${DEBUG_HOURS} Stunden automatisch beendet`);
	}
	return st.settings!;
}
export function saveLogSettings(s: LogSettings) {
	st.settings = s;
	setSetting('log', s);
}
export const isDebug = () => getLogSettings().level === 'debug';

const wanted = (sev: Sev) => {
	const l = getLogSettings().level;
	return l === 'debug' || (l === 'normal' && sev !== 'debug');
};

function stamp() {
	const d = new Date();
	const p = (n: number, w = 2) => String(n).padStart(w, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
}

function rotate() {
	try {
		if (!existsSync(FILE) || statSync(FILE).size < MAX) return;
		if (existsSync(`${FILE}.${KEEP}`)) unlinkSync(`${FILE}.${KEEP}`);
		for (let i = KEEP - 1; i >= 1; i--) if (existsSync(`${FILE}.${i}`)) renameSync(`${FILE}.${i}`, `${FILE}.${i + 1}`);
		renameSync(FILE, `${FILE}.1`);
	} catch {}
}

let writes = 0;
function write(sev: Sev, area: string, text: string) {
	if (!wanted(sev)) return;
	try {
		mkdirSync(DIR, { recursive: true });
		if (++writes % 200 === 0) rotate();
		const lines = redact(text).replace(/\r/g, '').split('\n');
		const head = `${stamp()} ${sev.toUpperCase().padEnd(5)} [${area}] `;
		appendFileSync(FILE, head + lines.join('\n' + ' '.repeat(head.length)) + '\n');
	} catch {
		// Protokoll darf nie die App stören
	}
}

// Zugangsdaten unkenntlich machen (auch schon beim Schreiben)
export function redact(s: string): string {
	return s
		.replace(/(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/g, '$1 ***')
		.replace(/eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/g, '***')
		.replace(/("?(?:access_token|refresh_token|token|password|pass|pw|secret|client_secret|private_?key)"?\s*[:=]\s*)("[^"]*"|[^\s,&}]+)/gi, '$1***')
		.replace(/(PrivateKey\s*=\s*)\S+/g, '$1***');
}

/** Für eigene Meldungen: log.info('ha', 'verbunden') */
export const log = {
	debug: (area: string, ...a: unknown[]) => {
		if (!wanted('debug')) return;
		const t = format(...a);
		write('debug', area, t);
		orig.log?.(`[debug:${area}] ${t}`);
	},
	info: (area: string, ...a: unknown[]) => {
		const t = format(...a);
		write('info', area, t);
		orig.log?.(`[ViuCore] ${t}`);
	},
	warn: (area: string, ...a: unknown[]) => {
		const t = format(...a);
		write('warn', area, t);
		orig.warn?.(`[ViuCore] ${t}`);
	},
	error: (area: string, ...a: unknown[]) => {
		const t = format(...a);
		write('error', area, t);
		orig.error?.(`[ViuCore] ${t}`);
	}
};

// ---------- console.* mitschreiben ----------
const orig: Partial<Record<'log' | 'info' | 'warn' | 'error' | 'debug', (...a: unknown[]) => void>> = {};
export function captureConsole() {
	if (st.console) return;
	st.console = true;
	const map: [keyof typeof orig, Sev][] = [
		['log', 'info'],
		['info', 'info'],
		['warn', 'warn'],
		['error', 'error'],
		['debug', 'debug']
	];
	for (const [m, sev] of map) {
		const o = console[m].bind(console);
		orig[m] = o;
		console[m] = (...a: unknown[]) => {
			o(...a);
			write(sev, 'konsole', format(...a).replace(/^\[ViuCore\]\s*/, ''));
		};
	}
}

// ---------- Lesen / Export ----------
function tailOf(path: string, bytes: number): string {
	const size = statSync(path).size;
	const start = Math.max(0, size - bytes);
	const fd = openSync(path, 'r');
	try {
		const buf = Buffer.alloc(size - start);
		readSync(fd, buf, 0, buf.length, start);
		const s = buf.toString('utf8');
		return start ? s.slice(s.indexOf('\n') + 1) : s;
	} finally {
		closeSync(fd);
	}
}

/** Letzte Zeilen (neueste zuletzt) für die Anzeige */
export function recentLines(max = 400): string[] {
	if (!existsSync(FILE)) return [];
	const lines = tailOf(FILE, 256 * 1024).split('\n').filter(Boolean);
	return lines.slice(-max);
}

/** Alle Dateien, älteste zuerst, höchstens maxBytes (die neuesten) */
export function logText(maxBytes = 8 * 1024 * 1024): string {
	const files = [...Array.from({ length: KEEP }, (_, i) => `${FILE}.${KEEP - i}`), FILE].filter(existsSync);
	let out = '';
	for (const f of files) out += readFileSync(f, 'utf8');
	if (out.length > maxBytes) out = out.slice(out.length - maxBytes).replace(/^[^\n]*\n/, '');
	return redact(out);
}

export function logSize(): number {
	return [FILE, ...Array.from({ length: KEEP }, (_, i) => `${FILE}.${i + 1}`)].filter(existsSync).reduce((n, f) => n + statSync(f).size, 0);
}

export function clearLogs() {
	for (const f of [FILE, ...Array.from({ length: KEEP }, (_, i) => `${FILE}.${i + 1}`)]) if (existsSync(f)) unlinkSync(f);
}
