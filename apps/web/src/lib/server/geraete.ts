// Geräte-Wächter: Leistung der Mess-Steckdosen beobachten → läuft / fertig, Läufe speichern, Restzeit schätzen,
// Meldungen an die Tablets und (optional) Sensoren in Home Assistant.
// Liest nur Leistungswerte – schaltet nie etwas.
import { randomUUID } from 'node:crypto';
import { db, getSetting, setSetting } from './db';
import { ha } from './ha';
import { log } from './log';
import { listDevices, sendToDevice } from './devices';
import { IS_DEV } from './instanz';
import { TAKT, blankGeraet, dauerText, prognose, typInfo, uhrzeit, type Geraet, type GeraetLive, type Lauf, type Meldung, type Phase } from '#lib/geraete.ts';
import type { EventShow } from '#lib/ereignisse.ts';

const KEY = 'geraete';
const LIVE = 'geraete_live';
const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;

export const listGeraete = (): Geraet[] => getSetting<Geraet[]>(KEY, []).map((x) => ({ ...blankGeraet(x.typ), ...x }));

const zahl = (v: unknown, def: number, min: number, max: number) => {
	const n = Number(String(v ?? '').replace(',', '.'));
	return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};
const meldung = (v: unknown, def: Meldung): Meldung => (v === 'aus' || v === 'hinweis' || v === 'popup' ? v : def);

export function cleanGeraet(x: Partial<Geraet>): Geraet {
	const typ = typInfo(String(x.typ)).value;
	const b = blankGeraet(typ);
	const name = String(x.name ?? '').trim().slice(0, 60);
	if (!name) throw new Error('Bitte einen Namen eingeben.');
	const sensor = String(x.sensor ?? '').trim();
	if (!ENTITY.test(sensor)) throw new Error('Bitte den Leistungssensor (Watt) der Steckdose wählen.');
	const startW = zahl(x.startW, b.startW, 0.5, 3000);
	const endeW = zahl(x.endeW, b.endeW, 0, 3000);
	if (endeW >= startW) throw new Error('Die Schwelle für „fertig“ muss unter der Schwelle für „läuft“ liegen.');
	return {
		id: x.id || randomUUID(),
		name,
		typ,
		sensor,
		enabled: x.enabled !== false,
		startW,
		startMin: zahl(x.startMin, b.startMin, 0.1, 30),
		endeW,
		endeMin: zahl(x.endeMin, b.endeMin, 0.1, 60),
		fertigMin: zahl(x.fertigMin, b.fertigMin, 0, 24 * 60),
		meldungStart: meldung(x.meldungStart, b.meldungStart),
		meldungEnde: meldung(x.meldungEnde, b.meldungEnde),
		ton: x.ton !== false,
		tablets: [...new Set((x.tablets ?? []).map(String))],
		haSensoren: !!x.haSensoren
	};
}
export function saveGeraet(input: Partial<Geraet>) {
	const g = cleanGeraet(input);
	const all = listGeraete();
	const i = all.findIndex((x) => x.id === g.id);
	if (i >= 0) all[i] = g;
	else all.push(g);
	setSetting(KEY, all);
	return g;
}
export function deleteGeraet(id: string) {
	setSetting(KEY, listGeraete().filter((x) => x.id !== id));
	db.prepare('DELETE FROM geraet_laeufe WHERE geraet = ?').run(id);
	delete live[id];
	saveLive();
}

