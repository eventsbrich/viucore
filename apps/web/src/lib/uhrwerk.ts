import { t as tr } from '#lib/i18n.svelte.ts';
// Uhrwerk – zeitgesteuerte Abläufe (Licht, Geräte, Szenen) mit Urlaubsmodus.
// Reine Logik ohne Server-Abhängigkeiten: wird vom Hintergrund-Job und von der Verwaltungsseite genutzt.
import { sunTimes } from './sun.ts';
import { cheapestWindow, type Slot } from './strompreis.ts';

/** Wochentage wie in JavaScript: 0 = Sonntag … 6 = Samstag */
export const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WEEKDAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

export type Repeat =
	| { kind: 'tage'; days: number[] } // an diesen Wochentagen
	| { kind: 'monat'; nth: number; weekday: number } // n-ter Wochentag im Monat (1–5, −1 = letzter)
	| { kind: 'intervall'; every: number; from: string } // alle n Tage ab Datum (YYYY-MM-DD)
	| { kind: 'einmal'; date: string };

export type Action =
	| { kind: 'licht'; brightness: number } // Beginn: an mit x % · Ende: aus
	| { kind: 'an' } // Beginn: an · Ende: aus
	| { kind: 'aus' } // Beginn: aus · Ende: wieder an
	| { kind: 'start' } // Szene/Skript starten (kein Ende)
	| { kind: 'seite'; page: string } // nur Tablets: Seite zeigen · Ende: zurück zur Hauptseite
	| { kind: 'nachricht'; text: string }; // nur Tablets: Nachricht einblenden (kein Ende)

/** Ziele, die keine HA-Entitäten sind: „tablet:<id>“ oder „tablet:alle“ */
export const isTablet = (id: string) => id.startsWith('tablet:');

export interface Rule {
	id: string;
	name: string;
	enabled: boolean;
	entities: string[];
	action: Action;
	start: string; // HH:MM oder Sonnenzeit „@auf+30“ / „@unter-15“ (Minuten)
	end?: string; // wie start – vor dem Beginn = am Folgetag
	repeat: Repeat;
	/** Verhalten im Urlaub: immer laufen, pausieren oder nur im Urlaub laufen */
	urlaub: 'immer' | 'pause' | 'nur';
	/** Im Urlaub zufällig ± so viele Minuten verschieben (wirkt bewohnt) */
	zufall?: number;
	/** start = „@billig“: in diesem Zeitfenster die günstigsten `dauer` Minuten nach Strompreis */
	billig?: { dauer: number; von: string; bis: string };
}

export interface Vacation {
	on: boolean;
	from?: string; // YYYY-MM-DD (leer = sofort)
	to?: string; // YYYY-MM-DD (leer = bis ausgeschaltet)
}

export interface UhrwerkData {
	rules: Rule[];
	urlaub: Vacation;
	/** Standort für Sonnenzeiten (vom Server aus zone.home, wird nicht gespeichert) */
	ort?: { lat: number; lon: number } | null;
	/** Strompreise für „@billig“ (vom Server, wird nicht gespeichert) */
	preise?: Slot[];
}

export const EMPTY: UhrwerkData = { rules: [], urlaub: { on: false } };

