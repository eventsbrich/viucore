// Tablet-Kiosk: ohne Kopplung Code anzeigen, danach die zugewiesenen Seiten
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getPage } from '#lib/server/db.ts';
import { ha } from '#lib/server/ha.ts';
import {
	createPendingDevice,
	KopplungVoll,
	deviceEntities,
	devicePages, wechselSeiten,
	mainPage,
	touchDevice,
	DEVICE_COOKIE,
	DEVICE_COOKIE_MAX_AGE,
	deviceStamp
} from '#lib/server/devices.ts';
import { viucoreVersion } from '#lib/server/version.ts';
import type { PageLayout } from '#lib/types.ts';
import { qrSvg } from '#lib/server/qr.ts';
import { menusById } from '#lib/server/menus.ts';

export const load: PageServerLoad = async ({ locals, cookies, request, getClientAddress, url, depends }) => {
	depends('viucore:device');
	const ua = request.headers.get('user-agent') ?? '';
	let ip = '';
	try {
		ip = getClientAddress();
	} catch {}

	let d = locals.device;
	let cookie = cookies.get(DEVICE_COOKIE);
	if (!d) {
		let fresh;
		try {
			fresh = createPendingDevice(ua, ip);
		} catch (e) {
			if (e instanceof KopplungVoll) error(429, e.message);
			throw e;
		}
		d = fresh.device;
		cookie = fresh.cookie;
	}
	// Cookie bei jedem Aufruf verlängern (Browser begrenzen auf 400 Tage)
	cookies.set(DEVICE_COOKIE, cookie!, { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: DEVICE_COOKIE_MAX_AGE });
	touchDevice(d.id, ua, ip);

	if (d.status === 'pending') {
		const code = d.code ?? '';
		// Mit dem Handy scannen → Verwaltung öffnet genau dieses Tablet zum Koppeln
		const pairUrl = `${url.origin}/admin/tablets?code=${code}`;
		return { mode: 'pending' as const, code, origin: url.origin, qr: qrSvg(pairUrl, `QR-Code zum Koppeln mit Code ${code}`) };
	}

	const slugs = devicePages(d);
	const pages: Record<string, { title: string; layout: PageLayout }> = {};
	for (const s of slugs) {
		const row = getPage(s);
		if (row) pages[s] = { title: row.title, layout: JSON.parse(row.layout) as PageLayout };
	}
	const main = mainPage(d);
	const saver = d.config.saver && pages[d.config.saver] ? d.config.saver : '';
	const ids = [...deviceEntities(d)];
	return {
		mode: 'active' as const,
		version: viucoreVersion(),
		stamp: deviceStamp(d),
		device: { id: d.id, name: d.name },
		config: d.config,
		main,
		saver,
		// Seiten zum Umschalten (ohne Bildschirmschoner)
		nav: wechselSeiten(d).filter((s) => s !== saver || s === main).map((s) => ({ slug: s, title: pages[s].title })),
		pages,
		menus: menusById(),
		ids,
		states: ha.pick(ids)
	};
};
