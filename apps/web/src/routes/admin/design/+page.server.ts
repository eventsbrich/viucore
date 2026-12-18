import { fail } from '@sveltejs/kit';
import { COVER_LOOKS, ICON_SETS, THEMES, TOGGLE_LOOKS } from '#lib/ui.ts';
import type { Actions, PageServerLoad } from './$types';
import {
	DEFAULT_DESIGN,
	NUM_FONTS,
	TEXT_FONTS,
	installedFontSlugs,
	getDesign,
	installFont,
	saveDesign,
	validColor,
	validFontName,
	type Design
} from '#lib/server/design.ts';
import { listDevices, sendToDevice } from '#lib/server/devices.ts';
import { getSetting, setSetting } from '#lib/server/db.ts';

const reloadTablets = () => {
	for (const d of listDevices()) if (d.status === 'active') sendToDevice(d.id, { type: 'reload' });
};

export const load: PageServerLoad = async () => {
	return {
		design: getDesign(),
		textFonts: TEXT_FONTS,
		numFonts: NUM_FONTS,
		// bereits lokal vorhandene Schriften (Kurznamen, für die Vorschau)
		installed: installedFontSlugs(),
		sprache: getSetting<string>('sprache', 'auto')
	};
};

export const actions: Actions = {
	// Sprache der Oberfläche: auto (Browser) | de | en
	sprache: async ({ request }) => {
		const s = String((await request.formData()).get('sprache') ?? 'auto');
		setSetting('sprache', s === 'de' || s === 'en' ? s : 'auto');
		reloadTablets();
		return { ok: s === 'en' ? 'Language saved – the tablets are reloading.' : 'Sprache gespeichert – die Tablets laden gerade neu.' };
	},
	save: async ({ request }) => {
		const f = await request.formData();
		const s = (k: string) => String(f.get(k) ?? '').trim();
		const d: Design = {
			textFont: s('textFont'),
			numFont: s('numFont'),
			accent: s('accent').toLowerCase(),
			cardAlpha: Math.min(95, Math.max(0, Math.round(Number(s('cardAlpha')) || 0))),
			cardBorder: f.get('cardBorder') === 'ja',
			radius: s('radius') === 'eckig' ? 'eckig' : s('radius') === 'rund' ? 'rund' : 'normal',
			depth: s('depth') === 'flach' ? 'flach' : s('depth') === 'weich' ? 'weich' : 'plastisch',
			iconSet: ICON_SETS.find((x) => x.value === s('iconSet'))?.value ?? 'linien',
			toggle: TOGGLE_LOOKS.find((x) => x.value === s('toggle'))?.value ?? 'kugel',
			cover: COVER_LOOKS.find((x) => x.value === s('cover'))?.value ?? 'fenster',
			theme: THEMES.find((x) => x.value === s('theme'))?.value ?? 'dunkel'
		};
		if (!validFontName(d.textFont) || !validFontName(d.numFont)) return fail(400, { error: 'Schriftnamen: nur Buchstaben, Ziffern und Leerzeichen.' });
		if (!validColor(d.accent)) return fail(400, { error: 'Bitte eine gültige Akzentfarbe wählen.' });
		// Schriften einmalig herunterladen, dann speichern
		try {
			await installFont(d.textFont);
			if (d.numFont !== d.textFont) await installFont(d.numFont);
		} catch (e) {
			return fail(400, { error: (e as Error).message + ' (Name genau wie bei fonts.google.com eingeben.)' });
		}
		saveDesign(d);
		reloadTablets();
		return { ok: 'Design gespeichert – die Tablets laden es gerade neu.' };
	},
	reset: async () => {
		saveDesign(DEFAULT_DESIGN);
		reloadTablets();
		return { ok: 'Auf Standard zurückgesetzt.' };
	},
	// Nur für die Vorschau: Schrift schon herunterladen, ohne zu speichern
	loadFont: async ({ request }) => {
		const name = String((await request.formData()).get('font') ?? '').trim();
		if (!validFontName(name)) return fail(400, { error: 'Schriftnamen: nur Buchstaben, Ziffern und Leerzeichen.' });
		try {
			await installFont(name);
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
		return { ok: `„${name}“ ist geladen – siehe Vorschau.` };
	}
};
