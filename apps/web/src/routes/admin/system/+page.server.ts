import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { arch, hostname, platform, totalmem, freemem } from 'node:os';
import { VIUCORE_DATA } from '$app/env/private';
import { getSetting, setSetting } from '#lib/server/db.ts';
import { appInfo } from '#lib/server/appdist.ts';
import { uptimeText, viucoreVersion } from '#lib/server/version.ts';
import { listDevices, sendToDevice } from '#lib/server/devices.ts';
import { erkannte, listSysteme, saveSysteme, systemUebersicht } from '#lib/server/systeme.ts';
import type { HwSystem } from '#lib/systeme.ts';

function dirSize(p: string): number {
	if (!existsSync(p)) return 0;
	const st = statSync(p);
	if (!st.isDirectory()) return st.size;
	return readdirSync(p).reduce((sum, f) => sum + dirSize(join(p, f)), 0);
}

// In Docker (Produktion) startet der Container nach dem Beenden neu (restart: unless-stopped)
const canRestart = process.env.NODE_ENV === 'production';

export const load: PageServerLoad = async () => ({
	name: getSetting('instance_name', 'ViuCore'),
	info: {
		version: viucoreVersion(),
		app: appInfo()?.versionName ?? '–',
		node: process.versions.node,
		system: `${platform()} ${arch()} · ${hostname()}`,
		uptime: uptimeText(),
		memory: `${Math.round(process.memoryUsage().rss / 1048576)} MB von ${Math.round(totalmem() / 1048576)} MB (frei ${Math.round(freemem() / 1048576)} MB)`,
		tz: process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone,
		data: VIUCORE_DATA
	},
	sizes: {
		db: dirSize(join(VIUCORE_DATA, 'viucore.db')) + dirSize(join(VIUCORE_DATA, 'viucore.db-wal')),
		backups: dirSize(join(VIUCORE_DATA, 'backups')),
		fonts: dirSize(join(VIUCORE_DATA, 'fonts')),
		total: dirSize(VIUCORE_DATA)
	},
	canRestart,
	systeme: listSysteme(),
	erkannt: erkannte(),
	sysLive: systemUebersicht()
});

const body = async (request: Request) => JSON.parse(String((await request.formData()).get('json')));

export const actions: Actions = {
	sysAdd: async ({ request }) => {
		const neu = (await body(request)) as HwSystem;
		saveSysteme([...listSysteme(), neu]);
		return { ok: `„${neu.name}“ wird jetzt überwacht.` };
	},
	sysSave: async ({ request }) => {
		const s = (await body(request)) as HwSystem;
		saveSysteme(listSysteme().map((x) => (x.id === s.id ? s : x)));
		return { ok: `„${s.name}“ gespeichert.` };
	},
	sysDel: async ({ request }) => {
		const id = String(await body(request));
		saveSysteme(listSysteme().filter((x) => x.id !== id));
		return { ok: 'System entfernt.' };
	},
	name: async ({ request }) => {
		const name = String((await request.formData()).get('name') ?? '').trim();
		if (name.length < 2 || name.length > 40) return fail(400, { error: 'Der Name braucht 2 bis 40 Zeichen.' });
		setSetting('instance_name', name);
		return { ok: 'Name gespeichert.' };
	},
	restart: async () => {
		if (!canRestart) return fail(400, { error: 'Neustart geht nur im Docker-Betrieb.' });
		for (const d of listDevices()) if (d.status === 'active') sendToDevice(d.id, { type: 'reload' });
		setTimeout(() => process.exit(0), 500);
		return { ok: 'ViuCore startet neu – in etwa 10 Sekunden wieder da.' };
	}
};
