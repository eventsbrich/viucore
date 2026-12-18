// Regel-Engine des Wächters: beobachtet Home Assistant und führt „Wenn … dann …“ aus.
// Ablauf je Regel:
//   Bedingung wird wahr  → (nach „fuerMin“) auslösen: Aktionen ausführen; laufender Nachlauf wird abgebrochen
//   Bedingung endet      → Nachlauf starten (wenn „ab Ende“), sonst läuft er ab Auslösung
//   Nachlauf abgelaufen  → eingeschaltete Geräte wieder aus
// Timer leben nur im Speicher: nach einem Neustart beginnt jede Regel neu (nichts bleibt „hängen“, im Zweifel bleibt
// ein Licht an, statt ungewollt zu schalten). In der Test-Instanz (VIUCORE_INSTANZ=dev) läuft die Engine nicht.
import { randomUUID } from 'node:crypto';
import { getSetting, setSetting } from './db.ts';
import { ha } from './ha.ts';
import { log } from './log.ts';
import { IS_DEV } from './instanz.ts';
import { listDevices, sendToDevice } from './devices.ts';
import { bedErfuellt, blankRegel, bedingungen, erfuellt, gueltigeZeit, imFenster, type Aktion, type Bedingung, type Regel, type Zusatz } from '#lib/regeln.ts';
import type { EventShow } from '#lib/ereignisse.ts';

const KEY = 'waechter_regeln';
const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
const BEDINGUNGEN: Bedingung[] = ['an', 'aus', 'ueber', 'unter', 'gleich', 'aendert'];

export const listRegeln = (): Regel[] => getSetting<Regel[]>(KEY, []).map((r) => ({ ...blankRegel(), ...r, wenn: { ...blankRegel().wenn, ...r.wenn }, auch: Array.isArray(r.auch) ? r.auch : [] }));
let cache: Regel[] | null = null;
const speichern = (alle: Regel[]) => {
	setSetting(KEY, alle);
	cache = null;
};

export function pruefeRegel(r: Partial<Regel>): Regel {
	const name = String(r.name ?? '').trim().slice(0, 80);
	if (!name) throw new Error('Bitte einen Namen eingeben.');
	const w = r.wenn ?? blankRegel().wenn;
	const entity = String(w.entity ?? '').trim();
	if (!ENTITY.test(entity)) throw new Error('Bitte bei „Wenn“ ein Gerät oder einen Sensor wählen.');
	const bed = BEDINGUNGEN.includes(w.bed) ? w.bed : 'an';
	const wert = String(w.wert ?? '').trim().slice(0, 60);
	if ((bed === 'ueber' || bed === 'unter') && !Number.isFinite(Number(wert.replace(',', '.')))) throw new Error('Bitte eine Zahl als Schwelle angeben.');
	if (bed === 'gleich' && !wert) throw new Error('Bitte den Zustand angeben, z. B. „on“.');
	const auch: Zusatz[] = [];
	for (const z of (Array.isArray(r.auch) ? r.auch : []).slice(0, 6)) {
		const e = String(z?.entity ?? '').trim();
		if (!e) continue;
		if (!ENTITY.test(e)) throw new Error('Bitte bei „und außerdem“ ein Gerät wählen.');
		const b = (['an', 'aus', 'ueber', 'unter', 'gleich'] as const).includes(z.bed as never) ? (z.bed as Zusatz['bed']) : 'an';
		const zw = String(z.wert ?? '').trim().slice(0, 60);
		if ((b === 'ueber' || b === 'unter') && !Number.isFinite(Number(zw.replace(',', '.')))) throw new Error(`Bitte bei „${e}“ eine Zahl als Schwelle angeben.`);
		if (b === 'gleich' && !zw) throw new Error(`Bitte bei „${e}“ den Zustand angeben.`);
		auch.push({ entity: e, bed: b, wert: zw });
	}
	const dann: Aktion[] = (r.dann ?? [])
		.map((a) => ({ art: (['an', 'aus', 'umschalten', 'meldung'] as const).includes(a.art) ? a.art : 'an', entity: String(a.entity ?? '').trim(), text: String(a.text ?? '').trim().slice(0, 200) }))
		.filter((a) => (a.art === 'meldung' ? a.text : ENTITY.test(a.entity)))
		.slice(0, 8);
	if (dann.some((a) => a.entity.startsWith('lock.'))) throw new Error('Türschlösser sind in ViuCore nur lesbar – bitte kein Schloss bei „Dann“ wählen.');
	const nachlaufMin = Math.max(0, Math.min(24 * 60, Math.round(Number(r.nachlaufMin) || 0)));
	if (!dann.length && !nachlaufMin) throw new Error('Bitte bei „Dann“ mindestens eine Aktion wählen.');
	return {
		id: r.id || randomUUID(),
		name,
		aktiv: r.aktiv !== false,
		wenn: { entity, bed, wert, fuerMin: Math.max(0, Math.min(24 * 60, Math.round(Number(w.fuerMin) || 0))) },
		auch,
		nurDunkel: !!r.nurDunkel,
		von: gueltigeZeit(String(r.von)) ? String(r.von) : '',
		bis: gueltigeZeit(String(r.bis)) ? String(r.bis) : '',
		dann,
		nachlaufMin,
		nachlaufAb: r.nachlaufAb === 'start' ? 'start' : 'ende'
	};
}

