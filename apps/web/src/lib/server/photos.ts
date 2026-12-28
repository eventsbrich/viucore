// Eigene Produktfotos für Widgets (Saugroboter, Mäher, Auto …): hochgeladen im Editor, abgelegt unter data/photos
import { mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { VIUCORE_DATA } from '$app/env/private';
import { db, getSetting, isSecretKey, setSetting } from './db';

const DIR = join(VIUCORE_DATA, 'photos');
const NAME = /^[0-9a-f-]{36}\.(jpg|png|webp|svg)$/;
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
	// dasselbe Bild liegt schon da: nicht noch einmal ablegen
	for (const d of readdirSync(DIR)) if (NAME.test(d) && d.endsWith('.' + ext) && statSync(join(DIR, d)).size === buf.length && readFileSync(join(DIR, d)).equals(buf)) return d;
	const name = `${randomUUID()}.${ext}`;
	writeFileSync(join(DIR, name), buf);
	return name;
}

export function readPhoto(name: string): { buf: Buffer; type: string } | null {
	if (!NAME.test(name)) return null;
	const p = join(DIR, name);
	if (!existsSync(p)) return null;
	const ext = name.split('.').pop()!;
	return { buf: readFileSync(p), type: ext === 'jpg' ? 'image/jpeg' : ext === 'svg' ? 'image/svg+xml' : `image/${ext}` };
}

// ---------- Galerie ----------
export interface Bild {
	name: string; // Dateiname in data/photos
	url: string;
	titel: string;
	bytes: number;
	am: number;
	/** gehört zum Fotoalbum (Verwaltung → Fotos) */
	album: boolean;
	/** wo das Bild gerade eingesetzt ist */
	orte: { wo: string; kachel: string }[];
}
const titel = () => getSetting<Record<string, string>>('bilder', {});
const albumNamen = () => new Set(getSetting<{ name: string }[]>('fotorahmen', []).map((f) => f.name));
// Einstellungen, die Bildnamen nur verwalten – das zählt nicht als Verwendung
const KEINE_ORTE = new Set(['bilder', 'fotorahmen']);
const istOrt = (key: string) => !KEINE_ORTE.has(key) && !isSecretKey(key) && !key.startsWith('foto');

function alleOrte(): Map<string, Bild['orte']> {
	const m = new Map<string, Bild['orte']>();
	const merke = (text: string, wo: string, kachel = '') => {
		for (const [, n] of text.matchAll(/\/api\/photo\/([0-9a-f-]{36}\.(?:jpg|png|webp|svg))/g)) {
			const o = m.get(n) ?? [];
			if (!o.some((x) => x.wo === wo && x.kachel === kachel)) o.push({ wo, kachel });
			m.set(n, o);
		}
	};
	for (const p of db.prepare('SELECT title, layout FROM pages').all() as { title: string; layout: string }[]) {
		if (!p.layout.includes('/api/photo/')) continue;
		const { widgets = [], ...rest } = JSON.parse(p.layout) as { widgets?: { props?: Record<string, unknown> }[] };
		for (const w of widgets) merke(JSON.stringify(w), p.title, String(w.props?.name || w.props?.title || ''));
		merke(JSON.stringify(rest), p.title);
	}
	for (const s of db.prepare("SELECT key, value FROM settings WHERE value LIKE '%/api/photo/%'").all() as { key: string; value: string }[]) if (istOrt(s.key)) merke(s.value, s.key === 'menus' ? 'Menüs' : 'Einstellungen');
	return m;
}

export function listBilder(): Bild[] {
	if (!existsSync(DIR)) return [];
	const t = titel();
	const album = albumNamen();
	const orte = alleOrte();
	return readdirSync(DIR)
		.filter((n) => NAME.test(n))
		.map((n) => {
			const s = statSync(join(DIR, n));
			return { name: n, url: `/api/photo/${n}`, titel: t[n] ?? '', bytes: s.size, am: s.mtimeMs, album: album.has(n), orte: orte.get(n) ?? [] };
		})
		.sort((a, b) => b.am - a.am);
}

export const istVerwendet = (name: string) => alleOrte().has(name);

/** Name in der Galerie; nurLeer = einen schon vergebenen Namen nicht überschreiben (Hochladen) */
export function nenneBild(name: string, neu: string, nurLeer = false) {
	if (!NAME.test(name) || !existsSync(join(DIR, name))) throw new Error('Bild nicht gefunden');
	const t = titel();
	if (nurLeer && t[name]) return;
	const s = neu.replace(/\s+/g, ' ').trim().slice(0, 60);
	if (s) t[name] = s;
	else delete t[name];
	setSetting('bilder', t);
}

export function loescheBild(name: string) {
	if (!NAME.test(name) || !existsSync(join(DIR, name))) throw new Error('Bild nicht gefunden');
	if (albumNamen().has(name)) throw new Error('Das Bild gehört zum Fotoalbum – bitte unter „Fotos“ entfernen.');
	if (istVerwendet(name)) throw new Error('Das Bild wird noch verwendet – bitte zuerst dort austauschen.');
	unlinkSync(join(DIR, name));
	const t = titel();
	delete t[name];
	setSetting('bilder', t);
}

/** Bild überall austauschen, wo es eingesetzt ist. Gibt die geänderten Seiten zurück (Slugs). */
export function tauscheBild(alt: string, neu: string): string[] {
	if (!NAME.test(alt) || !NAME.test(neu) || !existsSync(join(DIR, neu))) throw new Error('Bild nicht gefunden');
	const von = `/api/photo/${alt}`;
	const nach = `/api/photo/${neu}`;
	const slugs: string[] = [];
	db.exec('BEGIN');
	try {
		for (const p of db.prepare('SELECT id, slug, layout FROM pages').all() as { id: string; slug: string; layout: string }[]) {
			if (!p.layout.includes(von)) continue;
			db.prepare('UPDATE pages SET layout = ?, updated = ? WHERE id = ?').run(p.layout.replaceAll(von, nach), Date.now(), p.id);
			slugs.push(p.slug);
		}
		for (const s of db.prepare("SELECT key, value FROM settings WHERE value LIKE '%/api/photo/%'").all() as { key: string; value: string }[])
			if (istOrt(s.key) && s.value.includes(von)) db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(s.value.replaceAll(von, nach), s.key);
		db.exec('COMMIT');
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
	return slugs;
}
