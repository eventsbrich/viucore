import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createSession, createUser, SESSION_COOKIE, userCount } from '#lib/server/auth.ts';
import { getSetting, listPages, savePage, setSetting } from '#lib/server/db.ts';
import { log } from '#lib/server/log.ts';
import { ha } from '#lib/server/ha.ts';
import { starterLayout } from '#lib/server/starter.ts';
import { isHa, normalizeUrl } from '#lib/server/hasetup.ts';
import { listRooms, roomLayout } from '#lib/server/raeume.ts';
import { getDesign, saveDesign } from '#lib/server/design.ts';
import { notifyPage } from '#lib/server/devices.ts';
import { viucoreVersion } from '#lib/server/version.ts';
import { statistikWaehlen } from '#lib/server/statistik.ts';
import { einrichtungsCode, einrichtungsCodeLoeschen, einrichtungsCodeStimmt } from '#lib/server/einrichtung.ts';

type Step = 'admin' | 'ha' | 'fertig' | 'design' | 'tablet' | 'ende';
const STAGES = ['fertig', 'design', 'tablet', 'ende'] as const;

function step(): Step {
	if (userCount() === 0) return 'admin';
	if (!ha.configured || ha.status !== 'verbunden') return 'ha';
	const st = getSetting<string>('setup_stage', 'fertig');
	return (STAGES as readonly string[]).includes(st) ? (st as Step) : 'fertig';
}
const next = (s: Step) => setSetting('setup_stage', STAGES[Math.min(STAGES.length - 1, STAGES.indexOf(s as (typeof STAGES)[number]) + 1)]);
const slugFor = (id: string) => 'raum-' + id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

// Home Assistant unter den üblichen Adressen suchen (für den Vorschlag im Assistenten)
const CANDIDATES = ['http://homeassistant.local:8123', 'http://homeassistant:8123', 'http://homeassistant.local', 'http://homeassistant'];
let found: { url: string | null; at: number } = { url: null, at: 0 };

async function discover(): Promise<string | null> {
	if (Date.now() - found.at < 60_000) return found.url;
	const hits = await Promise.all(CANDIDATES.map(async (c) => ((await isHa(c)) ? c : null)));
	found = { url: hits.find(Boolean) ?? null, at: Date.now() };
	return found.url;
}

export const load: PageServerLoad = async () => {
	const s = step();
	if (s === 'admin') einrichtungsCode(); // erzeugt den Code (Log/Datei), falls noch keiner da ist
	if (getSetting('setup_done', false) && listPages().length > 0 && s !== 'admin' && s !== 'ha') redirect(303, '/');
	let rooms: { id: string; name: string; floor: string; n: number }[] = [];
	if (s === 'fertig') {
		try {
			rooms = (await listRooms())
				.map((r) => ({ id: r.id, name: r.name, floor: r.floor, n: r.counts.licht + r.counts.rollo + r.counts.heizung + r.counts.medien + (r.counts.klima ? 1 : 0) }))
				.filter((r) => r.n > 0);
		} catch {}
	}
	const counts = { light: 0, switch: 0, weather: 0, cover: 0, sensor: 0 };
	for (const id of ha.states.keys()) {
		const d = id.split('.')[0] as keyof typeof counts;
		if (d in counts) counts[d]++;
	}
	return {
		step: s,
		haStatus: ha.status,
		haError: ha.lastError,
		haUrl: ha.config?.url ?? (s === 'ha' ? await discover() : null) ?? '',
		haFound: !ha.config && s === 'ha' && !!found.url,
		envMode: ha.envMode,
		counts,
		names: getSetting('greeting_names', ''),
		rooms,
		design: { theme: getDesign().theme, accent: getDesign().accent },
		version: viucoreVersion()
	};
};

// Einheitliche Fehlerform, damit das Formular Eingaben behalten kann
const bad = (error: string, keep: { name?: string; names?: string; url?: string } = {}) =>
	fail(400, { error, name: keep.name ?? '', names: keep.names ?? '', url: keep.url ?? '' });

