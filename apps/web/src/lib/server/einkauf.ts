import { randomUUID } from 'node:crypto';
import { getSetting, setSetting } from './db';
import { MAX_ITEMS, abgleich, pruefeItems, type EinkaufItem } from '../einkauf';

const KEY = 'einkaufszettel';
export const getEinkauf = () => getSetting<EinkaufItem[]>(KEY, []);
export function mergeEinkauf(roh: unknown): EinkaufItem[] {
	const neu = abgleich(getEinkauf(), pruefeItems(roh));
	setSetting(KEY, neu);
	return neu;
}
/** Zeilen anhängen; was schon offen auf dem Zettel steht, kommt nicht doppelt. Ergebnis: Anzahl neuer Einträge */
export function einkaufAnhaengen(zeilen: string[]): number {
	const alt = getEinkauf();
	const offen = new Set(alt.filter((i) => !i.weg && !i.ok).map((i) => i.text.toLowerCase()));
	const neu: EinkaufItem[] = [];
	for (const z of zeilen) {
		const text = z.replace(/\s+/g, ' ').trim().slice(0, 160);
		if (!text || offen.has(text.toLowerCase())) continue;
		offen.add(text.toLowerCase());
		neu.push({ id: randomUUID(), text, ok: false, weg: false, ts: Date.now() });
	}
	if (alt.filter((i) => !i.weg).length + neu.length > MAX_ITEMS) throw new Error('Der Einkaufszettel ist voll. Bitte zuerst Erledigtes entfernen.');
	setSetting(KEY, abgleich(alt, neu));
	return neu.length;
}
