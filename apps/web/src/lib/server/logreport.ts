// Protokoll-Export: Kopf mit Systemangaben (ohne Zugangsdaten) + Protokolldateien
import { arch, freemem, platform, totalmem } from 'node:os';
import { getSetting } from './db';
import { ha } from './ha';
import { installStatus } from './status';
import { getLogSettings, logText } from './log';
import { uptimeText, viucoreVersion } from './version';
import { appInfo } from './appdist';
import { listPages } from './db';

export function reportName() {
	const d = new Date();
	const p = (n: number) => String(n).padStart(2, '0');
	return `viucore-protokoll-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.txt`;
}

export function buildReport(maxBytes?: number): string {
	const s = installStatus();
	const app = appInfo();
	const l = getLogSettings();
	const lines = [
		'ViuCore – Protokoll',
		'====================',
		`Erstellt:        ${new Date().toLocaleString('de-DE')}`,
		`Installation:    ${getSetting('instance_name', 'ViuCore')}`,
		`Version:         ${viucoreVersion()} · Tablet-App ${app?.versionName ?? '–'}`,
		`System:          ${platform()} ${arch()} · Node ${process.versions.node} · läuft seit ${uptimeText()}`,
		`Speicher:        ${Math.round(process.memoryUsage().rss / 1048576)} MB belegt, ${Math.round(freemem() / 1048576)} von ${Math.round(totalmem() / 1048576)} MB frei`,
		`Home Assistant:  ${ha.status}${ha.lastError ? ' – ' + ha.lastError : ''}`,
		`Seiten:          ${listPages().length}`,
		`Protokollstufe:  ${l.level}`,
		'',
		'Tablets:',
		...(s.tablets.length
			? s.tablets.map((t) => `  - ${t.name}: ${t.online ? 'online' : 'offline'}, Seite ${t.page || '–'}, ${t.w}×${t.h}, App ${t.appVersion ?? '–'}, Akku ${t.battery ?? '–'} %`)
			: ['  (keine)']),
		`  wartend auf Kopplung: ${s.pending}`,
		'',
		'Hinweise:',
		...(s.warnings.length ? s.warnings.map((w) => `  - [${w.level}] ${w.text}`) : ['  (keine)']),
		'',
		'Zugangsdaten (Tokens, Passwörter) sind unkenntlich gemacht.',
		'',
		'--- Protokoll ---',
		''
	];
	return lines.join('\n') + (logText(maxBytes) || '(leer – Protokollstufe war „aus“ oder es gab noch keine Meldungen)\n');
}
