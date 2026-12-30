// Glutwerk: Name und Anzahl der Grillkammern – eine Stelle für alle Pläne, Widgets, Warnungen und die KI
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import { db } from './db';
import { FUEHLER_MAX, KERN_MAX, KERN_MIN, KERN_SPANNE_MAX, LEER, SPANNE, SPANNE_MAX, type Glutwerk, type GlutKammern, type Kernfuehler } from '../glutwerk';

const KEY = 'glutwerk_kammern';
/** Solange noch kein Fühler gewählt ist: den aus den Handywarnungen oder von einer Glutwerk-Kachel nehmen */
function sensorSuche(ort: 'a' | 'b'): string {
	const feld = ort === 'a' ? 'kammerA' : 'kammerB';
	const w = getSetting<Record<string, string>>('glutwerk_warnung', {})[feld];
	if (w) return w;
	for (const { layout } of db.prepare("SELECT layout FROM pages WHERE layout LIKE '%\"glut%'").all() as { layout: string }[])
		for (const x of (JSON.parse(layout) as { widgets: { type: string; props: Record<string, unknown> }[] }).widgets) {
			const e = x.type === 'glutkammer' ? (x.props.kammer ?? 'a') === ort && x.props.entity : x.type.startsWith('glut') && x.props[feld + 'Entity'];
			if (typeof e === 'string' && e) return e;
		}
	return '';
}
/** Bis 0.153 galt ein Sollbereich für beide Kammern */
const alteSpanne = () => getSetting<number>('glutwerk_spanne', SPANNE);
const mitSensor = (k: Partial<GlutKammern> & Pick<GlutKammern, 'anzahl' | 'kammerA' | 'kammerB'>): GlutKammern => ({ rand: true, randGrad: 5, ...k, spanneA: k.spanneA ?? alteSpanne(), spanneB: k.spanneB ?? alteSpanne(), fuehler: k.fuehler ?? [], sensorA: k.sensorA ?? sensorSuche('a'), sensorB: k.sensorB ?? sensorSuche('b') });
export function getKammern(): GlutKammern {
	const da = getSetting<GlutKammern | null>(KEY, null);
	if (da) return mitSensor(da);
	// Umstieg: Früher hatte jeder Plan eigene Namen. Einmalig die des aktiven Plans übernehmen, sonst die aus dem KI-Plan.
	const s = getSetting<{ aktiv?: string; plaene?: Glutwerk[] }>('glutwerk', {});
	const alt = s.plaene?.find((p) => p.id === s.aktiv) ?? getSetting<Partial<Glutwerk>>('glutwerk_ki', {});
	// Kernfühler standen früher nur bei den Handywarnungen
	const kern = getSetting<{ kern?: { entity: string; name: string; ziel: number }[] }>('glutwerk_warnung', {}).kern ?? [];
	const fuehler = kern.slice(0, FUEHLER_MAX).map((k): Kernfuehler => ({ ort: 'a', name: k.name, typ: 'kabel', entity: k.entity, ziel: k.ziel }));
	const neu: Omit<GlutKammern, 'sensorA' | 'sensorB' | 'rand' | 'randGrad' | 'spanneA' | 'spanneB'> = { anzahl: 2, kammerA: alt.kammerA || LEER.kammerA, kammerB: alt.kammerB || LEER.kammerB, fuehler };
	setSetting(KEY, neu);
	return mitSensor(neu);
}
const zielOk = (n: number) => n === 0 || (n >= KERN_MIN && n <= KERN_MAX);
const ZIEL_FEHLER = `Die Zieltemperatur eines Kernfühlers muss zwischen ${KERN_MIN} und ${KERN_MAX} °C liegen.`;
/** Zieltemperatur eines Kernfühlers vom Tablet aus setzen; 0 = ohne Ziel. Der Fühler wird über seinen Sensor gefunden. */
export function setzeZiel(entity: unknown, ziel: unknown) {
	if (typeof ziel !== 'number' || !zielOk(Math.round(ziel))) throw new Error(ZIEL_FEHLER);
	const k = getKammern();
	if (!entity || !getFuehler().some((f) => f.entity === entity)) throw new Error('Diesen Kernfühler gibt es nicht mehr.');
	setSetting(KEY, { ...k, fuehler: k.fuehler.map((f) => (f.entity === entity ? { ...f, ziel: Math.round(ziel) } : f)) });
}
/** Sollbereich (± °C) einer Kammer ('a', 'b') oder eines Kernfühlers (über seinen Sensor) vom Tablet aus setzen */
export function setzeSpanne(wo: unknown, n: unknown) {
	const kammer = wo === 'a' || wo === 'b';
	const max = kammer ? SPANNE_MAX : KERN_SPANNE_MAX;
	if (typeof n !== 'number' || !(n >= 0 && n <= max)) throw new Error(`Bitte 0 bis ${max} °C eintragen.`);
	const k = getKammern(), v = Math.round(n);
	if (kammer) return setSetting(KEY, { ...k, [wo === 'a' ? 'spanneA' : 'spanneB']: v });
	if (!wo || !getFuehler().some((f) => f.entity === wo)) throw new Error('Diesen Kernfühler gibt es nicht mehr.');
	setSetting(KEY, { ...k, fuehler: k.fuehler.map((f) => (f.entity === wo ? { ...f, spanne: v } : f)) });
}
const klemme = (v: unknown, max: number, def: number) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Math.min(max, Math.max(0, Math.round(Number(v)))) : def);
export function saveKammern(roh: Partial<GlutKammern>) {
	const alt = getKammern();
	const txt = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 30);
	const anzahl = roh.anzahl === 1 ? 1 : 2;
	const kammerA = txt(roh.kammerA);
	const kammerB = anzahl === 1 ? alt.kammerB : txt(roh.kammerB); // bleibt gemerkt, falls die zweite Kammer zurückkommt
	if (!kammerA || !kammerB) throw new Error('Bitte jeder Kammer einen Namen geben.');
	if (anzahl === 2 && kammerA.toLowerCase() === kammerB.toLowerCase()) throw new Error('Die Kammern brauchen verschiedene Namen.');
	const sensor = (v: unknown) => (/^(sensor|input_number|number)\.[a-z0-9_]+$/.test(String(v)) ? String(v) : '');
	const liste = Array.isArray(roh.fuehler) ? roh.fuehler : [];
	const fuehler = (['a', 'b'] as const).flatMap((ort) =>
		liste.filter((f) => f?.ort === ort).slice(0, FUEHLER_MAX).map((f, i): Kernfuehler => {
			const ziel = Math.round(Number(f.ziel) || 0);
			if (!zielOk(ziel)) throw new Error(ZIEL_FEHLER);
			return { ort, name: txt(f.name) || `Fühler ${i + 1}`, typ: f.typ === 'funk' ? 'funk' : 'kabel', entity: sensor(f.entity), garraum: sensor(f.garraum), akku: f.typ === 'funk' ? sensor(f.akku) : '', ziel, spanne: klemme(f.spanne, KERN_SPANNE_MAX, 0) };
		})
	);
	const randGrad = Math.min(80, Math.max(0, Math.round(Number(roh.randGrad ?? 5)) || 0));
	const belegt = fuehler.flatMap((f) => [f.entity, f.garraum]).filter(Boolean);
	if (new Set(belegt).size < belegt.length) throw new Error('Jeder Messbereich eines Kernfühlers braucht einen eigenen Sensor.');
	setSetting(KEY, { anzahl, kammerA, kammerB, fuehler, sensorA: sensor(roh.sensorA), sensorB: sensor(roh.sensorB), rand: roh.rand !== false, randGrad, komma: roh.komma === true, spanneA: klemme(roh.spanneA, SPANNE_MAX, alt.spanneA), spanneB: klemme(roh.spanneB, SPANNE_MAX, alt.spanneB) } satisfies GlutKammern);
}
/** Kernfühler der vorhandenen Kammern */
export function getFuehler(): Kernfuehler[] {
	const k = getKammern();
	return k.fuehler.filter((f) => f.ort === 'a' || k.anzahl === 2);
}
/** Messwert einer Entität, null = nicht erreichbar */
export function messwert(entity: string): number | null {
	const s = entity ? ha.states.get(entity)?.state : undefined;
	return s !== undefined && s !== '' && Number.isFinite(Number(s)) ? Number(s) : null;
}