// ---------- Läufe ----------
type LaufRow = { id: number; geraet: string; start: number; ende: number; dauer: number; kwh: number; profil: string };
const toLauf = (r: LaufRow): Lauf => ({ ...r, profil: JSON.parse(r.profil) as number[] });
/** die letzten Läufe (neueste zuerst) */
export function listLaeufe(geraet: string, limit = 60): Lauf[] {
	return (db.prepare('SELECT * FROM geraet_laeufe WHERE geraet = ? ORDER BY start DESC LIMIT ?').all(geraet, limit) as unknown as LaufRow[]).map(toLauf);
}
export const countLaeufe = (geraet: string) => (db.prepare('SELECT COUNT(*) AS n FROM geraet_laeufe WHERE geraet = ?').get(geraet) as { n: number }).n;
export const deleteLauf = (id: number) => db.prepare('DELETE FROM geraet_laeufe WHERE id = ?').run(id);
function addLauf(l: Omit<Lauf, 'id'>) {
	db.prepare('INSERT INTO geraet_laeufe (geraet, start, ende, dauer, kwh, profil) VALUES (?, ?, ?, ?, ?, ?)').run(l.geraet, l.start, l.ende, l.dauer, l.kwh, JSON.stringify(l.profil));
}
const kwhVon = (profil: number[]) => Math.round((profil.reduce((s, w) => s + Math.max(0, w), 0) * TAKT) / 3600 / 10) / 100;

// ---------- Zustand je Gerät ----------
interface Live {
	phase: Phase;
	/** Start des (vermuteten) Laufs */
	start: number;
	ende: number;
	/** seit wann über der Start- bzw. unter der Ende-Schwelle (0 = nicht) */
	ueber: number;
	unter: number;
	/** Leistung je TAKT seit Beginn (bei „aus“: Vorlauf der letzten Minuten) */
	profil: number[];
	/** Messwerte im aktuellen Takt */
	summe: number;
	anzahl: number;
	taktStart: number;
	watt: number | null;
}
type GS = { live: Record<string, Live>; timer?: ReturnType<typeof setInterval>; sim: Map<string, number>; ha: Map<string, { json: string; at: number }> };
const gl = globalThis as unknown as { __viucoreGeraete?: GS };
const S: GS = (gl.__viucoreGeraete ??= { live: getSetting<Record<string, Live>>(LIVE, {}), sim: new Map(), ha: new Map() });
const live = S.live;
let lastSave = 0;
function saveLive(force = true) {
	if (!force && Date.now() - lastSave < 60_000) return;
	lastSave = Date.now();
	setSetting(LIVE, live);
}

/** Nur zum Testen in der Entwicklung: Leistung eines Sensors vorgeben */
export const simulate = (sensor: string, watt: number | null) => (watt == null ? S.sim.delete(sensor) : S.sim.set(sensor, watt));

function readWatt(sensor: string): number | null {
	if (S.sim.has(sensor)) return S.sim.get(sensor)!;
	const s = ha.states.get(sensor);
	if (!s) return null;
	const n = Number(s.state);
	return Number.isFinite(n) ? n : null;
}

const fresh = (now: number): Live => ({ phase: 'aus', start: 0, ende: 0, ueber: 0, unter: 0, profil: [], summe: 0, anzahl: 0, taktStart: now, watt: null });