export function speichereRegel(input: Partial<Regel>): Regel {
	const r = pruefeRegel(input);
	const alle = listRegeln();
	const i = alle.findIndex((x) => x.id === r.id);
	if (i >= 0) alle[i] = r;
	else alle.push(r);
	speichern(alle);
	zuruecksetzen(r.id);
	return r;
}
export const loescheRegel = (id: string) => {
	zuruecksetzen(id);
	speichern(listRegeln().filter((r) => r.id !== id));
};
export const setzeAktiv = (id: string, aktiv: boolean) => {
	zuruecksetzen(id);
	speichern(listRegeln().map((r) => (r.id === id ? { ...r, aktiv } : r)));
};

// ---------- Laufzeit ----------

interface Lauf {
	vorher: boolean; // Bedingung war erfüllt
	fuer?: ReturnType<typeof setTimeout>;
	nachlauf?: ReturnType<typeof setTimeout>;
	nachlaufBis?: number;
	ausgeloest: boolean;
	zuletzt?: number;
}
type Zustand = { laeufe: Map<string, Lauf>; off?: () => void };
const g = globalThis as unknown as { __viucoreRegeln?: Zustand };
const st: Zustand = (g.__viucoreRegeln ??= { laeufe: new Map() });

function lauf(id: string): Lauf {
	let l = st.laeufe.get(id);
	if (!l) st.laeufe.set(id, (l = { vorher: false, ausgeloest: false }));
	return l;
}
function zuruecksetzen(id: string) {
	const l = st.laeufe.get(id);
	if (l) {
		clearTimeout(l.fuer);
		clearTimeout(l.nachlauf);
	}
	st.laeufe.delete(id);
}

const dunkel = () => ha.states.get('sun.sun')?.state === 'below_horizon';
const nameVon = (id: string) => String(ha.states.get(id)?.attributes?.friendly_name ?? id);

/** Aktionen ausführen. test = über „Jetzt ausführen“ in der Verwaltung (ohne Bedingungen) */
export async function ausloesen(r: Regel, grund = '', test = false): Promise<string[]> {
	const l = lauf(r.id);
	if (!test) {
		if (r.nurDunkel && !dunkel()) {
			log.debug('regel', `„${r.name}“: nicht ausgelöst – es ist hell`);
			return [];
		}
		const fehlt = r.auch.find((z) => !bedErfuellt(z, ha.states.get(z.entity)?.state));
		if (fehlt) {
			log.debug('regel', `„${r.name}“: nicht ausgelöst – ${nameVon(fehlt.entity)} ist nicht „${bedingungen(fehlt.entity).find((x) => x.value === fehlt.bed)?.label ?? fehlt.bed}“`);
			return [];
		}
		if (!imFenster(r)) {
			log.debug('regel', `„${r.name}“: nicht ausgelöst – außerhalb ${r.von}–${r.bis}`);
			return [];
		}
	}
	const erledigt: string[] = [];
	for (const a of r.dann) {
		try {
			if (a.art === 'meldung') {
				const ev: EventShow = { id: randomUUID(), rule: 'regel:' + r.id, level: 'hinweis', title: r.name, text: a.text.replaceAll('{name}', nameVon(r.wenn.entity)), camera: '', seconds: 30, sound: false, wake: false };
				for (const d of listDevices().filter((x) => x.status === 'active')) sendToDevice(d.id, { type: 'event', event: ev });
				erledigt.push('Meldung');
			} else {
				const dienst = a.art === 'an' ? 'turn_on' : a.art === 'aus' ? 'turn_off' : 'toggle';
				await ha.callService('homeassistant', dienst, {}, { entity_id: a.entity });
				erledigt.push(`${nameVon(a.entity)} ${a.art === 'an' ? 'an' : a.art === 'aus' ? 'aus' : 'umgeschaltet'}`);
			}
		} catch (e) {
			log.warn('regel', `„${r.name}“: ${a.art} ${a.entity} fehlgeschlagen – ${(e as Error).message}`);
		}
	}
	l.ausgeloest = true;
	l.zuletzt = Date.now();
	clearTimeout(l.nachlauf);
	l.nachlauf = undefined;
	if (r.nachlaufMin && (r.nachlaufAb === 'start' || r.wenn.bed === 'aendert' || test)) nachlaufStarten(r);
	log.info('regel', `${test ? 'Test: ' : ''}„${r.name}“${grund ? ' (' + grund + ')' : ''} → ${erledigt.join(', ') || 'nichts zu tun'}${r.nachlaufMin && l.nachlauf ? ` · aus in ${r.nachlaufMin} min` : ''}`);
	return erledigt;
}

