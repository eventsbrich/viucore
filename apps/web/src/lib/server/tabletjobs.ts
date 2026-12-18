// Hintergrund-Jobs rund um die Tablets (jede Minute):
//  • Akku-Schonung: Ladegerät-Steckdose in HA nach Akkustand schalten (z. B. 20–80 %)
//  • Zustand an Home Assistant melden (optional): Akku, lädt, online, Modus, Seite als Sensoren
import { getSetting } from './db';
import { getPage } from './db';
import { getShowing, isOnline, listDevices } from './devices';
import { ha } from './ha';
import { log } from './log';
import { akkuEntscheidung } from '#lib/akku.ts';

const g = globalThis as unknown as { __viucoreAkku?: Map<string, number>; __viucoreHaSent?: Map<string, { json: string; at: number }> };
const lastSwitch = (g.__viucoreAkku ??= new Map());
const sent = (g.__viucoreHaSent ??= new Map());

export async function akkuJob() {
	if (ha.status !== 'verbunden') return;
	for (const d of listDevices()) {
		const sw = d.config.chargeSwitch;
		if (d.status !== 'active' || !sw) continue;
		const st = ha.states.get(sw);
		const app = getShowing(d.id)?.app;
		const decision = akkuEntscheidung({
			battery: app ? app.battery : -1,
			online: isOnline(d.id),
			switchOn: st && st.state !== 'unavailable' && st.state !== 'unknown' ? st.state === 'on' : null,
			min: d.config.chargeMin ?? 20,
			max: d.config.chargeMax ?? 80
		});
		if (!decision) continue;
		// nicht öfter als alle 5 Minuten schalten (falls HA den Zustand verzögert meldet)
		if (Date.now() - (lastSwitch.get(d.id) ?? 0) < 5 * 60_000) continue;
		lastSwitch.set(d.id, Date.now());
		try {
			await ha.callService('homeassistant', decision === 'an' ? 'turn_on' : 'turn_off', {}, { entity_id: sw });
			log.info('tablets', `Akku-Schonung „${d.name}“: Ladegerät ${decision} (Akku ${app && app.battery >= 0 ? app.battery + ' %' : 'unbekannt'})`);
		} catch (e) {
			log.warn('tablets', `Akku-Schonung „${d.name}“: ${(e as Error).message}`);
		}
	}
}

const slugify = (s: string) =>
	s
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_|_$/g, '')
		.slice(0, 40) || 'tablet';

export const haSensorsOn = () => getSetting('tablet_ha_sensoren', false);

/** Welche Entitäten ein Tablet in HA bekommt (auch für die Anzeige in der Verwaltung) */
export function tabletEntities(name: string, id: string) {
	const base = 'viucore_' + slugify(name || id.slice(0, 8));
	return { akku: `sensor.${base}_akku`, laedt: `binary_sensor.${base}_laedt`, online: `binary_sensor.${base}_online`, modus: `sensor.${base}_modus`, seite: `sensor.${base}_seite` };
}

export async function haSensorJob() {
	if (!haSensorsOn() || ha.status !== 'verbunden') return;
	for (const d of listDevices()) {
		if (d.status !== 'active') continue;
		const s = getShowing(d.id);
		const online = isOnline(d.id);
		const e = tabletEntities(d.name, d.id);
		const n = d.name || 'Tablet';
		const dev = { viucore_tablet: d.id };
		const list: [string, string, Record<string, unknown>][] = [
			[e.online, online ? 'on' : 'off', { friendly_name: `${n} online`, device_class: 'connectivity', ...dev }],
			[e.modus, online ? ({ seite: 'Seite', schoner: 'Bildschirmschoner', nacht: 'Nacht' } as Record<string, string>)[s?.mode ?? ''] ?? (s?.mode || 'unbekannt') : 'offline', { friendly_name: `${n} Modus`, icon: 'mdi:tablet', ...dev }],
			[e.seite, online && s?.page ? (getPage(s.page)?.title ?? s.page) : 'unbekannt', { friendly_name: `${n} Seite`, icon: 'mdi:page-layout-body', slug: s?.page ?? '', ...dev }]
		];
		if (s?.app && s.app.battery >= 0) {
			list.push([e.akku, String(s.app.battery), { friendly_name: `${n} Akku`, unit_of_measurement: '%', device_class: 'battery', state_class: 'measurement', ...dev }]);
			list.push([e.laedt, s.app.charging ? 'on' : 'off', { friendly_name: `${n} lädt`, device_class: 'battery_charging', ...dev }]);
		}
		for (const [id, state, attr] of list) {
			const json = JSON.stringify([state, attr]);
			const prev = sent.get(id);
			// nur bei Änderung – und alle 10 Minuten erneut (falls HA neu gestartet wurde)
			if (prev && prev.json === json && Date.now() - prev.at < 10 * 60_000) continue;
			try {
				await ha.setState(id, state, attr);
				sent.set(id, { json, at: Date.now() });
			} catch (err) {
				log.warn('tablets', `Sensor ${id}: ${(err as Error).message}`);
				return;
			}
		}
	}
}
