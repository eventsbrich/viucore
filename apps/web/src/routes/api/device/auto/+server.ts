// Android Auto (ViuCore-App im Auto): Favoriten dieses Geräts mit eigenem Namen, Zustand und den paar Werten,
// die die Detailansicht braucht. Geschaltet wird über /api/call (prüft Freigabe, „Nur anzeigen“, Schlösser, PIN).
//   GET /api/device/auto
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ha } from '#lib/server/ha.ts';
import { brauchtPin } from '#lib/server/pin.ts';
import { log } from '#lib/server/log.ts';

/** Wie das Auto mit der Entität umgeht */
type Art = 'schalten' | 'ausloesen' | 'tor' | 'heizung' | 'auswahl' | 'schloss' | 'wert';

function art(id: string): Art {
	const d = id.split('.')[0];
	if (['light', 'switch', 'fan', 'input_boolean', 'humidifier', 'siren'].includes(d)) return 'schalten';
	if (['scene', 'script', 'button', 'input_button'].includes(d)) return 'ausloesen';
	if (d === 'cover') return 'tor';
	if (d === 'climate' || d === 'water_heater') return d === 'climate' ? 'heizung' : 'wert';
	if (d === 'select' || d === 'input_select') return 'auswahl';
	if (d === 'lock') return 'schloss';
	return 'wert';
}

const zahl = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export const GET: RequestHandler = ({ locals, getClientAddress }) => {
	if (locals.device?.status !== 'active') {
		log.warn('auto', `Android-Auto-Abfrage ohne gekoppeltes Gerät von ${getClientAddress()}`);
		error(401, 'Nur für gekoppelte Geräte');
	}
	const d = locals.device;
	const favoriten = d.config.auto ?? [];
	const states = new Map(ha.pick(favoriten.map((f) => f.e)).map((s) => [s.entity_id, s]));
	const items = favoriten.map((f) => {
		const st = states.get(f.e);
		const a = (st?.attributes ?? {}) as Record<string, unknown>;
		const k = art(f.e);
		const extra: Record<string, unknown> = {};
		if (k === 'heizung') {
			extra.ist = zahl(a.current_temperature);
			extra.soll = zahl(a.temperature);
			extra.schritt = zahl(a.target_temp_step) ?? 0.5;
			extra.min = zahl(a.min_temp);
			extra.max = zahl(a.max_temp);
			extra.aktion = String(a.hvac_action ?? '');
		}
		if (k === 'auswahl') extra.optionen = (Array.isArray(a.options) ? a.options : []).map(String).slice(0, 20);
		if (k === 'tor') extra.position = zahl(a.current_position);
		if (f.e.startsWith('light.') && typeof a.brightness === 'number') extra.helligkeit = Math.round((a.brightness / 255) * 100);
		return {
			id: f.e,
			n: f.n || String(a.friendly_name ?? f.e),
			s: st?.state ?? 'unavailable',
			u: String(a.unit_of_measurement ?? ''),
			dc: String(a.device_class ?? ''),
			art: k,
			pin: brauchtPin([f.e]),
			...extra
		};
	});
	return json({ titel: d.name, nurAnzeigen: !!d.config.readOnly, items }, { headers: { 'cache-control': 'no-store' } });
};