/** Geräte, die das Uhrwerk schalten kann */
export const DOMAINS = ['light', 'switch', 'fan', 'input_boolean', 'valve', 'cover', 'scene', 'script', 'climate', 'media_player'];

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDay = (s: string) => {
	const [y, m, d] = s.split('-').map(Number);
	return new Date(y, (m || 1) - 1, d || 1);
};
export const minutesOf = (hhmm: string) => {
	const [h, m] = hhmm.split(':').map(Number);
	return (h || 0) * 60 + (m || 0);
};
export const SUN = /^@(auf|unter)([+-]\d{1,3})$/;
/** Minuten nach Mitternacht für „HH:MM“ oder eine Sonnenzeit (null = ohne Standort nicht berechenbar) */
export function timeAt(spec: string, day: Date, ort?: { lat: number; lon: number } | null): number | null {
	const m = SUN.exec(spec);
	if (!m) return minutesOf(spec);
	if (!ort) return null;
	const t = sunTimes(day, ort.lat, ort.lon)[m[1] === 'auf' ? 'rise' : 'set'];
	return t === null ? null : t + Number(m[2]);
}
/** „19:00 Uhr“ bzw. „Sonnenuntergang + 30 min“ */
export function timeLabel(spec: string): string {
	if (spec === '@billig') return tr('günstigste Strompreis-Zeit');
	const m = SUN.exec(spec);
	if (!m) return spec + tr(' Uhr');
	const o = Number(m[2]);
	return (m[1] === 'auf' ? tr('Sonnenaufgang') : tr('Sonnenuntergang')) + (o ? ` ${o > 0 ? '+' : '−'} ${Math.abs(o)} min` : '');
}
const at = (day: Date, minutes: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Findet der Ablauf an diesem Kalendertag statt? */
export function occursOn(r: Repeat, d: Date): boolean {
	switch (r.kind) {
		case 'tage':
			return r.days.includes(d.getDay());
		case 'monat': {
			if (d.getDay() !== r.weekday) return false;
			const nth = Math.ceil(d.getDate() / 7);
			if (r.nth === -1) return addDays(d, 7).getMonth() !== d.getMonth();
			return nth === r.nth;
		}
		case 'intervall': {
			const from = parseDay(r.from);
			const diff = Math.round((at(d, 0).getTime() - at(from, 0).getTime()) / 86_400_000);
			return diff >= 0 && diff % Math.max(1, r.every) === 0;
		}
		case 'einmal':
			return dayKey(d) === r.date;
	}
}

export function vacationActive(v: Vacation, now: Date): boolean {
	if (!v.on) return false;
	const k = dayKey(now);
	return (!v.from || k >= v.from) && (!v.to || k <= v.to);
}

/** Gleichbleibende Zufallsverschiebung je Ablauf und Tag (Minuten) */
export function jitter(id: string, day: string, max: number, salt = 0): number {
	if (!max) return 0;
	let h = 2166136261 ^ salt;
	for (const c of id + day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
	return Math.round((((h >>> 0) % 10_000) / 10_000) * 2 * max - max);
}

export interface Occurrence {
	day: string;
	start: Date;
	end: Date | null;
}

/** Zeitpunkte des Ablaufs, der an diesem Tag beginnt (oder null) */
export function occurrence(rule: Rule, day: Date, vac: boolean, ort?: { lat: number; lon: number } | null, preise?: Slot[]): Occurrence | null {
	if (!occursOn(rule.repeat, day)) return null;
	const k = dayKey(day);
	if (rule.start === '@billig' && rule.billig) {
		// günstigstes Fenster im Zeitraum von–bis; ohne Preise (z. B. morgen noch unbekannt) am Anfang des Zeitraums
		const a = minutesOf(rule.billig.von);
		let b = minutesOf(rule.billig.bis);
		if (b <= a) b += 24 * 60;
		const from = at(day, a).getTime();
		const to = at(day, b).getTime();
		const dur = Math.max(15, Math.min(b - a, rule.billig.dauer));
		const best = preise?.length ? cheapestWindow(preise, from, to, dur) : null;
		const start = new Date(best ? best.start : from);
		return { day: k, start, end: rule.action.kind === 'start' ? null : new Date(start.getTime() + dur * 60_000) };
	}
	const z = vac ? (rule.zufall ?? 0) : 0;
	const s = timeAt(rule.start, day, ort);
	if (s === null) return null;
	const start = at(day, s + jitter(rule.id, k, z, 1));
	let end: Date | null = null;
	if (rule.end && rule.action.kind !== 'start') {
		let e = timeAt(rule.end, day, ort) ?? s + 60;
		if (e <= s) e += 24 * 60; // über Mitternacht
		end = at(day, e + jitter(rule.id, k, z, 2));
		if (end <= start) end = new Date(start.getTime() + 60_000);
	}
	return { day: k, start, end };
}

/** Läuft der Ablauf unter den Urlaubs-Bedingungen an diesem Tag? */
export const runsWith = (rule: Rule, vac: boolean) => rule.enabled && !(rule.urlaub === 'pause' && vac) && !(rule.urlaub === 'nur' && !vac);

export type Step = { rule: Rule; phase: 'start' | 'end'; day: string };

/**
 * Was ist jetzt fällig? `done` merkt sich je Ablauf, für welchen Tag Beginn/Ende schon ausgeführt wurden.
 * Verpasste Beginne werden nachgeholt, solange das Zeitfenster noch läuft (z. B. nach einem Neustart).
 */
export function dueSteps(data: UhrwerkData, now: Date, done: Record<string, { start?: string; end?: string }>): Step[] {
	const out: Step[] = [];
	for (const rule of data.rules) {
		for (const day of [addDays(now, -1), now]) {
			const vac = vacationActive(data.urlaub, day);
			const o = occurrence(rule, day, vac, data.ort, data.preise);
			if (!o) continue;
			const st = done[rule.id] ?? {};
			const t = now.getTime();
			const startOk = o.end ? t < o.end.getTime() : t - o.start.getTime() < 15 * 60_000;
			if (runsWith(rule, vac) && t >= o.start.getTime() && startOk && st.start !== o.day) out.push({ rule, phase: 'start', day: o.day });
			// Ende immer, wenn der Beginn ausgeführt wurde – auch wenn inzwischen pausiert/abgeschaltet (sonst bleibt das Licht an)
			if (o.end && t >= o.end.getTime() && st.start === o.day && st.end !== o.day && t - o.end.getTime() < 6 * 3600_000) out.push({ rule, phase: 'end', day: o.day });
		}
	}
	return out;
}

/** Nächster Beginn ab jetzt (für die Anzeige) */
export function nextRun(rule: Rule, v: Vacation, now = new Date(), ort?: { lat: number; lon: number } | null, preise?: Slot[]): Date | null {
	for (let i = 0; i < 400; i++) {
		const day = addDays(now, i);
		const vac = vacationActive(v, day);
		if (!runsWith(rule, vac)) continue;
		const o = occurrence(rule, day, vac, ort, preise);
		if (o && o.start > now) return o.start;
	}
	return null;
}

const NTH = { 1: '1.', 2: '2.', 3: '3.', 4: '4.', 5: '5.', [-1]: 'letzten' } as Record<number, string>;

/** Wiederholung in Worten, z. B. „Mo–Fr“, „jeden 4. Samstag im Monat“ */
export function repeatText(r: Repeat): string {
	switch (r.kind) {
		case 'tage': {
			const d = [...r.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
			if (d.length === 7) return tr('täglich');
			if (d.length === 5 && [1, 2, 3, 4, 5].every((x) => d.includes(x))) return tr('Mo–Fr');
			if (d.length === 2 && d.includes(0) && d.includes(6)) return tr('am Wochenende');
			return d.map((x) => WEEKDAYS[x]).join(', ') || 'nie';
		}
		case 'monat':
			return tr('jeden {p0} {p1} im Monat', { p0: NTH[r.nth] ?? r.nth + '.', p1: WEEKDAYS_LONG[r.weekday] });
		case 'intervall':
			return r.every === 1 ? tr('täglich') : tr('alle {every} Tage', { every: r.every });
		case 'einmal':
			return tr('einmalig am ') + parseDay(r.date).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
	}
}

export function actionText(a: Action): string {
	switch (a.kind) {
		case 'licht':
			return tr('auf {brightness} % Helligkeit', { brightness: a.brightness });
		case 'an':
			return 'einschalten';
		case 'aus':
			return 'ausschalten';
		case 'start':
			return 'starten';
		case 'seite':
			return tr('Seite zeigen');
		case 'nachricht':
			return tr('„{p0}“ einblenden', { p0: a.text.slice(0, 30) });
	}
}
