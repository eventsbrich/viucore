// ViuCore-Statistik: nimmt anonyme Meldungen der Installationen an und zeigt eine kleine Auswertung.
//
// Zwei Arten von Meldungen:
//  1. GET  /v1/version  – Update-Prüfung ALLER Installationen: nur Version, Kanal, Prozessor. Keine ID, kein Gerät.
//                         Gezählt wird pro Tag/Version (grobe Zahl, Doppelte nicht unterscheidbar).
//  2. POST /v1/bericht  – nur mit Einwilligung (Opt-in): zufällige Installations-ID, Version, Art der Installation,
//                         Anzahl und Modelle der Tablets. Einmal pro Tag.
//     POST /v1/loeschen – Widerruf: Eintrag zur ID sofort löschen.
//
// IP-Adressen werden NICHT gespeichert (nur kurz im Speicher für eine einfache Bremse gegen Fluten).
// Auswertung unter / nach Anmeldung mit Benutzername (STATS_BENUTZER, Standard „admin“), Passwort (STATS_PASSWORT)
// und Zwei-Faktor-Code (TOTP, Authenticator-App; Einrichtung beim ersten Anmelden).
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { timingSafeEqual, createHash, createHmac, randomBytes } from 'node:crypto';
import { renderSVG } from './vendor/uqr.mjs';
import { mkdirSync, readFileSync } from 'node:fs';

const PORT = Number(process.env.PORT || 3000);
const DATA = process.env.STATS_DATA || '/data';
const PASSWORT = process.env.STATS_PASSWORT || '';
const BENUTZER = process.env.STATS_BENUTZER || 'admin';
mkdirSync(DATA, { recursive: true });

const db = new DatabaseSync(`${DATA}/stats.db`);
db.exec(`
	PRAGMA journal_mode = WAL;
	CREATE TABLE IF NOT EXISTS pruefungen (tag TEXT NOT NULL, version TEXT NOT NULL, kanal TEXT NOT NULL, arch TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0,
		PRIMARY KEY (tag, version, kanal, arch));
	CREATE TABLE IF NOT EXISTS installationen (id TEXT PRIMARY KEY, erst INTEGER NOT NULL, zuletzt INTEGER NOT NULL, version TEXT, kanal TEXT, arch TEXT,
		art TEXT, plattform TEXT, sprache TEXT, tablets INTEGER, geraete TEXT);
	CREATE TABLE IF NOT EXISTS einstellungen (k TEXT PRIMARY KEY, v TEXT NOT NULL);
	-- Tagesverlauf: je Installation und Tag der Stand des letzten Berichts (für Zeiträume und Verläufe)
	CREATE TABLE IF NOT EXISTS verlauf (tag TEXT NOT NULL, id TEXT NOT NULL, version TEXT, kanal TEXT, arch TEXT, art TEXT, plattform TEXT,
		sprache TEXT, tablets INTEGER, geraete TEXT, PRIMARY KEY (tag, id));
	CREATE INDEX IF NOT EXISTS verlauf_id ON verlauf (id);
`);
// Einmalig: vorhandene Installationen ohne Verlauf mit ihrem letzten Stand übernehmen
db.exec(`INSERT OR IGNORE INTO verlauf (tag, id, version, kanal, arch, art, plattform, sprache, tablets, geraete)
	SELECT strftime('%Y-%m-%d', zuletzt / 1000, 'unixepoch'), id, version, kanal, arch, art, plattform, sprache, tablets, geraete FROM installationen`);

