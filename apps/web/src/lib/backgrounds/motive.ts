// Bewegte Hintergrund-Motive (hell, freundlich, modern – dazu drei technische). Reine CSS/SVG-Animationen ohne Unschärfe (Fire-Tablet).
export type MotivId = 'kern' | 'kernhell' | 'morgenlicht' | 'wolkenzug' | 'linienfluss' | 'punktwelle' | 'papierformen' | 'gartenhuegel' | 'schaltkreis' | 'blaupause' | 'datenstrom';

export interface MotivDef {
	id: MotivId;
	name: string;
	gruppe: 'marke' | 'freundlich' | 'technisch';
	/** Bezeichnung und Vorgabe je Farbe (1–3) */
	farben: [string, string][];
	/** Grundfarbe – für die Vorschau-Kachel */
	grund: string;
}

export const MOTIVE: MotivDef[] = [
	// an der Markenvorlage ausgerichtet: Cloud-Grund, Mint/Violett/Lavendel, Glasflächen, Umlaufbahn, Daten → Kern
	{ id: 'kern', name: 'Kern & Umlaufbahn', gruppe: 'marke', grund: '#F6F7F9', farben: [['Mint', '#A8F0D6'], ['Violett', '#8B7DFF'], ['Lavendel', '#E8E4FF']] },
	// immer hell, auch im dunklen Design – die Seite zeigt dann helle Widgets
	{ id: 'kernhell', name: 'Kern hell (immer hell)', gruppe: 'marke', grund: '#F6F7F9', farben: [['Mint', '#A8F0D6'], ['Violett', '#8B7DFF'], ['Lavendel', '#E8E4FF']] },
	{ id: 'morgenlicht', name: 'Morgenlicht', gruppe: 'freundlich', grund: '#FBF8F3', farben: [['Licht 1', '#FFD9B0'], ['Licht 2', '#CFE3FF'], ['Licht 3', '#D9F2E4']] },
	{ id: 'wolkenzug', name: 'Wolkenzug', gruppe: 'freundlich', grund: '#DCEBFB', farben: [['Himmel', '#BFDDFB']] },
	{ id: 'linienfluss', name: 'Linienfluss', gruppe: 'freundlich', grund: '#F7F6F1', farben: [['Linien', '#3E9C8A'], ['Akzent', '#F29A5E']] },
	{ id: 'punktwelle', name: 'Punktwelle', gruppe: 'freundlich', grund: '#F6F7FB', farben: [['Punkte 1', '#7C86F0'], ['Punkte 2', '#F3A6C8']] },
	{ id: 'papierformen', name: 'Papierformen', gruppe: 'freundlich', grund: '#FAF6EF', farben: [['Form 1', '#F4A261'], ['Form 2', '#8AB6E8'], ['Form 3', '#9ACD8F']] },
	{ id: 'gartenhuegel', name: 'Gartenhügel', gruppe: 'freundlich', grund: '#E6F3EA', farben: [['Vorne', '#9FD08C'], ['Mitte', '#C3E3A8'], ['Hinten', '#DCEFCB']] },
	{ id: 'schaltkreis', name: 'Schaltkreis', gruppe: 'technisch', grund: '#F4F7F8', farben: [['Signal', '#1E9BC4'], ['Akzent', '#F28C38']] },
	{ id: 'blaupause', name: 'Blaupause-Raster', gruppe: 'technisch', grund: '#F3F7FD', farben: [['Linien', '#2F6FD6'], ['Akzent', '#E8743B']] },
	{ id: 'datenstrom', name: 'Datenstrom', gruppe: 'technisch', grund: '#F7F6FC', farben: [['Daten 1', '#7B6CF0'], ['Daten 2', '#F08AB6']] }
];
export const motivDef = (id: string) => MOTIVE.find((m) => m.id === id) ?? MOTIVE[0];
export const motivFarbe = (id: string, i: number, wert?: string) => (wert && /^#[0-9a-f]{6}$/i.test(wert) ? wert : (motivDef(id).farben[i]?.[1] ?? '#cccccc'));
