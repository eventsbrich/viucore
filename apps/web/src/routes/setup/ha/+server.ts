// Rücksprung vom Home-Assistant-Login: Code gegen Tokens tauschen
import { redirect, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';

export const GET: RequestHandler = async ({ url, cookies }) => {
	const raw = cookies.get('viucore_oauth');
	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state');
	if (!raw || !code) error(400, 'Anmeldung bei Home Assistant abgebrochen oder abgelaufen. Bitte im Assistenten erneut versuchen.');
	const pending = JSON.parse(raw) as { state: string; url: string; client_id: string };
	if (pending.state !== state) error(400, 'Ungültige Anmeldung (state passt nicht).');
	cookies.delete('viucore_oauth', { path: '/setup' });
	try {
		await ha.exchangeCode({ url: pending.url, client_id: pending.client_id }, code);
	} catch (e) {
		error(502, (e as Error).message);
	}
	// kurz warten, bis die WebSocket-Verbindung steht
	for (let i = 0; i < 40 && ha.status !== 'verbunden'; i++) await new Promise((r) => setTimeout(r, 100));
	redirect(303, '/setup');
};