// ---------- Eingaben säubern ----------
const kurz = (v, n = 60) => String(v ?? '').replace(/[\u0000-\u001f<>"'`\\]/g, '').trim().slice(0, n);
const VERSION_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/;
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const auswahl = (v, erlaubt, sonst) => (erlaubt.includes(v) ? v : sonst);
const ARCHS = ['arm64', 'x64', 'arm', 'ia32', 'andere'];
const tagHeute = () => new Date().toISOString().slice(0, 10);

function geraeteSauber(liste) {
	if (!Array.isArray(liste)) return [];
	return liste.slice(0, 50).map((g) => ({
		modell: kurz(g?.modell, 40) || 'unbekannt',
		hersteller: kurz(g?.hersteller, 30),
		android: kurz(g?.android, 10),
		client: auswahl(g?.client, ['app', 'fully', 'browser'], 'browser'),
		app: kurz(g?.app, 20),
		breite: Math.max(0, Math.min(10000, Math.round(Number(g?.breite) || 0))),
		hoehe: Math.max(0, Math.min(10000, Math.round(Number(g?.hoehe) || 0)))
	}));
}

// ---------- Bremse: je Adresse höchstens 30 Meldungen pro Stunde (nur im Speicher) ----------
const zaehler = new Map();
setInterval(() => zaehler.clear(), 3600_000).unref();
function gebremst(req) {
	const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim();
	const k = createHash('sha256').update(ip).digest('hex').slice(0, 16);
	const n = (zaehler.get(k) ?? 0) + 1;
	zaehler.set(k, n);
	return n > 30;
}

// ---------- Aufräumen: alte Einträge löschen ----------
function aufraeumen() {
	db.prepare('DELETE FROM installationen WHERE zuletzt < ?').run(Date.now() - 400 * 86400_000);
	db.prepare('DELETE FROM verlauf WHERE tag < ?').run(new Date(Date.now() - 400 * 86400_000).toISOString().slice(0, 10));
	db.prepare('DELETE FROM pruefungen WHERE tag < ?').run(new Date(Date.now() - 730 * 86400_000).toISOString().slice(0, 10));
}
aufraeumen();
setInterval(aufraeumen, 86400_000).unref();

// ---------- Hilfen ----------
function antwort(res, code, body = '', typ = 'text/plain; charset=utf-8', extra = {}) {
	res.writeHead(code, { 'Content-Type': typ, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
	res.end(body);
}
function lesen(req, max = 16_384) {
	return new Promise((ok, fehler) => {
		let n = 0;
		const teile = [];
		req.on('data', (c) => {
			n += c.length;
			if (n > max) {
				fehler(new Error('zu groß'));
				req.destroy();
			} else teile.push(c);
		});
		req.on('end', () => ok(Buffer.concat(teile).toString('utf8')));
		req.on('error', fehler);
	});
}
// ---------- Anmeldung: Benutzer + Passwort + TOTP-Code (Zwei-Faktor) ----------
// Das TOTP-Geheimnis liegt in der Datenbank (Volume). Ersteinrichtung: nach richtigem Benutzer/Passwort ohne Code
// zeigt /einrichten einen QR-Code; erst mit einem gültigen Code wird das Geheimnis gespeichert.
// Zurücksetzen (z. B. Handy verloren): docker exec viucore-stats node server.mjs --2fa-zuruecksetzen
const gleich = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());
const getWert = (k) => db.prepare('SELECT v FROM einstellungen WHERE k = ?').get(k)?.v ?? '';
const setWert = (k, v) => db.prepare('INSERT INTO einstellungen (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, v);

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32encode = (buf) => {
	let bits = '';
	for (const b of buf) bits += b.toString(2).padStart(8, '0');
	return bits.match(/.{1,5}/g).map((c) => B32[parseInt(c.padEnd(5, '0'), 2)]).join('');
};
const b32decode = (s) => {
	const bits = [...s.replace(/[^A-Z2-7]/gi, '').toUpperCase()].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('');
	return Buffer.from(bits.match(/.{8}/g)?.map((b) => parseInt(b, 2)) ?? []);
};
function totp(geheim, schritt) {
	const z = Buffer.alloc(8);
	z.writeBigUInt64BE(BigInt(schritt));
	const h = createHmac('sha1', b32decode(geheim)).update(z).digest();
	const o = h[h.length - 1] & 15;
	return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
/** Code prüfen (±30 s), jeder Zeitschritt nur einmal verwendbar; gibt den Schritt zurück oder -1 */
function codeOk(geheim, code, zuletzt = -1) {
	if (!/^\d{6}$/.test(code)) return -1;
	const jetzt = Math.floor(Date.now() / 30_000);
	for (const s of [jetzt - 1, jetzt, jetzt + 1]) if (s > zuletzt && gleich(totp(geheim, s), code)) return s;
	return -1;
}

const UNSICHER = process.env.STATS_UNSICHER === '1'; // nur für lokale Tests über http
const C_SITZUNG = UNSICHER ? 'stats_sitzung' : '__Host-stats_sitzung';
const C_SETUP = UNSICHER ? 'stats_setup' : '__Host-stats_setup';
const cookie = (name, wert, sek) => `${name}=${wert}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${sek}${UNSICHER ? '' : '; Secure'}`;
const leseCookie = (req, name) => String(req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(name + '='))?.slice(name.length + 1) ?? '';
const sitzungen = new Map(); // id → Ablauf (nur im Speicher: Neustart = neu anmelden)
const einrichtungen = new Map(); // token → { geheim, bis }
const SITZUNG_DAUER = 12 * 3600;

function angemeldet(req) {
	const id = leseCookie(req, C_SITZUNG);
	const bis = id && sitzungen.get(id);
	if (!bis || bis < Date.now()) return false;
	return true;
}

// Fehlversuche: je Adresse 5 in 15 Minuten, insgesamt 30 – danach gesperrt (nur im Speicher)
const fehl = new Map();
let fehlGesamt = { n: 0, ab: Date.now() };
const ipSchluessel = (req) => createHash('sha256').update(String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim()).digest('hex').slice(0, 16);
function gesperrt(req) {
	if (Date.now() - fehlGesamt.ab > 900_000) fehlGesamt = { n: 0, ab: Date.now() };
	const f = fehl.get(ipSchluessel(req));
	return fehlGesamt.n >= 30 || (f && Date.now() - f.ab < 900_000 && f.n >= 5);
}
function fehlversuch(req) {
	const k = ipSchluessel(req);
	const f = fehl.get(k);
	fehl.set(k, f && Date.now() - f.ab < 900_000 ? { n: f.n + 1, ab: f.ab } : { n: 1, ab: Date.now() });
	fehlGesamt.n++;
	return new Promise((r) => setTimeout(r, 700));
}
const formular = async (req) => Object.fromEntries(new URLSearchParams(await lesen(req, 4096)));
const gleicheHerkunft = (req) => {
	const o = req.headers.origin;
	return !o || o === `https://${req.headers.host}` || (UNSICHER && o === `http://${req.headers.host}`);
};

const SEITE_CSS = `:root{--bg:#f6f7fb;--k:#fff;--t:#1d2433;--m:#69728a;--a:#5b5bd6;--l:#e3e6ef}*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;font:15px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;background:var(--bg);color:var(--t)}
form{background:var(--k);border:1px solid var(--l);border-radius:16px;padding:26px;width:min(380px,92vw);display:grid;gap:14px}
h1{font-size:20px;margin:0}p{margin:0;color:var(--m);font-size:14px}label{display:grid;gap:5px;font-size:14px;font-weight:600}
input{font:inherit;padding:11px 12px;border:1px solid var(--l);border-radius:10px;min-height:44px}input:focus{outline:2px solid var(--a);outline-offset:1px}
button{font:inherit;font-weight:600;min-height:46px;border:0;border-radius:10px;background:var(--a);color:#fff;cursor:pointer}
.f{background:#fdecec;color:#8a1f1f;border-radius:10px;padding:9px 12px;font-size:14px}.qr{display:grid;place-items:center}.qr svg{width:220px;height:220px}
code{font:13px ui-monospace,monospace;background:var(--bg);padding:8px;border-radius:8px;word-break:break-all;text-align:center}`;
const seite = (titel, inhalt) =>
	`<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${titel}</title><style>${SEITE_CSS}</style></head><body>${inhalt}</body></html>`;
const SEITEN_HEADER = { 'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'", 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' };

function loginSeite(fehler = '') {
	const eingerichtet = !!getWert('totp');
	return seite(
		'ViuCore-Statistik – Anmelden',
		`<form method="post" action="/login"><h1>ViuCore-Statistik</h1>${fehler ? `<div class="f" role="alert">${esc(fehler)}</div>` : ''}
<label>Benutzername<input name="benutzer" autocomplete="username" required autofocus></label>
<label>Passwort<input name="passwort" type="password" autocomplete="current-password" required></label>
<label>Code aus der Authenticator-App<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" ${eingerichtet ? 'required' : 'placeholder="noch nicht eingerichtet – leer lassen"'}></label>
<button>Anmelden</button></form>`
	);
}
function einrichtenSeite(geheim, fehler = '') {
	const uri = `otpauth://totp/${encodeURIComponent('ViuCore-Statistik:' + BENUTZER)}?secret=${geheim}&issuer=${encodeURIComponent('ViuCore-Statistik')}&algorithm=SHA1&digits=6&period=30`;
	return seite(
		'ViuCore-Statistik – Zwei-Faktor einrichten',
		`<form method="post" action="/einrichten"><h1>Zwei-Faktor einrichten</h1>${fehler ? `<div class="f" role="alert">${esc(fehler)}</div>` : ''}
<p>QR-Code mit einer Authenticator-App scannen (z. B. Microsoft Authenticator, Google Authenticator, 1Password) und den angezeigten Code eingeben.</p>
<div class="qr" aria-label="QR-Code">${renderSVG(uri, { border: 2 })}</div>
<p>Oder den Schlüssel von Hand eingeben:</p><code>${geheim.match(/.{1,4}/g).join(' ')}</code>
<label>Code aus der App<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required autofocus></label>
<button>Bestätigen und anmelden</button></form>`
	);
}
function neueSitzung(res, ziel = '/') {
	const id = randomBytes(32).toString('base64url');
	sitzungen.set(id, Date.now() + SITZUNG_DAUER * 1000);
	for (const [k, bis] of sitzungen) if (bis < Date.now()) sitzungen.delete(k);
	res.writeHead(303, { Location: ziel, 'Set-Cookie': [cookie(C_SITZUNG, id, SITZUNG_DAUER), cookie(C_SETUP, '', 0)], 'Cache-Control': 'no-store' });
	res.end();
}

async function login(req, res) {
	if (!gleicheHerkunft(req)) return antwort(res, 403, 'Falsche Herkunft');
	if (gesperrt(req)) return antwort(res, 429, loginSeite('Zu viele Fehlversuche – bitte 15 Minuten warten.'), 'text/html; charset=utf-8', SEITEN_HEADER);
	const f = await formular(req);
	const benutzerOk = gleich(f.benutzer ?? '', BENUTZER);
	const passwortOk = !!PASSWORT && gleich(f.passwort ?? '', PASSWORT);
	const geheim = getWert('totp');
	if (benutzerOk && passwortOk && geheim) {
		const s = codeOk(geheim, String(f.code ?? '').trim(), Number(getWert('totp_zuletzt') || -1));
		if (s >= 0) {
			setWert('totp_zuletzt', String(s));
			return neueSitzung(res);
		}
	} else if (benutzerOk && passwortOk && !geheim) {
		// Ersteinrichtung: neues Geheimnis für 10 Minuten bereitlegen
		const token = randomBytes(24).toString('base64url');
		einrichtungen.set(token, { geheim: b32encode(randomBytes(20)), bis: Date.now() + 600_000 });
		res.writeHead(303, { Location: '/einrichten', 'Set-Cookie': cookie(C_SETUP, token, 600), 'Cache-Control': 'no-store' });
		return res.end();
	}
	await fehlversuch(req);
	antwort(res, 401, loginSeite('Benutzername, Passwort oder Code falsch.'), 'text/html; charset=utf-8', SEITEN_HEADER);
}

function einrichtung(req) {
	const e = einrichtungen.get(leseCookie(req, C_SETUP));
	return e && e.bis > Date.now() && !getWert('totp') ? e : null;
}

if (process.argv.includes('--2fa-zuruecksetzen')) {
	db.prepare("DELETE FROM einstellungen WHERE k IN ('totp', 'totp_zuletzt')").run();
	console.log('Zwei-Faktor zurückgesetzt – bei der nächsten Anmeldung mit Benutzer und Passwort neu einrichten.');
	process.exit(0);
}

// ---------- Auswertung: Daten als JSON (Kennungen werden durch laufende Nummern ersetzt), Seite rendert im Browser ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function daten() {
	const nr = new Map();
	const verlauf = db
		.prepare('SELECT * FROM verlauf ORDER BY tag')
		.all()
		.map((r) => {
			if (!nr.has(r.id)) nr.set(r.id, nr.size);
			let geraete = [];
			try {
				geraete = JSON.parse(r.geraete || '[]');
			} catch {}
			return { tag: r.tag, i: nr.get(r.id), version: r.version, kanal: r.kanal, arch: r.arch, art: r.art, plattform: r.plattform, sprache: r.sprache, tablets: r.tablets, geraete };
		});
	return { heute: tagHeute(), pruefungen: db.prepare('SELECT tag, version, kanal, arch, n FROM pruefungen ORDER BY tag').all(), verlauf };
}
// Lokal (STATS_UNSICHER=1) bei jedem Abruf neu lesen, damit Änderungen ohne Neustart sichtbar sind
const datei = (n) => readFileSync(new URL(n, import.meta.url), 'utf8');
const CACHE = { js: datei('./app.js'), css: datei('./app.css') };
const APP_JS = () => (process.env.STATS_UNSICHER === '1' ? datei('./app.js') : CACHE.js);
const APP_CSS = () => (process.env.STATS_UNSICHER === '1' ? datei('./app.css') : CACHE.css);
const shell = () => `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>ViuCore – Statistik</title><link rel="stylesheet" href="/app.css"><script type="module" src="/app.js"></script></head>
<body><div class="viz-root"><main id="app" aria-busy="true"><p class="sub">Lade Daten …</p></main></div></body></html>`;


// ---------- Server ----------
const server = createServer(async (req, res) => {
	try {
		const url = new URL(req.url ?? '/', 'http://x');
		const p = url.pathname;
		const cors = { 'Access-Control-Allow-Origin': '*' };

		if (p === '/health') return antwort(res, 200, 'ok');

		if (p === '/v1/version' && req.method === 'GET') {
			if (gebremst(req)) return antwort(res, 429, '', undefined, cors);
			const v = url.searchParams.get('v') ?? '';
			if (!VERSION_RE.test(v)) return antwort(res, 400, 'Version fehlt', undefined, cors);
			const kanal = auswahl(url.searchParams.get('kanal'), ['stable', 'beta'], 'stable');
			const arch = auswahl(url.searchParams.get('arch'), ARCHS, 'andere');
			db.prepare('INSERT INTO pruefungen (tag, version, kanal, arch, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1').run(tagHeute(), v, kanal, arch);
			return antwort(res, 204, '', undefined, cors);
		}

		if (p === '/v1/bericht' && req.method === 'POST') {
			if (gebremst(req)) return antwort(res, 429);
			const b = JSON.parse(await lesen(req));
			if (!ID_RE.test(String(b?.id ?? ''))) return antwort(res, 400, 'ID fehlt');
			if (!VERSION_RE.test(String(b.version ?? ''))) return antwort(res, 400, 'Version fehlt');
			const g = geraeteSauber(b.geraete);
			const jetzt = Date.now();
			db.prepare(
				`INSERT INTO installationen (id, erst, zuletzt, version, kanal, arch, art, plattform, sprache, tablets, geraete) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				 ON CONFLICT(id) DO UPDATE SET zuletzt = excluded.zuletzt, version = excluded.version, kanal = excluded.kanal, arch = excluded.arch, art = excluded.art,
				 plattform = excluded.plattform, sprache = excluded.sprache, tablets = excluded.tablets, geraete = excluded.geraete`
			).run(
				b.id, jetzt, jetzt, b.version,
				auswahl(b.kanal, ['stable', 'beta'], 'stable'),
				auswahl(b.arch, ARCHS, 'andere'),
				auswahl(b.art, ['docker', 'ha-addon', 'node'], 'node'),
				kurz(b.plattform, 60),
				auswahl(b.sprache, ['de', 'en'], 'de'),
				Math.max(0, Math.min(500, Math.round(Number(b.tablets) || 0))),
				JSON.stringify(g)
			);
			db.prepare(
				`INSERT INTO verlauf (tag, id, version, kanal, arch, art, plattform, sprache, tablets, geraete)
				 SELECT ?, id, version, kanal, arch, art, plattform, sprache, tablets, geraete FROM installationen WHERE id = ?
				 ON CONFLICT(tag, id) DO UPDATE SET version = excluded.version, kanal = excluded.kanal, arch = excluded.arch, art = excluded.art,
				 plattform = excluded.plattform, sprache = excluded.sprache, tablets = excluded.tablets, geraete = excluded.geraete`
			).run(tagHeute(), b.id);
			return antwort(res, 204);
		}

		if (p === '/v1/loeschen' && req.method === 'POST') {
			const b = JSON.parse(await lesen(req, 1024));
			if (ID_RE.test(String(b?.id ?? ''))) {
				db.prepare('DELETE FROM installationen WHERE id = ?').run(b.id);
				db.prepare('DELETE FROM verlauf WHERE id = ?').run(b.id);
			}
			return antwort(res, 204);
		}

		if (p === '/login' && req.method === 'GET') return antwort(res, 200, loginSeite(), 'text/html; charset=utf-8', SEITEN_HEADER);
		if (p === '/login' && req.method === 'POST') return await login(req, res);

		if (p === '/einrichten') {
			const e = einrichtung(req);
			if (!e) return antwort(res, 303, '', undefined, { Location: '/login' });
			if (req.method === 'GET') return antwort(res, 200, einrichtenSeite(e.geheim), 'text/html; charset=utf-8', SEITEN_HEADER);
			if (req.method === 'POST') {
				if (!gleicheHerkunft(req)) return antwort(res, 403, 'Falsche Herkunft');
				if (gesperrt(req)) return antwort(res, 429, 'Zu viele Fehlversuche – bitte 15 Minuten warten.');
				const s = codeOk(e.geheim, String((await formular(req)).code ?? '').trim());
				if (s < 0) {
					await fehlversuch(req);
					return antwort(res, 400, einrichtenSeite(e.geheim, 'Code stimmt nicht – Uhrzeit des Handys prüfen und den aktuellen Code eingeben.'), 'text/html; charset=utf-8', SEITEN_HEADER);
				}
				setWert('totp', e.geheim);
				setWert('totp_zuletzt', String(s));
				einrichtungen.clear();
				console.log('Zwei-Faktor eingerichtet');
				return neueSitzung(res);
			}
		}

		if (p === '/abmelden' && req.method === 'POST') {
			sitzungen.delete(leseCookie(req, C_SITZUNG));
			return antwort(res, 303, '', undefined, { Location: '/login', 'Set-Cookie': cookie(C_SITZUNG, '', 0) });
		}

		if (p === '/' && req.method === 'GET') {
			if (!angemeldet(req)) return antwort(res, 303, '', undefined, { Location: '/login' });
			return antwort(res, 200, shell(), 'text/html; charset=utf-8', SEITEN_HEADER);
		}
		if ((p === '/app.js' || p === '/app.css' || p === '/api/daten') && req.method === 'GET') {
			if (!angemeldet(req)) return antwort(res, 401, 'Anmeldung erforderlich');
			if (p === '/app.js') return antwort(res, 200, APP_JS(), 'text/javascript; charset=utf-8');
			if (p === '/app.css') return antwort(res, 200, APP_CSS(), 'text/css; charset=utf-8');
			return antwort(res, 200, JSON.stringify(daten()), 'application/json; charset=utf-8');
		}

		if (req.method === 'OPTIONS') return antwort(res, 204, '', undefined, { ...cors, 'Access-Control-Allow-Methods': 'GET' });
		antwort(res, 404, 'Nicht gefunden');
	} catch {
		antwort(res, 400, 'Ungültige Anfrage');
	}
});
server.listen(PORT, () => console.log(`ViuCore-Statistik läuft auf Port ${PORT}${PASSWORT ? '' : ' (ohne STATS_PASSWORT: Anmeldung gesperrt)'}`));
