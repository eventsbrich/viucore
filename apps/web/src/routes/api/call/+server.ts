// Dienst in Home Assistant aufrufen (Admins alles, Tablets nur Entitäten ihrer eigenen Seiten).
// PIN-Schutz (Verwaltung → Sicherheit): Schlösser, Tore, Alarmanlagen usw. nur mit PIN – für Tablets und Benutzer.
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { deviceEntities } from '#lib/server/devices.ts';
import { brauchtPin, pinPruefen } from '#lib/server/pin.ts';
import { audit } from '#lib/server/audit.ts';
import { log } from '#lib/server/log.ts';
import { aufloesen } from '#lib/server/gruppen.ts';
import { szenenMitglieder } from '#lib/server/szenen.ts';

const ENTITAET = /^[a-z_]+\.[a-z0-9_]+$/;
// Ziele, die Home Assistant selbst zu Entitäten auflöst – dann könnte ViuCore die PIN nicht prüfen (Befund M12/Analyse 1)
const SAMMELZIELE = ['area_id', 'device_id', 'label_id', 'floor_id'];
// Für Tablets: Dienste, die nichts mit dem Schalten der Entität zu tun haben
const VERBOTEN = /^(reload|remove|delete|purge|set_config|unload|disable|enable|restart|stop_service)/;

export const POST: RequestHandler = async ({ request, locals, getClientAddress }) => {
	const b = (await request.json()) as { domain?: string; service?: string; target?: Record<string, unknown>; data?: Record<string, unknown>; pin?: string };
	if (!b.domain || !b.service || !/^[a-z_]+$/.test(b.domain) || !/^[a-z_]+$/.test(b.service)) error(400, 'domain/service fehlt');
	const t = b.target ?? {};
	const roh = ([] as unknown[]).concat(t.entity_id ?? [], (b.data ?? {}).entity_id ?? []);
	const ids = roh.filter((x): x is string => typeof x === 'string');
	// Nur ausdrücklich genannte Entitäten – keine Bereiche, Geräte, Labels, Etagen und kein „all“/„none“ (für alle Aufrufer)
	const sammel = SAMMELZIELE.filter((k) => k in t || k in (b.data ?? {}));
	const fremdesZiel = Object.keys(t).some((k) => k !== 'entity_id');
	if (sammel.length || fremdesZiel || ids.length !== roh.length || ids.some((id) => !ENTITAET.test(id))) {
		log.warn('schalten', `${b.domain}.${b.service} abgelehnt – nur einzelne Entitäten als Ziel erlaubt (${[...sammel, ...ids.filter((id) => !ENTITAET.test(id))].join(', ') || 'ungültiges Ziel'})`);
		error(400, 'Bitte einzelne Geräte als Ziel angeben (keine Bereiche, Geräte-IDs oder „all“).');
	}
	// Szenen (szene.*) und Gruppen (gruppe.*): Prüfungen gelten für jedes einzelne Mitglied
	const echte = ids.flatMap(szenenMitglieder).flatMap(aufloesen);
	// Türschlösser (z. B. Nuki) sind in ViuCore nur lesbar – für alle, auch Admins (zusätzlich zentral in ha.ts gesperrt)
	if (b.domain === 'lock' || echte.some((id) => id.startsWith('lock.'))) {
		log.warn('schalten', `${b.domain}.${b.service} ${ids.join(', ')} abgelehnt – Schlösser sind nur lesbar`);
		error(403, 'Türschlösser sind in ViuCore nur zum Anzeigen eingebunden.');
	}
	if (!locals.user) {
		if (!locals.device) {
			log.warn('schalten', `Schaltbefehl ohne Anmeldung/Gerät abgelehnt: ${b.domain}.${b.service} ${ids.join(', ')}`);
			error(401, 'Nicht angemeldet');
		}
		if (locals.device.config.readOnly) error(403, 'Dieses Tablet darf nur anzeigen');
		// Tablet: nur entity_id-Ziele, die auf seinen Seiten vorkommen
		const allowed = deviceEntities(locals.device);
		// Dienst muss zur Art des Geräts passen (light.* für Lichter …) oder homeassistant.turn_on/turn_off/toggle sein
		const passt = ids.every((id) => id.split('.')[0] === b.domain) || echte.every((id) => id.split('.')[0] === b.domain) || (b.domain === 'homeassistant' && ['turn_on', 'turn_off', 'toggle'].includes(b.service));
		const ok = ids.length > 0 && ids.every((id) => allowed.has(id)) && !('entity_id' in (b.data ?? {})) && passt && !VERBOTEN.test(b.service);
		if (!ok) {
			log.warn('schalten', `${locals.device.name || locals.device.id}: ${b.domain}.${b.service} ${ids.join(', ') || '(ohne entity_id)'} abgelehnt – nicht auf den Seiten dieses Geräts${request.headers.get('x-viucore-widget') ? ' (Widget)' : ''}`);
			error(403, 'Für dieses Tablet nicht freigegeben');
		}
	}
	// PIN für geschützte Geräte
	if (brauchtPin(echte)) {
		const wer = locals.user ? 'u:' + locals.user.id : 'd:' + (locals.device?.id ?? getClientAddress());
		const r = pinPruefen(wer, b.pin ? String(b.pin) : undefined);
		const name = locals.user?.name ?? `Tablet ${locals.device?.name || locals.device?.id || '?'}`;
		if (r !== 'ok') {
			if (r === 'falsch') audit({ user: name, pfad: '/api/call', aktion: 'pin', status: 403, ip: getClientAddress(), text: `Falsche PIN für ${ids.join(', ')}` });
			const text = r === 'fehlt' ? 'PIN erforderlich' : r === 'falsch' ? 'PIN falsch' : `Zu viele Fehlversuche – bitte ${r.warten} s warten`;
			return json({ pin: true, fehler: text }, { status: typeof r === 'object' ? 429 : 403 });
		}
		audit({ user: name, pfad: '/api/call', aktion: `${b.domain}.${b.service}`, status: 200, ip: getClientAddress(), text: `mit PIN: ${ids.join(', ')}` });
	}
	try {
		await ha.callService(b.domain, b.service, b.data ?? {}, b.target);
		const wf = request.headers.get('x-viucore-widget-fehler');
		if (wf) log.warn('widget', `${locals.device?.name ?? 'Widget'} meldet vorherigen Fehler: ${wf.slice(0, 160)}`);
		if (request.headers.get('x-viucore-widget')) log.info('schalten', `Widget ${locals.device?.name ?? locals.user?.name}: ${b.domain}.${b.service} ${ids.join(', ')}`);
		return json({ ok: true });
	} catch (e) {
		log.warn('schalten', `${b.domain}.${b.service} ${ids.join(', ')} fehlgeschlagen: ${(e as Error).message}`);
		error(502, (e as Error).message);
	}
};
