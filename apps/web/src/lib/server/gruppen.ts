// Schaltergruppen: Speicher, virtuelle Entitäten „gruppe.*“ und Schalten aller Mitglieder auf einmal.
// Home Assistant bleibt unverändert – die Gruppe gibt es nur in ViuCore.
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import { log } from './log';
import { GRUPPE_DOMAIN, GRUPPE_MITGLIEDER, TOR_KLASSEN, gruppeAn, gruppenId, gruppenZustand, leereGruppe, type Gruppe } from '#lib/gruppen.ts';

const KEY = 'gruppen';
export const listGruppen = (): Gruppe[] => getSetting<Gruppe[]>(KEY, []).map((g) => ({ ...leereGruppe(), ...g }));
let cache: Gruppe[] | null = null;
const alle = () => (cache ??= listGruppen());

const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;

export function speichereGruppe(input: Partial<Gruppe>, alteId = ''): Gruppe {
	const name = String(input.name ?? '').trim().slice(0, 60);
	if (!name) throw new Error('Bitte einen Namen eingeben.');
	const mitglieder = [...new Set((input.mitglieder ?? []).map(String))].filter(
		(id) => ENTITY.test(id) && GRUPPE_MITGLIEDER.includes(id.split('.')[0]) && !(id.startsWith('cover.') && TOR_KLASSEN.includes(String(ha.states.get(id)?.attributes.device_class ?? '')))
	);
	if (mitglieder.length < 2) throw new Error('Bitte mindestens zwei Geräte wählen.');
	const liste = listGruppen();
	let id = alteId || gruppenId(name) || 'gruppe';
	if (!alteId) for (let n = 2; liste.some((g) => g.id === id); n++) id = `${gruppenId(name) || 'gruppe'}_${n}`;
	const g: Gruppe = { id, name, mitglieder: mitglieder.slice(0, 30), modus: input.modus === 'alle' ? 'alle' : 'eine' };
	const i = liste.findIndex((x) => x.id === id);
	if (i >= 0) liste[i] = g;
	else liste.push(g);
	setSetting(KEY, liste);
	cache = null;
	aktualisiere();
	return g;
}

export function loescheGruppe(id: string) {
	setSetting(KEY, listGruppen().filter((g) => g.id !== id));
	cache = null;
	ha.removeVirtual(`${GRUPPE_DOMAIN}.${id}`);
}

/** Mitglieder einer Entität, falls sie eine Gruppe ist (sonst die Entität selbst) */
export function aufloesen(id: string): string[] {
	if (!id.startsWith(GRUPPE_DOMAIN + '.')) return [id];
	return alle().find((g) => `${GRUPPE_DOMAIN}.${g.id}` === id)?.mitglieder ?? [];
}

/** Virtuelle Zustände neu berechnen (nur geänderte werden gemeldet) */
function aktualisiere(nur?: string) {
	for (const g of alle()) {
		if (nur && !g.mitglieder.includes(nur)) continue;
		const id = `${GRUPPE_DOMAIN}.${g.id}`;
		const z = gruppenZustand(g, (m) => ha.states.get(m));
		const alt = ha.states.get(id);
		if (alt && alt.state === z.state && JSON.stringify(alt.attributes) === JSON.stringify(z.attributes)) continue;
		ha.setVirtual(id, z.state, z.attributes);
	}
}

const AN_AUS = new Set(['turn_on', 'turn_off', 'toggle']);
const ROLLO = new Set(['open_cover', 'close_cover', 'stop_cover', 'set_cover_position']);

/** Dienstaufruf mit Gruppen als Ziel in Aufrufe für die Mitglieder zerlegen (null = keine Gruppe beteiligt) */
function zerlege(domain: string, service: string, data: Record<string, unknown>, target?: Record<string, unknown>) {
	const roh = ([] as unknown[]).concat(target?.entity_id ?? [], data.entity_id ?? []).filter((x): x is string => typeof x === 'string');
	const gruppen = roh.filter((id) => id.startsWith(GRUPPE_DOMAIN + '.'));
	if (!gruppen.length) return null;
	if (!AN_AUS.has(service) && !ROLLO.has(service)) throw new Error(`Gruppen können nur ein-/ausgeschaltet bzw. hoch-/runtergefahren werden (nicht ${domain}.${service}).`);
	const rest = roh.filter((id) => !id.startsWith(GRUPPE_DOMAIN + '.'));
	const { entity_id: _weg, ...daten } = data;
	const aufrufe: { domain: string; service: string; data: Record<string, unknown>; target: { entity_id: string[] } }[] = [];
	if (rest.length) aufrufe.push({ domain, service, data: daten, target: { entity_id: rest } });
	for (const gid of gruppen) {
		const m = aufloesen(gid);
		if (!m.length) continue;
		// Umschalten: einheitlich – ist die Gruppe an (Rollos: offen), geht alles aus/zu, sonst an/auf
		const s = service === 'toggle' ? (gruppeAn(ha.states.get(gid)?.state) ? 'turn_off' : 'turn_on') : service;
		const rollos = m.filter((id) => id.startsWith('cover.'));
		const andere = m.filter((id) => !id.startsWith('cover.'));
		// Rollos: an = hoch, aus = runter; Stopp/Position nur für Rollos
		const rolloDienst = s === 'turn_on' ? 'open_cover' : s === 'turn_off' ? 'close_cover' : s;
		if (rollos.length) aufrufe.push({ domain: 'cover', service: rolloDienst, data: s === 'set_cover_position' ? daten : {}, target: { entity_id: rollos } });
		const anderDienst = s === 'open_cover' ? 'turn_on' : s === 'close_cover' ? 'turn_off' : AN_AUS.has(s) ? s : '';
		if (andere.length && anderDienst) {
			// Helligkeit o. Ä. nur, wenn alle übrigen Mitglieder Lichter sind
			if (andere.every((id) => id.startsWith('light.')) && anderDienst === 'turn_on' && Object.keys(daten).length && !rollos.length) aufrufe.push({ domain: 'light', service: anderDienst, data: daten, target: { entity_id: andere } });
			else aufrufe.push({ domain: 'homeassistant', service: anderDienst, data: {}, target: { entity_id: andere } });
		}
	}
	log.info('gruppe', `${domain}.${service} ${gruppen.join(', ')} → ${aufrufe.map((a) => `${a.domain}.${a.service} ${a.target.entity_id.length}×`).join(', ')}`);
	return aufrufe;
}

type GState = { off?: () => void };
const g = globalThis as unknown as { __viucoreGruppen?: GState };
const st: GState = (g.__viucoreGruppen ??= {});

/** Einmal beim Start */
export function startGruppen() {
	ha.zerleger.set('gruppe', zerlege);
	ha.nachLaden.set('gruppe', () => aktualisiere());
	if (st.off) return;
	st.off = ha.subscribe((s) => {
		if (!s.entity_id.startsWith(GRUPPE_DOMAIN + '.')) aktualisiere(s.entity_id);
	});
	aktualisiere();
}
