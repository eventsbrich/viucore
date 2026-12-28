// Ereignisse – Speicher, Überwachung der HA-Zustände und Versand an die Tablets
import { randomUUID } from 'node:crypto';
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import { log } from './log';
import { listDevices, sendToDevice } from './devices';
import { getPage } from './db';
import { effektVon, blankRule, fillText, inQuiet, matches, type EventRule, type EventShow } from '#lib/ereignisse.ts';

const KEY = 'ereignisse';
export const listRules = (): EventRule[] => getSetting<EventRule[]>(KEY, []).map((r) => ({ ...blankRule(), ...r }));
// Zwischenspeicher für die Zustandsüberwachung (HA meldet viele Änderungen pro Sekunde)
let cached: EventRule[] | null = null;
const store = (rules: EventRule[]) => {
	setSetting(KEY, rules);
	cached = null;
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;

export function cleanRule(r: Partial<EventRule>): EventRule {
	const b = blankRule();
	const name = String(r.name ?? '').trim().slice(0, 80);
	if (!name) throw new Error('Bitte einen Namen eingeben.');
	const entity = String(r.entity ?? '').trim();
	if (!ENTITY.test(entity)) throw new Error('Bitte eine Entität als Auslöser wählen.');
	const op = (['wird', 'aendert', 'unter', 'ueber'] as const).includes(r.op as 'wird') ? (r.op as EventRule['op']) : 'wird';
	const value = String(r.value ?? '').trim().slice(0, 60);
	if (op === 'wird' && !value) throw new Error('Bitte den Zustand angeben, z. B. „on“.');
	if ((op === 'unter' || op === 'ueber') && !Number.isFinite(Number(value.replace(',', '.')))) throw new Error('Bitte eine Zahl als Schwelle angeben.');
	const level = r.level === 'hinweis' ? 'hinweis' : 'popup';
	const art = effektVon(r);
	const effekt = art === 'blinken' || art === 'verlauf' ? art : '';
	const camera = level === 'popup' && /^camera\.[a-z0-9_]+$/.test(String(r.camera ?? '')) ? String(r.camera) : '';
	return {
		id: r.id || randomUUID(),
		name,
		enabled: r.enabled !== false,
		entity,
		op,
		value,
		level,
		title: String(r.title ?? '').trim().slice(0, 80) || name,
		text: String(r.text ?? '').trim().slice(0, 300),
		camera,
		seconds: Math.max(0, Math.min(600, Math.round(Number(r.seconds ?? b.seconds) || 0))),
		tablets: [...new Set((r.tablets ?? []).map(String))],
		seiten: [...new Set((r.seiten ?? []).map(String))].filter((s) => !!getPage(s)),
		farbe: /^[a-z]{2,12}$/.test(String(r.farbe ?? '')) ? String(r.farbe) : '',
		blinken: effekt === 'blinken',
		effekt,
		farbeVerlauf: /^[a-z]{2,12}$/.test(String(r.farbeVerlauf ?? '')) ? String(r.farbeVerlauf) : 'tuerkis',
		effektDauer: Math.max(1, Math.min(20, Number(r.effektDauer ?? 3) || 3)),
		effektPause: Math.max(0, Math.min(60, Number(r.effektPause ?? 4) || 0)),
		verlaufStaerke: Math.max(10, Math.min(100, Number(r.verlaufStaerke ?? 42) || 42)),
		verlaufBreite: Math.max(50, Math.min(300, Number(r.verlaufBreite ?? 150) || 150)),
		verlaufRichtung: ['quer', 'schraeg', 'hoch'].includes(String(r.verlaufRichtung)) ? String(r.verlaufRichtung) : 'quer',
		farbRand: r.farbRand !== false,
		verlaufWeich: Math.max(0, Math.min(100, Number(r.verlaufWeich ?? 40) || 0)),
		rahmen: r.rahmen !== false,
		schliessText: String(r.schliessText ?? '').trim().slice(0, 40),
		sound: !!r.sound,
		wake: !!r.wake,
		quietFrom: TIME.test(String(r.quietFrom)) ? String(r.quietFrom) : '',
		quietTo: TIME.test(String(r.quietTo)) ? String(r.quietTo) : '',
		cooldown: Math.max(0, Math.min(86_400, Math.round(Number(r.cooldown ?? b.cooldown) || 0))),
		page: r.page && getPage(String(r.page)) ? String(r.page) : '',
		untilEntity: ENTITY.test(String(r.untilEntity ?? '').trim()) ? String(r.untilEntity).trim() : '',
		untilState: String(r.untilState ?? '').trim().slice(0, 60)
	};
}
export function saveRule(input: Partial<EventRule>) {
	const rule = cleanRule(input);
	const all = listRules();
	const i = all.findIndex((x) => x.id === rule.id);
	if (i >= 0) all[i] = rule;
	else all.push(rule);
	store(all);
	return rule;
}
export const deleteRule = (id: string) => store(listRules().filter((r) => r.id !== id));
export const setEnabled = (id: string, enabled: boolean) => store(listRules().map((r) => (r.id === id ? { ...r, enabled } : r)));

/** Kameras, die ein Tablet für Ereignis-Popups zeigen darf */
export function eventCameras(deviceId: string | undefined): Set<string> {
	const out = new Set<string>();
	if (!deviceId) return out;
	for (const r of listRules()) if (r.enabled && r.camera && (!r.tablets.length || r.tablets.includes(deviceId))) out.add(r.camera);
	return out;
}

/** Ereignis an die Tablets schicken (auch für „Testen“ in der Verwaltung) */
export function dispatch(rule: EventRule, state = '', test = false) {
	const name = String(ha.states.get(rule.entity)?.attributes?.friendly_name ?? rule.entity);
	const v = { name, zustand: state };
	const show: EventShow = {
		id: randomUUID(),
		rule: rule.id,
		level: rule.level,
		title: fillText(rule.title, v) || rule.name,
		text: fillText(rule.text, v),
		camera: rule.camera,
		seconds: rule.seconds,
		sound: rule.sound,
		wake: rule.wake,
		seiten: rule.seiten ?? [],
		farbe: rule.farbe ?? '',
		blinken: !!rule.blinken,
		effekt: effektVon(rule),
		farbeVerlauf: rule.farbeVerlauf,
		effektDauer: rule.effektDauer,
		effektPause: rule.effektPause,
		verlaufStaerke: rule.verlaufStaerke,
		verlaufBreite: rule.verlaufBreite,
		verlaufRichtung: rule.verlaufRichtung,
		farbRand: rule.farbRand !== false,
		verlaufWeich: rule.verlaufWeich,
		rahmen: rule.rahmen !== false,
		schliessText: fillText(rule.schliessText ?? '', v)
	};
	const targets = listDevices().filter((d) => d.status === 'active' && (!rule.tablets.length || rule.tablets.includes(d.id)));
	for (const d of targets) {
		if (rule.page) sendToDevice(d.id, { type: 'show', page: rule.page });
		sendToDevice(d.id, { type: 'event', event: show });
	}
	log.info('ereignis', `${test ? 'Test: ' : ''}„${rule.name}“ → ${targets.length} Tablet${targets.length === 1 ? '' : 's'}`);
	return targets.length;
}

type EvState = { prev: Map<string, string>; last: Map<string, number>; off?: () => void };
const g = globalThis as unknown as { __viucoreEvents?: EvState };
const st: EvState = (g.__viucoreEvents ??= { prev: new Map(), last: new Map() });

/** Popup/Hinweis der Regel auf den Tablets wieder ausblenden (Zustand erreicht) */
export function closeOnTablets(rule: EventRule) {
	const targets = listDevices().filter((d) => d.status === 'active' && (!rule.tablets.length || rule.tablets.includes(d.id)));
	for (const d of targets) sendToDevice(d.id, { type: 'eventClose', rule: rule.id });
	log.debug('ereignis', `„${rule.name}“ ausgeblendet – Zustand erreicht`);
}

/** Einmal beim Start: HA-Zustandsänderungen beobachten */
export function startEreignisse() {
	if (st.off) return;
	st.off = ha.subscribe((s) => {
		const prev = st.prev.get(s.entity_id);
		st.prev.set(s.entity_id, s.state);
		for (const r of (cached ??= listRules())) {
			if (!r.enabled) continue;
			// „Sichtbar bis Zustand“: erreicht die Entität den Zustand, verschwindet das Ereignis wieder
			if (r.untilState && (r.untilEntity || r.entity) === s.entity_id && prev !== s.state && s.state === r.untilState) closeOnTablets(r);
			if (r.entity !== s.entity_id) continue;
			if (!matches(r, prev, s.state)) continue;
			const now = Date.now();
			if (now - (st.last.get(r.id) ?? 0) < r.cooldown * 1000) continue;
			if (inQuiet(r, new Date())) {
				log.debug('ereignis', `„${r.name}“ in der Ruhezeit – nicht gezeigt`);
				continue;
			}
			st.last.set(r.id, now);
			dispatch(r, s.state);
		}
	});
}
