import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { apiStatus, newApiToken, revokeApi, listWebhooks, saveWebhook, deleteWebhook, fireWebhook } from '#lib/server/automation.ts';
import { listDevices, isOnline } from '#lib/server/devices.ts';
import { listPages } from '#lib/server/db.ts';

/** Antwortet ein Dienst? Vom Server aus geprüft – im Browser blockiert HTTPS den Abruf von http://…:5678 (Mixed Content). */
async function erreichbar(urls: string[]): Promise<boolean> {
	for (const u of urls) {
		try {
			await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(2500) });
			return true;
		} catch {
			/* nächste Adresse */
		}
	}
	return false;
}

export const load: PageServerLoad = async ({ url }) => ({
	// Compose-Dienstname zuerst, dann der Rechner, unter dem ViuCore aufgerufen wurde (gestreamt, blockiert die Seite nicht)
	dienste: Promise.all([
		erreichbar(['http://nodered:1880/', `http://${url.hostname}:1880/`]),
		erreichbar(['http://n8n:5678/', `http://${url.hostname}:5678/`])
	]).then(([nodered, n8n]): Record<string, boolean> => ({ nodered, n8n })),
	api: apiStatus(),
	hooks: listWebhooks(),
	tablets: listDevices()
		.filter((d) => d.status === 'active')
		.map((d) => ({ id: d.id, name: d.name, online: isOnline(d.id) })),
	pages: listPages().map((p) => ({ slug: p.slug, title: p.title }))
});

export const actions: Actions = {
	token: async () => ({ token: newApiToken() }),
	revoke: async () => {
		revokeApi();
		return { ok: 'Token widerrufen – Flows mit dem alten Token funktionieren nicht mehr.' };
	},
	hook: async ({ request }) => {
		const f = await request.formData();
		try {
			saveWebhook({ id: String(f.get('id') ?? ''), name: String(f.get('name') ?? ''), url: String(f.get('url') ?? ''), method: f.get('method') === 'GET' ? 'GET' : 'POST' });
			return { ok: 'Webhook gespeichert.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	del: async ({ request }) => {
		deleteWebhook(String((await request.formData()).get('id') ?? ''));
		return { ok: 'Webhook gelöscht.' };
	},
	test: async ({ request }) => {
		const id = String((await request.formData()).get('id') ?? '');
		try {
			const r = await fireWebhook(id, { trigger: 'test' });
			return r.ok ? { ok: `Test erfolgreich (${r.status})${r.text ? ': ' + r.text : ''}` } : fail(400, { error: `Test fehlgeschlagen: ${r.status || ''} ${r.text}`.trim() });
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	}
};
