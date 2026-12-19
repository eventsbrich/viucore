// Kurze Notizen zu Fotos (wie handschriftlich unter ein Polaroid), erzeugt von einer KI-Aufgabe in Home Assistant (ai_task).
// Läuft im Hintergrund, ein Foto nach dem anderen; Ergebnis wird je Bildadresse gespeichert und nur einmal erzeugt.
// Das Foto geht dafür kurz in den Medienordner von Home Assistant und von dort an den eingestellten KI-Dienst.
import { getSetting, setSetting } from './db';
import { ha } from './ha';
import { log } from './log';
import { readPhoto } from './photos';
import { immichImage } from './fotorahmen';
import { quelleImage, type Quelle } from './fotoquellen';

export interface FotoKi {
	an: boolean;
	entity: string; // ai_task.* – leer = erste vorhandene
}
const KEY = 'foto_ki';
const NOTIZEN = 'foto_notizen';
const EIGENE = 'foto_notizen_eigen'; // von Hand geschrieben – haben Vorrang, die KI überschreibt sie nie ('' = keine Notiz)
const MAX = 3000;

export const getFotoKi = (): FotoKi => ({ an: false, entity: '', ...getSetting<Partial<FotoKi>>(KEY, {}) });
export function saveFotoKi(c: Partial<FotoKi>) {
	const cur = getFotoKi();
	const entity = String(c.entity ?? cur.entity);
	if (entity && !/^ai_task\.[a-z0-9_]+$/.test(entity)) throw new Error('Ungültige KI-Aufgabe');
	setSetting(KEY, { an: !!(c.an ?? cur.an), entity } satisfies FotoKi);
}
export const kiAufgaben = () => [...ha.states.values()].filter((s) => s.entity_id.startsWith('ai_task.')).map((s) => ({ id: s.entity_id, name: String(s.attributes.friendly_name ?? s.entity_id) }));

