// Amazon Echo: Durchsagen und Musik-Befehle – für die Core-Integration „Alexa Devices“ (alexa_devices)
// und das ältere HACS-Plugin „Alexa Media Player“ (alexa_media).
import { ha } from './ha';

type Ent = { entity_id: string; platform: string; device_id?: string | null; translation_key?: string | null; unique_id?: string; disabled_by?: string | null };

export interface EchoInfo {
	platform: string;
	deviceId: string;
	announce: string; // notify.*_durchsagen (alexa_devices)
	speak: string; // notify.*_sprechen
	alarm: string; // sensor.*_nachster_wecker / _next_alarm (Alexas eigener Wecker)
}

let cache: { t: number; map: Map<string, EchoInfo> } | null = null;

/** Zuordnung media_player → Gerät und Notify-Entitäten (5 Minuten zwischengespeichert) */
export async function echoMap(): Promise<Map<string, EchoInfo>> {
	if (cache && Date.now() - cache.t < 300_000) return cache.map;
	const ents = await ha.command<Ent[]>({ type: 'config/entity_registry/list' });
	const byDev = new Map<string, Ent[]>();
	for (const e of ents) if (e.device_id && !e.disabled_by) (byDev.get(e.device_id) ?? byDev.set(e.device_id, []).get(e.device_id)!).push(e);
	const map = new Map<string, EchoInfo>();
	for (const e of ents) {
		if (!e.entity_id.startsWith('media_player.') || !/alexa/.test(e.platform)) continue;
		const sib = e.device_id ? (byDev.get(e.device_id) ?? []) : [];
		const notify = (key: string) => sib.find((s) => s.entity_id.startsWith('notify.') && (s.translation_key === key || (s.unique_id ?? '').endsWith('-' + key)))?.entity_id ?? '';
		const alarm = sib.find((s) => s.entity_id.startsWith('sensor.') && (s.translation_key === 'next_alarm' || /_(next_alarm|nachster_wecker)$/.test(s.entity_id)))?.entity_id ?? '';
		map.set(e.entity_id, { platform: e.platform, deviceId: e.device_id ?? '', announce: notify('announce'), speak: notify('speak'), alarm });
	}
	cache = { t: Date.now(), map };
	return map;
}

/** Durchsage auf einem Echo */
export async function announce(entity: string, message: string) {
	const info = (await echoMap()).get(entity);
	if (info?.platform === 'alexa_devices') {
		const target = info.announce || info.speak;
		if (!target) throw new Error('Dieser Echo kann keine Durchsagen');
		return ha.callService('notify', 'send_message', { message }, { entity_id: target });
	}
	return ha.callService('notify', 'alexa_media', { message, target: [entity], data: { type: 'announce' } });
}

export const QUELLEN = ['Spotify', 'Amazon Music', 'TuneIn', 'Apple Music', 'Deezer'] as const;

/** Satz für Alexa bauen – nur aus Suchbegriff, Quelle und Zielname (kein freier Befehl) */
export function playSatz(query: string, quelle: string, lang: 'de' | 'en', ziel = ''): string {
	const q = query.replace(/[^\p{L}\p{N} .,'&!?+\-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
	if (!q) throw new Error('Was soll gespielt werden?');
	const src = (QUELLEN as readonly string[]).includes(quelle) ? quelle : '';
	const z = ziel.replace(/[^\p{L}\p{N} .'\-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
	if (lang === 'en') return `Play ${q}${src ? ` on ${src}` : ''}${z ? ` on ${z}` : ''}`;
	return `Spiele ${q}${src ? ` von ${src}` : ''}${z ? ` auf ${z}` : ''}`;
}

/**
 * Musik auf einem Echo starten: „Spiele <q> von Spotify“ als Textbefehl an das Gerät.
 * Ist das Ziel eine Gruppe ohne eigenes Gerät (oder offline), geht der Befehl an einen erreichbaren Echo – mit „auf <Ziel>“.
 */
export async function play(entity: string, query: string, quelle: string, lang: 'de' | 'en') {
	const map = await echoMap();
	const info = map.get(entity);
	if (!info) throw new Error('Kein Echo – Musik per Alexa geht nur mit Echo-Geräten.');
	if (info.platform !== 'alexa_devices') {
		// HACS-Plugin: media_player.play_media mit Typ „SPOTIFY“/„AMAZON“ …
		const typ = quelle === 'Spotify' ? 'SPOTIFY' : quelle === 'TuneIn' ? 'TUNEIN' : quelle === 'Amazon Music' ? 'AMAZON' : 'custom';
		return ha.callService('media_player', 'play_media', { media_content_id: query, media_content_type: typ }, { entity_id: entity });
	}
	const st = ha.states.get(entity);
	if (st && st.state !== 'unavailable') return ha.callService('alexa_devices', 'send_text_command', { device_id: info.deviceId, text_command: playSatz(query, quelle, lang) });
	// Ziel nicht direkt erreichbar → über einen anderen Echo („Spiele … auf Überall“)
	const name = String(st?.attributes.friendly_name ?? entity.split('.')[1]);
	const via = [...map.entries()].find(([id, i]) => i.platform === 'alexa_devices' && id !== entity && ha.states.get(id)?.state && ha.states.get(id)!.state !== 'unavailable');
	if (!via) throw new Error('Kein Echo erreichbar');
	return ha.callService('alexa_devices', 'send_text_command', { device_id: via[1].deviceId, text_command: playSatz(query, quelle, lang, name) });
}

/** Weckton auf einem Echo (alexa_devices.send_sound); beim HACS-Plugin ersatzweise eine kurze Durchsage */
export async function sound(entity: string, ton: string, ersatz: string) {
	const info = (await echoMap()).get(entity);
	if (!info) throw new Error('Kein Echo');
	if (info.platform === 'alexa_devices') return ha.callService('alexa_devices', 'send_sound', { device_id: info.deviceId, sound: ton });
	return announce(entity, ersatz);
}

/** Lautstärke 0–100 setzen */
export const lautstaerke = (entity: string, pct: number) => ha.callService('media_player', 'volume_set', { volume_level: Math.max(0, Math.min(1, pct / 100)) }, { entity_id: entity });

/** Echos zur Auswahl (Name, erreichbar) */
export async function echoListe(): Promise<{ id: string; name: string; online: boolean }[]> {
	const map = await echoMap();
	return [...map.keys()]
		.map((id) => {
			const st = ha.states.get(id);
			return { id, name: String(st?.attributes.friendly_name ?? id), online: !!st && st.state !== 'unavailable' };
		})
		.sort((a, b) => a.name.localeCompare(b.name));
}

/** Alexas eigener nächster Wecker auf diesem Echo (ISO-Zeit) – nur wenn der Sensor einen Wert liefert */
export async function alexaWecker(entity: string): Promise<string | null> {
	const id = (await echoMap()).get(entity)?.alarm;
	const v = id ? ha.states.get(id)?.state : undefined;
	return v && !['unavailable', 'unknown', ''].includes(v) && !Number.isNaN(Date.parse(v)) ? v : null;
}
