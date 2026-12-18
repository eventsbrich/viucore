import { error, fail } from '@sveltejs/kit';
import { FERNZUGRIFF_AKTIV } from '#lib/funktionen.ts';
import type { Actions, PageServerLoad } from './$types';
import { addPeer, getWg, removePeer, saveWg, validCidr, validHost, wgStatus, type WgSettings } from '#lib/server/wireguard.ts';
import { qrSvg } from '#lib/server/qr.ts';

export const load: PageServerLoad = async () => {
	if (!FERNZUGRIFF_AKTIV) error(404, 'Der Fernzugriff ist vorübergehend deaktiviert.');
	return { settings: getWg(), status: wgStatus() };
};

export const actions: Actions = {
	save: async ({ request }) => {
		if (!FERNZUGRIFF_AKTIV) error(404, 'Der Fernzugriff ist vorübergehend deaktiviert.');
		const f = await request.formData();
		const s = (k: string) => String(f.get(k) ?? '').trim();
		const w: WgSettings = {
			enabled: f.get('enabled') === 'ja',
			endpoint: s('endpoint'),
			port: Math.round(Number(s('port'))) || 51820,
			mode: s('mode') === 'heimnetz' ? 'heimnetz' : 'viucore',
			lan: s('lan') || '192.168.178.0/24',
			dns: s('dns')
		};
		if (w.endpoint && !validHost(w.endpoint)) return fail(400, { scope: 'save', error: 'Öffentliche Adresse: z. B. meinzuhause.ddns.net oder eine IP.' });
		if (w.enabled && !w.endpoint) return fail(400, { scope: 'save', error: 'Zum Einschalten bitte die öffentliche Adresse angeben.' });
		if (w.port < 1 || w.port > 65535) return fail(400, { scope: 'save', error: 'Ungültiger Port.' });
		if (!validCidr(w.lan)) return fail(400, { scope: 'save', error: 'Heimnetz im Format 192.168.178.0/24.' });
		if (w.dns && !/^(\d{1,3}\.){3}\d{1,3}$/.test(w.dns)) return fail(400, { scope: 'save', error: 'DNS als IP-Adresse, z. B. 192.168.178.1.' });
		saveWg(w);
		return { scope: 'save', ok: w.enabled ? 'Gespeichert – der Tunnel startet in wenigen Sekunden.' : 'Gespeichert – Fernzugriff ist aus.' };
	},

	add: async ({ request }) => {
		if (!FERNZUGRIFF_AKTIV) error(404, 'Der Fernzugriff ist vorübergehend deaktiviert.');
		const name = String((await request.formData()).get('name') ?? '').trim();
		if (name.length < 2) return fail(400, { scope: 'add', error: 'Bitte einen Namen für das Gerät, z. B. „Handy Max“.' });
		try {
			const p = addPeer(name);
			return { scope: 'add', ok: `„${name}“ angelegt.`, config: p.config, qr: qrSvg(p.config, `WireGuard-Konfiguration für ${name}`), file: name.replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 30) || 'viucore' };
		} catch (e) {
			return fail(400, { scope: 'add', error: (e as Error).message });
		}
	},

	remove: async ({ request }) => {
		if (!FERNZUGRIFF_AKTIV) error(404, 'Der Fernzugriff ist vorübergehend deaktiviert.');
		removePeer(String((await request.formData()).get('id') ?? ''));
		return { scope: 'list', ok: 'Gerät entfernt – es kommt nicht mehr hinein.' };
	},

	ip: async () => {
		// nur auf Knopfdruck: fragt einen öffentlichen Dienst nach der eigenen Adresse
		try {
			const r = await fetch('https://api.ipify.org', { signal: AbortSignal.timeout(8000) });
			const ip = (await r.text()).trim();
			if (!/^[\d.]+$/.test(ip)) throw new Error();
			return { scope: 'ip', ip };
		} catch {
			return fail(502, { scope: 'ip', error: 'Öffentliche Adresse konnte nicht ermittelt werden.' });
		}
	}
};
