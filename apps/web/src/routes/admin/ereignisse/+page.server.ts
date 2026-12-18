import { fail } from '@sveltejs/kit';
import { listPages } from '#lib/server/db.ts';
import type { Actions, PageServerLoad } from './$types';
import { ha } from '#lib/server/ha.ts';
import { isOnline, listDevices } from '#lib/server/devices.ts';
import { deleteRule, dispatch, listRules, saveRule, setEnabled } from '#lib/server/ereignisse.ts';
import type { EventRule } from '#lib/ereignisse.ts';

export const load: PageServerLoad = async () => {
	const rules = listRules();
	const ids = [...new Set(rules.flatMap((r) => [r.entity, r.camera]).filter(Boolean))];
	const names: Record<string, string> = {};
	const states: Record<string, string> = {};
	for (const s of ha.pick(ids)) {
		names[s.entity_id] = String(s.attributes?.friendly_name ?? s.entity_id);
		states[s.entity_id] = s.state;
	}
	return {
		rules,
		names,
		states,
		pages: listPages().map((p) => ({ slug: p.slug, title: p.title })),
		tablets: listDevices()
			.filter((d) => d.status === 'active')
			.map((d) => ({ id: d.id, name: d.name || 'Tablet', online: isOnline(d.id) }))
	};
};

const json = async (request: Request) => JSON.parse(String((await request.formData()).get('json')));

export const actions: Actions = {
	save: async ({ request }) => {
		try {
			const r = saveRule((await json(request)) as Partial<EventRule>);
			return { ok: `„${r.name}“ gespeichert.` };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	del: async ({ request }) => {
		deleteRule(String(await json(request)));
		return { ok: 'Ereignis gelöscht.' };
	},
	toggle: async ({ request }) => {
		const { id, enabled } = await json(request);
		setEnabled(String(id), !!enabled);
		return { ok: enabled ? 'Ereignis eingeschaltet.' : 'Ereignis pausiert.' };
	},
	// Probe: zeigt das Ereignis jetzt auf den gewählten Tablets (schaltet nichts)
	test: async ({ request }) => {
		const id = String(await json(request));
		const r = listRules().find((x) => x.id === id);
		if (!r) return fail(404, { error: 'Bitte zuerst speichern.' });
		const n = dispatch(r, ha.states.get(r.entity)?.state ?? '', true);
		return n ? { ok: `„${r.name}“ auf ${n} Tablet${n === 1 ? '' : 's'} gezeigt.` } : fail(400, { error: 'Kein passendes Tablet gekoppelt.' });
	}
};
