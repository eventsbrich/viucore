import { t as tr, gebiet } from '#lib/i18n.svelte.ts';
// Gemeinsame Helfer für Widgets
import type { HaState } from '#lib/types.ts';

export const num = (s: HaState | undefined): number | null => {
	if (!s) return null;
	const n = Number(s.state);
	return Number.isFinite(n) ? n : null;
};

export const fmtPower = (w: number | null) => {
	if (w == null) return '–';
	const a = Math.abs(w);
	return a >= 1000 ? (a / 1000).toLocaleString(gebiet(), { maximumFractionDigits: 1 }) + ' kW' : Math.round(a) + ' W';
};

export const fmtNum = (n: number | null, d = 1) =>
	n == null ? '–' : n.toLocaleString(gebiet(), { maximumFractionDigits: d, minimumFractionDigits: 0 });

export const nameOf = (s: HaState | undefined, fallback = '') => String(s?.attributes.friendly_name ?? fallback);

/** „seit 12 Min“ / „seit 2 Std“ */
export function since(iso: string | undefined): string {
	if (!iso) return '';
	const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
	if (m < 1) return tr('gerade eben');
	if (m < 60) return tr('seit {m} Min', { m });
	const h = Math.floor(m / 60);
	if (h < 24) return tr('seit {h} Std {p1} Min', { h, p1: m % 60 });
	const d = Math.floor(h / 24);
	return d === 1 ? tr('seit 1 Tag') : tr('seit {p0} Tagen', { p0: d });
}

