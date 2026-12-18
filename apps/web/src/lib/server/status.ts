// Zustand der Installation auf einen Blick: Tablets, HA, Warnungen (Übersicht, Menü-Hinweise, E-Mail-Benachrichtigungen)
import { getShowing, isOnline, listDevices } from './devices';
import { appInfo } from './appdist';
import { ha } from './ha';
import { updateInfo } from './updates';
import { komponentenLage } from './komponenten';
import { hardwareWarnings } from './hardware';
import { systemWarnungen } from './systeme';
import { STATS_AUS, statistikWahl } from './statistik';
import { getSetting } from './db';

export interface Warning {
	key: string; // stabil, z. B. für „schon gemeldet“
	level: 'rot' | 'gelb' | 'info';
	text: string;
	href: string;
}

export function ago(t: number) {
	if (!t) return 'nie';
	const m = Math.round((Date.now() - t) / 60_000);
	if (m < 1) return 'gerade eben';
	if (m < 60) return `vor ${m} Min`;
	const h = Math.round(m / 60);
	return h < 48 ? `vor ${h} Std` : `vor ${Math.round(h / 24)} Tagen`;
}

export function installStatus() {
	const devices = listDevices();
	const app = appInfo();
	const tablets = devices
		.filter((d) => d.status === 'active')
		.map((d) => {
			const s = getShowing(d.id);
			return {
				id: d.id,
				name: d.name,
				online: isOnline(d.id),
				lastSeen: d.lastSeen,
				page: s?.page ?? '',
				mode: s?.mode ?? '',
				w: s?.w ?? 0,
				h: s?.h ?? 0,
				battery: s?.app && s.app.battery >= 0 ? s.app.battery : null,
				charging: s?.app?.charging ?? null,
				appVersion: s?.app?.version ?? null,
				appCode: s?.app?.versionCode ?? null
			};
		});
	const pending = devices.filter((d) => d.status === 'pending' && d.lastSeen > Date.now() - 30 * 60_000).length;

	const warnings: Warning[] = [];
	if (ha.status !== 'verbunden') {
		warnings.push({
			key: 'ha',
			level: 'rot',
			text: `${({ fehler: 'Home Assistant ist nicht erreichbar', verbinde: 'Home Assistant verbindet sich …', getrennt: 'Home Assistant ist getrennt' } as Record<string, string>)[ha.status] ?? 'Home Assistant: ' + ha.status}${ha.lastError ? ' – ' + ha.lastError : ''}`,
			href: '/admin/ha'
		});
	}
	for (const t of tablets) {
		if (!t.online) warnings.push({ key: `offline:${t.id}`, level: 'gelb', text: `Tablet „${t.name}“ ist offline (zuletzt ${ago(t.lastSeen)})`, href: '/admin/tablets' });
		else if (t.battery != null && t.battery < 20 && !t.charging)
			warnings.push({ key: `akku:${t.id}`, level: 'gelb', text: `Tablet „${t.name}“: Akku nur noch ${t.battery} % und nicht am Ladekabel`, href: '/admin/tablets' });
		if (app && t.appCode != null && t.appCode < app.versionCode)
			warnings.push({ key: `update:${t.id}:${app.versionCode}`, level: 'info', text: `Tablet „${t.name}“: App-Update auf ${app.versionName} bereit`, href: '/admin/tablets' });
	}
	const u = updateInfo();
	if (u.available) warnings.push({ key: `viucore-update:${u.latest}`, level: 'info', text: `ViuCore ${u.latest} ist verfügbar (installiert: ${u.current})`, href: '/admin/updates' });
	// Bestehende Installationen einmal fragen (neue fragt der Einrichtungs-Assistent) – nicht per E-Mail
	if (!STATS_AUS && statistikWahl().teilen === null && getSetting('setup_done', false))
		warnings.push({ key: 'statistik-frage', level: 'info', text: 'Hilf mit, ViuCore zu verbessern: anonyme Nutzungsstatistik teilen?', href: '/admin/updates#statistik' });
	if (pending) warnings.push({ key: 'pending', level: 'info', text: `${pending === 1 ? 'Ein Tablet wartet' : `${pending} Tablets warten`} auf Kopplung`, href: '/admin/tablets' });
	for (const w of [...hardwareWarnings(), ...systemWarnungen()]) warnings.push({ ...w, href: '/admin/system' });
	const k = komponentenLage();
	if (k.kritisch) warnings.push({ key: `komponenten:${k.am}`, level: 'gelb', text: `${k.kritisch} wichtige${k.kritisch === 1 ? 'r' : ''} Sicherheitshinweis${k.kritisch === 1 ? '' : 'e'} zu eingebauten Komponenten – Details unter Sicherheit`, href: '/admin/sicherheit' });

	return { tablets, pending, warnings, app };
}
