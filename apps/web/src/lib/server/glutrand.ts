// Glutwerk: Ist eine Kammer zu heiß, blinkt auf den Tablets der Rand rot
import { sendToDevice, tabletsMitWidget } from './devices';
import { getKammern, messwert } from './glutkammern';
import { getLaufend, pruefeWarten } from './glutwerk';
import { sollText, zuHeiss, type GlutAlarm } from '../glutwerk';

const an = { a: false, b: false };
let war = false;
let testBis = 0;
const melde = (alarm: GlutAlarm) => tabletsMitWidget((t) => t.startsWith('glut')).forEach((d) => sendToDevice(d.id, { type: 'glutalarm', alarm }));

/** Alle 10 s: Warten auf die Solltemperatur und Alarm. Läuft er, wird er jedes Mal neu gemeldet – so sehen ihn auch neu verbundene Tablets. */
export function tickGlut() {
	pruefeWarten();
	const k = getKammern();
	const plan = getLaufend();
	const kammern: GlutAlarm['kammern'] = [];
	for (const ort of k.anzahl === 1 ? (['a'] as const) : (['a', 'b'] as const)) {
		const ist = k.rand ? messwert(ort === 'a' ? k.sensorA : k.sensorB) : null;
		// einmal ausgelöst bleibt es an, bis die Kammer wieder im Sollbereich ist
		const soll = zuHeiss(plan, ort, ist, an[ort] ? 0 : k.randGrad, Date.now());
		an[ort] = !!soll;
		if (soll) kammern.push({ name: ort === 'a' ? k.kammerA : k.kammerB, ist: Math.round(ist!), soll: sollText(soll) });
	}
	if (Date.now() < testBis && !kammern.length) return;
	if (kammern.length || war) melde({ kammern, sekunden: 35 });
	war = kammern.length > 0;
}
/** Probe aus der Verwaltung: zehn Sekunden blinken */
export function randTest(): number {
	testBis = Date.now() + 10_000;
	melde({ kammern: [{ name: getKammern().kammerA, ist: 180, soll: '140–160 °C' }], sekunden: 10, test: true });
	return tabletsMitWidget((t) => t.startsWith('glut')).length;
}