function tickGeraet(g: Geraet, now: number) {
	const L = (live[g.id] ??= fresh(now));
	const w = readWatt(g.sensor);
	L.watt = w;
	if (w != null) {
		L.summe += w;
		L.anzahl++;
	}
	// Lücke (z. B. nach Neustart während eines Laufs): fehlende Takte mit dem letzten Wert füllen
	if (L.phase === 'laeuft') while (now - L.taktStart >= 2 * TAKT * 1000) {
		L.profil.push(L.profil.at(-1) ?? 0);
		L.taktStart += TAKT * 1000;
	}
	else if (now - L.taktStart >= 2 * TAKT * 1000) L.taktStart = now - TAKT * 1000;
	// Takt voll → Mittelwert ins Profil
	if (now - L.taktStart >= TAKT * 1000) {
		const mittel = L.anzahl ? Math.round((L.summe / L.anzahl) * 10) / 10 : (L.profil.at(-1) ?? 0);
		L.profil.push(mittel);
		L.summe = 0;
		L.anzahl = 0;
		L.taktStart = now;
		// im Ruhezustand nur einen kurzen Vorlauf behalten (für den Anfang des nächsten Laufs)
		if (L.phase !== 'laeuft' && L.profil.length > 40) L.profil = L.profil.slice(-40);
		if (L.phase === 'laeuft' && L.profil.length > 2880) L.profil = L.profil.slice(-2880); // max. 24 h
		saveLive(false);
	}
	if (w == null) return;

	if (L.phase !== 'laeuft') {
		if (L.phase === 'fertig' && now - L.ende > g.fertigMin * 60_000) {
			L.phase = 'aus';
			melde(g, 'aus', L);
		}
		if (w > g.startW) {
			L.ueber ||= now;
			if (now - L.ueber >= g.startMin * 60_000) {
				// Start bestätigt – Profil ab dem ersten Überschreiten (aus dem Vorlauf)
				const schon = Math.ceil((now - L.ueber) / (TAKT * 1000));
				L.profil = L.profil.slice(-schon);
				L.phase = 'laeuft';
				L.start = L.ueber;
				L.ende = 0;
				L.unter = 0;
				log.info('geraete', `„${g.name}“ läuft (${Math.round(w)} W)`);
				saveLive();
				melde(g, 'start', L);
			}
		} else L.ueber = 0;
		return;
	}

	// läuft
	if (w < g.endeW) {
		L.unter ||= now;
		if (now - L.unter >= g.endeMin * 60_000) {
			const ende = L.unter;
			const dauer = Math.round((ende - L.start) / 1000);
			// Profil hinter dem Ende abschneiden
			const profil = L.profil.slice(0, Math.max(1, Math.ceil(dauer / TAKT)));
			L.phase = 'fertig';
			L.ende = ende;
			L.ueber = 0;
			L.unter = 0;
			if (dauer >= 5 * 60) {
				addLauf({ geraet: g.id, start: L.start, ende, dauer, kwh: kwhVon(profil), profil });
				log.info('geraete', `„${g.name}“ fertig nach ${dauerText(dauer / 60)} (${kwhVon(profil).toLocaleString('de-DE')} kWh)`);
				melde(g, 'ende', L);
			} else {
				// kurzer Ausreißer (z. B. Tür-Verriegelung) – nicht als Lauf zählen
				L.phase = 'aus';
				log.debug('geraete', `„${g.name}“: kurzer Lauf (${dauer} s) verworfen`);
			}
			L.profil = [];
			saveLive();
		}
	} else L.unter = 0;
}

// ---------- Ausgabe ----------
export function liveOf(g: Geraet, now = Date.now()): GeraetLive {
	const L = live[g.id] ?? fresh(now);
	const laufzeit = L.phase === 'laeuft' ? (now - L.start) / 60_000 : L.phase === 'fertig' ? (L.ende - L.start) / 60_000 : 0;
	return {
		id: g.id,
		name: g.name,
		sensor: g.sensor,
		typ: g.typ,
		phase: L.phase,
		watt: S.sim.get(g.sensor) ?? L.watt,
		start: L.start,
		ende: L.ende,
		laufzeit: Math.round(laufzeit),
		prognose: L.phase === 'laeuft' ? prognose(L.profil, listLaeufe(g.id, 40), g.typ, L.start, now) : null,
		kurve: L.phase === 'laeuft' ? L.profil.slice(-120) : [],
		laeufe: countLaeufe(g.id)
	};
}
/** „fertig“ quittieren (Tipp aufs Widget): zurück auf „aus“, Blinken endet */
export function quittieren(id: string): boolean {
	const g = listGeraete().find((x) => x.id === id);
	const L = live[id];
	if (!g || !L || L.phase !== 'fertig') return false;
	L.phase = 'aus';
	saveLive();
	log.info('geraete', `„${g.name}“ quittiert`);
	melde(g, 'aus', L);
	return true;
}
export const allLive = () => listGeraete().filter((g) => g.enabled).map((g) => liveOf(g));

