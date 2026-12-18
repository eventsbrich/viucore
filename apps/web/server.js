// Startserver für das Docker-Image.
// SvelteKit (adapter-node) nimmt ohne Angabe "https" als Protokoll an. Im Heimnetz läuft ViuCore aber meist über
// http://<ip>:8080 – dann würden Formulare als "Cross-site" abgelehnt und der HA-Login zeigte auf https.
// Hier setzen wir das tatsächliche Protokoll; ein vorgeschalteter Reverse-Proxy (X-Forwarded-Proto) hat Vorrang.
//
// HTTPS (Verwaltung → HTTPS): Liegen <data>/tls/server.crt und server.key vor, lauscht ViuCore zusätzlich auf
// HTTPS_PORT (8443). Die Dateien werden alle 10 s geprüft – neues Zertifikat wird ohne Neustart übernommen,
// fehlen sie, wird HTTPS beendet.
import http from 'node:http';
import https from 'node:https';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

process.env.PROTOCOL_HEADER ||= 'x-forwarded-proto';
const { handler } = await import('./build/handler.js');

const port = Number(process.env.PORT || 8080);
const httpsPort = Number(process.env.HTTPS_PORT || 8443);
const host = process.env.HOST || '0.0.0.0';
const tlsDir = join(process.env.VIUCORE_DATA || '/data', 'tls');

const weiter = (proto) => (req, res) => {
	if (!req.headers['x-forwarded-proto']) req.headers['x-forwarded-proto'] = proto;
	handler(req, res, () => {
		res.statusCode = 404;
		res.end('Nicht gefunden');
	});
};

// Ruhende Verbindungen länger offen halten: Android (App, Widgets) nutzt sie bis zu Minuten später wieder –
// schließt der Server nach Nodes Standard von 5 s, scheitert dort ein POST ohne Wiederholung.
const lang = (srv) => ((srv.keepAliveTimeout = 65_000), (srv.headersTimeout = 70_000), srv);
lang(http.createServer(weiter('http'))).listen(port, host, () => console.log(`ViuCore läuft auf http://${host}:${port}`));

let server = null;
let stand = '';
function tlsPruefen() {
	let jetzt = '';
	try {
		jetzt = String(statSync(join(tlsDir, 'server.crt')).mtimeMs) + '/' + String(statSync(join(tlsDir, 'server.key')).mtimeMs);
	} catch {
		jetzt = '';
	}
	if (jetzt === stand) return;
	stand = jetzt;
	if (!jetzt) {
		if (server) {
			server.close();
			server = null;
			console.log('HTTPS beendet');
		}
		return;
	}
	try {
		const opt = { key: readFileSync(join(tlsDir, 'server.key')), cert: readFileSync(join(tlsDir, 'server.crt')), minVersion: 'TLSv1.2' };
		if (server) {
			server.setSecureContext(opt);
			console.log('HTTPS-Zertifikat neu geladen');
		} else {
			server = lang(https.createServer(opt, weiter('https')));
			server.on('error', (e) => {
				console.error('HTTPS:', e.message);
				server = null;
				stand = '';
			});
			server.listen(httpsPort, host, () => console.log(`ViuCore läuft auch auf https://${host}:${httpsPort}`));
		}
	} catch (e) {
		console.error('HTTPS-Zertifikat unlesbar:', e.message);
	}
}
tlsPruefen();
setInterval(tlsPruefen, 10_000).unref();
