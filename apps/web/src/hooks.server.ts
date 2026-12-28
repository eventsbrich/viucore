import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { SESSION_COOKIE, userCount, userFromSession } from '#lib/server/auth.ts';
import { DEVICE_COOKIE, DEVICE_COOKIE_MAX_AGE, deviceFromCookie } from '#lib/server/devices.ts';
import { alteCookieNamen } from '#lib/server/cookienamen.ts';
import { ausBrowser } from '#lib/i18n.svelte.ts';
import { ha } from '#lib/server/ha.ts';
import { startBackgroundJobs } from '#lib/server/jobs.ts';
import { getSetting, setSetting } from '#lib/server/db.ts';
import { captureConsole, isDebug, log } from '#lib/server/log.ts';
import { viucoreVersion } from '#lib/server/version.ts';
import type { Role } from '#lib/roles.ts';
import { zfPflicht } from '#lib/server/zweifaktor.ts';
import { httpsEinstellung } from '#lib/server/https.ts';
import { aktionAus, audit, sollProtokolliert } from '#lib/server/audit.ts';

// Beim Start: gespeicherte HA-Verbindung wieder aufbauen, Hintergrundaufgaben (Sicherung, Benachrichtigungen)
export const init: ServerInit = async () => {
	captureConsole();
	log.info('start', `ViuCore ${viucoreVersion()} gestartet · Node ${process.versions.node} · ${process.platform}/${process.arch}`);
	ha.connect();
	// Umbenennung ViuCore → ViuCore: gespeicherte Standardnamen einmalig übernehmen
	if (getSetting<string>('instance_name', '') === 'ViuCore') setSetting('instance_name', 'ViuCore');
	const mail = getSetting<{ fromName?: string } | null>('mail', null);
	if (mail?.fromName === 'ViuCore') setSetting('mail', { ...mail, fromName: 'ViuCore' });
	startBackgroundJobs();
};

const OPEN = [
	'/login',
	'/passwort-vergessen',
	'/lizenz',
	'/lizenz/__data.json',
	'/.well-known/security.txt',
	// HTTPS: Anleitung und CA-Zertifikat (öffentlich)
	'/tls',
	'/api/health',
	'/favicon.ico',
	'/robots.txt',
	// Tablet-App: Download-Seite, APK und Versionsabfrage
	'/app',
	'/app/__data.json',
	'/app/viucore-display.apk',
	'/app/walldeck-display.apk', // alte App 1.0.x
	'/api/app/version'
];
const OPEN_PREFIX = ['/passwort-neu/', '/fonts/', '/tls/'];
// prüft selbst (Bearer-Token)
const TOKEN_PATHS = ['/mcp'];
// Ohne Anmeldung, aber mit Geräte-Cookie (oder um eins zu bekommen)
const DEVICE_ENTRY = ['/d', '/api/device/stream'];
// Nur für gekoppelte Tablets; welche Entitäten erlaubt sind, prüfen die Endpunkte selbst (mayUse)
const DEVICE_OK = ['/api/stream', '/api/call', '/api/forecast', '/api/history', '/api/calendar', '/api/todo', '/api/ha-image', '/api/device/state', '/api/device/https', '/api/device/widget', '/api/device/widget/liste', '/api/device/auto', '/api/assist', '/api/alexa', '/api/house', '/api/house/net', '/api/webhook/fire', '/api/strompreis', '/api/familie', '/api/glutwerk', '/api/glutwerk/rezepte', '/api/einkauf', '/api/hardware', '/api/hardware/systeme', '/api/netzwerk', '/api/verlauf', '/api/geraete', '/api/geraete/quittieren', '/api/sprache', '/api/sprache/ton', '/api/device/update'];
// Schreibende Anfragen, die auch „Nur anzeigen“-Tablets stellen dürfen (eigener Status, Sprachausgabe) oder die das selbst prüfen
const NUR_ANZEIGEN_OK = ['/api/device/state', '/api/sprache', '/api/assist', '/api/alexa', '/api/webhook/fire', '/api/device/update'];

// Nie auf HTTPS umleiten: Tablet-Kiosk, App-Download, Schnittstellen, CA-Anleitung
const KEIN_UMLEITEN = /^\/(d|app|api|tls|mcp|fonts|_app|\.well-known)(\/|$)/;

// Wer darf was – erste passende Regel zählt; alles andere darf jeder angemeldete Benutzer (ansehen, schalten)
const RULES: [RegExp, Role[]][] = [
	[/^\/admin\/(tablets|benutzer|ha|email|konten|fernzugriff|sicherung|updates|protokoll|system|sicherheit|https|ki|automation|uhrwerk|ereignisse|netzwerk)(\/|$)/, ['admin']],
	[/^\/api\/(devices|admin)(\/|$)/, ['admin']],
	[/^\/(tablets|setup)(\/|$)/, ['admin']],
	[/^\/admin(\/|$)/, ['admin', 'bearbeiter']],
	[/^\/edit(\/|$)/, ['admin', 'bearbeiter']],
	[/^\/haus(\/|$)/, ['admin', 'bearbeiter']],
	[/^\/api\/(pages|entities|agents|webhooks)(\/|$)/, ['admin', 'bearbeiter']],
	[/^\/api\/house\/(upload|analyze|autofill|ai|draft|home)(\/|$)/, ['admin', 'bearbeiter']],
	[/^\/api\/(photo|bilder)\/?$/, ['admin', 'bearbeiter']]
];

