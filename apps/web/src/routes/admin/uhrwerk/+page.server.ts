import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { ha } from '#lib/server/ha.ts';
import { deleteRule, homeLocation, loadUhrwerk, runStep, saveRule, setEnabled, setVacation, uhrwerkState } from '#lib/server/uhrwerk.ts';
import type { Rule } from '#lib/uhrwerk.ts';
import { getSlots, savePriceConfig } from '#lib/server/strompreis.ts';
import { listDevices } from '#lib/server/devices.ts';
import { listPages } from '#lib/server/db.ts';

export const load: PageServerLoad = async () => {
	const data = loadUhrwerk();
	const ids = [...new Set(data.rules.flatMap((r) => r.entities))];
	const names: Record<string, string> = {};
	for (const s of ha.pick(ids)) names[s.entity_id] = String(s.attributes?.friendly_name ?? s.entity_id);
	const tablets = listDevices().filter((d) => d.status === 'active').map((d) => ({ id: d.id, name: d.name || 'Tablet' }));
	names['tablet:alle'] = 'Alle Tablets';
	for (const t of tablets) names['tablet:' + t.id] = 'Tablet „' + t.name + '“';
	const preis = await getSlots();
	return { data, state: uhrwerkState(), names, tablets, pages: listPages().map((p) => ({ slug: p.slug, title: p.title })), haOk: ha.status === 'verbunden', ort: homeLocation(), preis: { config: preis.config, slots: preis.slots, error: preis.error ?? '' } };
};

const fromForm = async (request: Request) => (await request.formData()).get('json');

export const actions: Actions = {
	save: async ({ request }) => {
		try {
			const r = saveRule(JSON.parse(String(await fromForm(request))) as Partial<Rule>);
			return { ok: `„${r.name}“ gespeichert.` };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	del: async ({ request }) => {
		deleteRule(String(await fromForm(request)));
		return { ok: 'Zeitplan gelöscht.' };
	},
	toggle: async ({ request }) => {
		const { id, enabled } = JSON.parse(String(await fromForm(request)));
		setEnabled(String(id), !!enabled);
		return { ok: enabled ? 'Zeitplan eingeschaltet.' : 'Zeitplan pausiert.' };
	},
	strompreis: async ({ request }) => {
		savePriceConfig(JSON.parse(String(await fromForm(request))));
		const p = await getSlots();
		return p.error ? { error: 'Gespeichert, aber: ' + p.error } : { ok: p.slots.length ? `Strompreis-Quelle gespeichert – ${p.slots.length} Preise geladen.` : 'Strompreis-Quelle gespeichert.' };
	},
	urlaub: async ({ request }) => {
		setVacation(JSON.parse(String(await fromForm(request))));
		return { ok: 'Urlaubsmodus gespeichert.' };
	},
	// „Jetzt ausprobieren“: Beginn bzw. Ende sofort ausführen (schaltet wirklich)
	probe: async ({ request }) => {
		const { id, phase } = JSON.parse(String(await fromForm(request)));
		const rule = loadUhrwerk().rules.find((r) => r.id === id);
		if (!rule) return fail(404, { error: 'Zeitplan nicht gefunden.' });
		if (ha.status !== 'verbunden') return fail(400, { error: 'Home Assistant ist nicht verbunden.' });
		try {
			await runStep(rule, phase === 'end' ? 'end' : 'start');
			return { ok: phase === 'end' ? `Ende von „${rule.name}“ ausgeführt.` : `Beginn von „${rule.name}“ ausgeführt.` };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	}
};
