// Hausmodell speichern, Bilder ablegen, Netzwerk-Clients zählen und Fotos per KI (Home Assistant „AI Task“) auswerten
import { mkdirSync, readFileSync, writeFileSync, existsSync, unlinkSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { VIUCORE_DATA } from '$app/env/private';
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import { log } from './log';
import { emptyModel, houseEntities, type HouseModel } from '#lib/house/model.ts';

const DIR = join(VIUCORE_DATA, 'house');

export function getHouse(): HouseModel | null {
	return getSetting<HouseModel | null>('house', null);
}
export function saveHouse(m: HouseModel) {
	m.updated = Date.now();
	setSetting('house', m);
}
export const houseOrEmpty = () => getHouse() ?? emptyModel();
export const houseIds = () => houseEntities(getHouse());

// ---------- Bilder ----------
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export function saveImage(buf: Buffer, type: string): string {
	const ext = TYPES[type];
	if (!ext) throw new Error('Nur JPG, PNG oder WebP');
	if (buf.length > 15 * 1024 * 1024) throw new Error('Bild ist größer als 15 MB');
	mkdirSync(DIR, { recursive: true });
	const name = `${randomUUID()}.${ext}`;
	writeFileSync(join(DIR, name), buf);
	return name;
}
export function readImage(name: string): { buf: Buffer; type: string } | null {
	if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) return null;
	const p = join(DIR, name);
	if (!existsSync(p)) return null;
	const ext = name.split('.').pop()!;
	return { buf: readFileSync(p), type: ext === 'jpg' ? 'image/jpeg' : `image/${ext}` };
}
/** Bilder löschen, die weder im Modell noch im Assistenten-Entwurf vorkommen */
export function cleanupImages(keep: string[]) {
	if (!existsSync(DIR)) return;
	const m = JSON.stringify(getHouse() ?? '') + JSON.stringify(getSetting('house_draft', ''));
	for (const f of readdirSync(DIR)) if (!keep.includes(f) && !m.includes(f)) unlinkSync(join(DIR, f));
}

// ---------- Netzwerk: Clients je Gerät aus device_tracker-Attributen ----------
export function netClients(): Record<string, { clients: number; names: string[] }> {
	const m = getHouse();
	const out: Record<string, { clients: number; names: string[] }> = {};
	if (!m) return out;
	const trackers = [...ha.states.values()].filter((s) => s.entity_id.startsWith('device_tracker.') && s.state === 'home');
	for (const f of m.floors)
		for (const d of f.net) {
			const [k, v] = d.match.split('=').map((s) => s.trim());
			if (!k || !v) continue;
			const hit = trackers.filter((s) => String(s.attributes[k] ?? '').toLowerCase() === v.toLowerCase());
			out[d.id] = { clients: hit.length, names: hit.slice(0, 30).map((s) => String(s.attributes.friendly_name ?? s.entity_id)) };
		}
	return out;
}

