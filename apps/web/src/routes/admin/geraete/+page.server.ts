import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { ha } from '#lib/server/ha.ts';
import { isOnline, listDevices } from '#lib/server/devices.ts';
import { deleteGeraet, deleteLauf, geraetEntities, listGeraete, listLaeufe, liveOf, saveGeraet } from '#lib/server/geraete.ts';
import type { Geraet } from '#lib/geraete.ts';
import type { Regel } from '#lib/regeln.ts';
import { ausloesen, listRegeln, loescheRegel, regelStatus, setzeAktiv, speichereRegel } from '#lib/server/regeln.ts';

/** Profil auf höchstens n Punkte verkleinern (für die Mini-Kurven) */
const klein = (p: number[], n = 60) => (p.length <= n ? p : Array.from({ length: n }, (_, i) => Math.max(...p.slice(Math.floor((i * p.length) / n), Math.floor(((i + 1) * p.length) / n)))));

export const load: PageServerLoad = async () => {
	const geraete = listGeraete();
	const names: Record<string, string> = {};
	const regeln = listRegeln();
	const regelIds = regeln.flatMap((r) => [r.wenn.entity, ...r.dann.map((a) => a.entity)]).filter(Boolean);
	for (const s of ha.pick([...geraete.map((g) => g.sensor), ...regelIds])) names[s.entity_id] = String(s.attributes?.friendly_name ?? s.entity_id);
	const klassen: Record<string, string> = {};
	for (const s of ha.pick(regelIds)) klassen[s.entity_id] = String(s.attributes?.device_class ?? '');
	return {
		geraete: geraete.map((g) => ({
			g,
			live: liveOf(g),
			ha: geraetEntities(g.name),
			laeufe: listLaeufe(g.id, 12).map((l) => ({ id: l.id, start: l.start, dauer: l.dauer, kwh: l.kwh, kurve: klein(l.profil) }))
		})),
		names,
		regeln,
		regelLaeufe: regelStatus(),
		klassen,
		tablets: listDevices()
			.filter((d) => d.status === 'active')
			.map((d) => ({ id: d.id, name: d.name || 'Tablet', online: isOnline(d.id) }))
	};
};

const json = async (request: Request) => JSON.parse(String((await request.formData()).get('json')));

export const actions: Actions = {
	regelSpeichern: async ({ request }) => {
		try {
			const r = speichereRegel((await json(request)) as Partial<Regel>);
			return { ok: `Regel „${r.name}“ gespeichert.` };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	regelLoeschen: async ({ request }) => {
		loescheRegel(String((await json(request)).id));
		return { ok: 'Regel gelöscht.' };
	},
	regelAktiv: async ({ request }) => {
		const j = await json(request);
		setzeAktiv(String(j.id), !!j.aktiv);
		return { ok: j.aktiv ? 'Regel eingeschaltet.' : 'Regel ausgeschaltet.' };
	},
	regelTesten: async ({ request }) => {
		const id = String((await json(request)).id);
		const r = listRegeln().find((x) => x.id === id);
		if (!r) return fail(404, { error: 'Regel nicht gefunden.' });
		const erledigt = await ausloesen(r, 'von Hand', true);
		return { ok: `„${r.name}“ ausgeführt: ${erledigt.join(', ') || 'nichts zu tun'}${r.nachlaufMin ? ` – wieder aus in ${r.nachlaufMin} min` : ''}.` };
	},
	save: async ({ request }) => {
		try {
			const g = saveGeraet((await json(request)) as Partial<Geraet>);
			return { ok: `„${g.name}“ gespeichert.` };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	del: async ({ request }) => {
		deleteGeraet(String(await json(request)));
		return { ok: 'Gerät und seine Läufe gelöscht.' };
	},
	delLauf: async ({ request }) => {
		deleteLauf(Number(await json(request)));
		return { ok: 'Lauf gelöscht – er zählt nicht mehr für die Restzeit.' };
	}
};
