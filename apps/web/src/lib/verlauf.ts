export type LueckenPunkt = { t: number; v: number | null };

/** So kurze Aussetzer eines Sensors überbrückt die Linie */
const AUSSETZER = 3 * 60_000;

/** Fasst Messwerte je Zeitfenster zum Mittel zusammen; längere Ausfälle bleiben als ein Punkt mit v = null erhalten */
export function verdichte(roh: LueckenPunkt[], schritt: number): LueckenPunkt[] {
	const out: LueckenPunkt[] = [];
	let fenster: { nr: number; t: number; v: number; n: number } | null = null;
	const ablegen = () => {
		if (fenster) out.push({ t: fenster.t / fenster.n, v: fenster.v / fenster.n });
		fenster = null;
	};
	let aus: number | null = null;
	for (const p of roh) {
		if (p.v == null) {
			aus ??= p.t;
			continue;
		}
		if (aus != null && p.t - aus >= AUSSETZER) {
			ablegen();
			if (out.length) out.push({ t: aus, v: null });
		}
		aus = null;
		const nr = Math.floor(p.t / schritt);
		if (fenster && fenster.nr !== nr) ablegen();
		fenster ??= { nr, t: 0, v: 0, n: 0 };
		fenster.t += p.t;
		fenster.v += p.v;
		fenster.n++;
	}
	ablegen();
	if (aus != null && out.length) out.push({ t: aus, v: null });
	return out;
}
