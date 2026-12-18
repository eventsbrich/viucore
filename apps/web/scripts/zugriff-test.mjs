#!/usr/bin/env node
// Rauchtest der Zugriffsregeln (M9): startet den gebauten Server mit leerem Datenordner und prüft,
// dass geschützte Bereiche ohne Anmeldung gesperrt und öffentliche erreichbar sind – vor und nach der Ersteinrichtung.
// Aufruf in apps/web nach „npm run build“:  node scripts/zugriff-test.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, scryptSync } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const PORT = 18000 + Math.floor(Math.random() * 1000);
const B = `http://127.0.0.1:${PORT}`;
const daten = mkdtempSync(join(tmpdir(), 'viucore-zugriff-'));
const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT), HTTPS_PORT: String(PORT + 1), VIUCORE_DATA: daten, VIUCORE_INSTANZ: 'dev' }, stdio: ['ignore', 'ignore', 'inherit'] });
// JSON statt Formular – sonst greift schon die CSRF-Sperre von SvelteKit und die Anmeldeprüfung wird nicht getestet
const JSON_KOPF = { 'content-type': 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fehler = 0;

async function status(pfad, init = {}) {
	const r = await fetch(B + pfad, { redirect: 'manual', ...init });
	return { code: r.status, ort: r.headers.get('location') ?? '' };
}
function erwarte(name, ist, ok) {
	const gut = ok(ist);
	if (!gut) fehler++;
	console.log(`${gut ? '✓' : '✗'} ${name} → ${ist.code}${ist.ort ? ' ' + ist.ort : ''}`);
}
const gesperrt = (s) => s.code === 401 || s.code === 403 || (s.code === 303 && /\/(login|setup)/.test(s.ort));
const offen = (s) => s.code === 200;

try {
	for (let i = 0; i < 60; i++) {
		try {
			if ((await fetch(B + '/api/health')).ok) break;
		} catch {}
		await sleep(500);
	}
	console.log('— vor der Ersteinrichtung');
	for (const p of ['/api/call', '/api/pages', '/api/stream', '/api/admin/x', '/mcp']) erwarte(`POST ${p}`, await status(p, { method: 'POST', headers: JSON_KOPF, body: '{}' }), (s) => s.code === 401);
	for (const p of ['/admin', '/edit/start', '/konto']) erwarte(`GET ${p}`, await status(p), gesperrt);
	for (const p of ['/api/health', '/lizenz', '/.well-known/security.txt', '/tls']) erwarte(`GET ${p}`, await status(p), offen);

	// Admin anlegen (wie der Assistent), dann ohne Anmeldung prüfen
	const db = new DatabaseSync(join(daten, 'viucore.db'));
	const salt = randomBytes(16);
	db.prepare('INSERT INTO users (id, name, pass_hash, role, created) VALUES (?, ?, ?, ?, ?)').run('test-admin', 'admin', `scrypt$${salt.toString('hex')}$${scryptSync(randomBytes(12).toString('hex'), salt, 64).toString('hex')}`, 'admin', Date.now());
	db.close();
	console.log('— nach der Ersteinrichtung, ohne Anmeldung');
	for (const p of ['/admin', '/admin/benutzer', '/admin/sicherheit', '/admin/https', '/edit/start', '/haus', '/konto', '/tablets', '/admin/sicherung/download']) erwarte(`GET ${p}`, await status(p), gesperrt);
	for (const p of ['/api/call', '/api/pages', '/api/entities', '/api/device/https', '/api/geraete', '/api/hardware', '/api/v1/tablets', '/mcp']) erwarte(`API ${p}`, await status(p, p.startsWith('/api/v1') ? {} : { method: 'POST', headers: JSON_KOPF, body: '{}' }), (s) => s.code === 401);
	erwarte('POST /admin/benutzer?/create (fremde Herkunft)', await status('/admin/benutzer?/create', { method: 'POST', headers: { origin: 'https://boese.example', 'content-type': 'application/x-www-form-urlencoded' }, body: 'name=x' }), (s) => s.code === 403 || gesperrt(s));
	erwarte('GET /login', await status('/login'), offen);
	erwarte('Weiterleitung nach Anmeldung nur intern', await status('/login?next=//boese.example'), offen);
} catch (e) {
	fehler++;
	console.error('Test abgebrochen:', e);
} finally {
	server.kill();
	await sleep(300);
	try {
		rmSync(daten, { recursive: true, force: true });
	} catch {}
}
console.log(fehler ? `\n${fehler} Fehler` : '\nAlle Zugriffsregeln wie erwartet');
process.exit(fehler ? 1 : 0);