const alle = () => getSetting<Record<string, string>>(NOTIZEN, {});
const eigene = () => getSetting<Record<string, string>>(EIGENE, {});
/** Notizen zu den angegebenen Bildadressen (eigene vor KI; fehlende fehlen einfach) */
export function notizenFuer(urls: string[]): Record<string, string> {
	const n = alle();
	const e = eigene();
	const out: Record<string, string> = {};
	for (const u of urls) {
		const t = u in e ? e[u] : n[u];
		if (t) out[u] = t;
	}
	return out;
}
/** Für die Verwaltung: je Bild Text und ob er von Hand stammt */
export function notizenDetails(urls: string[]): Record<string, { text: string; eigen: boolean }> {
	const n = alle();
	const e = eigene();
	const out: Record<string, { text: string; eigen: boolean }> = {};
	for (const u of urls) out[u] = u in e ? { text: e[u], eigen: true } : { text: n[u] ?? '', eigen: false };
	return out;
}
const gueltig = (u: string) => /^\/api\/(fotorahmen\/(bild\/(synology|google|onedrive)|immich)\/[^?#]+|photo\/[^/?#]+)$/.test(u);
/** Notiz von Hand setzen ('' = keine Notiz anzeigen) */
export function notizSetzen(url: string, text: string) {
	if (!gueltig(url)) throw new Error('Unbekanntes Foto');
	const e = eigene();
	e[url] = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
	setSetting(EIGENE, e);
}
/** Eigene und KI-Notiz verwerfen und neu von der KI schreiben lassen */
export function notizNeu(url: string) {
	if (!gueltig(url)) throw new Error('Unbekanntes Foto');
	const e = eigene();
	delete e[url];
	setSetting(EIGENE, e);
	const n = alle();
	delete n[url];
	setSetting(NOTIZEN, n);
	notizenAnstossen([url]);
}
export const notizenAnzahl = () => Object.keys(alle()).length;
export function notizenLoeschen() {
	setSetting(NOTIZEN, {});
	warteschlange.clear();
}
function speichern(url: string, text: string) {
	const n = alle();
	n[url] = text;
	const keys = Object.keys(n);
	if (keys.length > MAX) for (const k of keys.slice(0, keys.length - MAX)) delete n[k];
	setSetting(NOTIZEN, n);
}

// ---------- Hintergrund-Erzeugung ----------
const warteschlange = new Set<string>();
let laeuft = false;
export const notizenStatus = () => ({ laeuft, offen: warteschlange.size });

/** Neue Fotos vormerken (nur wenn eingeschaltet und eine KI-Aufgabe da ist) */
export function notizenAnstossen(urls: string[]) {
	if (!getFotoKi().an) return;
	const n = alle();
	const e = eigene();
	for (const u of urls) if (!n[u] && !(u in e)) warteschlange.add(u);
	if (!laeuft && warteschlange.size) void arbeiten();
}

async function arbeiten() {
	laeuft = true;
	let fehler = 0;
	try {
		while (warteschlange.size) {
			const url = warteschlange.values().next().value as string;
			warteschlange.delete(url);
			try {
				const text = await notizErzeugen(url);
				if (text) speichern(url, text);
				fehler = 0;
			} catch (e) {
				log.warn('fotorahmen', `Notiz nicht erzeugt: ${(e as Error).message}`);
				// bei wiederholten Fehlern (KI weg, kein Guthaben …) aufhören – beim nächsten Abruf neuer Versuch
				if (++fehler >= 3) {
					warteschlange.clear();
					break;
				}
			}
			await new Promise((r) => setTimeout(r, 1500));
		}
	} finally {
		laeuft = false;
	}
}

/** Bild zu einer Widget-Bildadresse holen (kleine Fassung, reicht der KI) */
async function bildHolen(url: string): Promise<{ buf: Buffer; type: string } | null> {
	let m = url.match(/^\/api\/fotorahmen\/bild\/(synology|google|onedrive)\/([^/?]+)$/);
	let r: Response | null = null;
	if (m) r = await quelleImage(m[1] as Quelle, decodeURIComponent(m[2]), true);
	else if ((m = url.match(/^\/api\/fotorahmen\/immich\/([0-9a-f-]{36})$/))) r = await immichImage(m[1]);
	else if ((m = url.match(/^\/api\/photo\/([^/?]+)$/))) return readPhoto(decodeURIComponent(m[1]));
	if (!r?.ok) return null;
	return { buf: Buffer.from(await r.arrayBuffer()), type: (r.headers.get('content-type') ?? 'image/jpeg').split(';')[0] };
}

const ANWEISUNG = `Du schreibst kurze Notizen für Fotos, die an einer Pinnwand im Zuhause einer Familie hängen.
Sieh dir das Foto an und schreibe GENAU EINE kurze, herzliche Notiz auf Deutsch – so, als hätte jemand sie mit Stift unter ein Polaroid gekritzelt.
Höchstens 6 Wörter. Gern mit leichtem Humor oder Wärme, passend zu dem, was zu sehen ist (Ort, Stimmung, Jahreszeit, Tätigkeit).
Keine erfundenen Namen, keine Anführungszeichen, keine Emojis, keine Hashtags, kein Punkt am Ende.
Beschreibe das Foto NICHT und erkläre nichts – nur die Notiz selbst, z. B. „Sonntagsausflug mit Sonnenbrand“ oder „Der Kuchen hat nicht lange überlebt“.`;

/** Antwort säubern: erste Zeile, ohne Anführungszeichen, höchstens 8 Wörter / 48 Zeichen an Wortgrenze */
export function notizSaeubern(raw: string): string {
	let t = String(raw ?? '')
		.split('\n')[0]
		.replace(/^["„“'»«\s]+|["„“'»«\s.]+$/g, '')
		.trim();
	// typische Beschreibungen statt Notiz verwerfen
	if (/^(das|dieses|auf dem) (bild|foto)|\b(zeigt|abgebildet)\b/i.test(t)) return '';
	const w = t.split(/\s+/);
	if (w.length > 8) t = w.slice(0, 8).join(' ');
	while (t.length > 48 && t.includes(' ')) t = t.slice(0, t.lastIndexOf(' '));
	return t.replace(/[,;:–-]+$/, '').trim();
}

async function notizErzeugen(url: string): Promise<string> {
	const c = getFotoKi();
	const entity = c.entity || kiAufgaben()[0]?.id;
	if (!entity) throw new Error('Keine KI-Aufgabe (ai_task) in Home Assistant gefunden');
	const img = await bildHolen(url);
	if (!img || !/^image\/(jpeg|png|webp|gif)$/.test(img.type)) return '';
	const ext = img.type === 'image/png' ? 'png' : img.type === 'image/webp' ? 'webp' : img.type === 'image/gif' ? 'gif' : 'jpg';
	const fd = new FormData();
	fd.append('media_content_id', 'media-source://media_source/local');
	fd.append('file', new Blob([new Uint8Array(img.buf)], { type: img.type }), `viucore_foto_${Date.now()}.${ext}`);
	const up = await ha.authRequest('/api/media_source/local_source/upload', { method: 'POST', body: fd });
	if (!up.ok) throw new Error(`Hochladen zu Home Assistant fehlgeschlagen (${up.status})`);
	const id = ((await up.json()) as { media_content_id: string }).media_content_id;
	try {
		const r = (await ha.callServiceResponse(
			'ai_task',
			'generate_data',
			{
				task_name: 'ViuCore Fotonotiz',
				instructions: ANWEISUNG,
				entity_id: entity,
				// festes Antwortformat: nur das Feld „notiz“ – verhindert Erklärtexte
				structure: { notiz: { description: 'Die kurze Notiz, höchstens 6 Wörter', required: true, selector: { text: {} } } },
				attachments: [{ media_content_id: id, media_content_type: img.type }]
			},
			undefined,
			90_000
		)) as { data?: unknown } | undefined;
		const d = r?.data;
		const raw = typeof d === 'string' ? d : d && typeof d === 'object' ? String((d as { notiz?: unknown }).notiz ?? '') : '';
		return notizSaeubern(raw);
	} finally {
		ha.command({ type: 'media_source/local_source/remove', media_content_id: id }).catch(() => {});
	}
}
