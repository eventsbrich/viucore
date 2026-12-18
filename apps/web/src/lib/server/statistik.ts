// Nutzungsstatistik – zwei Stufen, beide an den ViuCore-Statistikdienst (Standard https://stats.brich.me):
//
// 1. Versionsabfrage (alle Installationen, ohne Einwilligung): einmal am Tag „gibt es Neues?“ mit Version, Kanal und
//    Prozessor-Art. Keine ID, keine Gerätedaten, nichts aus dem Zuhause – daraus entsteht nur eine grobe Gesamtzahl.
// 2. Nutzungsbericht (nur mit Einwilligung, Opt-in): zufällige Installations-ID, Art der Installation, Server-Hardware,
//    Anzahl und Modelle der Tablets (Modell, Android-Version, App/Fully/Browser, Bildschirmgröße). Einmal am Tag.
//    Widerruf löscht die ID hier und bittet den Dienst, den Eintrag zu löschen.
//
// Abschalten komplett: VIUCORE_STATS_URL=aus. Test-Instanz (dev) sendet nie etwas von selbst.
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { deleteSetting, getSetting, setSetting } from './db';
import { getShowing, listDevices, type Device } from './devices';
import { getUpdateSettings } from './updates';
import { viucoreVersion } from './version';
import { hardware } from './hardware';
import { IS_DEV } from './instanz';
import { log } from './log';

const URL_ROH = (process.env.VIUCORE_STATS_URL ?? '').trim();
export const STATS_AUS = /^(aus|off|0|false|nein)$/i.test(URL_ROH);
export const STATS_URL = (STATS_AUS ? '' : URL_ROH || 'https://stats.brich.me').replace(/\/+$/, '');
const TAG = 86400_000;

export interface StatistikWahl {
	teilen: boolean | null; // null = noch nicht gefragt / nicht entschieden
	am: number;
}
interface Stand {
	version: number; // letzte Versionsabfrage
	bericht: number; // letzter Bericht
	fehler: string;
}
export interface GeraetInfo {
	modell: string;
	hersteller: string;
	android: string;
	client: 'app' | 'fully' | 'browser';
	app: string;
	breite: number;
	hoehe: number;
}
export interface Bericht {
	id: string;
	version: string;
	kanal: 'stable' | 'beta';
	arch: string;
	art: 'docker' | 'ha-addon' | 'node';
	plattform: string;
	sprache: 'de' | 'en';
	tablets: number;
	geraete: GeraetInfo[];
}

export const statistikWahl = (): StatistikWahl => ({ teilen: null, am: 0, ...getSetting<Partial<StatistikWahl>>('statistik', {}) });
const stand = (): Stand => ({ version: 0, bericht: 0, fehler: '', ...getSetting<Partial<Stand>>('statistik_stand', {}) });
const setStand = (p: Partial<Stand>) => setSetting('statistik_stand', { ...stand(), ...p });
const arch = () => (['arm64', 'x64', 'arm', 'ia32'].includes(process.arch) ? process.arch : 'andere');
const timeout = () => AbortSignal.timeout(10_000);

// ---------- Tablet-Modell erkennen ----------
/** Aus Bericht der App (genau) oder aus dem User-Agent (Browser, Fully Kiosk) */
export function geraetInfo(d: Device): GeraetInfo {
	const r = getShowing(d.id);
	const ua = d.userAgent || '';
	const client: GeraetInfo['client'] = r?.app || /ViuCoreDisplay\//.test(ua) ? 'app' : /Fully/i.test(ua) ? 'fully' : 'browser';
	let modell = '';
	let hersteller = '';
	let android = '';
	if (r?.app?.model) {
		const [h, ...m] = r.app.model.trim().split(/\s+/);
		hersteller = m.length ? h : '';
		modell = m.length ? m.join(' ') : h;
		android = r.app.android;
	} else {
		const a = ua.match(/Android\s+([\d.]+);\s*(?:[a-z]{2}[-_][a-z]{2};\s*)?([^;)]+?)(?:\s+Build\/|\)|;)/i);
		if (a) {
			android = a[1].split('.')[0];
			modell = a[2].trim();
			if (modell === 'K' || /^wv$/i.test(modell)) modell = ''; // Chrome kürzt das Modell auf „K“
		} else if (/iPad/.test(ua)) modell = 'iPad';
		else if (/iPhone/.test(ua)) modell = 'iPhone';
		else if (/Windows NT|Macintosh|X11; Linux|CrOS/.test(ua)) modell = 'Desktop-Browser';
		if (/Silk\//.test(ua) && !modell) modell = 'Fire-Tablet (Silk)';
	}
	const kurz = (s: string, n: number) => s.replace(/[^\p{L}\p{N} ._()+-]/gu, '').slice(0, n);
	return {
		modell: kurz(modell, 40) || 'unbekannt',
		hersteller: kurz(hersteller, 30),
		android: kurz(android, 10),
		client,
		app: kurz(r?.app?.version ?? '', 20),
		breite: r?.w ?? 0,
		hoehe: r?.h ?? 0
	};
}

