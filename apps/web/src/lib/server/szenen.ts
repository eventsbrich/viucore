// Szenen: Speicher, virtuelle Entitäten „szene.*“, Auslösen und „Zurück“ (Zustand von vorher wiederherstellen).
// Home Assistant bleibt unverändert – die Szene gibt es nur in ViuCore.
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import { log } from './log';
import { aufloesen } from './gruppen';
import { SZENE_DOMAIN, SZENE_MITGLIEDER, TOR_KLASSEN, ausZustand, aufrufe, leereSzene, szenenId, weichtAb, type Aufruf, type Schritt, type Szene } from '#lib/szenen.ts';

const KEY = 'szenen';
const AKTIV = 'szenen_aktiv';
type Aktiv = Record<string, { vorher: Schritt[]; seit: number }>;

export const listSzenen = (): Szene[] => getSetting<Szene[]>(KEY, []).map((s) => ({ ...leereSzene(), ...s }));
let cache: Szene[] | null = null;
const alle = () => (cache ??= listSzenen());
let aktivCache: Aktiv | null = null;
const aktiv = (): Aktiv => (aktivCache ??= getSetting<Aktiv>(AKTIV, {}));
const merke = (a: Aktiv) => {
	aktivCache = a;
	setSetting(AKTIV, a);
};

const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
const eid = (id: string) => `${SZENE_DOMAIN}.${id}`;
const num = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : null);

/** Ist die Entität in einer Szene erlaubt? (Tore/Türen nie, auch nicht als Rollo getarnt) */
export function erlaubt(id: string): boolean {
	if (!ENTITY.test(id) || !SZENE_MITGLIEDER.includes(id.split('.')[0])) return false;
	if (id.startsWith('cover.')) return !TOR_KLASSEN.includes(String(ha.states.get(id)?.attributes.device_class ?? ''));
	return true;
}

function sauber(x: Partial<Schritt>): Schritt | null {
	const entity = String(x.entity ?? '');
	if (!erlaubt(entity)) return null;
	const farbe = Array.isArray(x.farbe) && x.farbe.length === 3 && x.farbe.every((n) => Number.isFinite(Number(n))) ? (x.farbe.map((n) => Math.max(0, Math.min(255, Math.round(Number(n))))) as [number, number, number]) : null;
	return {
		entity,
		an: !!x.an,
		hell: num(x.hell, 1, 100),
		farbe,
		kelvin: farbe ? null : num(x.kelvin, 1500, 9000),
		prozent: num(x.prozent, 1, 100),
		option: x.option ? String(x.option).slice(0, 100) : undefined,
		position: num(x.position, 0, 100)
	};
}

export function speichereSzene(input: Partial<Szene>, alteId = ''): Szene {
	const name = String(input.name ?? '').trim().slice(0, 60);
	if (!name) throw new Error('Bitte einen Namen eingeben.');
	const gesehen = new Set<string>();
	const schritte = (input.schritte ?? []).map(sauber).filter((x): x is Schritt => !!x && !gesehen.has(x.entity) && !!gesehen.add(x.entity)).slice(0, 40);
	if (!schritte.length) throw new Error('Bitte mindestens ein Gerät hinzufügen.');
	const liste = listSzenen();
	let id = alteId || szenenId(name) || 'szene';
	if (!alteId) for (let n = 2; liste.some((s) => s.id === id); n++) id = `${szenenId(name) || 'szene'}_${n}`;
	const s: Szene = { id, name, schritte, zurueck: input.zurueck !== false };
	const i = liste.findIndex((x) => x.id === id);
	if (i >= 0) liste[i] = s;
	else liste.push(s);
	setSetting(KEY, liste);
	cache = null;
	zeige(s);
	return s;
}

export function loescheSzene(id: string) {
	setSetting(KEY, listSzenen().filter((s) => s.id !== id));
	const a = aktiv();
	delete a[id];
	merke(a);
	cache = null;
	ha.removeVirtual(eid(id));
}

/** Für die Verwaltung: jetzigen Zustand der Geräte als Schritte, dazu Infos für die Eingabefelder */
export function erfassen(ids: string[]) {
	const schritte: Schritt[] = [];
	const meta: Record<string, ReturnType<typeof metaVon>> = {};
	for (const id of ids.filter(erlaubt)) {
		const s = ha.states.get(id);
		const x = ausZustand(id, s) ?? { entity: id, an: true };
		schritte.push(x);
		meta[id] = metaVon(id);
	}
	return { schritte, meta };
}
export function metaVon(id: string) {
	const s = ha.states.get(id);
	const modi = (s?.attributes.supported_color_modes as string[] | undefined) ?? [];
	return {
		name: String(s?.attributes.friendly_name ?? id),
		state: s?.state ?? 'unbekannt',
		optionen: Array.isArray(s?.attributes.options) ? (s!.attributes.options as unknown[]).map(String) : [],
		farbig: modi.some((m) => ['rgb', 'rgbw', 'rgbww', 'hs', 'xy'].includes(m)),
		dimmbar: modi.some((m) => m !== 'onoff') || typeof s?.attributes.brightness === 'number',
		weiss: modi.includes('color_temp'),
		position: typeof s?.attributes.current_position === 'number'
	};
}

