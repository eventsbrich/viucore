import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { geraeteMitWidget } from '#lib/server/devices.ts';
import { getKammern, saveKammern } from '#lib/server/glutkammern.ts';
import { randTest } from '#lib/server/glutrand.ts';
import { GRUNDREZEPTE } from '#lib/glutrezepte.ts';
import type { GlutKammern } from '#lib/glutwerk.ts';
import { getEinkauf, einkaufAnhaengen } from '#lib/server/einkauf.ts';
import { getGlutKi, glutKiAufgaben, kiVorschlag } from '#lib/server/glutwerkki.ts';
import { getWarnung, handyListe, saveWarnung, testMeldung } from '#lib/server/glutwarnung.ts';
import { aktiviere, beendeManuell, beendeTest, getManuell, getSpanne, deletePlan, getSpeicher, getTest, grundrezepteAnlegen, holePlan, kopiere, savePlan, setzeFavorit, setzeSpanne, starteTest } from '#lib/server/glutwerk.ts';

export const load: PageServerLoad = async () => ({ ...getSpeicher(), grundFehlt: GRUNDREZEPTE.map((r) => r.name).filter((n) => !getSpeicher().plaene.some((p) => p.name === n)), manuell: !!getManuell(), spanne: getSpanne(), kammern: getKammern(), test: getTest(), warnung: getWarnung(), handys: await handyListe(), sichtbar: geraeteMitWidget((t) => t.startsWith('glut')), ki: getGlutKi(), kiAufgaben: glutKiAufgaben(), offen: getEinkauf().filter((i) => !i.weg && !i.ok).length });

const tu = (fn: (d: unknown) => { ok: string; id?: string }) => async ({ request }: { request: Request }) => {
	try {
		return fn(JSON.parse(String((await request.formData()).get('json'))));
	} catch (e) {
		return fail(400, { error: (e as Error).message });
	}
};

export const actions: Actions = {
	save: tu((d) => ({ id: savePlan(d as object).id, ok: 'Plan gespeichert.' })),
	favorit: tu((d) => (setzeFavorit(String((d as { id: string }).id), (d as { an: boolean }).an === true), { ok: '' })),
	kopie: tu((id) => ({ id: kopiere(String(id), '(2)').id, ok: 'Plan kopiert. Bitte noch das Datum eintragen.' })),
	start: tu((d) => {
		const p = savePlan(d as object);
		aktiviere(p.id);
		return { id: p.id, ok: 'Plan gespeichert und aktiv.' };
	}),
	grund: tu(() => (grundrezepteAnlegen(), { ok: 'Grundrezepte hinzugefügt.' })),
	einkauf: tu((id) => {
		const n = einkaufAnhaengen(holePlan(String(id)).zutaten.split('\n'));
		return { ok: n ? 'Zutaten auf den Einkaufszettel geschrieben.' : 'Alle Zutaten stehen schon auf dem Einkaufszettel.' };
	}),
	ki: async ({ request }) => {
		try {
			return { vorschlag: await kiVorschlag(JSON.parse(String((await request.formData()).get('json')))), ok: 'Vorschlag ist da. Bitte prüfen und dann speichern.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	test: tu((id) => {
		if (id) starteTest(String(id));
		else beendeTest();
		return { ok: id ? 'Testlauf gestartet. Nach spätestens zehn Sekunden läuft er in den Glutwerk-Widgets.' : 'Testlauf beendet.' };
	}),
	warnung: tu((d) => (saveWarnung(d as object), { ok: 'Temperaturwarnungen gespeichert.' })),
	warntest: async ({ request }) => {
		try {
			await testMeldung(JSON.parse(String((await request.formData()).get('json'))));
			return { ok: 'Testnachricht gesendet.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	kammern: tu((d) => {
		const k = d as GlutKammern & { spanne: number };
		saveKammern(k);
		setzeSpanne(k.spanne);
		return { ok: 'Grill gespeichert.' };
	}),
	randtest: tu(() => {
		if (!randTest()) throw new Error('Auf keinem Tablet liegt eine Glutwerk-Kachel.');
		return { ok: 'Der Rand blinkt jetzt zehn Sekunden auf allen Tablets mit Glutwerk-Kachel.' };
	}),
	manuellende: tu(() => (beendeManuell(), { ok: 'Manueller Modus beendet. Es gilt wieder der Zeitplan.' })),
	del: tu((id) => (deletePlan(String(id)), { ok: 'Plan gelöscht.' })),
	aktiv: tu((id) => (aktiviere(String(id)), { ok: id ? 'Der Plan ist jetzt aktiv.' : 'Der Plan ist nicht mehr aktiv.' }))
};
