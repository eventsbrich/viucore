export type AkkuPunkt = { t: number; v: number | null }; // null = nicht erreichbar

const MIN = 60_000;
/** So lange nach dem Herausnehmen aus der Ladehülle bricht der Wert ein und sagt nichts über den Verbrauch */
const EINSCHWINGEN = 5 * MIN;
const MINDESTENS = 30 * MIN;
const FENSTER = 3 * 60 * MIN;

/**
 * Minuten bis 0 %, aus dem Trend der laufenden Nutzung. Der Akkuwert der Fühler springt um einige Prozent,
 * deshalb eine Ausgleichsgerade über Minutenwerte statt der Differenz zweier Messungen.
 * null = zu kurz in Betrieb oder kein klarer Rückgang.
 */
export function akkuRest(punkte: AkkuPunkt[], jetzt: number): number | null {
	// Beginn der Nutzung: nach mehr als 10 Minuten Pause oder nach dem Laden (Sprung um mindestens 10 %)
	let start = -1;
	let aus: number | null = null;
	let v: number | null = null;
	for (let i = 0; i < punkte.length; i++) {
		const p = punkte[i];
		if (p.v == null) {
			aus ??= p.t;
			continue;
		}
		if (start < 0 || (aus != null && p.t - aus > 10 * MIN) || (v != null && p.v - v >= 10)) start = i;
		aus = null;
		v = p.v;
	}
	if (start < 0 || aus != null) return null;
	const von = Math.max(punkte[start].t + EINSCHWINGEN, jetzt - FENSTER);
	if (jetzt - von < MINDESTENS) return null;
	const xs: number[] = [];
	const ys: number[] = [];
	for (let t = von, i = start; t <= jetzt; t += MIN) {
		while (i + 1 < punkte.length && punkte[i + 1].t <= t) i++;
		if (punkte[i].v != null) (xs.push((t - von) / MIN), ys.push(punkte[i].v!));
	}
	const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
	const my = ys.reduce((a, b) => a + b, 0) / ys.length;
	const steigung = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
	const dauer = xs[xs.length - 1];
	if (!(steigung * dauer <= -3)) return null; // weniger als 3 % Rückgang: Rauschen
	return Math.max(0, Math.round((my + steigung * (dauer - mx)) / -steigung));
}
