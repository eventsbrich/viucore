import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { ha } from '#lib/server/ha.ts';
import { isHa, normalizeUrl } from '#lib/server/hasetup.ts';

const NAMES: Record<string, string> = {
	light: 'Lichter',
	switch: 'Schalter',
	sensor: 'Sensoren',
	binary_sensor: 'Binärsensoren',
	climate: 'Thermostate',
	cover: 'Rollos',
	media_player: 'Mediaplayer',
	camera: 'Kameras',
	weather: 'Wetter',
	person: 'Personen',
	scene: 'Szenen',
	script: 'Skripte',
	vacuum: 'Saugroboter',
	lawn_mower: 'Mähroboter',
	fan: 'Lüfter',
	timer: 'Timer',
	select: 'Auswahlen',
	calendar: 'Kalender'
};

export const load: PageServerLoad = async ({ url }) => {
	const counts = new Map<string, number>();
	for (const id of ha.states.keys()) {
		const d = id.split('.')[0];
		counts.set(d, (counts.get(d) ?? 0) + 1);
	}
	return {
		status: ha.status,
		error: ha.lastError,
		url: ha.config?.url ?? '',
		envMode: ha.envMode,
		total: ha.states.size,
		domains: [...counts.entries()]
			.filter(([d]) => NAMES[d])
			.sort((a, b) => b[1] - a[1])
			.map(([d, n]) => ({ domain: d, name: NAMES[d], n })),
		justConnected: url.searchParams.get('ok') === '1'
	};
};

export const actions: Actions = {
	neuLaden: async () => {
		try {
			const r = await ha.neuLaden();
			return { ok: `Entitäten neu geladen: ${r.nachher}${r.neu ? ` (${r.neu} neu)` : ''}.` };
		} catch (e) {
			return fail(502, { error: (e as Error).message });
		}
	},
	reconnect: async () => {
		ha.connect();
		for (let i = 0; i < 30 && ha.status !== 'verbunden'; i++) await new Promise((r) => setTimeout(r, 100));
		return ha.status === 'verbunden' ? { ok: 'Verbunden.' } : fail(502, { error: ha.lastError || 'Keine Verbindung.' });
	},
	login: async ({ request, url, cookies }) => {
		if (ha.envMode) return fail(400, { error: 'Die Verbindung kommt aus den Umgebungsvariablen (docker compose) und wird dort geändert.' });
		const haUrl = normalizeUrl(String((await request.formData()).get('url') ?? ''));
		if (!haUrl) return fail(400, { error: 'Bitte die Adresse von Home Assistant eingeben, z. B. http://192.168.178.130:8123' });
		if (!(await isHa(haUrl))) return fail(400, { error: `Unter ${haUrl} antwortet kein Home Assistant. Stimmen Adresse und Port?` });
		const state = crypto.randomUUID();
		const clientId = url.origin + '/';
		cookies.set('viucore_oauth', JSON.stringify({ state, url: haUrl, client_id: clientId }), {
			path: '/admin/ha',
			httpOnly: true,
			sameSite: 'lax',
			secure: url.protocol === 'https:',
			maxAge: 600
		});
		redirect(303, ha.authorizeUrl({ url: haUrl, client_id: clientId }, url.origin + '/admin/ha/oauth', state), { external: true });
	}
};
