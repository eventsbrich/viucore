// KI-Vorschläge für Glutwerk über eine KI-Aufgabe in Home Assistant (ai_task).
// Die KI nennt nur Minuten vor dem Servieren – die Uhrzeiten rechnet ViuCore selbst von der Zielzeit zurück.
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import { LEER, leseKiSchritte, pruefe, rueckwaerts, zielOk, type Glutwerk } from '../glutwerk';

export interface GlutKi {
	entity: string; // ai_task.* – leer = erste erreichbare
	grill: string;
	kammerA: string;
	kammerB: string;
}
const KEY = 'glutwerk_ki';
export const getGlutKi = (): GlutKi => ({ entity: '', grill: '', kammerA: 'Kammer 1', kammerB: 'Kammer 2', ...getSetting<Partial<GlutKi>>(KEY, {}) });
export const glutKiAufgaben = () =>
	[...ha.states.values()].filter((s) => s.entity_id.startsWith('ai_task.')).map((s) => ({ id: s.entity_id, name: String(s.attributes.friendly_name ?? s.entity_id), da: s.state !== 'unavailable' }));

export interface KiAnfrage extends GlutKi {
	wunsch: string;
	portionen: string;
	datum: string;
	zeit: string;
}
const anweisung = (a: KiAnfrage) => `Du planst einen Grilltag (BBQ) und schreibst auf Deutsch. Erstelle Rezept und Zeitplan.

Wunsch: ${a.wunsch}
Portionen: ${a.portionen || 'keine Angabe, sinnvoll wählen'}
Serviert wird am ${a.datum} um ${a.zeit} Uhr.
Grill: ${a.grill || 'Grill mit Deckel'}
Kammer 1 heißt „${a.kammerA}“, Kammer 2 heißt „${a.kammerB}“. Beide sind getrennt regelbar. Nutze Kammer 2 nur, wenn es sinnvoll ist.

Regeln für den Zeitplan:
- Eine Zeile je Schritt, genau in diesem Format: MINUTEN | ORT | SOLL | TEXT
- MINUTEN = ganze Zahl, wie viele Minuten VOR dem Servieren der Schritt beginnt. Servieren ist 0. Keine Uhrzeiten schreiben.
- ORT = 1 für Kammer 1, 2 für Kammer 2, sonst der Name des Ortes (Küche, Backofen, Kühlbox, Tisch).
- SOLL = Temperatur der Kammer in °C als Zahl oder Bereich (z. B. 120 oder 110-120), „aus“, wenn die Kammer ausgeht, sonst „-“.
- TEXT = kurze Anweisung mit höchstens 100 Zeichen, wo wichtig mit Kerntemperatur.
- Plane Vorheizen, Garen, Einwickeln, Ruhezeit, Aufschneiden und einen Zeitpuffer ein. Schalte benutzte Kammern am Ende aus.
- Arbeiten vom Vortag gehören in die Zubereitung, wenn sie mehr als 20 Stunden vor dem ersten Garschritt liegen.
Beachte sichere Kerntemperaturen (Geflügel mindestens 74 °C, Hackfleisch mindestens 70 °C) und halte Warmes über 60 °C.`;

export async function kiVorschlag(roh: Partial<KiAnfrage>): Promise<Glutwerk> {
	const txt = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
	const a: KiAnfrage = {
		wunsch: txt(roh.wunsch, 600), portionen: txt(roh.portionen, 40), datum: txt(roh.datum, 10), zeit: txt(roh.zeit, 5),
		grill: txt(roh.grill, 300), kammerA: txt(roh.kammerA, 30) || LEER.kammerA, kammerB: txt(roh.kammerB, 30) || LEER.kammerB, entity: txt(roh.entity, 80)
	};
	if (!a.wunsch) throw new Error('Bitte eintragen, was es geben soll.');
	if (!zielOk(a.datum, a.zeit)) throw new Error('Bitte Datum und Uhrzeit zum Servieren eintragen.');
	if (a.entity && !/^ai_task\.[a-z0-9_]+$/.test(a.entity)) throw new Error('Ungültige KI-Aufgabe');
	setSetting(KEY, { entity: a.entity, grill: a.grill, kammerA: a.kammerA, kammerB: a.kammerB } satisfies GlutKi);

	const alle = glutKiAufgaben();
	const ki = a.entity ? alle.find((x) => x.id === a.entity) : (alle.find((x) => x.da) ?? alle[0]);
	if (!ki) throw new Error('Keine KI-Aufgabe (ai_task) in Home Assistant gefunden');
	if (!ki.da) throw new Error('Die KI in Home Assistant ist gerade nicht erreichbar. Bitte dort die Integration prüfen.');

	const feld = (description: string, mehrzeilig = true) => ({ description, required: true, selector: { text: { multiline: mehrzeilig } } });
	const r = (await ha.callServiceResponse('ai_task', 'generate_data', {
		task_name: 'ViuCore Glutwerk',
		instructions: anweisung(a),
		entity_id: ki.id,
		structure: {
			name: feld('Kurzer Name des Plans, höchstens 5 Wörter', false),
			portionen: feld('Portionen, z. B. 10 Personen', false),
			zutaten: feld('Einkaufsliste: eine Zutat je Zeile mit Menge, ohne Aufzählungszeichen'),
			zubereitung: feld('Zubereitung: ein Absatz je Zeile, ohne Nummerierung'),
			schritte: feld('Zeitplan: je Zeile MINUTEN | ORT | SOLL | TEXT')
		}
	}, undefined, 180_000)) as { data?: Record<string, unknown> } | undefined;
	const d = r?.data;
	const mehr = (v: unknown) => (Array.isArray(v) ? v.join('\n') : String(v ?? '')).split('\n').map((z) => z.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean).join('\n');
	const schritte = d && typeof d === 'object' ? leseKiSchritte(Array.isArray(d.schritte) ? d.schritte.join('\n') : String(d.schritte ?? '')) : [];
	if (!d || schritte.length < 3) throw new Error('Die KI hat keinen brauchbaren Zeitplan geliefert. Bitte noch einmal versuchen.');
	return pruefe({
		id: '', name: String(d.name ?? '') || a.wunsch, portionen: a.portionen || String(d.portionen ?? ''), kammerA: a.kammerA, kammerB: a.kammerB,
		zutaten: mehr(d.zutaten), zubereitung: mehr(d.zubereitung), ...rueckwaerts(schritte, a.datum, a.zeit)
	});
}