function art(): Bericht['art'] {
	if (process.env.SUPERVISOR_TOKEN) return 'ha-addon';
	if (existsSync('/.dockerenv') || existsSync('/run/.containerenv')) return 'docker';
	return 'node';
}

/** Genau das, was gesendet würde (für „Was wird gesendet?“) – ohne Einwilligung mit Platzhalter-ID */
export function berichtVorschau(): Bericht {
	let plattform = '';
	try {
		plattform = hardware(false).model;
	} catch {}
	const aktiv = listDevices().filter((d) => d.status === 'active');
	const sp = getSetting<string>('sprache', 'auto');
	return {
		id: getSetting<string>('statistik_id', '') || '00000000-0000-4000-8000-000000000000',
		version: viucoreVersion(),
		kanal: getUpdateSettings().channel,
		arch: arch(),
		art: art(),
		plattform: plattform.replace(/[^\p{L}\p{N} ._()+-]/gu, '').slice(0, 60),
		sprache: sp === 'en' ? 'en' : 'de',
		tablets: aktiv.length,
		geraete: aktiv.slice(0, 50).map(geraetInfo)
	};
}
/** Adresse der Versionsabfrage (für die Anzeige) */
export const versionsUrl = () => `${STATS_URL}/v1/version?v=${encodeURIComponent(viucoreVersion())}&kanal=${getUpdateSettings().channel}&arch=${arch()}`;

// ---------- Senden ----------
async function versionMelden() {
	if (!STATS_URL || !/^\d+\.\d+\.\d+/.test(viucoreVersion())) return;
	const r = await fetch(versionsUrl(), { signal: timeout() });
	if (!r.ok && r.status !== 204) throw new Error(`Statistikdienst antwortet mit ${r.status}`);
	setStand({ version: Date.now() });
}

async function berichtSenden() {
	if (!STATS_URL || statistikWahl().teilen !== true) return;
	let id = getSetting<string>('statistik_id', '');
	if (!id) setSetting('statistik_id', (id = randomUUID()));
	const r = await fetch(`${STATS_URL}/v1/bericht`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...berichtVorschau(), id }), signal: timeout() });
	if (!r.ok && r.status !== 204) throw new Error(`Statistikdienst antwortet mit ${r.status}`);
	setStand({ bericht: Date.now(), fehler: '' });
}

/** Hintergrundjob (stündlich aufgerufen): je einmal am Tag */
export async function statistikWennFaellig() {
	if (IS_DEV || !STATS_URL) return;
	const s = stand();
	try {
		if (Date.now() - s.version > TAG) await versionMelden();
		if (statistikWahl().teilen === true && Date.now() - s.bericht > TAG) await berichtSenden();
	} catch (e) {
		const msg = (e as Error).name === 'TimeoutError' || /fetch failed/.test((e as Error).message) ? 'Statistikdienst nicht erreichbar' : (e as Error).message;
		setStand({ fehler: msg, version: s.version || Date.now() - TAG + 3600_000 }); // in einer Stunde erneut
		log.warn('statistik', msg);
	}
}

/** Einwilligung erteilen oder widerrufen */
export async function statistikWaehlen(teilen: boolean) {
	const vorher = statistikWahl().teilen;
	setSetting('statistik', { teilen, am: Date.now() } satisfies StatistikWahl);
	log.info('statistik', teilen ? 'Anonyme Nutzungsstatistik: eingeschaltet' : 'Anonyme Nutzungsstatistik: ausgeschaltet');
	if (teilen) {
		if (!IS_DEV) berichtSenden().catch((e) => setStand({ fehler: (e as Error).message }));
		return;
	}
	// Widerruf: ID vergessen und den Dienst um Löschung bitten
	const id = getSetting<string>('statistik_id', '');
	deleteSetting('statistik_id');
	setStand({ bericht: 0 });
	if (vorher === true && id && STATS_URL)
		fetch(`${STATS_URL}/v1/loeschen`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }), signal: timeout() }).catch(() => {});
}

/** Für die Verwaltung */
export function statistikInfo() {
	const w = statistikWahl();
	const s = stand();
	return { teilen: w.teilen, am: w.am, aus: STATS_AUS, url: STATS_URL, letzteVersion: s.version, letzterBericht: s.bericht, fehler: s.fehler, dev: IS_DEV, vorschau: berichtVorschau(), versionsUrl: STATS_URL ? versionsUrl() : '' };
}
