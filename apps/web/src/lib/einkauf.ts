// Einkaufszettel: gemeinsame Regeln für Server, Widget und Offline-Seite der App.
// Jeder Eintrag trägt die Zeit seiner letzten Änderung; beim Abgleich gewinnt die jüngere Fassung.
export interface EinkaufItem {
	id: string;
	text: string;
	ok: boolean;
	weg: boolean; // gelöscht – bleibt eine Weile stehen, damit Handys ihn beim Abgleich nicht zurückbringen
	ts: number;
}
export const MAX_ITEMS = 300;
const BEHALTEN = 30 * 86400_000;

/** Eingaben prüfen; Zeiten aus der Zukunft (falsch gestellte Uhr) auf jetzt begrenzen */
export function pruefeItems(roh: unknown, jetzt = Date.now()): EinkaufItem[] {
	if (!Array.isArray(roh)) return [];
	const out: EinkaufItem[] = [];
	for (const r of roh.slice(0, MAX_ITEMS)) {
		const id = String(r?.id ?? '');
		const text = String(r?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
		const ts = Number(r?.ts);
		if (!/^[A-Za-z0-9-]{4,40}$/.test(id) || !text || !Number.isFinite(ts)) continue;
		out.push({ id, text, ok: !!r.ok, weg: !!r.weg, ts: Math.min(ts, jetzt) });
	}
	return out;
}
/** Zwei Stände zusammenführen: Reihenfolge von a, Neues aus b hinten dran */
export function abgleich(a: EinkaufItem[], b: EinkaufItem[], jetzt = Date.now()): EinkaufItem[] {
	const m = new Map(a.map((i) => [i.id, i]));
	for (const i of b) {
		const alt = m.get(i.id);
		if (!alt || i.ts > alt.ts) m.set(i.id, i);
	}
	const alle = [...m.values()].filter((i) => !i.weg || jetzt - i.ts < BEHALTEN);
	if (alle.length <= MAX_ITEMS) return alle;
	// zu viele: zuerst Gelöschtes vergessen, dann die neuesten Einträge weglassen
	return [...alle.filter((i) => !i.weg), ...alle.filter((i) => i.weg).sort((x, y) => y.ts - x.ts)].slice(0, MAX_ITEMS);
}
