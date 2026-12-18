// Familien-Board: Personen, wiederkehrende Aufgaben, Essensplan – und das Spiel dazu (reine Logik)
//
// Fair nach Alter: Punkte (XP) = Aufwand × Altersfaktor – dieselbe Aufgabe ist für Jüngere mehr wert.
// Jede Altersgruppe hat ein eigenes Wochenziel; verglichen wird „% vom eigenen Ziel“, nicht die rohen Punkte.
// Spaß: Level mit Titeln, Tages-Serien mit Bonus, Abzeichen, „Wer will“-Bonus, gemeinsames Team-Ziel.

export type Alter = 'klein' | 'kind' | 'teen' | 'gross';
export const ALTER: { value: Alter; label: string; faktor: number; ziel: number }[] = [
	{ value: 'klein', label: 'Klein (3–6)', faktor: 1.5, ziel: 60 },
	{ value: 'kind', label: 'Kind (7–11)', faktor: 1.25, ziel: 90 },
	{ value: 'teen', label: 'Teen (12–17)', faktor: 1, ziel: 120 },
	{ value: 'gross', label: 'Erwachsen', faktor: 1, ziel: 120 }
];
export const AUFWAND = [
	{ value: 1, label: 'leicht', xp: 10 },
	{ value: 2, label: 'mittel', xp: 20 },
	{ value: 3, label: 'schwer', xp: 35 }
];

export interface Person {
	id: string;
	name: string;
	farbe: string; // #rrggbb
	emoji: string;
	alter?: Alter; // fehlt bei alten Daten → 'kind'
	ziel?: number; // eigenes Wochenziel in XP (0/leer = nach Altersgruppe)
	echo?: string; // media_player.* – Echo im Zimmer (für Wecker)
	tablet?: string; // ViuCore-Tablet der Person: dort kann sie ihren Wecker selbst stellen
}
export interface Aufgabe {
	id: string;
	titel: string;
	emoji?: string;
	person: string; // Personen-ID oder '' = wer will
	sterne: number; // Aufwand 1–3 (alte Daten: 1–5 → auf 3 begrenzt)
	tage: number[]; // Wochentage 0=So … 6=Sa (leer = nur einmal am Datum `am`)
	am?: string; // YYYY-MM-DD für einmalige Aufgaben
	/** Erledigt: Tag → Personen-ID, die es gemacht hat */
	done: Record<string, string>;
	/** Uhrzeit (Minuten nach Mitternacht) des Erledigens – für Abzeichen wie „Frühaufsteher“ */
	um?: Record<string, number>;
}
export interface Familie {
	personen: Person[];
	aufgaben: Aufgabe[];
	essen: Record<string, string>; // YYYY-MM-DD → Gericht
	/** Punkte vor diesem Tag zählen nicht mehr (neue Runde) */
	seit: string; // YYYY-MM-DD
	ziel: number; // alt: Sterne bis zur Belohnung – wird nicht mehr genutzt
	belohnung: string; // Team-Belohnung, wenn alle ihr Wochenziel schaffen
	termine?: Termin[];
	wecker?: Wecker[];
}
export const EMPTY_FAMILIE: Familie = { personen: [], aufgaben: [], essen: {}, seit: '2000-01-01', ziel: 0, belohnung: '', termine: [], wecker: [] };

export const FARBEN = ['#ffb878', '#7ee8f0', '#8ff0c4', '#c9a7ff', '#ff8a9a', '#ffd27a'];

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDay = (s: string) => {
	const [y, m, d] = s.split('-').map(Number);
	return new Date(y, m - 1, d);
};
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Montag der Woche */
export const weekStart = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));

/** Ist die Aufgabe an diesem Tag dran? */
export const isDue = (a: Aufgabe, d: Date) => (a.tage.length ? a.tage.includes(d.getDay()) : a.am === dayKey(d));