export const actions: Actions = {
	admin: async ({ request, cookies, getClientAddress, url }) => {
		if (userCount() > 0) return bad('Es gibt schon ein Admin-Konto.');
		const f = await request.formData();
		const name = String(f.get('name') ?? '').trim();
		const pw = String(f.get('pw') ?? '');
		const pw2 = String(f.get('pw2') ?? '');
		const names = String(f.get('names') ?? '').trim();
		if (name.length < 2) return bad('Bitte einen Benutzernamen mit mindestens 2 Zeichen.', { name, names });
		if (pw.length < 8) return bad('Das Passwort braucht mindestens 8 Zeichen.', { name, names });
		if (pw !== pw2) return bad('Die Passwörter stimmen nicht überein.', { name, names });
		if (!einrichtungsCodeStimmt(String(f.get('code') ?? ''))) {
			log.warn('einrichtung', `Falscher Einrichtungscode von ${getClientAddress()}`);
			return bad('Der Einrichtungscode stimmt nicht. Er steht im Log des Containers (docker logs viucore) und in data/einrichtungscode.txt.', { name, names });
		}
		// Prüfung und Anlegen ohne „await“ dazwischen – zwei gleichzeitige Einrichtungen können nicht beide durchkommen
		if (userCount() > 0) return bad('Es gibt schon ein Admin-Konto.');
		const user = createUser(name, pw);
		einrichtungsCodeLoeschen();
		setSetting('greeting_names', names);
		const s = createSession(user.id, { agent: request.headers.get('user-agent') ?? '', ip: getClientAddress() });
		cookies.set(SESSION_COOKIE, s.id, { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', expires: s.expires });
		redirect(303, '/setup');
	},

	ha: async ({ request, url, cookies }) => {
		const f = await request.formData();
		const haUrl = normalizeUrl(String(f.get('url') ?? ''));
		if (!haUrl) return bad('Bitte die Adresse von Home Assistant eingeben, z. B. http://192.168.178.130:8123');
		if (!(await isHa(haUrl))) {
			return bad(`Unter ${haUrl} antwortet kein Home Assistant. Stimmt Adresse und Port? (meist :8123)`, { url: haUrl });
		}
		const state = crypto.randomUUID();
		const clientId = url.origin + '/';
		cookies.set('viucore_oauth', JSON.stringify({ state, url: haUrl, client_id: clientId }), {
			path: '/setup',
			httpOnly: true,
			sameSite: 'lax',
			secure: url.protocol === 'https:',
			maxAge: 600
		});
		redirect(303, ha.authorizeUrl({ url: haUrl, client_id: clientId }, url.origin + '/setup/ha', state), { external: true });
	},

	fertig: async ({ request }) => {
		if (step() !== 'fertig') return bad('Home Assistant ist noch nicht verbunden.');
		const f = await request.formData();
		const layout = starterLayout([...ha.states.values()], getSetting('greeting_names', ''));
		savePage({ slug: 'start', title: 'Startseite', device: 'tablet', layout, sort: 0 });
		// gewählte Räume als eigene Seiten
		const ids = f.getAll('raum').map(String);
		if (ids.length) {
			try {
				let sort = 1;
				for (const r of (await listRooms()).filter((x) => ids.includes(x.id))) {
					const { layout: l } = roomLayout(r);
					if (l.widgets.length <= 1) continue;
					savePage({ slug: slugFor(r.id), title: r.name.slice(0, 60), device: 'tablet', layout: l, sort: sort++ });
					notifyPage(slugFor(r.id));
				}
			} catch {}
		}
		next('fertig');
		redirect(303, '/setup');
	},

	design: async ({ request }) => {
		const f = await request.formData();
		const d = getDesign();
		const theme = String(f.get('theme'));
		const accent = String(f.get('accent'));
		saveDesign({ ...d, theme: theme === 'hell' || theme === 'auto' ? theme : 'dunkel', accent: /^#[0-9a-f]{6}$/i.test(accent) ? accent : d.accent });
		next('design');
		redirect(303, '/setup');
	},

	tablet: async () => {
		next('tablet');
		redirect(303, '/setup');
	},

	ende: async ({ request }) => {
		// Anonyme Nutzungsstatistik: nur mit ausdrücklicher Zustimmung (Opt-in)
		const teilen = String((await request.formData()).get('teilen') ?? '');
		if (teilen === 'ja' || teilen === 'nein') await statistikWaehlen(teilen === 'ja');
		setSetting('setup_done', true);
		redirect(303, '/admin');
	}
};