/** Mitglieder einer Szene (für PIN- und Rechteprüfung), sonst die Entität selbst */
export function szenenMitglieder(id: string): string[] {
	if (!id.startsWith(SZENE_DOMAIN + '.')) return [id];
	return (alle().find((s) => eid(s.id) === id)?.schritte ?? []).flatMap((x) => aufloesen(x.entity));
}

function zeige(s: Szene) {
	const a = aktiv()[s.id];
	ha.setVirtual(eid(s.id), a ? 'on' : 'off', {
		friendly_name: s.name,
		icon: 'mdi:palette',
		viucore_szene: true,
		zurueck: s.zurueck,
		geraete: s.schritte.length,
		...(a ? { seit: new Date(a.seit).toISOString() } : {})
	});
}

function beende(s: Szene, grund: string) {
	const a = aktiv();
	if (!a[s.id]) return;
	delete a[s.id];
	merke(a);
	zeige(s);
	log.info('szene', `„${s.name}“ beendet – ${grund}`);
}

const AN_AUS = new Set(['turn_on', 'turn_off', 'toggle']);

function zerlege(domain: string, service: string, data: Record<string, unknown>, target?: Record<string, unknown>): Aufruf[] | null {
	const roh = ([] as unknown[]).concat(target?.entity_id ?? [], data.entity_id ?? []).filter((x): x is string => typeof x === 'string');
	const szenen = roh.filter((id) => id.startsWith(SZENE_DOMAIN + '.'));
	if (!szenen.length) return null;
	if (!AN_AUS.has(service)) throw new Error(`Szenen können nur ausgelöst oder zurückgenommen werden (nicht ${domain}.${service}).`);
	const rest = roh.filter((id) => !id.startsWith(SZENE_DOMAIN + '.'));
	const { entity_id: _weg, ...daten } = data;
	const out: Aufruf[] = [];
	if (rest.length) out.push({ domain, service, data: daten, target: { entity_id: rest } });
	for (const id of szenen) {
		const s = alle().find((x) => eid(x.id) === id);
		if (!s) continue;
		const a = aktiv();
		const laeuft = !!a[s.id];
		const was = service === 'toggle' ? (laeuft && s.zurueck ? 'turn_off' : 'turn_on') : service;
		if (was === 'turn_on') {
			// Zustand von vorher nur beim ersten Auslösen merken – nochmal tippen stellt die Szene erneut her
			if (!laeuft) a[s.id] = { vorher: s.schritte.map((x) => ausZustand(x.entity, ha.states.get(x.entity))).filter((x): x is Schritt => !!x), seit: Date.now() };
			else a[s.id].seit = Date.now();
			merke(a);
			zeige(s);
			for (const x of s.schritte) out.push(...aufrufe(x, ha.states.get(x.entity)));
			log.info('szene', `„${s.name}“ ausgelöst (${s.schritte.length} Geräte)`);
		} else if (laeuft) {
			const vorher = a[s.id].vorher;
			delete a[s.id];
			merke(a);
			zeige(s);
			if (s.zurueck) for (const x of vorher) out.push(...aufrufe(x, ha.states.get(x.entity)));
			log.info('szene', `„${s.name}“ ${s.zurueck ? 'zurückgenommen – Zustand von vorher wiederhergestellt' : 'beendet'}`);
		}
	}
	return out;
}

type SState = { off?: () => void };
const g = globalThis as unknown as { __viucoreSzenen?: SState };
const st: SState = (g.__viucoreSzenen ??= {});
/** So lange nach dem Auslösen werden Zwischenstände nicht als „von Hand geändert“ gewertet */
const SCHONZEIT = 20_000;

/** Einmal beim Start */
export function startSzenen() {
	ha.zerleger.set('szene', zerlege);
	ha.nachLaden.set('szene', () => alle().forEach(zeige));
	if (st.off) return;
	st.off = ha.subscribe((ns) => {
		if (ns.entity_id.startsWith(SZENE_DOMAIN + '.')) return;
		const a = aktiv();
		for (const s of alle()) {
			const l = a[s.id];
			if (!l || Date.now() - l.seit < SCHONZEIT) continue;
			const x = s.schritte.find((y) => y.entity === ns.entity_id);
			if (x && weichtAb(x, ns)) beende(s, `${String(ns.attributes.friendly_name ?? ns.entity_id)} wurde geändert`);
		}
	});
	alle().forEach(zeige);
}
