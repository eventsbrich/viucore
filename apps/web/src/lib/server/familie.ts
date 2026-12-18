// Familien-Board: Speicher und Änderungen (aus der Verwaltung und von den Tablets)
import { randomUUID } from 'node:crypto';
import { getSetting, setSetting } from './db';
import { ALTER, EMPTY_FAMILIE, FARBEN, WDH, addDays, dayKey, type Aufgabe, type Familie, type Person, type Termin, type Wecker, WECKARTEN } from '#lib/familie.ts';

const KEY = 'familie';
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const getFamilie = (): Familie => ({ ...EMPTY_FAMILIE, ...getSetting<Partial<Familie>>(KEY, {}) });

/** Alte Einträge aufräumen: Erledigt-Vermerke > 1 Jahr, Essen > 60 Tage */
function tidy(f: Familie): Familie {
	const now = new Date();
	const doneFrom = dayKey(addDays(now, -366));
	const mealFrom = dayKey(addDays(now, -60));
	return {
		...f,
		aufgaben: f.aufgaben.map((a) => ({ ...a, done: Object.fromEntries(Object.entries(a.done).filter(([d]) => d >= doneFrom)), um: Object.fromEntries(Object.entries(a.um ?? {}).filter(([d]) => d >= doneFrom && a.done[d])) })),
		essen: Object.fromEntries(Object.entries(f.essen).filter(([d, t]) => d >= mealFrom && t.trim())),
		// einmalige Termine 90 Tage nach dem Ende entfernen
		termine: (f.termine ?? []).filter((t) => t.wdh !== 'nie' || (t.bis ?? t.datum) >= dayKey(addDays(now, -90))),
		// einmalige Wecker eine Woche nach ihrem Tag entfernen
		wecker: (f.wecker ?? []).filter((w) => w.tage.length || (w.am ?? '') >= dayKey(addDays(now, -7)))
	};
}
const save = (f: Familie) => setSetting(KEY, tidy(f));

/** Verwaltung: Personen, Aufgaben, Ziel speichern (Erledigt-Vermerke bleiben erhalten) */
export function saveSetup(input: { personen: Partial<Person>[]; aufgaben: Partial<Aufgabe>[]; ziel?: number; belohnung?: string; termine?: Partial<Termin>[]; wecker?: Partial<Wecker>[] }) {
	const f = getFamilie();
	const personen: Person[] = (input.personen ?? [])
		.map((p, i) => ({
			id: p.id || randomUUID(),
			name: String(p.name ?? '').trim().slice(0, 30),
			farbe: /^#[0-9a-f]{6}$/i.test(p.farbe ?? '') ? p.farbe! : FARBEN[i % FARBEN.length],
			emoji: String(p.emoji ?? '').trim().slice(0, 4),
			alter: ALTER.some((x) => x.value === p.alter) ? p.alter : 'kind',
			ziel: Math.max(0, Math.min(2000, Math.round(Number(p.ziel) || 0))),
			...(ECHO.test(String(p.echo ?? '')) ? { echo: String(p.echo) } : {}),
			...(/^[\w-]{1,64}$/.test(String(p.tablet ?? '')) ? { tablet: String(p.tablet) } : {})
		}))
		.filter((p) => p.name)
		.slice(0, 12);
	const ids = new Set(personen.map((p) => p.id));
	const old = new Map(f.aufgaben.map((a) => [a.id, a]));
	const aufgaben: Aufgabe[] = (input.aufgaben ?? [])
		.map((a) => ({
			id: a.id || randomUUID(),
			titel: String(a.titel ?? '').trim().slice(0, 60),
			person: ids.has(String(a.person)) ? String(a.person) : '',
			emoji: String(a.emoji ?? '').trim().slice(0, 4),
			sterne: Math.max(1, Math.min(3, Math.round(Number(a.sterne) || 1))),
			tage: [...new Set((a.tage ?? []).map(Number))].filter((d) => d >= 0 && d <= 6),
			...(a.am && DAY.test(a.am) ? { am: a.am } : {}),
			done: old.get(String(a.id))?.done ?? {},
			um: old.get(String(a.id))?.um ?? {}
		}))
		.filter((a) => a.titel && (a.tage.length || a.am))
		.slice(0, 100);
	const termine = input.termine ? input.termine.map((t) => cleanTermin(t, ids)).filter((t): t is Termin => !!t).slice(0, 500) : (f.termine ?? []);
	const wecker = input.wecker ? input.wecker.map((w) => cleanWecker(w, ids)).filter((w): w is Wecker => !!w).slice(0, MAX_WECKER) : (f.wecker ?? []).filter((w) => ids.has(w.person));
	save({ ...f, personen, aufgaben, termine, wecker, ziel: Math.max(0, Math.min(999, Math.round(Number(input.ziel) || 0))), belohnung: String(input.belohnung ?? '').slice(0, 80) });
}

/** Aufgabe für einen Tag abhaken / wieder öffnen */
export function toggleTask(task: string, day: string, person: string) {
	const f = getFamilie();
	const a = f.aufgaben.find((x) => x.id === task);
	if (!a || !DAY.test(day)) throw new Error('Aufgabe nicht gefunden');
	if (a.done[day]) {
		delete a.done[day];
		if (a.um) delete a.um[day];
	} else {
		const who = a.person || person;
		if (!f.personen.some((p) => p.id === who)) throw new Error('Wer hat es gemacht?');
		a.done[day] = who;
		const now = new Date();
		(a.um ??= {})[day] = now.getHours() * 60 + now.getMinutes();
	}
	save(f);
	return f;
}

