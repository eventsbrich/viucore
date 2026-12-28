// Tablet-Verwaltung (nur Admins): Einstellungen ändern (PATCH) und Befehle schicken (POST)
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { AUTO_MAX, getDevice, sendToDevice, updateDevice, type DeviceConfig } from '#lib/server/devices.ts';
import { getPage } from '#lib/server/db.ts';
import { akkuGrenzen } from '#lib/akku.ts';

const minutes = (v: unknown) => Math.min(240, Math.max(0, Math.round(Number(v) || 0)));
const time = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
const slug = (v: unknown) => (typeof v === 'string' && getPage(v) ? v : '');

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!locals.user) error(401, 'Nicht angemeldet');
	const d = getDevice(params.id);
	if (!d || d.status !== 'active') error(404, 'Tablet nicht gefunden');
	const b = (await request.json()) as { name?: unknown; config?: Record<string, unknown> };
	const c = b.config ?? {};
	const config: Partial<DeviceConfig> = {};
	if ('page' in c) config.page = slug(c.page);
	if ('pages' in c && Array.isArray(c.pages)) config.pages = [...new Set(c.pages.map(slug).filter(Boolean))];
	if ('saver' in c) config.saver = slug(c.saver);
	if ('saverAfter' in c) config.saverAfter = minutes(c.saverAfter);
	if ('backAfter' in c) config.backAfter = minutes(c.backAfter);
	if ('fullscreen' in c) config.fullscreen = c.fullscreen === true;
	if ('nightFrom' in c) config.nightFrom = time(c.nightFrom);
	if ('nightTo' in c) config.nightTo = time(c.nightTo) || '06:00';
	if ('nightDim' in c) config.nightDim = Math.min(100, Math.max(0, Math.round(Number(c.nightDim) || 0)));
	if ('brightness' in c) config.brightness = Math.min(100, Math.max(0, Math.round(Number(c.brightness) || 0)));
	if ('autoBright' in c) config.autoBright = c.autoBright === true;
	if ('wakeMotion' in c) config.wakeMotion = c.wakeMotion === 'nah' || c.wakeMotion === 'kamera' ? c.wakeMotion : 'aus';
	if ('wakeSens' in c) config.wakeSens = Math.min(3, Math.max(1, Math.round(Number(c.wakeSens) || 2)));
	if ('voice' in c) config.voice = c.voice === true;
	if ('voicePipeline' in c) config.voicePipeline = /^[A-Za-z0-9_-]{0,64}$/.test(String(c.voicePipeline)) ? String(c.voicePipeline) : '';
	if ('nightMode' in c) config.nightMode = c.nightMode === 'off' ? 'off' : 'dim';
	if ('readOnly' in c) config.readOnly = c.readOnly === true;
	if ('wischen' in c) config.wischen = c.wischen === true;
	if ('wischAnsicht' in c) config.wischAnsicht = (['kacheln', 'beides'] as const).find((a) => a === c.wischAnsicht) ?? 'karussell';
	if ('updateHinweis' in c) config.updateHinweis = c.updateHinweis === true;
	if ('updatePin' in c) config.updatePin = c.updatePin === true;
	if ('sprache' in c) config.sprache = c.sprache === 'de' || c.sprache === 'en' ? c.sprache : '';
	if ('menu' in c) config.menu = c.menu === 'aus' ? 'aus' : /^[a-z0-9-]{1,40}$/.test(String(c.menu)) ? String(c.menu) : '';
	if ('menuPos' in c) config.menuPos = (['oben', 'links', 'rechts'] as const).find((p) => p === c.menuPos) ?? 'unten';
	if ('menuShow' in c) config.menuShow = c.menuShow === 'immer' ? 'immer' : 'tippen';
	if ('chargeSwitch' in c) config.chargeSwitch = /^switch\.[a-z0-9_]{1,80}$/.test(String(c.chargeSwitch)) ? String(c.chargeSwitch) : '';
	if ('chargeMin' in c || 'chargeMax' in c) Object.assign(config, ((g) => ({ chargeMin: g.min, chargeMax: g.max }))(akkuGrenzen(c.chargeMin ?? d.config.chargeMin, c.chargeMax ?? d.config.chargeMax)));
	if ('auto' in c && Array.isArray(c.auto)) {
		// Android Auto: nur einzelne Entitäten, jede höchstens einmal, eigener Name kurz (Autodisplay)
		const gesehen = new Set<string>();
		config.auto = [];
		for (const x of c.auto as { e?: unknown; n?: unknown }[]) {
			const e = String(x?.e ?? '');
			if (!/^[a-z_]+\.[a-z0-9_]{1,80}$/.test(e) || gesehen.has(e)) continue;
			gesehen.add(e);
			config.auto.push({ e, n: String(x?.n ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 30) });
			if (config.auto.length >= AUTO_MAX) break;
		}
	}
	const name = typeof b.name === 'string' ? b.name.trim().slice(0, 40) || d.name : undefined;
	const next = updateDevice(d.id, { name, config });
	sendToDevice(d.id, { type: 'config' });
	return json({ ok: true, device: next && { name: next.name, config: next.config } });
};

export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!locals.user) error(401, 'Nicht angemeldet');
	const d = getDevice(params.id);
	if (!d) error(404, 'Tablet nicht gefunden');
	const { type } = (await request.json()) as { type?: string };
	if (type === 'identify' || type === 'reload' || type === 'update' || type === 'allowScreenOff') sendToDevice(d.id, { type });
	else if (type === 'screenOn' || type === 'screenOff') sendToDevice(d.id, { type: 'screen', on: type === 'screenOn' });
	else error(400, 'Unbekannter Befehl');
	return json({ ok: true });
};