function nachlaufStarten(r: Regel) {
	const l = lauf(r.id);
	clearTimeout(l.nachlauf);
	l.nachlaufBis = Date.now() + r.nachlaufMin * 60_000;
	l.nachlauf = setTimeout(() => void nachlaufen(r.id), r.nachlaufMin * 60_000);
}

async function nachlaufen(id: string) {
	const r = (cache ??= listRegeln()).find((x) => x.id === id);
	const l = lauf(id);
	l.nachlauf = undefined;
	l.nachlaufBis = undefined;
	if (!r || !r.aktiv) return;
	// eingeschaltete Geräte wieder aus – bei „Schalter an → nach x Minuten aus“ (keine Aktionen) der Auslöser selbst
	const ziele = r.dann.filter((a) => a.art === 'an' || a.art === 'umschalten').map((a) => a.entity);
	if (!ziele.length && /^(switch|light|fan|input_boolean)\./.test(r.wenn.entity)) ziele.push(r.wenn.entity);
	const aus: string[] = [];
	for (const e of ziele) {
		if (ha.states.get(e)?.state === 'off') continue;
		try {
			await ha.callService('homeassistant', 'turn_off', {}, { entity_id: e });
			aus.push(nameVon(e));
		} catch (err) {
			log.warn('regel', `„${r.name}“: ${e} ausschalten fehlgeschlagen – ${(err as Error).message}`);
		}
	}
	l.ausgeloest = false;
	if (aus.length) log.info('regel', `„${r.name}“: nach ${r.nachlaufMin} min wieder aus → ${aus.join(', ')}`);
}

/** Zustandsänderung einer Entität auswerten */
function zustand(entity: string, neu: string, alt: string | undefined) {
	for (const r of (cache ??= listRegeln())) {
		if (!r.aktiv || r.wenn.entity !== entity) continue;
		const l = lauf(r.id);
		if (r.wenn.bed === 'aendert') {
			if (alt !== undefined && alt !== neu) void ausloesen(r, `${alt} → ${neu}`);
			continue;
		}
		const jetzt = erfuellt(r, neu);
		if (jetzt && !l.vorher) {
			// erneut ausgelöst (z. B. wieder Bewegung): laufender Nachlauf wird verlängert bzw. abgebrochen
			if (l.nachlauf && r.nachlaufAb === 'ende') {
				clearTimeout(l.nachlauf);
				l.nachlauf = undefined;
				l.nachlaufBis = undefined;
			}
			if (r.wenn.fuerMin > 0) {
				clearTimeout(l.fuer);
				l.fuer = setTimeout(() => {
					l.fuer = undefined;
					if (erfuellt(r, ha.states.get(r.wenn.entity)?.state)) void ausloesen(r, `seit ${r.wenn.fuerMin} min`);
				}, r.wenn.fuerMin * 60_000);
			} else if (!l.ausgeloest || r.nachlaufAb === 'ende') void ausloesen(r, neu);
		} else if (!jetzt && l.vorher) {
			clearTimeout(l.fuer);
			l.fuer = undefined;
			if (l.ausgeloest && r.nachlaufMin && r.nachlaufAb === 'ende') nachlaufStarten(r);
			else if (l.ausgeloest && !r.nachlaufMin) l.ausgeloest = false;
		}
		l.vorher = jetzt;
	}
}

/** Einmal beim Start */
export function startRegeln() {
	if (st.off) return;
	if (IS_DEV) {
		log.info('regel', 'Test-Instanz: Regeln werden nicht ausgeführt');
		return;
	}
	// Ausgangslage merken, ohne auszulösen (sonst schaltet ein Neustart Lichter an)
	for (const r of listRegeln()) lauf(r.id).vorher = erfuellt(r, ha.states.get(r.wenn.entity)?.state);
	const alt = new Map<string, string>();
	st.off = ha.subscribe((s) => {
		const vorher = alt.get(s.entity_id);
		alt.set(s.entity_id, s.state);
		if (vorher === s.state) return;
		zustand(s.entity_id, s.state, vorher);
	});
}

/** Für die Verwaltung: was gerade läuft */
export function regelStatus(): Record<string, { aktivJetzt: boolean; nachlaufBis: number | null; zuletzt: number | null; wartet: boolean }> {
	const out: Record<string, { aktivJetzt: boolean; nachlaufBis: number | null; zuletzt: number | null; wartet: boolean }> = {};
	for (const r of listRegeln()) {
		const l = st.laeufe.get(r.id);
		out[r.id] = { aktivJetzt: !!l?.vorher, nachlaufBis: l?.nachlaufBis ?? null, zuletzt: l?.zuletzt ?? null, wartet: !!l?.fuer };
	}
	return out;
}

/** Nur für Tests: Zustandsänderung von außen einspeisen */
export const _zustandFuerTest = zustand;
