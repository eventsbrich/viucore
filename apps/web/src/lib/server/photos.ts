// Eigene Produktfotos für Widgets (Saugroboter, Mäher, Auto …): hochgeladen im Editor, abgelegt unter data/photos
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { VIUCORE_DATA } from '$app/env/private';

const DIR = join(VIUCORE_DATA, 'photos');
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/svg+xml': 'svg' };

/** SVG nur ohne aktive Inhalte: keine Skripte, Ereignis-Attribute, eingebetteten Fremdinhalte oder externen Verweise */
export function svgProblem(text: string): string | null {
	if (!/<svg[\s>]/i.test(text)) return 'Keine gültige SVG-Datei';
	if (/<script/i.test(text)) return 'SVG enthält ein Skript';
	if (/\son[a-z]+\s*=/i.test(text)) return 'SVG enthält Ereignis-Attribute (on…)';
	if (/<(foreignObject|iframe|embed|object)\b/i.test(text)) return 'SVG enthält eingebettete Inhalte (foreignObject, iframe …)';
	if (/javascript:|data:text\/html/i.test(text)) return 'SVG enthält aktive Verweise';
	if (/(href|src)\s*=\s*["'](?!#|data:image\/)/i.test(text)) return 'SVG verweist auf externe Dateien';
	if (/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(text)) return 'SVG enthält Entity-Definitionen';
	return null;
}

export function savePhoto(buf: Buffer, type: string): string {
	const ext = TYPES[type];
	if (!ext) throw new Error('Nur JPG, PNG, WebP oder SVG');
	if (ext === 'svg') {
		if (buf.length > 1024 * 1024) throw new Error('SVG ist größer als 1 MB');
		const p = svgProblem(buf.toString('utf8'));
		if (p) throw new Error(p + ' – aus Sicherheitsgründen abgelehnt');
	}
	if (buf.length > 8 * 1024 * 1024) throw new Error('Bild ist größer als 8 MB');
	mkdirSync(DIR, { recursive: true });
	const name = `${randomUUID()}.${ext}`;
	writeFileSync(join(DIR, name), buf);
	return name;
}

export function readPhoto(name: string): { buf: Buffer; type: string } | null {
	if (!/^[0-9a-f-]{36}\.(jpg|png|webp|svg)$/.test(name)) return null;
	const p = join(DIR, name);
	if (!existsSync(p)) return null;
	const ext = name.split('.').pop()!;
	return { buf: readFileSync(p), type: ext === 'jpg' ? 'image/jpeg' : ext === 'svg' ? 'image/svg+xml' : `image/${ext}` };
}