function melde(g: Geraet, was: 'start' | 'ende' | 'aus', L: Live) {
	if (was !== 'aus') {
		const art = was === 'start' ? g.meldungStart : g.meldungEnde;
		if (art !== 'aus') {
			const p = was === 'start' ? liveOf(g).prognose : null;
			const show: EventShow = {
				id: randomUUID(),
				rule: 'geraet:' + g.id,
				level: art,
				title: was === 'start' ? `${g.name} läuft` : `${g.name} ist fertig`,
				text:
					was === 'start'
						? p
							? `Noch ca. ${dauerText(p.rest)} – fertig gegen ${uhrzeit(p.endeUm)} Uhr${p.sicherheit === 'lernt' ? ' (lernt noch)' : ''}`
							: ''
						: `Lief ${dauerText((L.ende - L.start) / 60_000)} · fertig seit ${uhrzeit(L.ende)} Uhr`,
				camera: '',
				seconds: art === 'popup' ? 0 : 20,
				sound: g.ton && was === 'ende',
				wake: art === 'popup'
			};
			const targets = listDevices().filter((d) => d.status === 'active' && (!g.tablets.length || g.tablets.includes(d.id)));
			for (const d of targets) sendToDevice(d.id, { type: 'event', event: show });
		}
	}
	void haSensoren(g, true);
}

const slug = (s: string) =>
	s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'geraet';
export const geraetEntities = (name: string) => ({ status: `sensor.viucore_${slug(name)}_status`, rest: `sensor.viucore_${slug(name)}_rest` });

async function haSensoren(g: Geraet, force = false) {
	// Dev-Instanz legt keine Sensoren an (die echte Instanz tut das schon)
	if (IS_DEV || !g.haSensoren || ha.status !== 'verbunden') return;
	const v = liveOf(g);
	const e = geraetEntities(g.name);
	const status = { aus: 'aus', laeuft: 'läuft', fertig: 'fertig' }[v.phase];
	const list: [string, string, Record<string, unknown>][] = [
		[e.status, status, { friendly_name: `${g.name} Status`, icon: 'mdi:' + (g.typ === 'spuelmaschine' ? 'dishwasher' : g.typ === 'trockner' ? 'tumble-dryer' : g.typ === 'drucker3d' ? 'printer-3d' : 'washing-machine'), gestartet: v.start ? new Date(v.start).toISOString() : null, fertig_um: v.prognose ? new Date(v.prognose.endeUm).toISOString() : v.ende ? new Date(v.ende).toISOString() : null, viucore_geraet: g.id }],
		[e.rest, v.prognose ? String(v.prognose.rest) : '0', { friendly_name: `${g.name} Restzeit`, unit_of_measurement: 'min', icon: 'mdi:timer-sand', sicherheit: v.prognose?.sicherheit ?? null, fortschritt: v.prognose ? Math.round(v.prognose.fortschritt * 100) : null, viucore_geraet: g.id }]
	];
	for (const [id, state, attr] of list) {
		const json = JSON.stringify([state, attr.fertig_um ?? attr.fortschritt ?? null]);
		const prev = S.ha.get(id);
		if (!force && prev && prev.json === json && Date.now() - prev.at < 10 * 60_000) continue;
		try {
			await ha.setState(id, state, attr);
			S.ha.set(id, { json, at: Date.now() });
		} catch (err) {
			log.warn('geraete', `Sensor ${id}: ${(err as Error).message}`);
			return;
		}
	}
}

let haTick = 0;
/** Einmal beim Start: alle 5 Sekunden messen */
export function startGeraete() {
	if (S.timer) return;
	S.timer = setInterval(() => {
		const now = Date.now();
		const list = listGeraete().filter((g) => g.enabled);
		for (const g of list) {
			try {
				tickGeraet(g, now);
			} catch (e) {
				log.warn('geraete', `„${g.name}“: ${(e as Error).message}`);
			}
		}
		if (++haTick % 12 === 0) for (const g of list) void haSensoren(g);
	}, 5000);
}