// Debug: jede Anfrage mit Ergebnis und Dauer (ohne statische Dateien)
// Grundlegende Sicherheits-Header für jede Antwort (ohne frame-ancestors: ViuCore darf z. B. als Panel in Home Assistant eingebettet werden)
const HEADER: [string, string][] = [
	['X-Content-Type-Options', 'nosniff'],
	['Referrer-Policy', 'same-origin'],
	['Cross-Origin-Opener-Policy', 'same-origin']
];
function mitHeadern(r: Response): Response {
	for (const [k, v] of HEADER) {
		try {
			if (!r.headers.has(k)) r.headers.set(k, v);
		} catch {
			// unveränderliche Header (z. B. weitergereichte Antworten) – dann eben ohne
		}
	}
	return r;
}

export const handle: Handle = async (input) => {
	const { event } = input;
	const protokollieren = sollProtokolliert(event.request.method, event.url.pathname);
	let status = 0;
	try {
		const r = await handleDebug(input);
		status = r.status;
		// Formular-Aktionen per fetch antworten immer mit 200 – das Ergebnis steht im JSON
		if (protokollieren && status === 200 && r.headers.get('content-type')?.includes('application/json')) {
			try {
				const j = (await r.clone().json()) as { type?: string; status?: number };
				if (j.type === 'failure' || j.type === 'error') status = j.status ?? 400;
			} catch {
				// kein Aktions-JSON
			}
		}
		return mitHeadern(r);
	} catch (e) {
		status = (e as { status?: number }).status ?? 500;
		throw e;
	} finally {
		const u = event.locals.user;
		if (protokollieren && u) audit({ user: u.name, rolle: u.role, pfad: event.url.pathname, aktion: aktionAus(event.url) || event.request.method, status, ip: event.getClientAddress() });
	}
};