/** Aufgaben eines Tages für eine Person (inkl. „wer will“) */
export const tasksFor = (f: Familie, d: Date, person?: string) => f.aufgaben.filter((a) => isDue(a, d) && (person === undefined || a.person === person || a.person === ''));

// ---------- Punkte ----------
const alterOf = (p?: Person) => ALTER.find((a) => a.value === (p?.alter ?? 'kind')) ?? ALTER[1];
export const aufwand = (a: Aufgabe) => Math.max(1, Math.min(3, Math.round(a.sterne || 1)));
/** Wochenziel einer Person in XP */
export const weekGoal = (p: Person) => (p.ziel && p.ziel > 0 ? p.ziel : alterOf(p).ziel);
/** Grundpunkte einer Aufgabe für diese Person (ohne Serien-Bonus) */
export function taskXp(a: Aufgabe, p: Person | undefined): number {
	const base = AUFWAND[aufwand(a) - 1].xp * alterOf(p).faktor;
	return Math.round(a.person === '' ? base * 1.25 : base); // „Wer will“ = Helfen wird belohnt
}

/** Serie an einem Tag: alle eigenen Aufgaben des Tages erledigt (und es gab welche) */
function dayComplete(f: Familie, person: string, d: Date): boolean | null {
	const own = f.aufgaben.filter((a) => a.person === person && isDue(a, d));
	if (!own.length) return null; // Tag ohne Aufgaben zählt weder für noch gegen die Serie
	const k = dayKey(d);
	return own.every((a) => a.done[k] === person);
}
/** Tages-Serie: wie viele Tage am Stück alles erledigt (heute zählt, sobald fertig) */
export function streak(f: Familie, person: string, now: Date): number {
	let n = 0;
	const today = dayComplete(f, person, now);
	if (today === true) n++;
	for (let i = 1; i < 120; i++) {
		const d = addDays(now, -i);
		if (dayKey(d) < f.seit) break;
		const c = dayComplete(f, person, d);
		if (c === null) continue;
		if (!c) break;
		n++;
	}
	return n;
}
/** Bonus durch die Serie: ab 3 Tagen +10 %, ab 7 +25 %, ab 14 +50 % */
export const streakBonus = (s: number) => (s >= 14 ? 0.5 : s >= 7 ? 0.25 : s >= 3 ? 0.1 : 0);

type Entry = { day: string; xp: number; task: Aufgabe };
/** Alle Punkte einer Person seit Rundenbeginn (Serien-Bonus je Tag eingerechnet) */
export function history(f: Familie, person: string): Entry[] {
	const p = f.personen.find((x) => x.id === person);
	const out: Entry[] = [];
	for (const a of f.aufgaben) for (const [day, who] of Object.entries(a.done)) if (who === person && day >= f.seit) out.push({ day, xp: taskXp(a, p), task: a });
	out.sort((x, y) => (x.day < y.day ? -1 : 1));
	// Bonus nach der Serie, die bis zum Vortag bestand
	const cache = new Map<string, number>();
	return out.map((e) => {
		let b = cache.get(e.day);
		if (b === undefined) {
			b = streakBonus(streak(f, person, addDays(parseDay(e.day), -1)));
			cache.set(e.day, b);
		}
		return { ...e, xp: Math.round(e.xp * (1 + b)) };
	});
}
export const totalXp = (f: Familie, person: string) => history(f, person).reduce((s, e) => s + e.xp, 0);
export function weekXp(f: Familie, person: string, now: Date): number {
	const from = dayKey(weekStart(now));
	return history(f, person)
		.filter((e) => e.day >= from)
		.reduce((s, e) => s + e.xp, 0);
}

// ---------- Level ----------
const TITEL = ['Entdecker', 'Helfer', 'Macher', 'Profi', 'Held', 'Champion', 'Legende'];
/** Level n braucht 25·n·(n+1) XP insgesamt (L2 = 50, L3 = 150, L4 = 300 …) */
export function level(xp: number) {
	let n = 1;
	while (xp >= 25 * n * (n + 1)) n++;
	const from = 25 * (n - 1) * n;
	const to = 25 * n * (n + 1);
	return { n, titel: TITEL[Math.min(TITEL.length - 1, Math.floor((n - 1) / 2))], from, to, pct: (xp - from) / (to - from) };
}

