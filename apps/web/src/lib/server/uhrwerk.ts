// Uhrwerk – Speicher und Ausführung der Zeitpläne (Hintergrund-Job, alle 30 s)
import { randomUUID } from 'node:crypto';
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import { log } from './log';
import { getSlots } from './strompreis';
import { getDevice, listDevices, sendToDevice } from './devices';
import { getPage } from './db';
import { DOMAINS, EMPTY, SUN, dueSteps, isTablet, type Rule, type Step, type UhrwerkData, type Vacation } from '#lib/uhrwerk.ts';

const KEY = 'uhrwerk';
const STATE = 'uhrwerk_state';
type Done = Record<string, { start?: string; end?: string; last?: string; error?: string }>;

export const loadUhrwerk = (): UhrwerkData => {
	const { ort: _o, ...d } = { ...EMPTY, ...getSetting<UhrwerkData>(KEY, EMPTY) };
	return d;
};
/** Standort aus Home Assistant (zone.home) für Sonnenzeiten */
export function homeLocation(): { lat: number; lon: number } | null {
	const a = ha.states.get('zone.home')?.attributes as { latitude?: number; longitude?: number } | undefined;
	return a && Number.isFinite(a.latitude) && Number.isFinite(a.longitude) ? { lat: Number(a.latitude), lon: Number(a.longitude) } : null;
}
const okTime = (s: string | undefined) => !!s && (TIME.test(s) || SUN.test(s) || s === '@billig');
export const uhrwerkState = () => getSetting<Done>(STATE, {});

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Eingaben aus der Verwaltung prüfen und vereinheitlichen */
export function cleanRule(r: Partial<Rule>): Rule {
	const name = String(r.name ?? '').trim().slice(0, 80);
	if (!name) throw new Error('Bitte einen Namen eingeben.');
	const entities = [...new Set((r.entities ?? []).map(String))].filter((id) => (isTablet(id) ? id === 'tablet:alle' || !!getDevice(id.slice(7)) : DOMAINS.includes(id.split('.')[0])));
	if (!entities.length) throw new Error('Bitte mindestens ein Gerät wählen.');
	if (!okTime(r.start)) throw new Error('Bitte eine gültige Startzeit eingeben (HH:MM oder Sonnenzeit).');
	const a = r.action ?? { kind: 'an' };
	const action: Rule['action'] =
		a.kind === 'licht'
			? { kind: 'licht', brightness: Math.max(1, Math.min(100, Math.round(Number(a.brightness) || 50))) }
			: a.kind === 'seite'
				? { kind: 'seite', page: getPage(String(a.page)) ? String(a.page) : '' }
				: a.kind === 'nachricht'
					? { kind: 'nachricht', text: String(a.text ?? '').trim().slice(0, 200) }
					: a.kind === 'aus' || a.kind === 'start'
						? { kind: a.kind }
						: { kind: 'an' };
	if ((action.kind === 'seite' || action.kind === 'nachricht') && !entities.some(isTablet)) throw new Error('„Seite zeigen“ und „Nachricht“ gehen nur an Tablets – bitte ein Tablet wählen.');
	if (action.kind === 'seite' && !action.page) throw new Error('Bitte die Seite wählen.');
	if (action.kind === 'nachricht' && !action.text) throw new Error('Bitte den Text der Nachricht eingeben.');
	const end = action.kind === 'start' || action.kind === 'nachricht' ? undefined : okTime(r.end) ? r.end : undefined;
	if (end && end === r.start) throw new Error('Beginn und Ende dürfen nicht gleich sein.');
	const rp = r.repeat ?? { kind: 'tage', days: [0, 1, 2, 3, 4, 5, 6] };
	let repeat: Rule['repeat'];
	if (rp.kind === 'monat') repeat = { kind: 'monat', nth: [1, 2, 3, 4, 5, -1].includes(Number(rp.nth)) ? Number(rp.nth) : 1, weekday: Math.max(0, Math.min(6, Number(rp.weekday) || 0)) };
	else if (rp.kind === 'intervall') {
		if (!DAY.test(rp.from)) throw new Error('Bitte ein Startdatum für „alle n Tage“ wählen.');
		repeat = { kind: 'intervall', every: Math.max(1, Math.min(365, Math.round(Number(rp.every) || 1))), from: rp.from };
	} else if (rp.kind === 'einmal') {
		if (!DAY.test(rp.date)) throw new Error('Bitte ein Datum wählen.');
		repeat = { kind: 'einmal', date: rp.date };
	} else {
		const days = [...new Set((rp.days ?? []).map(Number))].filter((d) => d >= 0 && d <= 6);
		if (!days.length) throw new Error('Bitte mindestens einen Wochentag wählen.');
		repeat = { kind: 'tage', days };
	}
	let billig: Rule['billig'];
	if (r.start === '@billig') {
		const b = r.billig;
		if (!b || !TIME.test(b.von) || !TIME.test(b.bis)) throw new Error('Bitte den Zeitraum für die günstigste Zeit angeben.');
		billig = { dauer: Math.max(15, Math.min(720, Math.round(Number(b.dauer) || 60))), von: b.von, bis: b.bis };
	}
	return {
		id: r.id || randomUUID(),
		name,
		enabled: r.enabled !== false,
		entities,
		action,
		start: r.start!,
		...(end && r.start !== '@billig' ? { end } : {}),
		...(billig ? { billig } : {}),
		repeat,
		urlaub: r.urlaub === 'pause' || r.urlaub === 'nur' ? r.urlaub : 'immer',
		zufall: Math.max(0, Math.min(60, Math.round(Number(r.zufall) || 0)))
	};
}

