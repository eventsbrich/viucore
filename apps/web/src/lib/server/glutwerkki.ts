// KI-Vorschläge für Glutwerk über eine KI-Aufgabe in Home Assistant (ai_task).
// Die KI nennt nur Schritte mit Dauer – die Uhrzeiten rechnet ViuCore selbst von der Zielzeit zurück.
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import { getKammern } from './glutkammern';
import { leseKiSchritte, pruefe, rueckwaerts, zielOk, type GlutKammern, type Glutwerk } from '../glutwerk';

export interface GlutKi {
	entity: string; // ai_task.* – leer = erste erreichbare
	grill: string;
}
const KEY = 'glutwerk_ki';
export const getGlutKi = (): GlutKi => ({ entity: '', grill: '', ...getSetting<Partial<GlutKi>>(KEY, {}) });
export const glutKiAufgaben = () =>
	[...ha.states.values()].filter((s) => s.entity_id.startsWith('ai_task.')).map((s) => ({ id: s.entity_id, name: String(s.attributes.friendly_name ?? s.entity_id), da: s.state !== 'unavailable' }));

export interface KiAnfrage extends GlutKi {
	wunsch: string;
	portionen: string;
	datum: string;
	zeit: string;
}
const rahmen = (a: KiAnfrage & GlutKammern) => `Du planst einen Grilltag (BBQ) und schreibst auf Deutsch. Antworte knapp.

Wunsch: ${a.wunsch}
Portionen: ${a.portionen || 'keine Angabe, sinnvoll wählen'}
Serviert wird am ${a.datum} um ${a.zeit} Uhr.
Grill: ${a.grill || 'Grill mit Deckel'}
${a.anzahl === 1 ? `Der Grill hat nur eine Kammer, sie heißt „${a.kammerA}“ (Kammer 1). Kammer 2 gibt es nicht.` : `Kammer 1 heißt „${a.kammerA}“, Kammer 2 heißt „${a.kammerB}“. Beide sind getrennt regelbar. Nutze Kammer 2 nur, wenn es sinnvoll ist.`}
Beachte sichere Kerntemperaturen (Geflügel mindestens 74 °C, Hackfleisch mindestens 70 °C) und halte Warmes über 60 °C. Verwende genau das gewünschte Fleischstück (z. B. Pollo fino = ausgelöste Hähnchenoberkeule, keine Brust).`;
const zeitplan = `Nenne nur die Arbeitsschritte, noch kein Rezept. Regeln:
- Eine Zeile je Schritt, genau in diesem Format: GERICHT | ORT | SOLL | DAUER | TEXT
- Je Gericht 3 bis 5 Schritte in zeitlicher Reihenfolge. Der letzte Schritt jedes Gerichts endet beim Servieren. Beilagen höchstens 1 Schritt.
- GERICHT = kurzer Name, bei allen Schritten des Gerichts gleich geschrieben.
- ORT = 1 für Kammer 1, 2 für Kammer 2, sonst der Name des Ortes (Küche, Backofen, Kühlschrank, Kühlbox).
- SOLL = Temperatur der Kammer in °C als Zahl oder Bereich (z. B. 120 oder 110-120), sonst „-“. Gerichte, die gleichzeitig in einer Kammer liegen, brauchen dieselbe Temperatur.
- DAUER = übliche Dauer des Schritts in Minuten, ganze Zahl, bis der nächste Schritt des Gerichts beginnt.
- TEXT = kurze Anweisung mit höchstens 80 Zeichen, wo wichtig mit Kerntemperatur.
- Marinieren, Garen, Einwickeln, Ruhen und Aufschneiden mitplanen. Vorheizen, Ausschalten, Servieren und Uhrzeiten weglassen, das ergänzt die Software. Nichts nachrechnen.`;
const rezept = (plan: string) => `Der Zeitplan steht fest (Gericht | Ort | Temperatur | Dauer in Minuten | Schritt):
${plan}

Schreibe dazu nur das Rezept, passend zu diesem Zeitplan. Höchstens 18 Zutaten und 8 kurze Absätze Zubereitung. Mengen müssen für die genannten Portionen reichen (Grillfleisch etwa 250 g roh je Person, Fleisch mit Knochen mehr). Zeiten und Orte nicht anders angeben als im Zeitplan.`;

