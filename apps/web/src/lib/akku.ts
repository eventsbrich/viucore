// Akku-Schonung für Wandtablets: das Ladegerät hängt an einer schaltbaren Steckdose (Home Assistant).
// Laden bis zur Obergrenze, dann aus; ab der Untergrenze wieder an. So bleibt der Akku z. B. zwischen 20 und 80 %
// und bläht sich im Dauerbetrieb nicht auf. Reine Logik – ausgeführt vom Hintergrund-Job.

export interface AkkuLage {
	battery: number; // −1 = unbekannt
	online: boolean;
	switchOn: boolean | null; // null = Steckdose unbekannt/nicht erreichbar
	min: number;
	max: number;
}

/** 'an' | 'aus' | null (nichts tun) */
export function akkuEntscheidung(l: AkkuLage): 'an' | 'aus' | null {
	if (l.switchOn === null) return null;
	// Sicherheit: Tablet offline oder Akkustand unbekannt → lieber laden, damit es nicht leer läuft
	if (!l.online || l.battery < 0) return l.switchOn ? null : 'an';
	if (l.battery <= l.min && !l.switchOn) return 'an';
	if (l.battery >= l.max && l.switchOn) return 'aus';
	return null;
}

export const akkuGrenzen = (min: unknown, max: unknown) => {
	const num = (v: unknown) => (v === '' || v === null || v === undefined ? NaN : Math.round(Number(v)));
	let lo = num(min);
	let hi = num(max);
	if (!Number.isFinite(lo)) lo = 20;
	if (!Number.isFinite(hi)) hi = 80;
	lo = Math.max(5, Math.min(90, lo));
	hi = Math.max(lo + 10, Math.min(100, hi));
	return { min: lo, max: hi };
};