// ---------- Abzeichen ----------
export interface Badge {
	id: string;
	emoji: string;
	name: string;
	hint: string;
}
export const BADGES: Badge[] = [
	{ id: 'start', emoji: '🌱', name: 'Los geht’s', hint: 'erste Aufgabe erledigt' },
	{ id: 'tag', emoji: '✅', name: 'Alles erledigt', hint: 'an einem Tag alle eigenen Aufgaben geschafft' },
	{ id: 'frueh', emoji: '🌅', name: 'Frühaufsteher', hint: 'eine Aufgabe vor 8 Uhr erledigt' },
	{ id: 'serie3', emoji: '🔥', name: 'Feuer gefangen', hint: '3 Tage am Stück alles erledigt' },
	{ id: 'serie7', emoji: '⚡', name: 'Unaufhaltsam', hint: '7 Tage am Stück alles erledigt' },
	{ id: 'team', emoji: '🤝', name: 'Teamplayer', hint: '5 „Wer will“-Aufgaben übernommen' },
	{ id: 'woche', emoji: '🏆', name: 'Wochenziel', hint: 'das eigene Wochenziel erreicht' },
	{ id: 'level5', emoji: '⭐', name: 'Held', hint: 'Level 5 erreicht' }
];
export function badges(f: Familie, person: string, now: Date): Set<string> {
	const got = new Set<string>();
	const h = history(f, person);
	if (h.length) got.add('start');
	if (h.some((e) => (e.task.um?.[e.day] ?? 9999) < 8 * 60)) got.add('frueh');
	if (h.filter((e) => e.task.person === '').length >= 5) got.add('team');
	const days = [...new Set(h.map((e) => e.day))];
	if (days.some((d) => dayComplete(f, person, parseDay(d)) === true)) got.add('tag');
	const best = Math.max(0, ...days.map((d) => streak(f, person, parseDay(d))));
	if (best >= 3) got.add('serie3');
	if (best >= 7) got.add('serie7');
	const p = f.personen.find((x) => x.id === person);
	if (p) {
		// irgendeine Woche mit erreichtem Ziel
		const weeks = new Map<string, number>();
		for (const e of h) {
			const w = dayKey(weekStart(parseDay(e.day)));
			weeks.set(w, (weeks.get(w) ?? 0) + e.xp);
		}
		if ([...weeks.values()].some((x) => x >= weekGoal(p))) got.add('woche');
	}
	if (level(h.reduce((s, e) => s + e.xp, 0)).n >= 5) got.add('level5');
	void now;
	return got;
}

// ---------- Team ----------
/** Team-Fortschritt der Woche: Durchschnitt aus „% vom eigenen Ziel“ (je Person höchstens 100 %) */
export function teamProgress(f: Familie, now: Date): number {
	if (!f.personen.length) return 0;
	const sum = f.personen.reduce((s, p) => s + Math.min(1, weekXp(f, p.id, now) / weekGoal(p)), 0);
	return sum / f.personen.length;
}
/** Wer ist bei „Wer will“-Aufgaben dran? Die Person mit dem kleinsten Wochen-Fortschritt */
export function whoseTurn(f: Familie, now: Date): string | null {
	let best: { id: string; pct: number } | null = null;
	for (const p of f.personen) {
		const pct = weekXp(f, p.id, now) / weekGoal(p);
		if (!best || pct < best.pct) best = { id: p.id, pct };
	}
	return best?.id ?? null;
}

// ---------- alt (für bestehende Anzeigen) ----------
export const stars = (f: Familie, person: string) => totalXp(f, person);
export const weekStars = (f: Familie, person: string, now: Date) => weekXp(f, person, now);

