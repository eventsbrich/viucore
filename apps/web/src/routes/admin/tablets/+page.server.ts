// Tablet-Verwaltung: wartende Tablets koppeln, Seiten zuweisen, entfernen
import { geraetKlasse } from '#lib/geraet.ts';
import { haSensorsOn, tabletEntities } from '#lib/server/tabletjobs.ts';
import { setSetting } from '#lib/server/db.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { listPages } from '#lib/server/db.ts';
import { appInfo } from '#lib/server/appdist.ts';
import { qrSvg } from '#lib/server/qr.ts';
import { listMenus } from '#lib/server/menus.ts';
import { pinGesetzt } from '#lib/server/pin.ts';
import {
	activateDevice,
	deleteDevice,
	getDevice,
	getShowing,
	isOnline,
	listDevices,
	sendToDevice
} from '#lib/server/devices.ts';

/** Grobe Gerätebeschreibung aus dem User-Agent */
function describe(ua: string) {
	const model = /;\s*([^;)]+?)\s+Build\//.exec(ua)?.[1] ?? '';
	const os = /Android [\d.]+/.exec(ua)?.[0] ?? (/iPad|iPhone/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '');
	const browser = /(ViuCore|WallDeck)Display\//.test(ua)
		? 'ViuCore-App'
		: /Silk\//.test(ua) ? 'Silk' : /Fully/.test(ua) ? 'Fully Kiosk' : /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
	return [model, os, browser].filter(Boolean).join(' · ');
}

export const load: PageServerLoad = async ({ url, depends }) => {
	depends('viucore:tablets');
	const recent = Date.now() - 30 * 60_000;
	const app = appInfo();
	const target = url.origin + (app ? '/app' : '/d');
	return {
		origin: url.origin,
		app,
		qrNew: { url: target, svg: qrSvg(target, `QR-Code: ${target}`) },
		pages: listPages().map((p) => ({ slug: p.slug, title: p.title, klasse: geraetKlasse((JSON.parse(p.layout) as { canvas: { w: number; h: number } }).canvas) })),
		menus: listMenus().map((m) => ({ id: m.id, name: m.name })),
		haSensors: haSensorsOn(),
		pinGesetzt: pinGesetzt(),
		haEntities: Object.fromEntries(listDevices().filter((d) => d.status === 'active').map((d) => [d.id, tabletEntities(d.name, d.id)])),
		devices: listDevices()
			.filter((d) => d.status === 'active' || d.lastSeen > recent)
			.map((d) => ({
				id: d.id,
				name: d.name,
				status: d.status,
				code: d.code,
				config: d.config,
				what: describe(d.userAgent),
				// Handy auch erkennbar, wenn es gerade offline ist (Browserkennung)
				handy: /Mobile/.test(d.userAgent) && !/Tablet|KF[A-Z]{2,}/.test(d.userAgent),
				ip: d.ip,
				lastSeen: d.lastSeen,
				online: isOnline(d.id),
				showing: getShowing(d.id)
			}))
	};
};

export const actions: Actions = {
	haSensors: async ({ request }) => {
		setSetting('tablet_ha_sensoren', (await request.formData()).get('on') === '1');
		return { ok: true };
	},
	pair: async ({ request }) => {
		const f = await request.formData();
		const id = String(f.get('id') ?? '');
		const name = String(f.get('name') ?? '').trim().slice(0, 40);
		const page = String(f.get('page') ?? '');
		const d = getDevice(id);
		if (!d || d.status !== 'pending') return fail(400, { error: 'Dieses Tablet wartet nicht mehr auf Kopplung.' });
		if (!name) return fail(400, { error: 'Bitte einen Namen für das Tablet eingeben.', id });
		activateDevice(id, name, page);
		sendToDevice(id, { type: 'paired' });
		return { ok: true, paired: name };
	},
	remove: async ({ request }) => {
		const id = String((await request.formData()).get('id') ?? '');
		deleteDevice(id);
		sendToDevice(id, { type: 'reload' }); // zeigt danach wieder einen Kopplungscode
		return { ok: true };
	}
};