/** Farbpalette für Akzente (Name → Farbe) */
export const ACCENTS: Record<string, string> = {
	bernstein: '#FFB878',
	rot: '#FF8A8A',
	blau: '#9DB8FF',
	gruen: '#8FF0C4',
	lila: '#C9A7FF',
	tuerkis: '#7EE8F0',
	orange: '#FF9F43',
	gelb: '#FFD36E'
};
/** Palettenname oder fertiger Farbwert (#rrggbb, z. B. die Knopffarbe der Seite) */
export const akzent = (c: string, sonst: string): string => ACCENTS[c] ?? (/^#[0-9a-f]{6}$/i.test(c) ? c : sonst);
/** Zweite Farbe eines Verlaufs, auch „transparent“ (die Fläche blendet dann zum Hintergrund aus) */
export const verlaufFarbe = (c?: string): string => (c === 'transparent' ? 'transparent' : (ACCENTS[c ?? ''] ?? ACCENTS.tuerkis));
/** Schachbrett als Farbfeld für „Transparent“ */
export const SCHACHBRETT = 'repeating-conic-gradient(#8b8fa3 0 25%, #e6e8f0 0 50%) 50% / 12px 12px';
export const ACCENT_OPTIONS = [
	{ value: 'bernstein', label: 'Bernstein' },
	{ value: 'rot', label: 'Rot' },
	{ value: 'blau', label: 'Blau' },
	{ value: 'gruen', label: 'Grün' },
	{ value: 'lila', label: 'Lila' },
	{ value: 'tuerkis', label: 'Türkis' }
];

/** Symbole (24er Raster, Linien) */
export const ICONS: Record<string, string> = {
	licht: 'M9 18h6M10 22h4M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14',
	garage: 'M3 21V8l9-5 9 5v13M7 21v-8h10v8M7 17h10',
	garage_zu: 'M3 21V8l9-5 9 5v13M7 21v-9h10v9M7 15h10M7 18h10',
	garage_offen: 'M3 21V8l9-5 9 5v13M7 21v-9h10v9M7 14.5h10M12 21v-4M10 19l2-2 2 2',
	tuer: 'M13 4h3a2 2 0 0 1 2 2v14M2 20h3M13 20h9M10 12v.01M13 4.56v16.157a.5.5 0 0 1-.684.465l-5.684-2.274A1 1 0 0 1 6 17.977V5.017a1 1 0 0 1 .757-.97l5.243-1.311A1 1 0 0 1 13 3.706z',
	fenster: 'M4 3h16v18H4zM12 3v18M4 12h16',
	muell: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
	waesche: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM12 9a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9M7 6h.01M10 6h.01',
	warnung: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01',
	sonne: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41',
	mond: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z',
	auto: 'M5 17h14M3 17v-4l2-5h14l2 5v4M7 17v2M17 17v2M3 13h18',
	film: 'M2 7h20v12H2zM17 2l-5 5-5-5',
	power: 'M12 2v10M18.36 6.64a9 9 0 1 1-12.73 0',
	herz: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z',
	stern: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
	thermo: 'M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z',
	blitz: 'M13 2 3 14h9l-1 8 10-12h-9l1-8z',
	rezept: 'M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1zM6 17h12',
	grill: 'M3 10h18a9 9 0 0 1-18 0zM8.5 18.2 6 22M15.5 18.2 18 22M8 2c-1.3 1.6 1.3 2.6 0 4.5M12 2c-1.3 1.6 1.3 2.6 0 4.5M16 2c-1.3 1.6 1.3 2.6 0 4.5',
	timer: 'M12 9v5l3 2M9 2h6M12 5a9 9 0 1 0 0 18a9 9 0 1 0 0-18',
	// für Menüs
	haus: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
	flamme: 'M12 22c4 0 7-2.7 7-7 0-3.5-2.5-6-4-8-.5 2-1.5 3-3 3 .5-3-1-6-3-8 0 4-4 7-4 13 0 4.3 3 7 7 7zM12 22c-1.7 0-3-1.2-3-3 0-2 1.5-3 3-5 1.5 2 3 3 3 5 0 1.8-1.3 3-3 3z',
	wohnwagen: 'M2 17V8a3 3 0 0 1 3-3h10a5 5 0 0 1 5 5v7H2zM20 17h2M6 9h4v4H6zM13 9h3v8M8 20a2 2 0 1 0 0-4a2 2 0 1 0 0 4',
	blatt: 'M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10zM2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12',
	kamera: 'M23 7l-7 5 7 5V7zM1 5h15v14H1z',
	zahnrad: 'M12 15a3 3 0 1 0 0-6a3 3 0 1 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
	raster: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
	musik: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0M21 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
	wetter: 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z'
};
export const ICON_OPTIONS = [
	{ value: 'rezept', label: 'Rezept' },
	{ value: 'grill', label: 'Grill' },
	{ value: 'timer', label: 'Timer' },
	{ value: 'licht', label: 'Licht' },
	{ value: 'garage', label: 'Garage' },
	{ value: 'garage_zu', label: 'Garage zu' },
	{ value: 'garage_offen', label: 'Garage offen' },
	{ value: 'tuer', label: 'Tür' },
	{ value: 'fenster', label: 'Fenster' },
	{ value: 'muell', label: 'Mülltonne' },
	{ value: 'waesche', label: 'Waschmaschine' },
	{ value: 'warnung', label: 'Warnung' },
	{ value: 'sonne', label: 'Sonne' },
	{ value: 'mond', label: 'Mond' },
	{ value: 'auto', label: 'Auto' },
	{ value: 'film', label: 'Film' },
	{ value: 'power', label: 'Aus' },
	{ value: 'herz', label: 'Herz' },
	{ value: 'stern', label: 'Stern' },
	{ value: 'thermo', label: 'Thermometer' },
	{ value: 'blitz', label: 'Blitz' },
	{ value: 'haus', label: 'Haus' },
	{ value: 'flamme', label: 'Flamme' },
	{ value: 'blatt', label: 'Blatt' },
	{ value: 'kamera', label: 'Kamera' },
	{ value: 'musik', label: 'Musik' },
	{ value: 'wohnwagen', label: 'Wohnwagen' },
	{ value: 'wetter', label: 'Wetter' }
];

/** entity_picture als ladbare Adresse: HA-interne Pfade laufen über den ViuCore-Server */
export function pictureUrl(p: unknown): string {
	if (typeof p !== 'string' || !p) return '';
	if (/^https?:\/\//.test(p)) return p;
	return '/api/ha-image?p=' + encodeURIComponent(p);
}

/** Glas-Karte als Klassenliste */
// Kartenstil kommt aus dem Design (CSS-Variablen, siehe layout.css / Verwaltung → Design)
export const CARD = 'wd-card';

/** Produktfoto hinter dem Widget-Inhalt: Größe (% der Widgethöhe), Lage x/y (0 = links/oben, 100 = rechts/unten), Deckkraft */
export function photoBgStyle(h: number, size: unknown, x: unknown, y: unknown, opacity: unknown): string {
	const n = (v: unknown, d: number) => (v === '' || v == null || !Number.isFinite(Number(v)) ? d : Number(v));
	const ph = Math.round(h * 0.92 * (n(size, 100) / 100));
	const px = n(x, 100);
	const py = n(y, 50);
	return `height:${ph}px;left:${px}%;top:${py}%;transform:translate(-${px}%,-${py}%);opacity:${n(opacity, 100) / 100}`;
}
/** Frei angeordnete Knopfleiste: Lage x/y (0 = links/oben, 100 = rechts/unten), Breite in % */
export function freeBtnStyle(x: unknown, y: unknown, w: unknown): string {
	const n = (v: unknown, d: number) => (v === '' || v == null || !Number.isFinite(Number(v)) ? d : Number(v));
	const bw = Math.max(20, Math.min(100, n(w, 100)));
	const px = n(x, 50);
	const py = n(y, 100);
	return `position:absolute;width:calc(${bw}% - 24px);left:calc(12px + (100% - 24px - (${bw}% - 24px)) * ${px / 100});top:calc(10px + (100% - 20px) * ${py / 100});transform:translateY(-${py}%);z-index:2`;
}
