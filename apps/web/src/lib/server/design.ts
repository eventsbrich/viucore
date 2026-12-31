// Gemeinsames Design: Schriften (lokal von Google Fonts übernommen), Akzentfarbe, Kartenstil.
// Ergebnis ist ein kleines CSS (Variablen + @font-face), das jede Seite im <head> bekommt.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { CoverLook, IconSet, Theme, ToggleLook, UiPrefs } from '#lib/ui.ts';
import { join } from 'node:path';
import { ALLE_FONTS, fontSlug } from '#lib/fonts.ts';
import { VIUCORE_DATA } from '$app/env/private';
import { getSetting, setSetting } from './db';

export interface Design {
	textFont: string;
	numFont: string;
	accent: string; // #rrggbb
	cardAlpha: number; // Deckkraft der Karten in %
	cardBorder: boolean;
	radius: 'eckig' | 'normal' | 'rund';
	depth: 'flach' | 'weich' | 'plastisch'; // 3D-Wirkung von Karten und Knöpfen
	iconSet: IconSet;
	toggle: ToggleLook;
	cover: CoverLook;
	theme: Theme;
}

export const DEFAULT_DESIGN: Design = {
	// ViuCore-Marke: Inter für Text, Sora für Zahlen/Überschriften, Violet als Akzent
	textFont: 'Inter',
	numFont: 'Sora',
	accent: '#8B7DFF',
	cardAlpha: 45,
	cardBorder: true,
	radius: 'normal',
	depth: 'plastisch',
	iconSet: 'linien',
	toggle: 'kugel',
	cover: 'fenster',
	theme: 'dunkel'
};

/** Symbolset und Bedienelemente für alle Seiten (Wurzel-Layout) */
export function uiPrefs(): UiPrefs {
	const d = getDesign();
	return { iconSet: d.iconSet, toggle: d.toggle, cover: d.cover, theme: d.theme };
}

/** Vorschläge – jede andere Google-Schrift geht auch */
export { TEXT_FONTS, NUM_FONTS, fontSlug } from '#lib/fonts.ts';

const FONT_DIR = join(VIUCORE_DATA, 'fonts');
export const validFontName = (f: string) => /^[A-Za-z0-9 ]{2,40}$/.test(f.trim());
export const validColor = (c: string) => /^#[0-9a-f]{6}$/i.test(c);
export const fontInstalled = (f: string) => existsSync(join(FONT_DIR, fontSlug(f), 'font.css'));
/** Kurznamen aller lokal vorhandenen Schriften */
export const installedFontSlugs = (): string[] =>
	existsSync(FONT_DIR) ? readdirSync(FONT_DIR).filter((s) => existsSync(join(FONT_DIR, s, 'font.css'))) : [];

export function getDesign(): Design {
	return { ...DEFAULT_DESIGN, ...getSetting<Partial<Design>>('design', {}) };
}

const RADIUS = { eckig: '0.75rem', normal: '1.5rem', rund: '2.25rem' };
export const DEPTH = { flach: 0, weich: 0.55, plastisch: 1 } as const;
let cache: string | null = null;

/** CSS für alle Seiten (zwischengespeichert, neu nach dem Speichern) */
export function designCss(): string {
	if (cache !== null) return cache;
	const d = getDesign();
	const fonts = [...new Set([d.textFont, d.numFont])]
		.map((f) => {
			const p = join(FONT_DIR, fontSlug(f), 'font.css');
			return existsSync(p) ? readFileSync(p, 'utf8') : '';
		})
		.join('\n');
	cache =
		fonts +
		`:root{--font-sans:'${d.textFont}',system-ui,sans-serif;--font-mono:'${d.numFont}',ui-monospace,monospace;` +
		`--color-glow:${d.accent};--wd-card-bg:rgba(12,14,34,${(d.cardAlpha / 100).toFixed(2)});` +
		`--wd-card-border:${d.cardBorder ? 'rgba(255,255,255,.15)' : 'transparent'};--wd-radius:${RADIUS[d.radius]};--wd-d:${DEPTH[d.depth] ?? 1};` +
		// heller Modus: Karten weiß, etwas deckender
		`--wd-card-bg-hell:rgba(255,255,255,${Math.min(0.92, d.cardAlpha / 100 + 0.25).toFixed(2)});--wd-card-border-hell:${d.cardBorder ? 'rgba(29,26,51,.12)' : 'transparent'}}`;
	return cache;
}