export async function kiVorschlag(roh: Partial<KiAnfrage>): Promise<Glutwerk> {
	const txt = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
	const a: KiAnfrage & GlutKammern = {
		...getKammern(),
		wunsch: txt(roh.wunsch, 600), portionen: txt(roh.portionen, 40), datum: txt(roh.datum, 10), zeit: txt(roh.zeit, 5),
		grill: txt(roh.grill, 300), entity: txt(roh.entity, 80)
	};
	if (!a.wunsch) throw new Error('Bitte eintragen, was es geben soll.');
	if (!zielOk(a.datum, a.zeit)) throw new Error('Bitte Datum und Uhrzeit zum Servieren eintragen.');
	if (a.entity && !/^ai_task\.[a-z0-9_]+$/.test(a.entity)) throw new Error('Ungültige KI-Aufgabe');
	setSetting(KEY, { entity: a.entity, grill: a.grill } satisfies GlutKi);

	const alle = glutKiAufgaben();
	const ki = a.entity ? alle.find((x) => x.id === a.entity) : (alle.find((x) => x.da) ?? alle[0]);
	if (!ki) throw new Error('Keine KI-Aufgabe (ai_task) in Home Assistant gefunden');
	if (!ki.da) throw new Error('Die KI in Home Assistant ist gerade nicht erreichbar. Bitte dort die Integration prüfen.');

	const feld = (description: string, mehrzeilig = true) => ({ description, required: true, selector: { text: { multiline: mehrzeilig } } });
	// Home Assistant begrenzt die Länge einer Antwort (Claude ab Werk 3000 Token, Nachdenken zählt mit).
	// Deshalb zwei kurze Anfragen – und bei einem Abbruch wegen der Länge genau ein kürzerer Versuch.
	const frage = async (instructions: string, structure: Record<string, unknown>) => {
		const los = async (zusatz = '') => {
			const r = (await ha.callServiceResponse('ai_task', 'generate_data', { task_name: 'ViuCore Glutwerk', instructions: instructions + zusatz, entity_id: ki.id, structure }, undefined, 90_000)) as { data?: unknown } | undefined;
			return (r?.data && typeof r.data === 'object' ? r.data : {}) as Record<string, unknown>;
		};
		const zuLang = (e: unknown) => /token limit|max_tokens|max tokens/i.test((e as Error)?.message ?? '');
		try {
			return await los();
		} catch (e) {
			if (!zuLang(e)) throw e;
		}
		try {
			return await los('\n\nWichtig: Antworte so kurz wie möglich, ohne lange zu überlegen. Höchstens halb so viele Einträge wie oben erlaubt.');
		} catch (e) {
			throw zuLang(e) ? new Error('Die Antwort der KI war zu lang. Bitte in Home Assistant bei der KI-Aufgabe die maximale Zahl der Antwort-Token erhöhen (z. B. 8000).') : e;
		}
	};
	const zeilen = (v: unknown) => (Array.isArray(v) ? v.join('\n') : String(v ?? ''));
	const holePlan = (zusatz = '') =>
		frage(`${rahmen(a)}\n\n${zeitplan}${zusatz}`, {
			name: feld('Kurzer Name des Plans, höchstens 5 Wörter', false),
			portionen: feld('Portionen, z. B. 10 Personen', false),
			schritte: feld('Schritte: je Zeile GERICHT | ORT | SOLL | DAUER | TEXT')
		});
	let plan = await holePlan();
	const lese = (v: unknown) => leseKiSchritte(a.anzahl === 1 ? zeilen(v).replace(/^([^|\n]*\|\s*)(?:kammer\s*)?2(\s*\|)/gim, (_, vorn, hinten) => vorn + '1' + hinten) : zeilen(v));
	let schritte = lese(plan.schritte);
	if (schritte.length < 3) {
		// Die KI hält sich gelegentlich nicht an das Format: einmal nachfragen
		plan = await holePlan('\n\nWichtig: Jede Zeile braucht genau fünf Teile, getrennt durch „|“. Jeder Schritt steht in einer eigenen Zeile.');
		schritte = lese(plan.schritte);
	}
	if (schritte.length < 3) throw new Error('Die KI hat keinen brauchbaren Zeitplan geliefert. Bitte noch einmal versuchen.');
	const d = {
		...plan,
		...(await frage(`${rahmen(a)}\n\n${rezept(zeilen(plan.schritte).slice(0, 4000))}`, {
			zutaten: feld('Einkaufsliste: eine Zutat je Zeile mit Menge, ohne Aufzählungszeichen'),
			zubereitung: feld('Zubereitung: ein Absatz je Zeile, ohne Nummerierung')
		}))
	} as Record<string, unknown>;
	const mehr = (v: unknown) => zeilen(v).split('\n').map((z) => z.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean).join('\n');
	return pruefe({
		id: '', name: String(d.name ?? '') || a.wunsch, portionen: a.portionen || String(d.portionen ?? ''), kammerA: a.kammerA, kammerB: a.kammerB,
		zutaten: mehr(d.zutaten), zubereitung: mehr(d.zubereitung), ...rueckwaerts(schritte, a.datum, a.zeit)
	});
}
