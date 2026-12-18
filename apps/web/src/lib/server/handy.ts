// Handy-Version einer Seite: Widgets in Lesereihenfolge untereinander, kleine Kacheln zu zweit nebeneinander.
// Ergebnis ist eine eigene Seite (hochkant, scrollt bei Bedarf) – danach im Editor frei anpassbar.
import type { PageLayout, WidgetInstance } from '#lib/types.ts';

const RAND = 12;
const LUECKE = 10;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(v)));

export function handyLayout(quelle: PageLayout, ziel: { w: number; h: number }): PageLayout {
	const breite = ziel.w - 2 * RAND;
	const halb = Math.floor((breite - LUECKE) / 2);
	// Lesereihenfolge: Zeilen (grob nach y), darin von links nach rechts
	const zeile = Math.max(40, quelle.canvas.h / 20);
	const sortiert = [...quelle.widgets].sort((a, b) => Math.round(a.y / zeile) - Math.round(b.y / zeile) || a.x - b.x);

	const neu: WidgetInstance[] = [];
	let y = RAND;
	let offen: { y: number; h: number } | null = null; // linke Hälfte belegt, rechte frei
	const zeileSchliessen = () => {
		if (offen) {
			y = offen.y + offen.h + LUECKE;
			offen = null;
		}
	};
	for (const w of sortiert) {
		// nur wirklich kleine Kacheln (Schalter, Szenen) paarweise – alles mit Text/Bedienleiste über die ganze Breite
		const klein = w.w <= quelle.canvas.w * 0.18;
		const id = crypto.randomUUID().slice(0, 8);
		if (klein) {
			const h = clamp((w.h * halb) / w.w, 80, 360);
			if (offen) {
				neu.push({ ...w, id, x: RAND + halb + LUECKE, y: offen.y, w: halb, h });
				offen.h = Math.max(offen.h, h);
				zeileSchliessen();
			} else {
				neu.push({ ...w, id, x: RAND, y, w: halb, h });
				offen = { y, h };
			}
		} else {
			zeileSchliessen();
			// Höhe nahe am Original: breite Widgets nur mäßig flacher (Inhalt bleibt lesbar), schmale nicht höher
			const h = clamp(w.h * Math.max(0.75, Math.min(1, breite / w.w)), 90, 640);
			neu.push({ ...w, id, x: RAND, y, w: breite, h });
			y += h + LUECKE;
		}
	}
	zeileSchliessen();
	return {
		...quelle,
		canvas: { w: ziel.w, h: Math.max(ziel.h, y - LUECKE + RAND) },
		widgets: neu
	};
}