// ---------- Terminkalender ----------
export type Wdh = 'nie' | 'woche' | 'monat' | 'jahr';
export const WDH: { value: Wdh; label: string }[] = [
	{ value: 'nie', label: 'einmalig' },
	{ value: 'woche', label: 'jede Woche' },
	{ value: 'monat', label: 'jeden Monat' },
	{ value: 'jahr', label: 'jedes Jahr' }
];
export interface Termin {
	id: string;
	titel: string;
	datum: string; // YYYY-MM-DD (erster Tag)
	bis?: string; // YYYY-MM-DD letzter Tag bei mehrtägigen Terminen
	zeit?: string; // HH:MM – fehlt = ganztägig
	ende?: string; // HH:MM
	personen: string[]; // leer = ganze Familie
	wdh: Wdh;
	emoji?: string;
	ort?: string;
}
export interface Vorkommen {
	key: string; // Termin-ID + Tag
	tag: string; // YYYY-MM-DD dieses Vorkommens
	start: string; // YYYY-MM-DD Beginn dieses Vorkommens
	teil: 'ganz' | 'start' | 'mitte' | 'ende';
	t: Termin;
}

const dayDiff = (a: Date, b: Date) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);

/** Beginnt eine Wiederholung des Termins an diesem Tag? */
export function startsOn(t: Termin, d: Date): boolean {
	const s = parseDay(t.datum);
	if (dayDiff(s, d) < 0) return false;
	switch (t.wdh) {
		case 'woche':
			return dayDiff(s, d) % 7 === 0;
		case 'monat':
			// 31. → in kürzeren Monaten am letzten Tag
			return d.getDate() === Math.min(s.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate());
		case 'jahr':
			return d.getMonth() === s.getMonth() && (d.getDate() === s.getDate() || (s.getMonth() === 1 && s.getDate() === 29 && d.getDate() === 28 && new Date(d.getFullYear(), 1, 29).getMonth() !== 1));
		default:
			return dayDiff(s, d) === 0;
	}
}

/** Alle Vorkommen zwischen from (inkl.) und from+days (exkl.), nach Tag und Uhrzeit sortiert; mehrtägige erscheinen an jedem Tag */
export function termineIn(f: Familie, from: Date, days: number, person?: string): Vorkommen[] {
	const out: Vorkommen[] = [];
	for (const t of f.termine ?? []) {
		if (person && t.personen.length && !t.personen.includes(person)) continue;
		const len = t.bis ? Math.max(0, dayDiff(parseDay(t.datum), parseDay(t.bis))) : 0;
		// Beginne früh genug, damit laufende mehrtägige Termine mitzählen
		for (let i = -len; i < days; i++) {
			const start = addDays(from, i);
			if (!startsOn(t, start)) continue;
			for (let k = 0; k <= len; k++) {
				const day = addDays(start, k);
				const off = dayDiff(from, day);
				if (off < 0 || off >= days) continue;
				out.push({ key: t.id + '|' + dayKey(day), tag: dayKey(day), start: dayKey(start), teil: len === 0 ? 'ganz' : k === 0 ? 'start' : k === len ? 'ende' : 'mitte', t });
			}
		}
	}
	return out.sort((a, b) => a.tag.localeCompare(b.tag) || (a.t.zeit ?? '').localeCompare(b.t.zeit ?? '') || a.t.titel.localeCompare(b.t.titel));
}

/** Farben eines Termins (ganze Familie = alle Personen) */
export const terminFarben = (f: Familie, t: Termin) => (t.personen.length ? f.personen.filter((p) => t.personen.includes(p.id)) : f.personen).map((p) => p.farbe);

/** Bei jährlichen Terminen mit Jahr im Titel-Feld „seit“: Alter/Jubiläum – hier einfach Jahre seit dem ersten Datum */
export const jahre = (t: Termin, tag: string) => (t.wdh === 'jahr' ? Number(tag.slice(0, 4)) - Number(t.datum.slice(0, 4)) : 0);