export function saveRule(input: Partial<Rule>) {
	const rule = cleanRule(input);
	const d = loadUhrwerk();
	const i = d.rules.findIndex((x) => x.id === rule.id);
	if (i >= 0) d.rules[i] = rule;
	else d.rules.push(rule);
	setSetting(KEY, d);
	return rule;
}
export function deleteRule(id: string) {
	const d = loadUhrwerk();
	setSetting(KEY, { ...d, rules: d.rules.filter((r) => r.id !== id) });
	const s = uhrwerkState();
	delete s[id];
	setSetting(STATE, s);
}
export function setEnabled(id: string, enabled: boolean) {
	const d = loadUhrwerk();
	setSetting(KEY, { ...d, rules: d.rules.map((r) => (r.id === id ? { ...r, enabled } : r)) });
}
export function setVacation(v: Vacation) {
	const d = loadUhrwerk();
	const day = (s?: string) => (s && DAY.test(s) ? s : undefined);
	setSetting(KEY, { ...d, urlaub: { on: !!v.on, from: day(v.from), to: day(v.to) } });
	log.info('uhrwerk', v.on ? `Urlaubsmodus an${v.from || v.to ? ` (${v.from ?? 'ab sofort'} – ${v.to ?? 'offen'})` : ''}` : 'Urlaubsmodus aus');
}

/** Einen Schritt in Home Assistant ausführen */
export async function runStep(rule: Rule, phase: 'start' | 'end') {
	const a = rule.action;
	for (const id of rule.entities) {
		if (isTablet(id)) {
			tabletStep(id.slice(7), a, phase);
			continue;
		}
		if (a.kind === 'seite' || a.kind === 'nachricht') continue; // nur für Tablets
		const dom = id.split('.')[0];
		const target = { entity_id: id };
		if (dom === 'scene' || dom === 'script') {
			if (phase === 'start') await ha.callService(dom, 'turn_on', {}, target);
			continue;
		}
		const on = (a.kind === 'aus') === (phase === 'end');
		if (on && dom === 'light' && a.kind === 'licht') await ha.callService('light', 'turn_on', { brightness_pct: a.brightness }, target);
		else await ha.callService('homeassistant', on ? 'turn_on' : 'turn_off', {}, target);
	}
}

/** Tablet-Schritt: Bildschirm, Helligkeit, Seite oder Nachricht */
function tabletStep(target: string, a: Rule['action'], phase: 'start' | 'end') {
	const devs = listDevices().filter((d) => d.status === 'active' && (target === 'alle' || d.id === target));
	for (const d of devs) {
		if (a.kind === 'seite') sendToDevice(d.id, { type: 'show', page: phase === 'start' ? a.page : d.config.page });
		else if (a.kind === 'nachricht') phase === 'start' && sendToDevice(d.id, { type: 'message', text: a.text, seconds: 30 });
		else if (a.kind === 'licht') sendToDevice(d.id, phase === 'start' ? { type: 'brightness', pct: a.brightness } : { type: 'brightness', pct: -1 });
		else if (a.kind === 'start') phase === 'start' && sendToDevice(d.id, { type: 'screen', on: true });
		else sendToDevice(d.id, { type: 'screen', on: (a.kind === 'aus') === (phase === 'end') });
	}
}

const g = globalThis as unknown as { __uhrwerkBusy?: boolean };

/** Vom Hintergrund-Job aufgerufen: fällige Schritte ausführen und merken */
export async function tickUhrwerk(now = new Date()) {
	if (g.__uhrwerkBusy) return;
	const data = loadUhrwerk();
	if (!data.rules.length) return;
	const done = uhrwerkState();
	const preise = data.rules.some((r) => r.enabled && r.start === '@billig') ? (await getSlots()).slots : [];
	const steps: Step[] = dueSteps({ ...data, ort: homeLocation(), preise }, now, done);
	if (!steps.length) return;
	if (ha.status !== 'verbunden') return; // später nachholen, solange das Zeitfenster läuft
	g.__uhrwerkBusy = true;
	try {
		for (const s of steps) {
			const st = (done[s.rule.id] ??= {});
			st[s.phase] = s.day; // vorher merken: lieber einmal verpasst als doppelt geschaltet
			try {
				await runStep(s.rule, s.phase);
				st.last = now.toISOString();
				delete st.error;
				log.info('uhrwerk', `„${s.rule.name}“ ${s.phase === 'start' ? 'gestartet' : 'beendet'}`);
			} catch (e) {
				st.error = (e as Error).message;
				log.warn('uhrwerk', `„${s.rule.name}“ fehlgeschlagen: ${(e as Error).message}`);
			}
		}
		setSetting(STATE, done);
	} finally {
		g.__uhrwerkBusy = false;
	}
}