export function saveDesign(d: Design) {
	setSetting('design', d);
	cache = null;
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0 Safari/537.36';

/**
 * Lädt eine Google-Schrift einmalig herunter (nur lateinische Zeichen, woff2) und legt sie unter
 * data/fonts/<name>/ ab. Danach liefert ViuCore sie selbst aus – Browser fragen nie bei Google an.
 */
export async function installFont(family: string): Promise<void> {
	family = family.trim();
	if (!validFontName(family)) throw new Error('Ungültiger Schriftname');
	if (fontInstalled(family)) return;
	const slug = fontSlug(family);
	const dir = join(FONT_DIR, slug);
	const fam = family.replace(/ /g, '+');
	let css = '';
	for (const q of [`${fam}:wght@300;400;500;600;700`, `${fam}:wght@400;700`, fam]) {
		const r = await fetch(`https://fonts.googleapis.com/css2?family=${q}&display=swap`, {
			headers: { 'User-Agent': UA },
			signal: AbortSignal.timeout(15_000)
		});
		if (r.ok) {
			css = await r.text();
			break;
		}
	}
	if (!css) throw new Error(`Die Schrift „${family}“ gibt es bei Google Fonts nicht.`);
	const blocks = css.split(/(?=\/\* [a-z0-9-]+ \*\/)/).filter((b) => /^\/\* (latin|latin-ext) \*\//.test(b));
	mkdirSync(dir, { recursive: true });
	const files = new Map<string, string>();
	let out = '';
	try {
		for (const b of blocks.length ? blocks : [css]) {
			let block = b;
			for (const m of b.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)\s]+)\)/g)) {
				let file = files.get(m[1]);
				if (!file) {
					file = `f${files.size}.woff2`;
					const fr = await fetch(m[1], { signal: AbortSignal.timeout(20_000) });
					if (!fr.ok) throw new Error('Schriftdatei konnte nicht geladen werden.');
					writeFileSync(join(dir, file), Buffer.from(await fr.arrayBuffer()));
					files.set(m[1], file);
				}
				block = block.split(m[1]).join(`/fonts/${slug}/${file}`);
			}
			out += block;
		}
		writeFileSync(join(dir, 'font.css'), out);
	} catch (e) {
		rmSync(dir, { recursive: true, force: true });
		throw e;
	}
	cache = null;
}

/** Schrift eines Textfelds beim ersten Abruf holen – nur aus der festen Liste, die Route ist ohne Anmeldung erreichbar */
const holt = new Map<string, Promise<boolean>>();
export function holeSchrift(path: string): Promise<boolean> {
	const name = ALLE_FONTS.find((f) => path === `${fontSlug(f)}/font.css`);
	if (!name) return Promise.resolve(false);
	let p = holt.get(name);
	if (!p) {
		p = installFont(name).then(() => true, () => false);
		holt.set(name, p);
		// nach einem Fehler (z. B. ohne Internet) frühestens nach 5 Minuten neu versuchen
		p.then((ok) => (ok ? holt.delete(name) : setTimeout(() => holt.delete(name), 300_000).unref()));
	}
	return p;
}

/** Beim Start: fehlende Schriften im Hintergrund nachladen (ohne Internet bleibt die Systemschrift) */
export async function ensureFonts() {
	const d = getDesign();
	for (const f of new Set([d.textFont, d.numFont])) {
		try {
			await installFont(f);
		} catch {}
	}
}

export function fontFile(path: string): { body: Buffer; type: string } | null {
	if (!/^[a-z0-9-]+\/(f\d+\.woff2|font\.css)$/.test(path)) return null;
	const p = join(FONT_DIR, path);
	if (!existsSync(p)) return null;
	return { body: readFileSync(p), type: path.endsWith('.css') ? 'text/css; charset=utf-8' : 'font/woff2' };
}
