import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { liveChecks, markiereGeprueft, vermerke } from '#lib/server/sicherheit.ts';
import { bauInfo, letztePruefung, pruefeKomponenten } from '#lib/server/komponenten.ts';
import { viucoreVersion } from '#lib/server/version.ts';
import { log } from '#lib/server/log.ts';
import { CONTROLS } from '#lib/sicherheit.ts';
import { auditAnzahl, auditListe } from '#lib/server/audit.ts';
import { pinEntfernen, pinGesetzt, pinSchutz, pinSpeichern, pinVorschlaege } from '#lib/server/pin.ts';

export const load: PageServerLoad = async ({ url }) => ({
	checks: liveChecks(url),
	vermerke: vermerke(),
	pruefung: letztePruefung(),
	bau: bauInfo(),
	version: viucoreVersion(),
	aenderungen: auditListe({ limit: 150, user: url.searchParams.get('wer') || undefined, suche: url.searchParams.get('suche') || undefined }),
	aenderungenGesamt: auditAnzahl(),
	pin: { gesetzt: pinGesetzt(), schutz: pinSchutz(), vorschlaege: pinVorschlaege() },
	filter: { wer: url.searchParams.get('wer') ?? '', suche: url.searchParams.get('suche') ?? '' }
});

export const actions: Actions = {
	pinSpeichern: async ({ request, locals }) => {
		const f = await request.formData();
		const pin = String(f.get('pin') ?? '').trim();
		if (!pin && !pinGesetzt()) return fail(400, { error: 'Bitte eine PIN mit 4 bis 8 Ziffern festlegen.' });
		const entitaeten = [...f.getAll('entitaet').map(String), ...String(f.get('weitere') ?? '').split(/[\s,;]+/)].filter(Boolean);
		try {
			pinSpeichern(pin || null, { entitaeten, alleSchloesser: f.get('alleSchloesser') === 'ja' });
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
		log.info('sicherheit', `PIN-Schutz gespeichert von ${locals.user!.name}${pin ? ' (neue PIN)' : ''}`);
		return { ok: 'PIN-Schutz gespeichert.' };
	},
	pinEntfernen: async ({ locals }) => {
		pinEntfernen();
		log.warn('sicherheit', `PIN-Schutz ausgeschaltet von ${locals.user!.name}`);
		return { ok: 'PIN-Schutz ist aus.' };
	},
	pruefen: async () => {
		const p = await pruefeKomponenten('manuell');
		if (p.fehler) return fail(502, { error: `Prüfung nicht möglich: ${p.fehler}` });
		return { ok: 'Komponenten geprüft.' };
	},
	geprueft: async ({ request, locals }) => {
		const f = await request.formData();
		const alle = f.get('alle') === 'ja';
		const ids = alle ? CONTROLS.map((c) => c.id) : f.getAll('id').map(String);
		if (!ids.length) return fail(400, { error: 'Keine Control gewählt.' });
		const von = locals.user?.name ?? '?';
		markiereGeprueft(ids, von, String(f.get('notiz') ?? '').trim());
		log.info('sicherheit', alle ? `Alle Controls als geprüft markiert von ${von}` : `Control ${ids.join(', ')} als geprüft markiert von ${von}`);
		return { ok: alle ? 'Alle Controls als geprüft markiert.' : `${ids[0]} als geprüft markiert.` };
	}
};
