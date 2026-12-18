// Tablet meldet, was es gerade zeigt (für die Tablet-Verwaltung) – mit App zusätzlich Akku und Version
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { setShowing, type AppReport } from '#lib/server/devices.ts';
import { log } from '#lib/server/log.ts';

const str = (v: unknown, max = 60) => String(v ?? '').slice(0, max);

function appReport(v: unknown): AppReport | null {
	if (!v || typeof v !== 'object') return null;
	const a = v as Record<string, unknown>;
	if (a.app !== 'viucore-display') return null;
	return {
		version: str(a.version, 20),
		versionCode: Math.round(Number(a.versionCode) || 0),
		model: str(a.model),
		android: str(a.android, 10),
		battery: Number.isFinite(Number(a.battery)) ? Math.round(Number(a.battery)) : -1,
		charging: a.charging === true,
		screenOff: a.screenOff === true,
		light: a.light === true,
		proximity: a.proximity === true,
		camera: a.camera === true,
		mic: a.mic === true,
		handy: a.handy === true
	};
}

export const POST: RequestHandler = async ({ locals, request }) => {
	const d = locals.device;
	if (!d || d.status !== 'active') error(401, 'Kein Tablet');
	const b = (await request.json()) as Record<string, unknown>;
	const mode = b.mode === 'schoner' || b.mode === 'nacht' ? b.mode : 'seite';
	setShowing(d.id, {
		page: str(b.page),
		mode,
		w: Math.round(Number(b.w) || 0),
		h: Math.round(Number(b.h) || 0),
		fullscreen: b.fullscreen === true,
		app: appReport(b.app),
		fps: Math.max(0, Math.min(240, Math.round(Number(b.fps) || 0))),
		fpsMin: Math.max(0, Math.min(240, Math.round(Number(b.fpsMin) || 0))),
		at: Date.now()
	});
	const fps = Math.round(Number(b.fps) || 0);
	if (mode === 'seite' && fps > 0 && fps < 30) log.warn('tablet', `„${d.name}“ ruckelt: ${fps} Bilder/s (kurz ${Math.round(Number(b.fpsMin) || 0)}) auf „${str(b.page)}“`);
	else if (fps > 0) log.debug('tablet', `„${d.name}“: ${fps} Bilder/s (min ${Math.round(Number(b.fpsMin) || 0)}) auf „${str(b.page)}“`);
	return json({ ok: true });
};
