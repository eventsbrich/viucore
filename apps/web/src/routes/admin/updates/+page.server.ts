import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { checkForUpdate, getUpdateSettings, helperStatus, requestUpdate, resetCheck, saveUpdateSettings, setToken, updateInfo, validVersion } from '#lib/server/updates.ts';
import { markdown } from '#lib/markdown.ts';
import { statistikInfo, statistikWaehlen } from '#lib/server/statistik.ts';

export const load: PageServerLoad = async () => {
	const u = updateInfo();
	return { ...u, releases: u.releases.map((r) => ({ ...r, html: markdown(r.notes) })), helper: helperStatus(), statistik: statistikInfo() };
};

export const actions: Actions = {
	statistik: async ({ request }) => {
		const teilen = (await request.formData()).get('teilen') === 'ja';
		await statistikWaehlen(teilen);
		return { ok: teilen ? 'Danke! Die anonyme Nutzungsstatistik ist eingeschaltet.' : 'Die Nutzungsstatistik ist ausgeschaltet. Bereits gemeldete Daten werden gelöscht.' };
	},
	check: async () => {
		await checkForUpdate();
		const u = updateInfo();
		if (u.error) return fail(502, { error: u.error });
		return { ok: u.available ? `Version ${u.latest} ist verfügbar.` : 'ViuCore ist auf dem neuesten Stand.' };
	},
	settings: async ({ request }) => {
		const f = await request.formData();
		const before = getUpdateSettings();
		const s = { auto: f.get('auto') === 'ja', channel: (f.get('channel') === 'beta' ? 'beta' : 'stable') as 'beta' | 'stable', image: before.image, user: '' };
		saveUpdateSettings(s);
		setToken(null); // früher gespeicherter Token wird nicht mehr gebraucht (Image ist öffentlich)
		if (before.image !== s.image || before.channel !== s.channel) resetCheck();
		await checkForUpdate();
		const u = updateInfo();
		return u.error ? { warn: 'Gespeichert – aber: ' + u.error } : { ok: 'Gespeichert.' + (u.available ? ` Version ${u.latest} ist verfügbar.` : '') };
	},
	install: async ({ request }) => {
		const v = String((await request.formData()).get('version') ?? '');
		const u = updateInfo();
		if (!validVersion(v) || v !== u.latest) return fail(400, { error: 'Diese Version wird nicht angeboten.' });
		try {
			const backup = requestUpdate(v);
			return { ok: `Update auf ${v} gestartet – vorher gesichert als „${backup}“.`, started: v };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	}
};
