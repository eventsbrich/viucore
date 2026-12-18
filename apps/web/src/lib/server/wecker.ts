// Wecker je Familienmitglied: ViuCore hält die Wecker und lässt zur Zeit den Echo der Person klingeln
// (Weckton, Ansage oder Musik). Alexa-eigene Wecker lassen sich per Integration nicht löschen/ändern,
// deshalb liegen sie hier. Hintergrund-Job alle 30 s – nicht in der Dev-Instanz (sonst klingelt es doppelt).
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import { log } from './log';
import { announce, lautstaerke, play, sound } from './alexa';
import { getFamilie, weckerErledigt } from './familie';
import { dayKey, weckerAm, type Person, type Wecker } from '#lib/familie.ts';

const STATE = 'familie_wecker_state';
/** Wie lange nach der Weckzeit noch nachgeholt wird (z. B. nach Neustart oder HA-Aussetzer) */
const NACHHOLEN_MIN = 10;
const g = globalThis as unknown as { __weckerBusy?: boolean };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const gruss = (p: Person) => `Guten Morgen, ${p.name}! Zeit zum Aufstehen.`;

/** Einen Wecker jetzt auf dem Echo der Person abspielen */
export async function klingeln(w: Wecker, p: Person, probe = false) {
	if (!p.echo) throw new Error(`${p.name} hat keinen Echo zugeordnet`);
	if (w.laut) await lautstaerke(p.echo, w.laut).catch(() => {});
	if (w.art === 'ansage') return announce(p.echo, w.text || gruss(p));
	if (w.art === 'musik') return play(p.echo, w.text || 'Gute-Laune-Musik', w.quelle || 'Spotify', 'de');
	// Weckton dreimal (Probe: einmal), dazwischen kurz Pause
	const n = probe ? 1 : 3;
	for (let i = 0; i < n; i++) {
		await sound(p.echo, w.ton || 'amzn_sfx_rooster_crow_01', gruss(p));
		if (i < n - 1) await pause(6000);
	}
}

/** Fällige Wecker: heute dran, Weckzeit erreicht, höchstens NACHHOLEN_MIN Minuten her, noch nicht geklingelt */
export function faellig(ws: Wecker[], now: Date, done: Record<string, string>): Wecker[] {
	const min = now.getHours() * 60 + now.getMinutes();
	return ws.filter((w) => {
		if (!weckerAm(w, now)) return false;
		const [h, m] = w.zeit.split(':').map(Number);
		const diff = min - (h * 60 + m);
		return diff >= 0 && diff <= NACHHOLEN_MIN && done[w.id] !== `${dayKey(now)}T${w.zeit}`;
	});
}

export async function tickWecker(now = new Date()) {
	if (g.__weckerBusy) return;
	const f = getFamilie();
	if (!f.wecker?.length) return;
	const done = getSetting<Record<string, string>>(STATE, {});
	const due = faellig(f.wecker, now, done);
	if (!due.length || ha.status !== 'verbunden') return; // später nachholen, solange das Fenster läuft
	g.__weckerBusy = true;
	try {
		for (const w of due) {
			done[w.id] = `${dayKey(now)}T${w.zeit}`; // vorher merken: lieber einmal verpasst als dauernd geklingelt
			setSetting(STATE, done);
			const p = f.personen.find((x) => x.id === w.person);
			if (!p?.echo) continue;
			try {
				await klingeln(w, p);
				log.info('familie', `Wecker ${w.zeit} für ${p.name} auf ${p.echo}`);
			} catch (e) {
				log.warn('familie', `Wecker ${w.zeit} für ${p.name} fehlgeschlagen: ${(e as Error).message}`);
			}
			if (!w.tage.length) weckerErledigt(w.id);
		}
		// alte Vermerke von gelöschten Weckern aufräumen
		const ids = new Set(f.wecker.map((w) => w.id));
		for (const id of Object.keys(done)) if (!ids.has(id)) delete done[id];
		setSetting(STATE, done);
	} finally {
		g.__weckerBusy = false;
	}
}
