// Glutwerk: Temperaturwarnungen als Push aufs Handy – über die Home-Assistant-App (notify.mobile_app_…)
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import { log } from './log';
import { getLaufend } from './glutwerk';
import { WARN_LEER, pruefeTemperaturen, type GlutWarnung, type WarnMerker, type WarnMeldung } from '../glutwerk';

const KEY = 'glutwerk_warnung';
export const getWarnung = (): GlutWarnung => ({ ...WARN_LEER, ...getSetting<Partial<GlutWarnung>>(KEY, {}) });
let merker: WarnMerker = {};

/** Handys mit der Home-Assistant-App */
export async function handyListe(): Promise<{ id: string; name: string }[]> {
	if (ha.status !== 'verbunden') return [];
	try {
		const alle = await ha.command<Record<string, Record<string, unknown>>>({ type: 'get_services' });
		return Object.keys(alle.notify ?? {}).filter((k) => k.startsWith('mobile_app_')).sort().map((id) => ({ id, name: id.slice(11).replaceAll('_', ' ') }));
	} catch {
		return [];
	}
}

export function saveWarnung(roh: Partial<GlutWarnung>) {
	const entity = (v: unknown) => (/^(sensor|input_number|number)\.[a-z0-9_]+$/.test(String(v)) ? String(v) : '');
	const zahl = (v: unknown, min: number, max: number, def: number) => (v !== '' && v != null && Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v)))) : def);
	const w: GlutWarnung = {
		an: roh.an === true,
		handys: (Array.isArray(roh.handys) ? roh.handys : []).map(String).filter((h) => /^mobile_app_[a-z0-9_]+$/.test(h)).slice(0, 10),
		kammerA: entity(roh.kammerA),
		kammerB: entity(roh.kammerB),
		grad: zahl(roh.grad, 3, 80, WARN_LEER.grad),
		minuten: zahl(roh.minuten, 1, 60, WARN_LEER.minuten),
		kern: (Array.isArray(roh.kern) ? roh.kern : []).slice(0, 4).filter((k) => entity(k?.entity)).map((k, i) => ({ entity: entity(k.entity), name: String(k.name ?? '').trim().slice(0, 40) || `Fühler ${i + 1}`, ziel: zahl(k.ziel, 40, 110, 74) }))
	};
	if (w.an && !w.handys.length) throw new Error('Bitte mindestens ein Handy auswählen.');
	if (w.an && !w.kammerA && !w.kammerB && !w.kern.length) throw new Error('Bitte mindestens einen Temperaturfühler auswählen.');
	setSetting(KEY, w);
	merker = {};
}

async function sende(handys: string[], m: WarnMeldung) {
	const r = await Promise.allSettled(
		handys.map((h) => ha.callService('notify', h, { title: m.titel, message: m.text, data: { tag: 'glutwerk-' + m.key, channel: 'Glutwerk', importance: 'high', priority: 'high', ttl: 0, push: { 'interruption-level': 'time-sensitive' } } }))
	);
	const fehler = r.filter((x) => x.status === 'rejected');
	for (const f of fehler) log.warn('glutwerk', 'Meldung nicht zugestellt: ' + (f.reason as Error).message);
	return handys.length - fehler.length;
}
export async function testMeldung(handys: unknown) {
	const h = (Array.isArray(handys) ? handys : []).map(String).filter((x) => /^mobile_app_[a-z0-9_]+$/.test(x)).slice(0, 10);
	if (!h.length) throw new Error('Bitte mindestens ein Handy auswählen.');
	if ((await sende(h, { key: 'test', titel: 'Glutwerk: Testnachricht', text: 'So kommen Temperaturwarnungen an.' })) < h.length) throw new Error('Home Assistant konnte die Testnachricht nicht an alle Handys senden.');
}

/** Hintergrund-Job, alle 30 s. Der Testlauf zählt nicht: Es gilt immer der aktive Plan oder der manuelle Modus mit echten Messwerten. */
export async function tickGlutwarnung() {
	const w = getWarnung();
	if (!w.an || ha.status !== 'verbunden') return;
	const wert = (id: string) => {
		const s = ha.states.get(id)?.state;
		return s !== undefined && s !== '' && Number.isFinite(Number(s)) ? Number(s) : null;
	};
	const vorher = structuredClone(merker);
	for (const m of pruefeTemperaturen(getLaufend(), w, wert, Date.now(), merker)) {
		// an kein Handy zugestellt: beim nächsten Mal noch einmal versuchen
		if (!(await sende(w.handys, m))) {
			if (vorher[m.key]) merker[m.key] = vorher[m.key];
			else delete merker[m.key];
		}
	}
}
