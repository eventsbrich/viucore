// Fernzugriff über WireGuard. ViuCore schreibt nur Dateien in data/wireguard/; ein Helfer mit Root-Rechten
// im Container (docker/wg-agent.sh) setzt sie mit `wg setconf` um – Inhalte werden dort nie ausgeführt.
import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { VIUCORE_DATA } from '$app/env/private';
import { getSetting, setSetting } from './db';
import { FERNZUGRIFF_AKTIV } from '#lib/funktionen.ts';

const DIR = join(VIUCORE_DATA, 'wireguard');
const SUBNET = '10.66.0'; // Tunnel-Netz; ViuCore ist 10.66.0.1
export const LISTEN_PORT = 51820; // im Container; nach außen per compose.yaml

export interface WgSettings {
	enabled: boolean;
	endpoint: string; // öffentliche Adresse (DynDNS oder IP)
	port: number; // öffentlicher UDP-Port (Portweiterleitung im Router)
	mode: 'viucore' | 'heimnetz';
	lan: string; // Heimnetz, z. B. 192.168.178.0/24
	dns: string; // optional DNS im Heimnetz-Modus
}
export const DEFAULT_WG: WgSettings = { enabled: false, endpoint: '', port: 51820, mode: 'viucore', lan: '192.168.178.0/24', dns: '' };

interface Peer {
	id: string;
	name: string;
	publicKey: string;
	psk: string;
	host: number; // letzte Stelle der Tunnel-Adresse
	created: number;
}

export const getWg = (): WgSettings => ({ ...DEFAULT_WG, ...getSetting<Partial<WgSettings>>('wireguard', {}) });
const peers = (): Peer[] => getSetting<Peer[]>('secret.wg_peers', []);

// ---------- Schlüssel (X25519, wie `wg genkey`) ----------
const PKCS8_X25519 = Buffer.from('302e020100300506032b656e04220420', 'hex');
function keypair() {
	const { privateKey, publicKey } = generateKeyPairSync('x25519');
	return {
		priv: privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32).toString('base64'),
		pub: publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64')
	};
}
function publicOf(priv: string) {
	const key = createPrivateKey({ key: Buffer.concat([PKCS8_X25519, Buffer.from(priv, 'base64')]), format: 'der', type: 'pkcs8' });
	return createPublicKey(key).export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64');
}
function serverKey(): { priv: string; pub: string } {
	let priv = getSetting('secret.wg_server_key', '');
	if (!priv) {
		priv = keypair().priv;
		setSetting('secret.wg_server_key', priv);
	}
	return { priv, pub: publicOf(priv) };
}

// ---------- Dateien für den Helfer ----------
export function writeAgentFiles() {
	mkdirSync(DIR, { recursive: true });
	const s = getWg();
	const k = serverKey();
	const conf = [
		'[Interface]',
		`PrivateKey = ${k.priv}`,
		`ListenPort = ${LISTEN_PORT}`,
		...peers().flatMap((p) => ['', '[Peer]', `PublicKey = ${p.publicKey}`, `PresharedKey = ${p.psk}`, `AllowedIPs = ${SUBNET}.${p.host}/32`])
	].join('\n');
	writeFileSync(join(DIR, 'wg0.conf'), conf + '\n', { mode: 0o600 });
	writeFileSync(join(DIR, 'interface.env'), `ENABLED=${s.enabled && FERNZUGRIFF_AKTIV ? 1 : 0}\nADDRESS=${SUBNET}.1/24\nMODE=${s.mode}\n`, { mode: 0o600 });
}

export function saveWg(s: WgSettings) {
	setSetting('wireguard', s);
	writeAgentFiles();
}

export const validHost = (h: string) => /^[a-z0-9.-]{3,253}$/i.test(h);
export const validCidr = (c: string) => /^(\d{1,3}\.){3}\d{1,3}\/(8|1[2-9]|2[0-9]|3[0-2])$/.test(c) && c.split('/')[0].split('.').every((n) => Number(n) <= 255);

/** Neues Gerät: Schlüssel erzeugen, Konfiguration genau einmal zurückgeben (der private Schlüssel wird nicht gespeichert) */
export function addPeer(name: string): { id: string; config: string } {
	const list = peers();
	const used = new Set(list.map((p) => p.host));
	let host = 2;
	while (used.has(host) && host < 254) host++;
	if (used.has(host)) throw new Error('Alle Adressen im Tunnel sind belegt.');
	const kp = keypair();
	const p: Peer = { id: crypto.randomUUID().slice(0, 8), name: name.slice(0, 40), publicKey: kp.pub, psk: randomBytes(32).toString('base64'), host, created: Date.now() };
	setSetting('secret.wg_peers', [...list, p]);
	writeAgentFiles();
	return { id: p.id, config: clientConfig(p, kp.priv) };
}

export function removePeer(id: string) {
	setSetting(
		'secret.wg_peers',
		peers().filter((p) => p.id !== id)
	);
	writeAgentFiles();
}

function clientConfig(p: Peer, priv: string) {
	const s = getWg();
	const allowed = s.mode === 'heimnetz' ? `${SUBNET}.0/24, ${s.lan}` : `${SUBNET}.1/32`;
	return [
		'[Interface]',
		`# ViuCore – ${p.name}`,
		`PrivateKey = ${priv}`,
		`Address = ${SUBNET}.${p.host}/32`,
		...(s.mode === 'heimnetz' && s.dns ? [`DNS = ${s.dns}`] : []),
		'',
		'[Peer]',
		`PublicKey = ${serverKey().pub}`,
		`PresharedKey = ${p.psk}`,
		`Endpoint = ${s.endpoint || '[ÖFFENTLICHE-ADRESSE]'}:${s.port}`,
		`AllowedIPs = ${allowed}`,
		'PersistentKeepalive = 25',
		''
	].join('\n');
}

// ---------- Zustand (vom Helfer geschrieben) ----------
export function wgStatus() {
	const read = (f: string) => {
		try {
			return readFileSync(join(DIR, f), 'utf8').trim();
		} catch {
			return '';
		}
	};
	const aliveAt = Number(read('agent.alive')) * 1000;
	const agent = aliveAt > 0 && Date.now() - aliveAt < 20_000;
	const state = read('agent.state');
	const rows = read('status.txt')
		.split('\n')
		.filter(Boolean)
		.map((l) => l.split('\t'));
	const byKey = new Map(rows.map((r) => [r[0], { endpoint: r[2] === '(none)' ? '' : r[2], handshake: Number(r[4]) * 1000, rx: Number(r[5]), tx: Number(r[6]) }]));
	return {
		agent,
		state,
		up: agent && state === 'ok',
		peers: peers().map((p) => {
			const st = byKey.get(p.publicKey);
			return { id: p.id, name: p.name, address: `${SUBNET}.${p.host}`, created: p.created, handshake: st?.handshake || 0, endpoint: st?.endpoint ?? '', rx: st?.rx ?? 0, tx: st?.tx ?? 0 };
		}),
		serverPublicKey: serverKey().pub,
		tunnelAddress: `${SUBNET}.1`
	};
}

export const wgFilesReady = () => existsSync(join(DIR, 'wg0.conf')) && statSync(join(DIR, 'wg0.conf')).size > 0;