export function setMeal(day: string, text: string) {
	if (!DAY.test(day)) throw new Error('Ungültiger Tag');
	const f = getFamilie();
	f.essen[day] = String(text ?? '').trim().slice(0, 80);
	save(f);
	return f;
}

/** Sterne neu zählen (z. B. nach Einlösen der Belohnung) */
export function resetStars() {
	const f = getFamilie();
	save({ ...f, seit: dayKey(new Date()) });
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Eingabe prüfen und auf die erlaubten Felder bringen (null = ungültig) */
function cleanTermin(t: Partial<Termin>, personIds: Set<string>): Termin | null {
	const titel = String(t.titel ?? '').trim().slice(0, 60);
	if (!titel || !DAY.test(String(t.datum))) return null;
	const datum = String(t.datum);
	const bis = t.bis && DAY.test(t.bis) && t.bis > datum ? t.bis : undefined;
	const zeit = t.zeit && TIME.test(t.zeit) ? t.zeit : undefined;
	const ende = zeit && t.ende && TIME.test(t.ende) ? t.ende : undefined;
	return {
		id: String(t.id || randomUUID()).slice(0, 40),
		titel,
		datum,
		...(bis ? { bis } : {}),
		...(zeit ? { zeit } : {}),
		...(ende ? { ende } : {}),
		personen: [...new Set((t.personen ?? []).map(String))].filter((p) => personIds.has(p)),
		wdh: WDH.some((w) => w.value === t.wdh) ? (t.wdh as Termin['wdh']) : 'nie',
		...(t.emoji ? { emoji: String(t.emoji).trim().slice(0, 4) } : {}),
		...(t.ort ? { ort: String(t.ort).trim().slice(0, 60) } : {})
	};
}

/** Termin anlegen oder ändern (vom Tablet oder aus der Verwaltung) */
export function saveTermin(input: Partial<Termin>) {
	const f = getFamilie();
	const t = cleanTermin(input, new Set(f.personen.map((p) => p.id)));
	if (!t) throw new Error('Bitte Titel und Datum angeben.');
	const list = f.termine ?? [];
	const i = list.findIndex((x) => x.id === t.id);
	if (i >= 0) list[i] = t;
	else if (list.length < 500) list.push(t);
	else throw new Error('Zu viele Termine.');
	save({ ...f, termine: list });
	return getFamilie();
}

export function deleteTermin(id: string) {
	const f = getFamilie();
	save({ ...f, termine: (f.termine ?? []).filter((t) => t.id !== id) });
	return getFamilie();
}

// ---------- Wecker ----------
const ECHO = /^media_player\.[a-z0-9_]+$/;
const MAX_WECKER = 60;
/** Wecker prüfen und auf die erlaubten Felder bringen (null = ungültig) */
function cleanWecker(w: Partial<Wecker>, personIds: Set<string>): Wecker | null {
	const person = String(w.person ?? '');
	if (!personIds.has(person) || !TIME.test(String(w.zeit))) return null;
	const tage = [...new Set((w.tage ?? []).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
	const am = !tage.length && w.am && DAY.test(w.am) ? w.am : undefined;
	if (!tage.length && !am) return null;
	const art: Wecker['art'] = WECKARTEN.some((a) => a.value === w.art) ? (w.art as Wecker['art']) : 'ton';
	const text = String(w.text ?? '').trim().slice(0, art === 'musik' ? 100 : 200);
	const laut = Math.max(0, Math.min(100, Math.round(Number(w.laut) || 0)));
	return {
		id: String(w.id || randomUUID()).slice(0, 40),
		person,
		zeit: String(w.zeit),
		tage,
		...(am ? { am } : {}),
		an: w.an !== false,
		art,
		...(art === 'ton' ? { ton: /^[a-z0-9_-]{2,60}$/.test(String(w.ton ?? '')) ? String(w.ton) : 'amzn_sfx_rooster_crow_01' } : {}),
		...(text && art !== 'ton' ? { text } : {}),
		...(art === 'musik' && w.quelle ? { quelle: String(w.quelle).slice(0, 30) } : {}),
		...(laut ? { laut } : {}),
		...(w.aus && DAY.test(w.aus) ? { aus: w.aus } : {})
	};
}

/** Alle Wecker einer Person ersetzen (vom Tablet) */
export function saveWecker(person: string, list: Partial<Wecker>[]) {
	const f = getFamilie();
	const ids = new Set(f.personen.map((p) => p.id));
	if (!ids.has(person)) throw new Error('Person nicht gefunden');
	const neu = (Array.isArray(list) ? list : []).map((w) => cleanWecker({ ...w, person }, ids)).filter((w): w is Wecker => !!w);
	const rest = (f.wecker ?? []).filter((w) => w.person !== person);
	if (rest.length + neu.length > MAX_WECKER) throw new Error('Zu viele Wecker.');
	save({ ...f, wecker: [...rest, ...neu] });
	return getFamilie();
}

/** Einmaligen Wecker nach dem Klingeln ausschalten */
export function weckerErledigt(id: string) {
	const f = getFamilie();
	const w = (f.wecker ?? []).find((x) => x.id === id);
	if (!w || w.tage.length) return;
	w.an = false;
	save(f);
}
