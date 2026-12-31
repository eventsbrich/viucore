// Gasflasche: Verbrauch und Reichweite aus dem Verlauf des Füllstands (Waagen melden ganze Prozent)
export type GasPunkt = { t: number; v: number };
export type GasSprung = { t: number; von: number; auf: number };
export type GasRest = { stunden: number; art: 'jetzt' | 'schnitt' };
export type GasAuswertung = { verbraucht: number; heute: number; spruenge: GasSprung[]; rest: GasRest | null };

const STD = 3600_000;
/** Ab diesem Anstieg gilt die Flasche als getauscht/gefüllt, darunter ist es das Zittern der Waage */
const SPRUNG = 5;

/**
 * Verbrauch in Prozentpunkten. Gezählt wird nur ein neuer Tiefststand, damit ein Wert, der zwischen zwei Prozenten
 * pendelt, keinen Verbrauch vortäuscht. `mitternacht` = Beginn des heutigen Tages.
 */
export function gasAuswerten(punkte: GasPunkt[], jetzt: number, mitternacht: number): GasAuswertung {
	let tief: number | null = null;
	let verbraucht = 0;
	let heute = 0;
	const spruenge: GasSprung[] = [];
	let stufen: GasPunkt[] = []; // Tiefststände seit dem letzten Sprung
	for (const p of punkte) {
		if (tief == null) {
			tief = p.v;
		} else if (p.v < tief) {
			verbraucht += tief - p.v;
			if (p.t >= mitternacht) heute += tief - p.v;
			tief = p.v;
			stufen.push(p);
		} else if (p.v - tief >= SPRUNG) {
			spruenge.push({ t: p.t, von: tief, auf: p.v });
			tief = p.v;
			stufen = [];
		}
	}
	return { verbraucht, heute, spruenge, rest: tief == null ? null : reichweite(stufen, tief, jetzt) };
}

function reichweite(stufen: GasPunkt[], stand: number, jetzt: number): GasRest | null {
	const rechnen = (s: GasPunkt[], art: GasRest['art']): GasRest | null => {
		const a = s[0];
		const b = s[s.length - 1];
		const dauer = b.t - a.t;
		if (s.length < 3 || dauer <= 0) return null;
		const jeStd = (a.v - b.v) / (dauer / STD);
		// seit der letzten Stufe schon verstrichene Zeit abziehen, höchstens bis zur nächsten fälligen Stufe
		const seither = Math.min((jetzt - b.t) / STD, 1 / jeStd);
		return { stunden: Math.max(0, stand / jeStd - seither), art };
	};
	// gerade in Betrieb: mindestens 3 Stufen in 6 Stunden und die letzte ist nicht überfällig
	const frisch = stufen.filter((s) => s.t > jetzt - 6 * STD);
	if (frisch.length >= 3) {
		const abstand = (frisch[frisch.length - 1].t - frisch[0].t) / (frisch.length - 1);
		if (jetzt - frisch[frisch.length - 1].t <= Math.max(abstand * 2, STD / 2)) return rechnen(frisch, 'jetzt');
	}
	// sonst der Durchschnitt, wenn er über mindestens 3 Tage reicht
	if (stufen.length >= 3 && jetzt - stufen[0].t >= 72 * STD) {
		const verbrauch = stufen[0].v - stand;
		return verbrauch > 0 ? { stunden: stand / (verbrauch / ((jetzt - stufen[0].t) / STD)), art: 'schnitt' } : null;
	}
	return null;
}