// ---------- Wecker je Person (ViuCore hält den Wecker, der Echo der Person spielt ihn ab) ----------
export type WeckArt = 'ton' | 'ansage' | 'musik';
export const WECKARTEN: { value: WeckArt; label: string }[] = [
	{ value: 'ton', label: 'Weckton' },
	{ value: 'ansage', label: 'Ansage' },
	{ value: 'musik', label: 'Musik' }
];
/** Wecktöne der Integration „Alexa Devices“ (alexa_devices.send_sound) */
export const WECKTOENE: { value: string; label: string }[] = [
	{ value: 'amzn_sfx_rooster_crow_01', label: 'Hahn' },
	{ value: 'clock_01', label: 'Uhr' },
	{ value: 'bell_02', label: 'Glocke' },
	{ value: 'amzn_sfx_church_bell_1x_02', label: 'Kirchenglocke' },
	{ value: 'amzn_sfx_trumpet_bugle_04', label: 'Trompete' },
	{ value: 'amzn_sfx_scifi_alarm_01', label: 'Sci-Fi-Alarm' },
	{ value: 'med_system_alerts_minimals_galaxy_short', label: 'Galaxie' },
	{ value: 'amzn_sfx_cat_meow_1x_01', label: 'Katze' },
	{ value: 'amzn_sfx_dog_med_bark_1x_02', label: 'Hund' },
	{ value: 'amzn_sfx_lion_roar_02', label: 'Löwe' }
];
export interface Wecker {
	id: string;
	person: string; // Personen-ID
	zeit: string; // HH:MM
	tage: number[]; // 0=So … 6=Sa; leer = einmalig am `am`
	am?: string; // YYYY-MM-DD bei einmaligen Weckern
	an: boolean;
	art: WeckArt;
	ton?: string; // bei „Weckton“
	text?: string; // Ansage (leer = Standardgruß) bzw. Musik-Suchbegriff
	quelle?: string; // Musikdienst
	laut?: number; // Lautstärke 0–100 vorher setzen (0/leer = nicht ändern)
	aus?: string; // YYYY-MM-DD: an diesem Tag einmal auslassen
}

/** Klingelt der Wecker an diesem Tag (ohne Uhrzeit)? */
export function weckerAm(w: Wecker, d: Date): boolean {
	if (!w.an) return false;
	const k = dayKey(d);
	if (w.aus === k) return false;
	return w.tage.length ? w.tage.includes(d.getDay()) : w.am === k;
}
const atTime = (d: Date, zeit: string) => {
	const [h, m] = zeit.split(':').map(Number);
	return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
};
/** Nächstes Klingeln eines Weckers ab jetzt (null = keins in den nächsten 8 Tagen bzw. aus) */
export function naechstesKlingeln(w: Wecker, now: Date): Date | null {
	for (let i = 0; i < 9; i++) {
		const d = addDays(now, i);
		if (!weckerAm(w, d)) continue;
		const at = atTime(d, w.zeit);
		if (at > now) return at;
	}
	return null;
}
/** Nächster Wecker einer Person */
export function naechsterWecker(f: Familie, person: string, now: Date): { w: Wecker; at: Date } | null {
	let best: { w: Wecker; at: Date } | null = null;
	for (const w of f.wecker ?? []) {
		if (w.person !== person) continue;
		const at = naechstesKlingeln(w, now);
		if (at && (!best || at < best.at)) best = { w, at };
	}
	return best;
}
const KURZ = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
/** „Mo–Fr“, „Sa+So“, „täglich“, „Mo, Mi, Fr“ oder „einmalig“ (Texte sind Schlüssel für t()) */
export function weckerTage(w: Wecker): string[] {
	const s = [...new Set(w.tage)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
	if (!s.length) return ['einmalig'];
	if (s.length === 7) return ['täglich'];
	if (s.join() === '1,2,3,4,5') return ['Mo', '–', 'Fr'];
	if (s.join() === '6,0') return ['Sa', '+', 'So'];
	return s.map((d) => KURZ[d]);
}
