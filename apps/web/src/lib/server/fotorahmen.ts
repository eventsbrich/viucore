// Fotorahmen: eigenes Album (Fotos liegen bei den Produktfotos unter data/photos) oder ein Immich-Album.
// Der Immich-Schlüssel bleibt im Server (secret.immich_key), Bilder laufen über /api/fotorahmen/immich/<id>.
import { unlinkSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { VIUCORE_DATA } from '$app/env/private';
import { getSetting, setSetting } from './db';
import { log } from './log';
import { istVerwendet } from './photos';

export interface FrameFoto {
	name: string; // Dateiname in data/photos
	added: number;
}
export const listFotos = () => getSetting<FrameFoto[]>('fotorahmen', []);
const NAME = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

export function addFotos(names: string[]) {
	const all = listFotos();
	const have = new Set(all.map((f) => f.name));
	for (const n of names) if (NAME.test(n) && !have.has(n) && existsSync(join(VIUCORE_DATA, 'photos', n))) all.push({ name: n, added: Date.now() });
	setSetting('fotorahmen', all);
	return all.length;
}
export function removeFoto(name: string) {
	if (!NAME.test(name)) return;
	setSetting('fotorahmen', listFotos().filter((f) => f.name !== name));
	if (istVerwendet(name)) return; // steckt noch in einer Kachel: Datei behalten
	try {
		unlinkSync(join(VIUCORE_DATA, 'photos', name));
	} catch {}
}

// ---------- Immich ----------
export interface ImmichConfig {
	url: string;
	album: string;
}
export const getImmich = (): ImmichConfig => ({ url: '', album: '', ...getSetting<Partial<ImmichConfig>>('immich', {}) });
export const hasImmichKey = () => !!getSetting('secret.immich_key', '');
export function saveImmich(c: ImmichConfig, key?: string) {
	const url = String(c.url ?? '').trim().replace(/\/+$/, '');
	if (url && !/^https?:\/\/[^\s]+$/.test(url)) throw new Error('Bitte die Immich-Adresse mit http:// oder https:// angeben.');
	setSetting('immich', { url, album: String(c.album ?? '').slice(0, 64) });
	if (key !== undefined) setSetting('secret.immich_key', key.trim());
	assetCache = null;
}

async function immich(path: string, timeout = 15_000) {
	const c = getImmich();
	const key = getSetting('secret.immich_key', '');
	if (!c.url || !key) throw new Error('Immich ist nicht eingerichtet.');
	const r = await fetch(c.url + '/api' + path, { headers: { 'x-api-key': key, accept: 'application/json' }, signal: AbortSignal.timeout(timeout) });
	if (r.status === 401 || r.status === 403) throw new Error('Immich lehnt den API-Schlüssel ab.');
	if (!r.ok) throw new Error(`Immich antwortet mit ${r.status}`);
	return r;
}

export async function immichAlbums(): Promise<{ id: string; name: string; count: number }[]> {
	const list = (await (await immich('/albums')).json()) as { id: string; albumName: string; assetCount: number }[];
	return list.map((a) => ({ id: a.id, name: a.albumName, count: a.assetCount })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

let assetCache: { at: number; album: string; ids: string[] } | null = null;
/** Bild-IDs des gewählten Albums (10 Minuten zwischengespeichert, nur Fotos) */
export async function immichAssets(): Promise<string[]> {
	const { album } = getImmich();
	if (!album) return [];
	if (assetCache && assetCache.album === album && Date.now() - assetCache.at < 10 * 60_000) return assetCache.ids;
	try {
		const a = (await (await immich('/albums/' + encodeURIComponent(album))).json()) as { assets?: { id: string; type: string }[] };
		const ids = (a.assets ?? []).filter((x) => x.type === 'IMAGE').map((x) => x.id);
		assetCache = { at: Date.now(), album, ids };
		return ids;
	} catch (e) {
		log.warn('fotorahmen', (e as Error).message);
		return assetCache?.album === album ? assetCache.ids : [];
	}
}
/** Ein Bild in Vorschaugröße (~1440 px) aus Immich, nur aus dem gewählten Album */
export async function immichImage(id: string): Promise<Response | null> {
	if (!/^[0-9a-f-]{36}$/.test(id) || !(await immichAssets()).includes(id)) return null;
	const r = await immich(`/assets/${id}/thumbnail?size=preview`, 30_000);
	return new Response(r.body, { headers: { 'Content-Type': r.headers.get('content-type') ?? 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } });
}
