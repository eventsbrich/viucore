// Familien-Board für die Widgets: lesen, Aufgabe abhaken, Essen eintragen, Wecker stellen.
// Tablets nur, wenn auf ihren Seiten ein Familien- oder Essensplan-Widget liegt.
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deviceWidgets } from '#lib/server/devices.ts';
import { deleteTermin, getFamilie, saveTermin, saveWecker, setMeal, toggleTask } from '#lib/server/familie.ts';
import { alexaWecker } from '#lib/server/alexa.ts';
import { klingeln } from '#lib/server/wecker.ts';
import { log } from '#lib/server/log.ts';
import type { Familie, Termin, Wecker } from '#lib/familie.ts';

/** Tablet mit Familien-Widgets: darf alles im Board */
function boardTablet(locals: App.Locals) {
	if (locals.user) return true;
	const d = locals.device;
	return !!d && (deviceWidgets(d, 'familie').length > 0 || deviceWidgets(d, 'essensplan').length > 0 || deviceWidgets(d, 'familienkalender').length > 0);
}
/** Person, der dieses Tablet zugeordnet ist (dort stellt sie ihren Wecker selbst) */
const ichPerson = (locals: App.Locals) => (locals.device?.status === 'active' ? getFamilie().personen.find((p) => p.tablet === locals.device!.id)?.id : undefined);
const allowed = (locals: App.Locals) => boardTablet(locals) || !!ichPerson(locals);

/** Familie plus Alexas eigene Wecker je Person (falls der Echo-Sensor einen Wert liefert) */
async function mitAlexa(f: Familie, ich?: string) {
	const alexaWeckerJe: Record<string, string> = {};
	for (const p of f.personen) {
		if (!p.echo) continue;
		const v = await alexaWecker(p.echo).catch(() => null);
		if (v) alexaWeckerJe[p.id] = v;
	}
	return { ...f, alexaWecker: alexaWeckerJe, ...(ich ? { ich } : {}) };
}

export const GET: RequestHandler = async ({ locals }) => {
	if (!allowed(locals)) error(403, 'Für dieses Tablet nicht freigegeben');
	return json(await mitAlexa(getFamilie(), ichPerson(locals)));
};

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!allowed(locals)) error(403, 'Für dieses Tablet nicht freigegeben');
	const b = (await request.json()) as { action?: string; task?: string; day?: string; person?: string; text?: string; termin?: Partial<Termin>; id?: string; wecker?: Partial<Wecker>[] };
	const weck = b.action === 'wecker' || b.action === 'weckerTest';
	if (weck && !locals.user && locals.device?.config.readOnly) error(403, 'Dieses Tablet darf nur anzeigen');
	// Kinder-Tablet ohne Familien-Widgets: nur den eigenen Wecker
	if (!boardTablet(locals) && !(weck && String(b.person ?? '') === ichPerson(locals))) error(403, 'Auf diesem Tablet nur der eigene Wecker');
	try {
		if (b.action === 'toggle') return json(await mitAlexa(toggleTask(String(b.task), String(b.day), String(b.person ?? '')), ichPerson(locals)));
		if (b.action === 'meal') return json(await mitAlexa(setMeal(String(b.day), String(b.text ?? '')), ichPerson(locals)));
		if (b.action === 'termin') return json(await mitAlexa(saveTermin(b.termin ?? {}), ichPerson(locals)));
		if (b.action === 'terminDel') return json(await mitAlexa(deleteTermin(String(b.id ?? '')), ichPerson(locals)));
		if (b.action === 'wecker') return json(await mitAlexa(saveWecker(String(b.person ?? ''), b.wecker ?? []), ichPerson(locals)));
		if (b.action === 'weckerTest') {
			// Probe: den (noch nicht gespeicherten) Wecker einmal jetzt auf dem Echo der Person abspielen
			const f = getFamilie();
			const p = f.personen.find((x) => x.id === String(b.person ?? ''));
			const w = b.wecker?.[0];
			if (!p || !w) throw new Error('Person nicht gefunden');
			await klingeln({ id: 'probe', person: p.id, zeit: '00:00', tage: [], an: true, art: w.art === 'ansage' || w.art === 'musik' ? w.art : 'ton', ton: String(w.ton ?? ''), text: String(w.text ?? '').slice(0, 200), quelle: String(w.quelle ?? ''), laut: Math.max(0, Math.min(100, Number(w.laut) || 0)) }, p, true);
			log.info('familie', `${locals.device?.name ?? locals.user?.name ?? '?'}: Wecker-Probe für ${p.name} auf ${p.echo}`);
			return json({ ok: true });
		}
	} catch (e) {
		error(400, (e as Error).message);
	}
	error(400, 'Unbekannte Aktion');
};