/** Vorschläge für Entitäten eines Netzwerkgeräts anhand eines Suchbegriffs (FRITZ!, UniFi, MikroTik) */
export function netAutofill(term: string): Record<string, string> {
	const t = term.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
	const all = [...ha.states.values()].filter((s) => !t || s.entity_id.includes(t) || String(s.attributes.friendly_name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').includes(t));
	const find = (dom: string[], re: RegExp) => all.find((s) => dom.includes(s.entity_id.split('.')[0]) && re.test(s.entity_id))?.entity_id ?? '';
	return {
		statusEntity: find(['binary_sensor'], /verbindung|connect|wan_status|_state$|online|status/) || find(['sensor'], /_state$|status/) || find(['update'], /./),
		clientsEntity: find(['sensor'], /clients|_users$|benutzer|geraete|devices/),
		downEntity: find(['sensor'], /download_durchsatz|downloadgeschwindigkeit|_rx$|download|rx_rate|in_rate/),
		upEntity: find(['sensor'], /upload_durchsatz|uploadgeschwindigkeit|_tx$|upload|tx_rate|out_rate/),
		tempEntity: find(['sensor'], /temperatur|temperature|cpu_temp/),
		restartEntity: find(['button'], /neu_starten|restart|reboot/)
	};
}

// ---------- KI-Auswertung über Home Assistant ----------
export async function aiEntities(): Promise<{ id: string; name: string }[]> {
	return [...ha.states.values()].filter((s) => s.entity_id.startsWith('ai_task.')).map((s) => ({ id: s.entity_id, name: String(s.attributes.friendly_name ?? s.entity_id) }));
}

/** Bild in den Medienordner von Home Assistant laden (für Anhänge an ai_task) */
async function uploadToHa(name: string): Promise<string> {
	const img = readImage(name);
	if (!img) throw new Error('Bild nicht gefunden');
	const fd = new FormData();
	fd.append('media_content_id', 'media-source://media_source/local');
	const haName = `viucore_${name}`;
	fd.append('file', new Blob([new Uint8Array(img.buf)], { type: img.type }), haName);
	const r = await ha.authRequest('/api/media_source/local_source/upload', { method: 'POST', body: fd });
	if (!r.ok) throw new Error(`Hochladen zu Home Assistant fehlgeschlagen (${r.status}): ${(await r.text()).slice(0, 160)}`);
	const j = (await r.json()) as { media_content_id: string };
	return j.media_content_id;
}

export interface Survey {
	housePhotos: string[];
	aerials: string[];
	floors: number;
	basement: boolean;
	attic: boolean;
	roof: string; // '' = unbekannt
	street: string; // Richtung der Straße: N/O/S/W
	houseW: number | null;
	houseD: number | null;
	plotW: number | null;
	plotD: number | null;
	pv: boolean;
	pvModules: number | null;
	notes: string;
}

export interface Proposal {
	house: { width: number; depth: number; floors: number; floorHeight: number; basement: boolean; attic: boolean; roof: { type: string; pitch: number; ridge: 'x' | 'z' } };
	plot: { width: number; depth: number; houseX: number; houseZ: number };
	/** Umrisse im Luftbild, 0..1 relativ zur Bildbreite/-höhe */
	aerial?: { plot?: [number, number][]; house?: [number, number][]; lawn?: [number, number][][]; trees?: [number, number][] } | null;
	pv: { side: number; rows: number; cols: number } | null;
	windows?: { side: string; perFloor: number[]; w?: number; h?: number }[] | null;
	frontDoor?: string | null;
	attached?: string | null;
	terrace?: { side: string; count: number } | null;
	confidence: Record<string, number>;
	questions: { key: string; question: string }[];
	notes: string;
}

const SCHEMA = `{
 "house": {"width": Meter (Traufseite/Breite, entlang x), "depth": Meter (Tiefe, entlang z), "floors": Anzahl oberirdischer Vollgeschosse, "floorHeight": Meter je Geschoss inkl. Decke (meist 2.7-3.0), "basement": true/false, "attic": true/false (ausgebautes Dachgeschoss), "roof": {"type": "flach"|"sattel"|"walm"|"pult", "pitch": Grad, "ridge": "x"|"z" (Firstrichtung)}},
 "plot": {"width": Meter, "depth": Meter, "houseX": Abstand Haus von linker Grundstücksgrenze in Meter, "houseZ": Abstand Haus von oberer Grundstücksgrenze in Meter},
 "aerial": {"plot": [[x,y],...] Grundstücksgrenze im ersten Luftbild (0..1 relativ zu Breite/Höhe), "house": [[x,y],...] Hausumriss, "lawn": [[[x,y],...]] Rasenflächen, "trees": [[x,y],...] Bäume} oder null,
 "pv": {"side": 0-3 (Dachfläche: 0 = Süd/vorne, 1 = Nord/hinten, 2 = Ost, 3 = West), "rows": Reihen, "cols": Spalten} oder null,
 "windows": [{"side": "vorne"|"hinten"|"links"|"rechts", "perFloor": [Anzahl Fenster im EG, im OG, …], "w": typische Fensterbreite in m, "h": typische Fensterhöhe in m}] – je sichtbarer Hausseite; Terrassen- und Haustüren NICHT mitzählen; nicht sichtbare Seiten weglassen,
 "frontDoor": "vorne"|"hinten"|"links"|"rechts" (Seite der Haustür) oder null,
 "attached": ""|"links"|"rechts"|"beide" (Doppelhaushälfte/Reihenhaus: an welcher Seite – von vorne gesehen – das Nachbarhaus direkt angebaut ist; "" = freistehend),
 "terrace": {"side": "vorne"|"hinten"|"links"|"rechts", "count": Anzahl Terrassentüren/bodentiefe Fenster im EG} oder null,
 "confidence": {"house.width": 0..1, "house.depth": 0..1, "plot.width": 0..1, "plot.depth": 0..1, "house.roof.pitch": 0..1, "house.floors": 0..1, "windows": 0..1},
 "questions": [{"key": "house.width", "question": "Kurze Bitte um eine Messung auf Deutsch"}],
 "notes": "kurze Begründung auf Deutsch"
}`;

export async function analyze(s: Survey, entity: string): Promise<Proposal> {
	const ids: string[] = [];
	const uploaded: string[] = [];
	try {
		for (const f of [...s.aerials, ...s.housePhotos].slice(0, 6)) {
			const id = await uploadToHa(f);
			uploaded.push(id);
			ids.push(id);
		}
		const known = [
			s.houseW && `Hausbreite ${s.houseW} m`,
			s.houseD && `Haustiefe ${s.houseD} m`,
			s.plotW && `Grundstücksbreite ${s.plotW} m`,
			s.plotD && `Grundstückstiefe ${s.plotD} m`
		].filter(Boolean);
		const instructions = `Du bist Vermessungs- und Architektur-Assistent. Schätze aus den Bildern ein vereinfachtes 3D-Modell eines Einfamilienhauses mit Grundstück.
Die ersten ${s.aerials.length} Bilder sind Luftbilder des Grundstücks (Norden oben, falls nicht anders erkennbar), danach ${s.housePhotos.length} Fotos des Hauses.
Angaben des Besitzers: ${s.floors} oberirdische Geschosse, Keller: ${s.basement ? 'ja' : 'nein'}, ausgebautes Dachgeschoss: ${s.attic ? 'ja' : 'nein'}, Dachform: ${s.roof || 'unbekannt'}, Straße liegt im ${s.street || 'unbekannt'}, PV-Anlage: ${s.pv ? `ja${s.pvModules ? `, ${s.pvModules} Module` : ''}` : 'nein'}.
Bekannte Maße (verbindlich, nutze sie als Maßstab): ${known.join(', ') || 'keine'}.
Hinweise: ${s.notes || '–'}
Hausseiten: "vorne" = Straßenseite (meist die Seite mit der Haustür), "hinten" = Gartenseite, "links"/"rechts" von vorne gesehen. Zähle die Fenster je Seite und Geschoss auf den Hausfotos.
Nutze Fenster (ca. 1,2 m breit), Türen (ca. 2 m hoch), Autos (ca. 4,5 m lang) und Geschosshöhen als Maßstab. Runde auf 0,1 m.
Setze confidence < 0.6, wenn du unsicher bist, und stelle dann in "questions" gezielte Fragen nach Maßen, die der Besitzer leicht messen kann (max. 5).
Antworte NUR mit JSON in genau diesem Format, ohne Erklärtext:
${SCHEMA}`;
		const r = (await ha.callServiceResponse('ai_task', 'generate_data', {
			task_name: 'ViuCore Hausmodell',
			instructions,
			entity_id: entity,
			attachments: ids.map((id) => ({ media_content_id: id, media_content_type: id.endsWith('.png') ? 'image/png' : 'image/jpeg' }))
		}, undefined, 180_000)) as { data?: unknown } | undefined;
		const raw = typeof r?.data === 'string' ? r.data : JSON.stringify(r?.data ?? '');
		const m = raw.match(/\{[\s\S]*\}/);
		if (!m) throw new Error('Die KI hat kein verwertbares Ergebnis geliefert.');
		return JSON.parse(m[0]) as Proposal;
	} finally {
		for (const id of uploaded) {
			ha.command({ type: 'media_source/local_source/remove', media_content_id: id }).catch((e) => log.warn('haus', `Bild in HA nicht gelöscht: ${(e as Error).message}`));
		}
	}
}
