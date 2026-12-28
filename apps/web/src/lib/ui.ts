// Darstellungs-Vorlieben, die alle Seiten teilen: Symbolset und Stil der Bedienelemente (aus Verwaltung → Design)
export type IconSet = 'linien' | 'fein' | 'kraeftig' | 'tabler' | 'phosphor' | 'gefuellt' | 'duoton';
export type ToggleLook = 'kugel' | 'flach' | 'kachel' | 'schalter' | 'taster' | 'wippe' | 'ring' | 'pille';
export type CoverLook = 'fenster' | 'kachel' | 'kompakt' | 'ohnebild' | 'kompaktohne';
export type Theme = 'dunkel' | 'hell' | 'auto';

export interface UiPrefs {
	iconSet: IconSet;
	toggle: ToggleLook;
	cover: CoverLook;
	theme: Theme;
}
export const DEFAULT_UI: UiPrefs = { iconSet: 'linien', toggle: 'kugel', cover: 'fenster', theme: 'dunkel' };

export const THEMES: { value: Theme; label: string; desc: string }[] = [
	{ value: 'dunkel', label: 'Dunkel', desc: 'Wie bisher – ruhig, auch nachts' },
	{ value: 'hell', label: 'Hell', desc: 'Heller Himmel, dunkle Schrift' },
	{ value: 'auto', label: 'Automatisch', desc: 'Tagsüber hell (7:30–18:30), sonst dunkel' }
];

export const ICON_SETS: { value: IconSet; label: string; desc: string }[] = [
	{ value: 'linien', label: 'Linien', desc: 'Klar und leicht (Standard)' },
	{ value: 'fein', label: 'Fein', desc: 'Dünne Linien, elegant' },
	{ value: 'kraeftig', label: 'Kräftig', desc: 'Dicke Linien, gut lesbar aus der Ferne' },
	{ value: 'tabler', label: 'Tabler', desc: 'Technisch, gleichmäßig' },
	{ value: 'phosphor', label: 'Phosphor', desc: 'Weich und freundlich' },
	{ value: 'gefuellt', label: 'Gefüllt', desc: 'Flächig, sehr plakativ' },
	{ value: 'duoton', label: 'Duoton', desc: 'Zweifarbig mit Tiefe' }
];
export const TOGGLE_LOOKS: { value: ToggleLook; label: string }[] = [
	{ value: 'kugel', label: 'Leuchtkugel' },
	{ value: 'flach', label: 'Flacher Kreis' },
	{ value: 'kachel', label: 'Kachel' },
	{ value: 'schalter', label: 'Schalter' },
	{ value: 'taster', label: 'Taster' },
	{ value: 'wippe', label: 'Wippe' },
	{ value: 'ring', label: 'Ring' },
	{ value: 'pille', label: 'Pille' }
];
export const COVER_LOOKS: { value: CoverLook; label: string }[] = [
	{ value: 'fenster', label: 'Fenster' },
	{ value: 'kachel', label: 'Kachel' },
	{ value: 'kompakt', label: 'Kompakt' },
	{ value: 'ohnebild', label: 'Ohne Bild' },
	{ value: 'kompaktohne', label: 'Kompakt ohne Bild' }
];
