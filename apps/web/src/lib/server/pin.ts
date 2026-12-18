// PIN-Schutz für sicherheitsrelevante Geräte (M12): Schlösser, Tore, Alarmanlagen usw. lassen sich nur mit PIN schalten.
// Geprüft wird auf dem Server in /api/call – egal, welches Widget schaltet. Nach richtiger PIN bleibt das Gerät bzw.
// die Sitzung 60 Sekunden frei (z. B. Tor öffnen und gleich wieder stoppen).
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { getSetting, setSetting, deleteSetting } from './db.ts';
import { erfolg, fehlschlag, wartezeit } from './bremse.ts';
import { ha } from './ha.ts';

export interface PinSchutz {
	/** einzeln ausgewählte Entitäten */
	entitaeten: string[];
	/** alle Schlösser und Alarmanlagen automatisch */
	alleSchloesser: boolean;
}
const KEY = 'pin_schutz';
const SECRET = 'secret.schalt_pin';
const FREI_MS = 60_000;
const frei = new Map<string, number>();

export const pinSchutz = (): PinSchutz => ({ entitaeten: [], alleSchloesser: true, ...getSetting<Partial<PinSchutz>>(KEY, {}) });
export const pinGesetzt = () => !!getSetting(SECRET, '');

export function pinSpeichern(pin: string | null, schutz: PinSchutz) {
	if (pin !== null) {
		if (!/^\d{4,8}$/.test(pin)) throw new Error('Die PIN muss aus 4 bis 8 Ziffern bestehen.');
		const salt = randomBytes(16);
		setSetting(SECRET, `scrypt$${salt.toString('hex')}$${scryptSync(pin, salt, 32).toString('hex')}`);
	}
	const ok = schutz.entitaeten.map((e) => e.trim().toLowerCase()).filter((e) => /^[a-z_]+\.[a-z0-9_]+$/.test(e));
	setSetting(KEY, { entitaeten: [...new Set(ok)], alleSchloesser: schutz.alleSchloesser } satisfies PinSchutz);
}

export function pinEntfernen() {
	deleteSetting(SECRET);
	frei.clear();
}

/** Braucht eine dieser Entitäten die PIN? */
export function brauchtPin(ids: string[]): boolean {
	if (!pinGesetzt()) return false;
	const s = pinSchutz();
	const liste = new Set(s.entitaeten);
	return ids.some((id) => liste.has(id) || (s.alleSchloesser && /^(lock|alarm_control_panel)\./.test(id)));
}

function stimmt(pin: string): boolean {
	const [algo, salt, hash] = String(getSetting(SECRET, '')).split('$');
	if (algo !== 'scrypt' || !salt || !hash) return false;
	const soll = Buffer.from(hash, 'hex');
	return timingSafeEqual(scryptSync(pin, Buffer.from(salt, 'hex'), soll.length), soll);
}

/** Ergebnis der Prüfung für einen Aufrufer (Tablet-ID oder Benutzer-ID) */
export function pinPruefen(wer: string, pin: string | undefined): 'ok' | 'fehlt' | 'falsch' | { warten: number } {
	const jetzt = Date.now();
	if ((frei.get(wer) ?? 0) > jetzt) return 'ok';
	const w = wartezeit('pin:' + wer);
	if (w) return { warten: w };
	if (!pin) return 'fehlt';
	if (!stimmt(pin)) {
		fehlschlag('pin:' + wer);
		return 'falsch';
	}
	erfolg('pin:' + wer);
	frei.set(wer, jetzt + FREI_MS);
	return 'ok';
}

/** Vorschläge für die Verwaltung: Schlösser, Alarmanlagen, Tore/Türen/Garagen */
export function pinVorschlaege(): { id: string; name: string }[] {
	return [...ha.states.values()]
		.filter((s) => {
			const [domain] = s.entity_id.split('.');
			const dc = String(s.attributes?.device_class ?? '');
			const name = `${s.entity_id} ${s.attributes?.friendly_name ?? ''}`;
			return domain === 'lock' || domain === 'alarm_control_panel' || (domain === 'cover' && (/garage|gate|door/.test(dc) || /garage|tor\b|tür|door|gate/i.test(name))) || ((domain === 'switch' || domain === 'button') && /garage|tor\b|tür|türöffner|door|gate|alarm/i.test(name));
		})
		.map((s) => ({ id: s.entity_id, name: String(s.attributes?.friendly_name ?? s.entity_id) }))
		.sort((a, b) => a.id.localeCompare(b.id));
}
