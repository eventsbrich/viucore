// Aufrufe der Bildergalerie (Browser)
import { t as tr } from '#lib/i18n.svelte.ts';

export interface Bild {
	name: string;
	url: string;
	titel: string;
	bytes: number;
	am: number;
	album: boolean;
	orte: { wo: string; kachel: string }[];
}

async function ruf(url: string, init?: RequestInit) {
	const r = await fetch(url, init);
	const j = (await r.json().catch(() => null)) as unknown;
	if (!r.ok) throw new Error(tr((j as { message?: string } | null)?.message ?? '') || tr('Fehler {status}', { status: r.status }));
	return j;
}
const senden = (method: string, body: unknown) => ruf('/api/bilder', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const holeBilder = () => ruf('/api/bilder') as Promise<Bild[]>;
export const benenne = (name: string, titel: string, nurLeer = false) => senden('PATCH', { name, titel, nurLeer });
export const loesche = (name: string) => senden('DELETE', { name });
export const tausche = (name: string, neu: string) => senden('POST', { name, neu }) as Promise<{ seiten: number }>;

export const istSvg = (f: File) => f.type === 'image/svg+xml' || /\.svg$/i.test(f.name);
export const dateiTitel = (f: File) => f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
export const bildName = (url: string) => url.split('/').pop() ?? '';

/** Bild ablegen und benennen → Adresse */
export async function lade(blob: Blob, titel: string, typ = blob.type || 'image/webp'): Promise<string> {
	const { url } = (await ruf('/api/photo', { method: 'POST', headers: { 'Content-Type': typ }, body: blob })) as { url: string };
	if (titel) await benenne(bildName(url), titel, true);
	return url;
}
