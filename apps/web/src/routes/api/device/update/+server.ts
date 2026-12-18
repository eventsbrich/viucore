// Update direkt am Tablet: Schild „Update verfügbar“ in /d (nur wenn in der Verwaltung freigeschaltet).
// GET  → was steht an (ViuCore-Version, mitgelieferte App) + Fortschritt eines laufenden Updates
// POST → { art: 'viucore', version } startet das ViuCore-Update über den Update-Helfer,
//        { art: 'app' } gibt das App-Update frei (installiert wird über die App-Brücke im Tablet).
// Optional mit Schalt-PIN (Tablet-Einstellung „PIN verlangen“).
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { helperStatus, requestUpdate, updateInfo, validVersion } from '#lib/server/updates.ts';
import { appInfo } from '#lib/server/appdist.ts';
import { pinGesetzt, pinPruefen } from '#lib/server/pin.ts';
import { audit } from '#lib/server/audit.ts';
import { log } from '#lib/server/log.ts';

const KEIN_CACHE = { 'cache-control': 'no-store' };

function stand() {
	const u = updateInfo();
	const h = helperStatus();
	const app = appInfo();
	return {
		current: u.current,
		viucore: u.available ? { version: u.latest, notes: u.releases.map((r) => ({ version: r.version, name: r.name })).slice(0, 5) } : null,
		app: app ? { versionCode: app.versionCode, versionName: app.versionName } : null,
		helper: { present: h.present, pending: h.pending, status: h.status }
	};
}

export const GET: RequestHandler = ({ locals }) => {
	const d = locals.device;
	if (!d || d.status !== 'active' || !d.config.updateHinweis) return json({ aktiv: false }, { headers: KEIN_CACHE });
	return json({ aktiv: true, pin: !!d.config.updatePin && pinGesetzt(), ...stand() }, { headers: KEIN_CACHE });
};

export const POST: RequestHandler = async ({ locals, request, getClientAddress }) => {
	const d = locals.device;
	if (!d || d.status !== 'active' || !d.config.updateHinweis) return json({ fehler: 'Updates sind auf diesem Tablet nicht freigegeben.' }, { status: 403 });
	const b = (await request.json().catch(() => ({}))) as { art?: string; version?: string; pin?: string };
	const name = `Tablet ${d.name || d.id}`;
	let ip = '';
	try {
		ip = getClientAddress();
	} catch {}

	if (d.config.updatePin && pinGesetzt()) {
		const r = pinPruefen('d:' + d.id, b.pin ? String(b.pin) : undefined);
		if (r !== 'ok') {
			if (r === 'falsch') audit({ user: name, pfad: '/api/device/update', aktion: 'pin', status: 403, ip, text: 'Falsche PIN für Update' });
			const text = r === 'fehlt' ? 'PIN erforderlich' : r === 'falsch' ? 'PIN falsch' : `Zu viele Fehlversuche – bitte ${r.warten} s warten`;
			return json({ pin: true, fehler: text }, { status: typeof r === 'object' ? 429 : 403 });
		}
	}

	if (b.art === 'app') {
		if (!appInfo()) return json({ fehler: 'Keine App-Version vorhanden.' }, { status: 404 });
		audit({ user: name, pfad: '/api/device/update', aktion: 'app-update', status: 200, ip, text: 'App-Update am Tablet gestartet' });
		log.info('update', `${name}: App-Update am Tablet gestartet`);
		return json({ ok: true });
	}

	const v = String(b.version ?? '');
	const u = updateInfo();
	if (!validVersion(v) || !u.available || v !== u.latest) return json({ fehler: 'Diese Version wird nicht angeboten.' }, { status: 400 });
	try {
		const backup = requestUpdate(v);
		audit({ user: name, pfad: '/api/device/update', aktion: 'update', status: 200, ip, text: `Update auf ${v} am Tablet gestartet (Sicherung ${backup})` });
		log.info('update', `${name}: Update auf ${v} am Tablet gestartet`);
		return json({ ok: true, ...stand() });
	} catch (e) {
		return json({ fehler: (e as Error).message }, { status: 409 });
	}
};
