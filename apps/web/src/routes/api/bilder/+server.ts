// Bildergalerie: auflisten, benennen, austauschen, löschen (hochladen: /api/photo)
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listBilder, loescheBild, nenneBild, tauscheBild } from '#lib/server/photos.ts';
import { notifyPage } from '#lib/server/devices.ts';

const versuch = <T>(fn: () => T): T => {
	try {
		return fn();
	} catch (e) {
		error(400, (e as Error).message);
	}
};
type Eingabe = { name?: unknown; titel?: unknown; nurLeer?: unknown; neu?: unknown };
const lies = async (r: Request) => ((await r.json().catch(() => null)) ?? {}) as Eingabe;

export const GET: RequestHandler = () => json(listBilder());

export const PATCH: RequestHandler = async ({ request }) => {
	const b = await lies(request);
	versuch(() => nenneBild(String(b.name ?? ''), String(b.titel ?? ''), b.nurLeer === true));
	return json({ ok: true });
};

/** überall durch ein anderes Bild ersetzen */
export const POST: RequestHandler = async ({ request }) => {
	const b = await lies(request);
	const slugs = versuch(() => tauscheBild(String(b.name ?? ''), String(b.neu ?? '')));
	for (const s of slugs) notifyPage(s);
	return json({ ok: true, seiten: slugs.length });
};

export const DELETE: RequestHandler = async ({ request }) => {
	const b = await lies(request);
	versuch(() => loescheBild(String(b.name ?? '')));
	return json({ ok: true });
};