const handleDebug: Handle = async ({ event, resolve }) => {
	if (!isDebug() || /^\/(_app|fonts)\//.test(event.url.pathname)) return handleInner({ event, resolve });
	const t = performance.now();
	const who = () => event.locals.user?.name ?? (event.locals.device ? `Tablet ${event.locals.device.name || event.locals.device.id}` : '–');
	try {
		const r = await handleInner({ event, resolve });
		log.debug('http', `${event.request.method} ${event.url.pathname} → ${r.status} · ${Math.round(performance.now() - t)} ms · ${who()}`);
		return r;
	} catch (e) {
		const s = (e as { status?: number }).status;
		log.debug('http', `${event.request.method} ${event.url.pathname} → ${s ?? 'Fehler'} · ${Math.round(performance.now() - t)} ms · ${who()}`);
		throw e;
	}
};

const handleInner: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;
	// Sitzung und Gerät: eigener Cookie-Name je Installation (cookienamen.ts). Ältere Cookies (viucore_session ohne
	// Kürzel, walldeck_*) gelten weiter, aber nur, wenn sie zu DIESER Installation gehören – ein Cookie einer anderen
	// ViuCore auf demselben Rechner wird ignoriert. Gültige werden auf den neuen Namen übernommen (niemand muss sich neu
	// anmelden oder koppeln). Handy-Widgets schicken noch den alten Namen mit – deshalb wird er auch weiter gelesen.
	const sicher = event.url.protocol === 'https:';
	let user = userFromSession(event.cookies.get(SESSION_COOKIE));
	if (!user) {
		for (const alt of alteCookieNamen('session')) {
			const v = event.cookies.get(alt);
			const u = v ? userFromSession(v) : null;
			if (!u || !v) continue;
			user = u;
			event.cookies.set(SESSION_COOKIE, v, { path: '/', httpOnly: true, sameSite: 'lax', secure: sicher, maxAge: 60 * 60 * 24 * 30 });
			event.cookies.delete(alt, { path: '/' });
			break;
		}
	}
	event.locals.user = user;
	let geraet = deviceFromCookie(event.cookies.get(DEVICE_COOKIE));
	if (!geraet) {
		for (const alt of alteCookieNamen('device')) {
			const v = event.cookies.get(alt);
			const d = v ? deviceFromCookie(v) : null;
			if (!d || !v) continue;
			geraet = d;
			event.cookies.set(DEVICE_COOKIE, v, { path: '/', httpOnly: true, sameSite: 'lax', secure: sicher, maxAge: DEVICE_COOKIE_MAX_AGE });
			break; // alten Namen behalten: die Handy-Widgets der App senden ihn noch
		}
	}
	event.locals.device = geraet;
	const device = event.locals.device;
	// Sprache: Tablet-Einstellung → Einstellung der Installation (Verwaltung → Design) → Browsersprache
	const einstellung = getSetting<string>('sprache', 'auto');
	const sprache = (event.locals.sprache = (device?.config.sprache || (einstellung === 'de' || einstellung === 'en' ? einstellung : '') || ausBrowser(event.request.headers.get('accept-language'))) as 'de' | 'en');
	const mitSprache = { transformPageChunk: ({ html }: { html: string }) => html.replace('<html lang="de">', `<html lang="${sprache}">`) };

	const fresh = userCount() === 0;
	if (path.startsWith('/setup') && fresh) return resolve(event, mitSprache); // Ersteinrichtung: noch kein Admin
	if (fresh) {
		// Vor dem ersten Konto ist nur das Nötigste offen – keine Schnittstellen (sonst ginge z. B. /api/call per VIUCORE_HA_TOKEN ohne Anmeldung)
		if (OPEN.includes(path) || OPEN_PREFIX.some((p) => path.startsWith(p))) return resolve(event, mitSprache);
		if (path.startsWith('/api/') || path === '/mcp') return new Response('ViuCore ist noch nicht eingerichtet', { status: 401 });
		redirect(303, '/setup');
	}
	// HTTPS-Umleitung für Browser (nicht für Tablets, Schnittstellen und die CA-Anleitung) – nur für Adressen, die im Zertifikat stehen
	if (event.url.protocol === 'http:' && event.request.method === 'GET' && !device && !KEIN_UMLEITEN.test(path)) {
		const h = httpsEinstellung();
		// (redirect() erlaubt in SvelteKit 3 keine fremden Ursprünge – anderer Port zählt dazu)
		if (h.an && h.umleiten && h.namen.includes(event.url.hostname.replace(/^\[|\]$/g, '').toLowerCase()))
			return new Response(null, { status: 307, headers: { location: `https://${event.url.hostname}:${h.port}${path}${event.url.search}` } });
	}
	if (OPEN.includes(path) || OPEN_PREFIX.some((p) => path.startsWith(p)) || TOKEN_PATHS.includes(path) || path.startsWith('/api/v1/')) return resolve(event, mitSprache);

	// Widget-Protokoll der Android-App (Fehlersuche Handy-Widgets): Schritte seit der letzten Anfrage
	const wp = event.request.headers.get('x-viucore-widget-protokoll');
	if (wp) for (const z of wp.slice(0, 1800).split('|')) if (z.trim()) log.info('widget-protokoll', `${device?.name ?? 'unbekanntes Gerät'}: ${z.trim()}`);

	if (!user) {
		const tabletOk =
			DEVICE_ENTRY.includes(path) ||
			(device?.status === 'active' && (DEVICE_OK.includes(path) || path.startsWith('/api/camera/') || path.startsWith('/api/house/file/') || path.startsWith('/api/photo/') || path.startsWith('/api/fotorahmen')));
		// „Nur anzeigen“ zentral: solche Tablets dürfen nichts ändern (Familie, Termine, Quittieren, Schalten …).
		// Ausnahmen: eigener Status/Bericht des Geräts und Endpunkte, die „Nur anzeigen“ selbst prüfen.
		if (tabletOk && device?.config.readOnly && !['GET', 'HEAD'].includes(event.request.method) && !DEVICE_ENTRY.includes(path) && !NUR_ANZEIGEN_OK.includes(path)) {
			log.warn('geraet', `${device.name || device.id}: ${event.request.method} ${path} abgelehnt – Tablet darf nur anzeigen`);
			return new Response('Dieses Tablet darf nur anzeigen', { status: 403 });
		}
		if (tabletOk) return resolve(event, mitSprache);
		// Schalten/Widgets ohne gültiges Geräte-Cookie: protokollieren (Fehlersuche Handy-Widgets)
		if (path === '/api/call' || path.startsWith('/api/device/widget') || path === '/api/device/auto') log.warn('geraet', `${path} ohne gültige Kopplung abgelehnt (${device ? 'Gerät ' + device.status : 'kein Geräte-Cookie'}) von ${event.getClientAddress()}`);
		if (path.startsWith('/api/')) return new Response('Nicht angemeldet', { status: 401 });
		// Tablets landen immer auf ihrer Kiosk-Seite
		if (device) redirect(303, '/d');
		redirect(303, '/login?next=' + encodeURIComponent(path + event.url.search));
	}

	// Zwei-Faktor-Pflicht für Admins: ohne eingerichteten zweiten Faktor nur „Mein Konto“ (zum Einrichten) und Abmelden
	if (user.role === 'admin' && !user.zf && zfPflicht() && !path.startsWith('/konto') && path !== '/logout') {
		if (path.startsWith('/api/') || path === '/mcp') return new Response('Zwei-Faktor-Anmeldung zuerst einrichten (Mein Konto)', { status: 403 });
		redirect(303, '/konto?zf=pflicht#zwei-faktor');
	}

	const rule = RULES.find(([re]) => re.test(path));
	if (rule && !rule[1].includes(user.role as Role)) {
		if (path.startsWith('/api/')) return new Response('Dafür fehlen die Rechte', { status: 403 });
		redirect(303, '/');
	}
	return resolve(event, mitSprache);
};
